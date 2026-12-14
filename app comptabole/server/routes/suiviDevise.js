import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db.js";
import { requireAuth } from "../auth.js";
import { logAction } from "../journal.js";
import {
  suiviDeviseDto,
  suiviDeviseFullDto,
  suiviDeviseFactureDto,
  suiviDeviseMouvementDto,
} from "../mappers.js";

import { arrondi3 as r3 } from "../../shared/arrondi.js";
import { safeRouter } from "../asyncRoutes.js";
export const suiviDeviseRouter = safeRouter(Router());
suiviDeviseRouter.use(requireAuth);

/** Suivi client devise = données comptables internes, comme États
 * financiers : admin + collaborateurs de la société uniquement, jamais
 * l'employé de société cliente. */
function canAccess(session, societeId) {
  if (session.role === "admin" || session.poste === "responsable_collaborateurs") return true;
  if (session.poste === "societe_employe") return false;
  return (session.societeIds || []).includes(societeId);
}

async function loadSuiviOrFail(id, session, res) {
  const s = (await query("select * from suivi_devise where id = $1", [id])).rows[0];
  if (!s) {
    res.status(404).json({ error: "Fiche introuvable" });
    return null;
  }
  if (!canAccess(session, s.societe_id)) {
    res.status(403).json({ error: "Accès non autorisé" });
    return null;
  }
  return s;
}

