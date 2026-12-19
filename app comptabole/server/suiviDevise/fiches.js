import { query } from "../db.js";
import { suiviDeviseFullDto } from "../mappers.js";

/** Fiches du suivi client devise et ventes du stock qu'elles reprennent : partagé par les routes et par les rattachements automatiques. */

/** Vente d'un mouvement de stock, au format d'une facture du suivi (quantité en tonnes : les kilos sont convertis). */
export const STOCK_VENTE_SQL = (filtre) => `
  select m.id, m.societe_id, m.client, m.vente_devise as devise, m.devise_auto_ecartee, m.vente_num_facture as n_facture,
         m.vente_date as date_facture, m.fournisseur,
         coalesce(string_agg(distinct l.designation, ' / ') filter (where l.categorie = 'vente' and l.designation <> ''), '') as designation_produit,
         coalesce(sum(case when l.unite = 'KG' then l.quantite / 1000 else l.quantite end) filter (where l.categorie = 'vente'), 0) as qte_tonnes,
         coalesce(sum(l.montant_devise) filter (where l.categorie = 'vente'), 0) as montant_total,
         -- Facture d'achat du même mouvement : ce que la marchandise vendue a coûté.
         m.achat_num_facture, m.achat_date, m.achat_devise,
         coalesce(sum(l.montant_devise) filter (where l.categorie = 'achat'), 0) as achat_montant
    from stock_mouvements m
    left join stock_lignes l on l.mouvement_id = m.id
   where ${filtre}
   group by m.id`;

export const normaliser = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Même client : noms identiques, ou l'un commence par l'autre (« TAKWA » / « TAKWA CEMENT »). */
export function memeClient(a, b) {
  const x = normaliser(a);
  const y = normaliser(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [court, long] = x.length <= y.length ? [x, y] : [y, x];
  return court.length >= 4 && (long === court || long.startsWith(`${court} `));
}

/** Ventes de la société avec facture de vente, pas encore reprises par une fiche. */
export async function ventesStockLibres(societeId) {
  const { rows } = await query(
    STOCK_VENTE_SQL(`m.societe_id = $1 and m.vente_num_facture <> ''
      and not exists (select 1 from suivi_devise_factures f where f.mouvement_stock_id = m.id)`),
    [societeId],
  );
  return rows;
}

export const anneeDe = (r) => (r.date_facture ? new Date(r.date_facture).getFullYear() : null);

/** Rattachements choisis par le cabinet : nom du client tel qu'il est écrit dans le stock (normalisé) -> client de la fiche.
 * Sans `societeId`, ceux de toutes les sociétés : Map societeId -> Map. */
export async function chargerAlias(societeId) {
  const { rows } = await query(
    "select societe_id, nom_stock, client from suivi_devise_alias where ($1::uuid is null or societe_id = $1)",
    [societeId ?? null],
  );
  if (societeId) return new Map(rows.map((r) => [r.nom_stock, r.client]));
  const par = new Map();
  for (const r of rows) {
    if (!par.has(r.societe_id)) par.set(r.societe_id, new Map());
    par.get(r.societe_id).set(r.nom_stock, r.client);
  }
  return par;
}

/** Client d'une vente du stock, rattachement compris. */
export const clientDeVente = (r, alias) => alias?.get(normaliser(r.client)) ?? r.client;

/** Une vente convient à une fiche : même client (ou client rattaché à cette fiche), même devise, et même année quand
 * l'exercice en est une. */
export function convientA(suivi, r, alias) {
  if (r.devise !== suivi.devise || !memeClient(clientDeVente(r, alias), suivi.client)) return false;
  return !/^\d{4}$/.test(suivi.exercice) || anneeDe(r) === Number(suivi.exercice);
}

export const parDate = (a, b) =>
  String(a.date_facture ?? "").localeCompare(String(b.date_facture ?? "")) || a.n_facture.localeCompare(b.n_facture);

/** Ventes du stock que cette fiche peut reprendre. */
export async function ventesStockDe(suivi) {
  const alias = await chargerAlias(suivi.societe_id);
  return (await ventesStockLibres(suivi.societe_id)).filter((r) => convientA(suivi, r, alias)).sort(parDate);
}

/** Date PostgreSQL (minuit local) -> AAAA-MM-JJ, sans décalage de fuseau. */
export const jourLocal = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};

/** Fiches complètes, toutes chargées en cinq requêtes quel que soit leur nombre (liste, synthèse) : pas une série par fiche. */
export async function loadFulls(suivis) {
  if (suivis.length === 0) return [];
  const ids = suivis.map((s) => s.id);
  const [lots, factures, mouvements, affectations] = await Promise.all([
    query("select * from suivi_devise_lots where suivi_id = any($1::uuid[]) order by ordre", [ids]),
    // Les champs d'une facture reprise du stock se lisent en direct sur la vente du mouvement.
    query(
      `select f.id, f.suivi_id, f.lot_id, f.ordre, f.n_secondaire, f.mode_paiement, f.avoir_montant, f.avoir_date,
              f.mouvement_stock_id,
              s.achat_num_facture, s.achat_date, s.achat_devise, s.achat_montant,
              case when s.id is null then f.n_facture else s.n_facture end as n_facture,
              case when s.id is null then f.date_facture else s.date_facture end as date_facture,
              case when s.id is null then f.designation_produit else s.designation_produit end as designation_produit,
              case when s.id is null then f.fournisseur else s.fournisseur end as fournisseur,
              case when s.id is null then f.qte_tonnes else s.qte_tonnes end as qte_tonnes,
              case when s.id is null then f.pu else case when s.qte_tonnes > 0 then round(s.montant_total / s.qte_tonnes, 3) else 0 end end as pu,
              case when s.id is null then f.montant_total else s.montant_total end as montant_total
         from suivi_devise_factures f
         left join (${STOCK_VENTE_SQL("m.id in (select mouvement_stock_id from suivi_devise_factures where suivi_id = any($1::uuid[]))")}) s
                on s.id = f.mouvement_stock_id
        where f.suivi_id = any($1::uuid[])
        order by f.ordre`,
      [ids],
    ),
    query(
      `select mv.*, b.date_op as bank_date, b.libelle as bank_libelle
         from suivi_devise_mouvements mv left join mouvements_bancaires b on b.id = mv.mouvement_bancaire_id
        where mv.suivi_id = any($1::uuid[]) order by mv.ordre`,
      [ids],
    ),
    query(
      `select a.*, mv.suivi_id from suivi_devise_affectations a join suivi_devise_mouvements mv on mv.id = a.mouvement_id where mv.suivi_id = any($1::uuid[])`,
      [ids],
    ),
  ]);
  const parFiche = (rows) => {
    const m = new Map();
    for (const r of rows) {
      if (!m.has(r.suivi_id)) m.set(r.suivi_id, []);
      m.get(r.suivi_id).push(r);
    }
    return m;
  };
  const [l, f, mv, a] = [lots, factures, mouvements, affectations].map((r) => parFiche(r.rows));
  return suivis.map((s) => suiviDeviseFullDto(s, l.get(s.id) ?? [], f.get(s.id) ?? [], mv.get(s.id) ?? [], a.get(s.id) ?? []));
}

export async function loadFull(suiviId) {
  const suivi = (await query("select * from suivi_devise where id = $1", [suiviId])).rows[0];
  return (await loadFulls([suivi]))[0];
}
