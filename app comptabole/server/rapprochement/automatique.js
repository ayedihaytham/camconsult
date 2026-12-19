import { query, withTransaction } from "../db.js";
import { logAction } from "../journal.js";
import { arrondi3 as r3 } from "../../shared/arrondi.js";
import { chargerFusions, cleFournisseur, resoudre } from "../fournisseurCle.js";
import { loadFulls } from "../suiviDevise/fiches.js";

/**
 * Rapprochement automatique du relevé bancaire (décision du 19/12/2026).
 *
 * Une ligne du relevé n'est reliée seule que si le rapprochement est sûr :
 * - le nom du fournisseur ou du client est cité dans le libellé (un seul nom possible) ;
 * - une seule facture ouverte, de même devise et datée au plus tard du jour de l'opération, a un reste égal au montant ;
 * - la ligne n'a pas encore de règlement et le rapprochement automatique n'y a pas été défait.
 * Le règlement créé porte `automatique` : l'écran l'affiche « Relié automatiquement » et il se défait d'un clic. Tout autre cas
 * reste une proposition à valider à l'écran.
 */
const TOLERANCE = 0.01;

/** Date PostgreSQL (minuit local) -> AAAA-MM-JJ, sans décalage de fuseau. */
function jour(d) {
  if (!d) return null;
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}

const normaliser = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase();

/** Le nom cité dans un libellé : le nom complet d'abord, sinon le premier mot significatif (4 lettres ou plus) s'il est seul à
 * correspondre. Même règle que l'écran (src/lib/banque.ts, fournisseurCite). */
export function nomCite(libelle, noms) {
  const l = normaliser(libelle);
  const complets = noms.filter((n) => {
    const x = normaliser(n.nom).trim();
    return x.length > 0 && l.includes(x);
  });
  if (complets.length > 0) return new Set(complets.map((n) => n.cle)).size === 1 ? complets[0] : null;
  const premier = noms.filter((n) => {
    const mot = normaliser(n.nom)
      .split(/[^A-Z0-9]+/)
      .find((m) => m.length >= 4);
    return mot ? l.includes(mot) : false;
  });
  return new Set(premier.map((n) => n.cle)).size === 1 ? premier[0] : null;
}

/** Règlements fournisseurs créés à partir des paiements du relevé. */
export async function rapprocherFournisseurs(societeId) {
  const { rows: paiements } = await query(
    `select m.id, m.date_op, m.libelle, m.details, m.num_piece, m.debit, c.devise, c.banque
       from mouvements_bancaires m join comptes_bancaires c on c.id = m.compte_id
      where m.societe_id = $1 and m.type = 'paiement_fournisseur' and m.debit > 0 and not m.rapprochement_auto_refuse
        and not exists (select 1 from fournisseur_reglements r where r.mouvement_bancaire_id = m.id)
      order by m.date_op, m.ordre`,
    [societeId],
  );
  if (paiements.length === 0) return 0;
  const fusions = await chargerFusions({ query }, societeId);
  const { rows: factures } = await query(
    `select m.id, m.fournisseur, m.achat_date, m.achat_devise,
            coalesce((select sum(l.montant_devise) from stock_lignes l where l.mouvement_id = m.id and l.categorie = 'achat'), 0) as montant,
            coalesce((select sum(a.montant) from fournisseur_affectations a where a.mouvement_id = m.id), 0) as deja
       from stock_mouvements m where m.societe_id = $1 and m.fournisseur <> ''`,
    [societeId],
  );
  const cleDe = (nom) => resoudre(fusions, cleFournisseur(nom));
  const fournisseurs = [...new Map(factures.map((f) => [f.fournisseur, { cle: cleDe(f.fournisseur), nom: f.fournisseur }])).values()];
  const reste = new Map(factures.map((f) => [f.id, r3(Number(f.montant) - Number(f.deja))]));
  // Cours du règlement en devise : celui du dernier change du relevé à cette date (comme le formulaire), sinon à saisir.
  const { rows: changes } = await query(
    "select date_op, cours from mouvements_bancaires where societe_id = $1 and type = 'change' and cours is not null order by date_op desc",
    [societeId],
  );
  let n = 0;
  for (const p of paiements) {
    const f = nomCite(`${p.libelle} ${p.details}`, fournisseurs);
    if (!f) continue;
    const dateOp = jour(p.date_op);
    const montant = Number(p.debit);
    const candidates = factures.filter(
      (x) =>
        cleDe(x.fournisseur) === f.cle &&
        x.achat_devise === p.devise &&
        (!x.achat_date || jour(x.achat_date) <= dateOp) &&
        reste.get(x.id) > TOLERANCE &&
        Math.abs(reste.get(x.id) - montant) <= TOLERANCE,
    );
    if (candidates.length !== 1) continue;
    const facture = candidates[0];
    const cours = p.devise === "TND" ? 0 : Number(changes.find((c) => jour(c.date_op) <= dateOp)?.cours ?? 0);
    const fait = await withTransaction(async (client) => {
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`reglement:${societeId}:${f.cle}`]);
      const { rows: lie } = await client.query("select 1 from fournisseur_reglements where mouvement_bancaire_id = $1", [p.id]);
      if (lie[0]) return false;
      const { rows: deja } = await client.query("select coalesce(sum(montant), 0) as d from fournisseur_affectations where mouvement_id = $1", [facture.id]);
      if (Number(facture.montant) - Number(deja[0].d) + 0.0015 < montant) return false;
      const { rows } = await client.query(
        `insert into fournisseur_reglements
           (societe_id, fournisseur_cle, date_reglement, mode, reference, banque, devise, cours, note, mouvement_bancaire_id, automatique)
         values ($1, $2, $3, 'virement', $4, $5, $6, $7, $8, $9, true) returning id`,
        [societeId, f.cle, dateOp, p.details || p.num_piece || "", p.banque, p.devise, cours, "Rapproché automatiquement depuis la banque", p.id],
      );
      await client.query("insert into fournisseur_affectations (reglement_id, mouvement_id, montant) values ($1, $2, $3)", [rows[0].id, facture.id, r3(montant)]);
      return true;
    });
    if (fait) {
      n += 1;
      reste.set(facture.id, r3(reste.get(facture.id) - montant));
    }
  }
  if (n > 0) logAction("Automatique", "creation", "suivi fournisseur", `${n} paiement(s) de la banque rapproché(s)`);
  return n;
}

