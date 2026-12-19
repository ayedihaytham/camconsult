import { query } from "../db.js";
import { logAction } from "../journal.js";
import { arrondi3 as r3 } from "../../shared/arrondi.js";
import { anneeDe, chargerAlias, clientDeVente, convientA, loadFulls, memeClient, parDate, ventesStockLibres } from "./fiches.js";

const ANNEE = /^\d{4}$/;

/**
 * Ventes du stock rangées seules dans les fiches du suivi client devise (décision du 19/12/2026).
 *
 * - Une vente avec n° de facture rejoint la fiche du client, de même devise et de même année, quand il n'y en a qu'une.
 * - Première vente d'une nouvelle année pour un client suivi l'année d'avant : la fiche de l'année se crée, avec le solde de
 *   l'année d'avant en report d'ouverture.
 * - Rien n'est fait quand le choix n'est pas sûr (plusieurs fiches possibles, client inconnu) : la vente reste « à reprendre »
 *   ou « sans fiche », à traiter à l'écran. Une vente retirée à la main d'une fiche n'y est pas remise (devise_auto_ecartee).
 *
 * Renvoie le nombre de ventes reprises.
 */
export async function rattacherVentesStock(societeId) {
  const libres = (await ventesStockLibres(societeId)).filter((r) => r.date_facture && !r.devise_auto_ecartee).sort(parDate);
  if (libres.length === 0) return 0;
  const alias = await chargerAlias(societeId);
  const { rows: fiches } = await query("select * from suivi_devise where societe_id = $1", [societeId]);
  let reprises = 0;
  let creees = 0;
  for (const r of libres) {
    let cibles = fiches.filter((f) => convientA(f, r, alias));
    if (cibles.length === 0) {
      const fiche = await ficheDeLAnnee(societeId, r, fiches, alias);
      if (fiche) {
        creees += fiche.nouvelle ? 1 : 0;
        cibles = [fiche.row];
      }
    }
    if (cibles.length !== 1) continue;
    const { rowCount } = await query(
      `insert into suivi_devise_factures
         (suivi_id, ordre, n_facture, date_facture, designation_produit, fournisseur, qte_tonnes, pu, montant_total, mouvement_stock_id)
       values ($1, (select coalesce(max(ordre), 0) + 1 from suivi_devise_factures where suivi_id = $1), $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (mouvement_stock_id) where mouvement_stock_id is not null do nothing`,
      [
        cibles[0].id,
        r.n_facture,
        r.date_facture,
        r.designation_produit,
        r.fournisseur,
        r3(r.qte_tonnes),
        Number(r.qte_tonnes) > 0 ? r3(r.montant_total / r.qte_tonnes) : 0,
        r3(r.montant_total),
        r.id,
      ],
    );
    if (rowCount > 0) {
      reprises += 1;
      await query("update suivi_devise set maj_le = now() where id = $1", [cibles[0].id]);
    }
  }
  if (reprises > 0 || creees > 0) {
    const fichesTxt = creees > 0 ? `, ${creees} fiche(s) de l'année créée(s)` : "";
    logAction("Automatique", "creation", "suivi_devise", `${reprises} vente(s) du stock reprise(s)${fichesTxt}`);
  }
  return reprises;
}

/**
 * Fiche de l'année d'une vente, quand le même client (même devise) a une seule fiche l'année d'avant : elle est créée avec le
 * solde de cette fiche en report d'ouverture (solde_ouverture se retranche du solde : un client qui doit 100 donne -100).
 */
async function ficheDeLAnnee(societeId, r, fiches, alias) {
  const annee = anneeDe(r);
  if (!annee) return null;
  const client = clientDeVente(r, alias);
  const precedentes = fiches.filter(
    (f) => f.devise === r.devise && ANNEE.test(f.exercice) && Number(f.exercice) === annee - 1 && memeClient(client, f.client),
  );
  if (precedentes.length !== 1) return null;
  const prev = precedentes[0];
  const [full] = await loadFulls([prev]);
  const { rows } = await query(
    `insert into suivi_devise (societe_id, client, exercice, devise, note, solde_ouverture)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (societe_id, client, exercice, devise) do nothing returning *`,
    [societeId, prev.client, String(annee), prev.devise, `Créée automatiquement : report du solde ${prev.exercice}.`, r3(-full.solde)],
  );
  if (rows[0]) {
    fiches.push(rows[0]);
    return { row: rows[0], nouvelle: true };
  }
  // Créée entre-temps (autre requête) : on la relit.
  const { rows: existante } = await query(
    "select * from suivi_devise where societe_id = $1 and client = $2 and exercice = $3 and devise = $4",
    [societeId, prev.client, String(annee), prev.devise],
  );
  if (!existante[0]) return null;
  fiches.push(existante[0]);
  return { row: existante[0], nouvelle: false };
}