/** Vente d'un mouvement de stock, au format d'une facture du suivi (quantité en tonnes : les kilos sont convertis). */
const STOCK_VENTE_SQL = (filtre) => `
  select m.id, m.societe_id, m.client, m.vente_devise as devise, m.vente_num_facture as n_facture,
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

const normaliser = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Même client : noms identiques, ou l'un commence par l'autre (« TAKWA » / « TAKWA CEMENT »). */
function memeClient(a, b) {
  const x = normaliser(a);
  const y = normaliser(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [court, long] = x.length <= y.length ? [x, y] : [y, x];
  return court.length >= 4 && (long === court || long.startsWith(`${court} `));
}

/** Ventes de la société avec facture de vente, pas encore reprises par une fiche. */
async function ventesStockLibres(societeId) {
  const { rows } = await query(
    STOCK_VENTE_SQL(`m.societe_id = $1 and m.vente_num_facture <> ''
      and not exists (select 1 from suivi_devise_factures f where f.mouvement_stock_id = m.id)`),
    [societeId],
  );
  return rows;
}

const anneeDe = (r) => (r.date_facture ? new Date(r.date_facture).getFullYear() : null);

/** Une vente convient à une fiche : même client, même devise, et même année quand l'exercice en est une. */
function convientA(suivi, r) {
  if (r.devise !== suivi.devise || !memeClient(r.client, suivi.client)) return false;
  return !/^\d{4}$/.test(suivi.exercice) || anneeDe(r) === Number(suivi.exercice);
}

const parDate = (a, b) =>
  String(a.date_facture ?? "").localeCompare(String(b.date_facture ?? "")) || a.n_facture.localeCompare(b.n_facture);

/** Ventes du stock que cette fiche peut reprendre. */
async function ventesStockDe(suivi) {
  return (await ventesStockLibres(suivi.societe_id)).filter((r) => convientA(suivi, r)).sort(parDate);
}

/** Date PostgreSQL (minuit local) -> AAAA-MM-JJ, sans décalage de fuseau. */
const jourLocal = (d) => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};


/** Fiches complètes, toutes chargées en cinq requêtes quel que soit leur nombre (liste, synthèse) : pas une série par fiche. */
async function loadFulls(suivis) {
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

async function loadFull(suiviId) {
  const suivi = (await query("select * from suivi_devise where id = $1", [suiviId])).rows[0];
  return (await loadFulls([suivi]))[0];
}

// ── Fiche (suivi_devise) ───────────────────────────
const createSchema = z.object({
  societeId: z.string().uuid(),
  client: z.string().min(1, "Client requis"),
  exercice: z.string().default(""),
  devise: z.string().default("EUR"),
  note: z.string().default(""),
  // Report manuel de l'exercice précédent (voir suivi_devise.solde_ouverture).
  soldeOuverture: z.coerce.number().default(0),
});

suiviDeviseRouter.get("/", async (req, res) => {
  const societeId = req.query.societeId;
  if (!societeId) return res.status(400).json({ error: "societeId requis" });
  if (!canAccess(req.session, societeId))
    return res.status(403).json({ error: "Accès non autorisé" });
  const { rows } = await query(
    "select * from suivi_devise where societe_id = $1 order by exercice desc, client",
    [societeId],
  );
  // Toutes les fiches de la société en une passe (loadFulls), puis les ventes du stock encore libres.
  const [fulls, libres] = await Promise.all([loadFulls(rows), ventesStockLibres(societeId)]);
  const withSolde = rows.map((r, i) => {
    const full = fulls[i];
    // Aperçu : calculé à partir de la fiche déjà chargée (aucune requête de plus).
    const parDateDesc = (champ) => (a, b) => String(b[champ] ?? "").localeCompare(String(a[champ] ?? "")) || b.ordre - a.ordre;
    const reglements = full.mouvements.filter((m) => m.type === "reglement").sort(parDateDesc("date"));
    return {
      ...suiviDeviseDto(r),
      solde: full.solde,
      totalVentes: full.totalVentes,
      stockAReprendre: libres.filter((v) => convientA(r, v)).length,
      nbFactures: full.factures.length,
      totalReglements: full.totalReglements,
      dernierReglement: reglements[0]?.date ?? null,
      apercu: {
        factures: [...full.factures].sort(parDateDesc("dateFacture")).slice(0, 4).map((f) => ({ nFacture: f.nFacture, dateFacture: f.dateFacture, montantTotal: f.montantTotal, reste: f.reste })),
        reglements: reglements.slice(0, 3).map((m) => ({ date: m.date, libelle: m.libelle, montant: m.montant })),
      },
    };
  });
  res.json(withSolde);
});

/** Entrée du module : pour chaque société du périmètre, ses fiches, le solde dû par devise (jamais additionné entre devises) et les ventes
 * du stock à reprendre. Toutes les sociétés en une passe : les fiches par loadFulls, les ventes libres en une requête. */
suiviDeviseRouter.get("/synthese", async (req, res) => {
  const session = req.session;
  if (session.poste === "societe_employe") return res.status(403).json({ error: "Accès non autorisé" });
  const tout = session.role === "admin" || session.poste === "responsable_collaborateurs";
  const portee = tout ? null : (session.societeIds || []);
  const { rows: fiches } = await query("select * from suivi_devise where ($1::uuid[] is null or societe_id = any($1::uuid[]))", [portee]);
  const [fulls, { rows: libres }] = await Promise.all([
    loadFulls(fiches),
    query(
      STOCK_VENTE_SQL(`($1::uuid[] is null or m.societe_id = any($1::uuid[])) and m.vente_num_facture <> ''
        and not exists (select 1 from suivi_devise_factures f where f.mouvement_stock_id = m.id)`),
      [portee],
    ),
  ]);
  const par = new Map();
  const ligne = (id) => {
    if (!par.has(id)) par.set(id, { societeId: id, fiches: 0, dus: {}, soldees: 0, aReprendre: 0, sansFiche: 0, majLe: null });
    return par.get(id);
  };
  fiches.forEach((r, i) => {
    const l = ligne(r.societe_id);
    const solde = fulls[i].solde;
    l.fiches += 1;
    if (solde > 0.01) l.dus[r.devise] = Math.round(((l.dus[r.devise] ?? 0) + solde) * 100) / 100;
    else l.soldees += 1;
    const maj = r.maj_le ? new Date(r.maj_le).toISOString() : null;
    if (maj && (!l.majLe || maj > l.majLe)) l.majLe = maj;
  });
  const fichesPar = new Map();
  for (const f of fiches) fichesPar.set(f.societe_id, [...(fichesPar.get(f.societe_id) ?? []), f]);
  for (const v of libres) {
    const siennes = fichesPar.get(v.societe_id) ?? [];
    if (siennes.some((f) => convientA(f, v))) ligne(v.societe_id).aReprendre += 1;
    else if (v.date_facture) ligne(v.societe_id).sansFiche += 1;
  }
  res.json(
    [...par.values()].map((l) => ({
      ...l,
      dus: Object.entries(l.dus)
        .map(([devise, montant]) => ({ devise, montant }))
        .sort((a, b) => b.montant - a.montant),
    })),
  );
});

suiviDeviseRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  if (!canAccess(req.session, v.societeId))
    return res.status(403).json({ error: "Accès non autorisé" });

  const soc = (
    await query("select raison_sociale from societes where id = $1", [v.societeId])
  ).rows[0];
  if (!soc) return res.status(400).json({ error: "Société introuvable" });

  try {
    const { rows } = await query(
      `insert into suivi_devise (societe_id, client, exercice, devise, note, solde_ouverture)
       values ($1, $2, $3, $4, $5, $6) returning *`,
      [v.societeId, v.client, v.exercice, v.devise, v.note, v.soldeOuverture],
    );
    logAction(
      req.session.nom,
      "creation",
      "suivi_devise",
      `${v.client} — ${soc.raison_sociale}${v.exercice ? ` ${v.exercice}` : ""}`,
    );
    res.status(201).json(await loadFull(rows[0].id));
  } catch (err) {
    if (err.code === "23505")
      return res
        .status(409)
        .json({ error: "Une fiche existe déjà pour ce client, cet exercice et cette devise." });
    throw err;
  }
});

// Clients de la gestion de stock sans fiche : une ligne par client, devise et année de facture de vente.
suiviDeviseRouter.get("/stock-clients", async (req, res) => {
  const societeId = req.query.societeId;
  if (!societeId) return res.status(400).json({ error: "societeId requis" });
  if (!canAccess(req.session, societeId)) return res.status(403).json({ error: "Accès non autorisé" });
  const { rows: fiches } = await query("select client, exercice, devise from suivi_devise where societe_id = $1", [societeId]);
  const libres = (await ventesStockLibres(societeId)).filter((r) => r.date_facture);
  const groupes = [];
  for (const r of libres.sort(parDate)) {
    if (fiches.some((f) => convientA(f, r))) continue; // une fiche existe : elle propose déjà ces ventes
    const annee = anneeDe(r);
    let g = groupes.find((x) => x.devise === r.devise && x.exercice === String(annee) && memeClient(x.client, r.client));
    if (!g) {
      g = { client: r.client, devise: r.devise, exercice: String(annee), noms: new Map(), nbFactures: 0, montantTotal: 0 };
      groupes.push(g);
    }
    g.noms.set(r.client, (g.noms.get(r.client) ?? 0) + 1);
    g.nbFactures += 1;
    g.montantTotal = r3(g.montantTotal + Number(r.montant_total));
  }
  res.json(
    groupes
      .map((g) => ({
        client: [...g.noms.entries()].sort((a, b) => b[1] - a[1])[0][0],
        devise: g.devise,
        exercice: g.exercice,
        nbFactures: g.nbFactures,
        montantTotal: g.montantTotal,
      }))
      .sort((a, b) => b.exercice.localeCompare(a.exercice) || a.client.localeCompare(b.client)),
  );
});

suiviDeviseRouter.get("/:id", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  res.json(await loadFull(s.id));
});

suiviDeviseRouter.patch("/:id", async (req, res) => {
  const existing = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!existing) return;
  const parsed = createSchema.omit({ societeId: true }).partial().safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  try {
    await query(
      `update suivi_devise set
         client = coalesce($2, client),
         exercice = coalesce($3, exercice),
         devise = coalesce($4, devise),
         note = coalesce($5, note),
         solde_ouverture = coalesce($6, solde_ouverture),
         maj_le = now()
       where id = $1`,
      [
        req.params.id, v.client ?? null, v.exercice ?? null, v.devise ?? null, v.note ?? null,
        v.soldeOuverture ?? null,
      ],
    );
    logAction(req.session.nom, "modification", "suivi_devise", existing.client);
    res.json(await loadFull(req.params.id));
  } catch (err) {
    if (err.code === "23505")
      return res
        .status(409)
        .json({ error: "Une fiche existe déjà pour ce client, cet exercice et cette devise." });
    throw err;
  }
});

suiviDeviseRouter.delete("/:id", async (req, res) => {
  const existing = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!existing) return;
  // Lots/factures/mouvements suivent par ON DELETE CASCADE (FK sur suivi_id).
  await query("delete from suivi_devise where id = $1", [req.params.id]);
  logAction(req.session.nom, "suppression", "suivi_devise", existing.client);
  res.json({ ok: true });
});

// ── Lots LC ─────────────────────────────────────────
// type : régime du lot — voir le commentaire sur suivi_devise_lots dans
// schema.sql pour le détail des deux formules ("charges_trans_av"/"avoir").
const lotSchema = z.object({
  libelle: z.string().default(""),
  quantiteTonnes: z.coerce.number().default(0),
  prixRendu: z.coerce.number().default(0),
  rabais: z.coerce.number().default(0),
  incoterm: z.string().default(""),
  type: z.enum(["aucun", "charges_trans_av", "avoir"]).default("aucun"),
  valeurReference: z.coerce.number().default(0),
});

suiviDeviseRouter.post("/:id/lots", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const parsed = lotSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  await query(
    `insert into suivi_devise_lots
       (suivi_id, ordre, libelle, quantite_tonnes, prix_rendu, rabais, incoterm, type, valeur_reference)
     values ($1, (select coalesce(max(ordre), 0) + 1 from suivi_devise_lots where suivi_id = $1),
             $2, $3, $4, $5, $6, $7, $8)`,
    [
      req.params.id, v.libelle, v.quantiteTonnes, v.prixRendu, v.rabais, v.incoterm,
      v.type, v.valeurReference,
    ],
  );
  logAction(req.session.nom, "creation", "suivi_devise", `Lot ${v.libelle || ""} — ${s.client}`);
  res.status(201).json(await loadFull(req.params.id));
});

async function loadLotOrFail(lotId, session, res) {
  const l = (
    await query(
      `select l.*, s.societe_id, s.client, s.id as suivi_id_full
         from suivi_devise_lots l join suivi_devise s on s.id = l.suivi_id
        where l.id = $1`,
      [lotId],
    )
  ).rows[0];
  if (!l) {
    res.status(404).json({ error: "Lot introuvable" });
    return null;
  }
  if (!canAccess(session, l.societe_id)) {
    res.status(403).json({ error: "Accès non autorisé" });
    return null;
  }
  return l;
}

suiviDeviseRouter.patch("/lots/:lotId", async (req, res) => {
  const existing = await loadLotOrFail(req.params.lotId, req.session, res);
  if (!existing) return;
  const parsed = lotSchema.partial().safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  await query(
    `update suivi_devise_lots set
       libelle = coalesce($2, libelle),
       quantite_tonnes = coalesce($3, quantite_tonnes),
       prix_rendu = coalesce($4, prix_rendu),
       rabais = coalesce($5, rabais),
       incoterm = coalesce($6, incoterm),
       type = coalesce($7, type),
       valeur_reference = coalesce($8, valeur_reference)
     where id = $1`,
    [
      req.params.lotId, v.libelle ?? null, v.quantiteTonnes ?? null,
      v.prixRendu ?? null, v.rabais ?? null, v.incoterm ?? null,
      v.type ?? null, v.valeurReference ?? null,
    ],
  );
  logAction(req.session.nom, "modification", "suivi_devise", `Lot — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});