/** Règlements des fiches du suivi client devise créés à partir des encaissements du relevé. */
export async function rapprocherClients(societeId) {
  const { rows: encaissements } = await query(
    `select m.id, m.date_op, m.libelle, m.details, m.credit, c.devise
       from mouvements_bancaires m join comptes_bancaires c on c.id = m.compte_id
      where m.societe_id = $1 and m.type = 'encaissement_client' and m.credit > 0 and not m.rapprochement_auto_refuse
        and not exists (select 1 from suivi_devise_mouvements mv where mv.mouvement_bancaire_id = m.id)
      order by m.date_op, m.ordre`,
    [societeId],
  );
  if (encaissements.length === 0) return 0;
  const { rows: fiches } = await query("select * from suivi_devise where societe_id = $1", [societeId]);
  if (fiches.length === 0) return 0;
  const fulls = await loadFulls(fiches);
  // Une facture ouverte : sa fiche, son reste (mis à jour au fil des règlements créés ici).
  const ouvertes = fulls.flatMap((full, i) =>
    full.factures.map((f) => ({ fiche: fiches[i], id: f.id, date: f.dateFacture, reste: Number(f.reste) })),
  );
  const clients = fiches.map((f) => ({ cle: `${f.client}|${f.devise}`, nom: f.client }));
  let n = 0;
  for (const e of encaissements) {
    const dateOp = jour(e.date_op);
    const montant = Number(e.credit);
    const cite = nomCite(`${e.libelle} ${e.details}`, clients.filter((c) => c.cle.endsWith(`|${e.devise}`)));
    if (!cite) continue;
    const candidates = ouvertes.filter(
      (x) =>
        `${x.fiche.client}|${x.fiche.devise}` === cite.cle &&
        (!x.date || x.date <= dateOp) &&
        x.reste > TOLERANCE &&
        Math.abs(x.reste - montant) <= TOLERANCE,
    );
    if (candidates.length !== 1) continue;
    const facture = candidates[0];
    const fait = await withTransaction(async (client) => {
      await client.query("select pg_advisory_xact_lock(hashtext($1))", [`encaissement:${e.id}`]);
      const { rows: lie } = await client.query("select 1 from suivi_devise_mouvements where mouvement_bancaire_id = $1", [e.id]);
      if (lie[0]) return false;
      const { rows } = await client.query(
        `insert into suivi_devise_mouvements (suivi_id, ordre, type, libelle, date, montant, mouvement_bancaire_id, automatique)
         values ($1, (select coalesce(max(ordre), 0) + 1 from suivi_devise_mouvements where suivi_id = $1), 'reglement', $2, $3, $4, $5, true)
         returning id`,
        [facture.fiche.id, `${e.libelle} ${e.details}`.trim(), dateOp, r3(montant), e.id],
      );
      await client.query("insert into suivi_devise_affectations (mouvement_id, facture_id, montant) values ($1, $2, $3)", [rows[0].id, facture.id, r3(montant)]);
      await client.query("update suivi_devise set maj_le = now() where id = $1", [facture.fiche.id]);
      return true;
    });
    if (fait) {
      n += 1;
      facture.reste = r3(facture.reste - montant);
    }
  }
  if (n > 0) logAction("Automatique", "creation", "suivi_devise", `${n} encaissement(s) de la banque rapproché(s)`);
  return n;
}

/** Les deux rapprochements d'une société. */
export async function rapprocherBanque(societeId) {
  return (await rapprocherFournisseurs(societeId)) + (await rapprocherClients(societeId));
}