suiviDeviseRouter.delete("/lots/:lotId", async (req, res) => {
  const existing = await loadLotOrFail(req.params.lotId, req.session, res);
  if (!existing) return;
  // Factures/mouvements rattachés : lot_id repasse à null (ON DELETE SET NULL) — jamais supprimés.
  await query("delete from suivi_devise_lots where id = $1", [req.params.lotId]);
  logAction(req.session.nom, "suppression", "suivi_devise", `Lot — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});

// ── Factures ────────────────────────────────────────
const factureSchema = z.object({
  lotId: z.string().uuid().nullish(),
  nFacture: z.string().default(""),
  nSecondaire: z.string().default(""),
  dateFacture: z.string().nullish(),
  modePaiement: z.string().default(""),
  designationProduit: z.string().default(""),
  fournisseur: z.string().default(""),
  qteTonnes: z.coerce.number().default(0),
  pu: z.coerce.number().default(0),
  montantTotal: z.coerce.number().default(0),
  avoirMontant: z.coerce.number().nullish(),
  avoirDate: z.string().nullish(),
});

suiviDeviseRouter.post("/:id/factures", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const parsed = factureSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  const { rows } = await query(
    `insert into suivi_devise_factures
       (suivi_id, lot_id, ordre, n_facture, n_secondaire, date_facture, mode_paiement,
        designation_produit, fournisseur, qte_tonnes, pu, montant_total, avoir_montant, avoir_date)
     values ($1, $2, (select coalesce(max(ordre), 0) + 1 from suivi_devise_factures where suivi_id = $1),
             $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     returning *`,
    [
      req.params.id, v.lotId ?? null, v.nFacture, v.nSecondaire, v.dateFacture || null,
      v.modePaiement, v.designationProduit, v.fournisseur, v.qteTonnes, v.pu, v.montantTotal,
      v.avoirMontant ?? null, v.avoirDate || null,
    ],
  );
  await query("update suivi_devise set maj_le = now() where id = $1", [req.params.id]);
  logAction(req.session.nom, "creation", "suivi_devise", `Facture ${v.nFacture || "—"} — ${s.client}`);
  res.status(201).json(await loadFull(req.params.id));
});

// Import en masse depuis un fichier Excel (voir SuiviDeviseImportDialog.tsx) —
// ajoute aux factures existantes, ne les remplace jamais (import répété =
// accumulation, comme une nouvelle collecte de pièces).
suiviDeviseRouter.post("/:id/factures/import", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const parsed = z.object({ factures: z.array(factureSchema).min(1) }).safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const { factures } = parsed.data;

  await withTransaction(async (client) => {
    const { rows } = await client.query(
      "select coalesce(max(ordre), 0) as max_ordre from suivi_devise_factures where suivi_id = $1",
      [req.params.id],
    );
    let ordre = rows[0].max_ordre;
    for (const v of factures) {
      ordre += 1;
      await client.query(
        `insert into suivi_devise_factures
           (suivi_id, lot_id, ordre, n_facture, n_secondaire, date_facture, mode_paiement,
            designation_produit, fournisseur, qte_tonnes, pu, montant_total, avoir_montant, avoir_date)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
        [
          req.params.id, v.lotId ?? null, ordre, v.nFacture, v.nSecondaire, v.dateFacture || null,
          v.modePaiement, v.designationProduit, v.fournisseur, v.qteTonnes, v.pu, v.montantTotal,
          v.avoirMontant ?? null, v.avoirDate || null,
        ],
      );
    }
  });
  await query("update suivi_devise set maj_le = now() where id = $1", [req.params.id]);
  logAction(
    req.session.nom, "creation", "suivi_devise",
    `Import ${factures.length} facture(s) — ${s.client}`,
  );
  res.status(201).json(await loadFull(req.params.id));
});

// Ventes de la gestion de stock que cette fiche peut reprendre comme factures.
suiviDeviseRouter.get("/:id/stock-ventes", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const ventes = await ventesStockDe(s);
  res.json(
    ventes.map((r) => ({
      mouvementId: r.id,
      client: r.client,
      nFacture: r.n_facture,
      dateFacture: r.date_facture ? jourLocal(r.date_facture) : null,
      designationProduit: r.designation_produit,
      fournisseur: r.fournisseur,
      qteTonnes: r3(r.qte_tonnes),
      pu: Number(r.qte_tonnes) > 0 ? r3(r.montant_total / r.qte_tonnes) : 0,
      montantTotal: r3(r.montant_total),
      achatNumFacture: r.achat_num_facture || "",
      achatDate: r.achat_date ? jourLocal(r.achat_date) : null,
      achatDevise: r.achat_devise,
      achatMontant: r3(r.achat_montant),
    })),
  );
});

// Reprend des ventes du stock : une facture liée au mouvement par vente, rien n'est recopié à la main.
suiviDeviseRouter.post("/:id/factures/depuis-stock", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const parsed = z.object({ mouvementIds: z.array(z.string().uuid()).min(1, "Choisissez au moins une vente") }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const voulues = new Set(parsed.data.mouvementIds);
  const ventes = (await ventesStockDe(s)).filter((r) => voulues.has(r.id));
  if (ventes.length !== voulues.size)
    return res.status(400).json({ error: "Une vente n'est plus disponible pour cette fiche (déjà reprise ou autre client)." });

  await withTransaction(async (client) => {
    const { rows } = await client.query(
      "select coalesce(max(ordre), 0) as max_ordre from suivi_devise_factures where suivi_id = $1",
      [req.params.id],
    );
    let ordre = rows[0].max_ordre;
    for (const r of ventes) {
      ordre += 1;
      const pu = Number(r.qte_tonnes) > 0 ? r3(r.montant_total / r.qte_tonnes) : 0;
      await client.query(
        `insert into suivi_devise_factures
           (suivi_id, ordre, n_facture, date_facture, designation_produit, fournisseur, qte_tonnes, pu, montant_total, mouvement_stock_id)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [req.params.id, ordre, r.n_facture, r.date_facture, r.designation_produit, r.fournisseur, r3(r.qte_tonnes), pu, r3(r.montant_total), r.id],
      );
    }
  });
  await query("update suivi_devise set maj_le = now() where id = $1", [req.params.id]);
  logAction(req.session.nom, "creation", "suivi_devise", `Reprise de ${ventes.length} vente(s) du stock — ${s.client}`);
  res.status(201).json(await loadFull(req.params.id));
});

async function loadFactureOrFail(factureId, session, res) {
  const f = (
    await query(
      `select f.*, s.societe_id, s.client
         from suivi_devise_factures f join suivi_devise s on s.id = f.suivi_id
        where f.id = $1`,
      [factureId],
    )
  ).rows[0];
  if (!f) {
    res.status(404).json({ error: "Facture introuvable" });
    return null;
  }
  if (!canAccess(session, f.societe_id)) {
    res.status(403).json({ error: "Accès non autorisé" });
    return null;
  }
  return f;
}

suiviDeviseRouter.patch("/factures/:factureId", async (req, res) => {
  const existing = await loadFactureOrFail(req.params.factureId, req.session, res);
  if (!existing) return;
  const parsed = factureSchema.partial().safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  const merged = { ...suiviDeviseFactureDto(existing), ...v };
  // Une facture reprise du stock en garde les champs : ils se corrigent dans la gestion de stock.
  if (existing.mouvement_stock_id) {
    const base = suiviDeviseFactureDto(existing);
    Object.assign(merged, {
      nFacture: base.nFacture,
      dateFacture: base.dateFacture,
      designationProduit: base.designationProduit,
      fournisseur: base.fournisseur,
      qteTonnes: base.qteTonnes,
      pu: base.pu,
      montantTotal: base.montantTotal,
    });
  }
  await query(
    `update suivi_devise_factures set
       lot_id = $2, n_facture = $3, n_secondaire = $4, date_facture = $5, mode_paiement = $6,
       designation_produit = $7, fournisseur = $8, qte_tonnes = $9, pu = $10, montant_total = $11,
       avoir_montant = $12, avoir_date = $13
     where id = $1`,
    [
      req.params.factureId, merged.lotId ?? null, merged.nFacture, merged.nSecondaire,
      merged.dateFacture || null, merged.modePaiement, merged.designationProduit,
      merged.fournisseur, merged.qteTonnes, merged.pu, merged.montantTotal,
      merged.avoirMontant ?? null, merged.avoirDate || null,
    ],
  );
  await query("update suivi_devise set maj_le = now() where id = $1", [existing.suivi_id]);
  logAction(req.session.nom, "modification", "suivi_devise", `Facture — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});

suiviDeviseRouter.delete("/factures/:factureId", async (req, res) => {
  const existing = await loadFactureOrFail(req.params.factureId, req.session, res);
  if (!existing) return;
  await query("delete from suivi_devise_factures where id = $1", [req.params.factureId]);
  logAction(req.session.nom, "suppression", "suivi_devise", `Facture — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});

// ── Mouvements (charges transport / avoirs / règlements) ──
const mouvementSchema = z.object({
  lotId: z.string().uuid().nullish(),
  type: z.enum(["charge_transport", "avoir", "reglement"]).default("reglement"),
  libelle: z.string().default(""),
  date: z.string().nullish(),
  montant: z.coerce.number().default(0),
  /** Règlement relié à un encaissement du suivi bancaire. */
  mouvementBancaireId: z.string().uuid().nullish(),
  /** Répartition du règlement sur les factures de la fiche (remplace l'existante quand elle est fournie). */
  affectations: z.array(z.object({ factureId: z.string().uuid(), montant: z.coerce.number().positive("Montant affecté invalide") })).default([]),
});

const TOLERANCE = 0.0005;

/**
 * Contrôle un règlement relié à la banque et réparti sur des factures ; renvoie un message d'erreur, ou null.
 * `mouvementId` : le règlement modifié (ses propres montants ne comptent pas dans ce qui est déjà affecté à l'encaissement).
 */
async function controlerLiaisons(client, suivi, v, mouvementId) {
  const lie = Boolean(v.mouvementBancaireId);
  if (v.type !== "reglement" && (lie || (v.affectations ?? []).length > 0)) return "Seul un règlement se relie à un encaissement ou se répartit sur des factures";
  if (lie) {
    const b = (
      await client.query(
        `select m.credit, m.debit, c.devise, c.societe_id from mouvements_bancaires m join comptes_bancaires c on c.id = m.compte_id where m.id = $1`,
        [v.mouvementBancaireId],
      )
    ).rows[0];
    if (!b || b.societe_id !== suivi.societe_id) return "Encaissement introuvable pour cette société";
    if (!(Number(b.credit) > 0)) return "Seul un encaissement (crédit du compte) peut être relié à un règlement";
    if (b.devise !== suivi.devise) return `L'encaissement est en ${b.devise} : cette fiche est en ${suivi.devise}`;
    const deja = Number(
      (
        await client.query(
          "select coalesce(sum(montant), 0) as total from suivi_devise_mouvements where mouvement_bancaire_id = $1 and ($2::uuid is null or id <> $2::uuid)",
          [v.mouvementBancaireId, mouvementId ?? null],
        )
      ).rows[0].total,
    );
    if (deja + v.montant > Number(b.credit) + TOLERANCE) return `Le règlement dépasse ce qu'il reste à affecter sur l'encaissement (${Math.round((Number(b.credit) - deja) * 1000) / 1000})`;
  }
  const affectations = v.affectations ?? [];
  if (affectations.length > 0) {
    const ids = affectations.map((a) => a.factureId);
    if (new Set(ids).size !== ids.length) return "Une facture ne peut figurer qu'une fois dans la répartition";
    const { rows } = await client.query("select id from suivi_devise_factures where suivi_id = $1 and id = any($2::uuid[])", [suivi.id, ids]);
    if (rows.length !== ids.length) return "Une facture de la répartition n'appartient pas à cette fiche";
    const total = affectations.reduce((t, a) => t + a.montant, 0);
    if (total > v.montant + TOLERANCE) return "La répartition dépasse le montant du règlement";
  }
  return null;
}

async function ecrireAffectations(client, mouvementId, affectations) {
  await client.query("delete from suivi_devise_affectations where mouvement_id = $1", [mouvementId]);
  for (const a of affectations) {
    await client.query("insert into suivi_devise_affectations (mouvement_id, facture_id, montant) values ($1,$2,$3)", [mouvementId, a.factureId, a.montant]);
  }
}

suiviDeviseRouter.post("/:id/mouvements", async (req, res) => {
  const s = await loadSuiviOrFail(req.params.id, req.session, res);
  if (!s) return;
  const parsed = mouvementSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  const erreur = await withTransaction(async (client) => {
    const e = await controlerLiaisons(client, s, v, null);
    if (e) return e;
    const { rows } = await client.query(
      `insert into suivi_devise_mouvements (suivi_id, lot_id, ordre, type, libelle, date, montant, mouvement_bancaire_id)
       values ($1, $2, (select coalesce(max(ordre), 0) + 1 from suivi_devise_mouvements where suivi_id = $1),
               $3, $4, $5, $6, $7) returning id`,
      [req.params.id, v.lotId ?? null, v.type, v.libelle, v.date || null, v.montant, v.type === "reglement" ? (v.mouvementBancaireId ?? null) : null],
    );
    await ecrireAffectations(client, rows[0].id, v.type === "reglement" ? v.affectations : []);
    return null;
  });
  if (erreur) return res.status(400).json({ error: erreur });
  await query("update suivi_devise set maj_le = now() where id = $1", [req.params.id]);
  logAction(req.session.nom, "creation", "suivi_devise", `Mouvement (${v.type}) — ${s.client}`);
  res.status(201).json(await loadFull(req.params.id));
});

async function loadMouvementOrFail(mouvementId, session, res) {
  const m = (
    await query(
      `select mv.*, s.societe_id, s.client
         from suivi_devise_mouvements mv join suivi_devise s on s.id = mv.suivi_id
        where mv.id = $1`,
      [mouvementId],
    )
  ).rows[0];
  if (!m) {
    res.status(404).json({ error: "Mouvement introuvable" });
    return null;
  }
  if (!canAccess(session, m.societe_id)) {
    res.status(403).json({ error: "Accès non autorisé" });
    return null;
  }
  return m;
}

suiviDeviseRouter.patch("/mouvements/:mouvementId", async (req, res) => {
  const existing = await loadMouvementOrFail(req.params.mouvementId, req.session, res);
  if (!existing) return;
  const parsed = mouvementSchema.partial().safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  const merged = { ...suiviDeviseMouvementDto(existing), ...v };
  const suivi = (await query("select * from suivi_devise where id = $1", [existing.suivi_id])).rows[0];
  const erreur = await withTransaction(async (client) => {
    // Sans répartition fournie, on garde l'existante : elle doit toujours tenir dans le montant (et ne plus exister hors règlement).
    const gardees = v.affectations === undefined
      ? (await client.query("select facture_id, montant from suivi_devise_affectations where mouvement_id = $1", [req.params.mouvementId])).rows.map((a) => ({ factureId: a.facture_id, montant: Number(a.montant) }))
      : v.affectations;
    const reglement = merged.type === "reglement";
    const controle = { ...merged, affectations: gardees, mouvementBancaireId: reglement ? merged.mouvementBancaireId : null };
    const e = await controlerLiaisons(client, suivi, controle, req.params.mouvementId);
    if (e) return e;
    await client.query(
      `update suivi_devise_mouvements set lot_id = $2, type = $3, libelle = $4, date = $5, montant = $6, mouvement_bancaire_id = $7
       where id = $1`,
      [req.params.mouvementId, merged.lotId ?? null, merged.type, merged.libelle, merged.date || null, merged.montant, reglement ? (merged.mouvementBancaireId ?? null) : null],
    );
    await ecrireAffectations(client, req.params.mouvementId, reglement ? gardees : []);
    return null;
  });
  if (erreur) return res.status(400).json({ error: erreur });
  await query("update suivi_devise set maj_le = now() where id = $1", [existing.suivi_id]);
  logAction(req.session.nom, "modification", "suivi_devise", `Mouvement — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});

suiviDeviseRouter.delete("/mouvements/:mouvementId", async (req, res) => {
  const existing = await loadMouvementOrFail(req.params.mouvementId, req.session, res);
  if (!existing) return;
  await query("delete from suivi_devise_mouvements where id = $1", [req.params.mouvementId]);
  logAction(req.session.nom, "suppression", "suivi_devise", `Mouvement — ${existing.client}`);
  res.json(await loadFull(existing.suivi_id));
});
