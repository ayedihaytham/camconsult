import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db.js";
import { requireAuth, requireAdmin } from "../auth.js";
import { logAction } from "../journal.js";
import { safeRouter } from "../asyncRoutes.js";
import { soucheChequeDto } from "../mappers.js";
import { concernedBySociete, notify, notifyMany, notifKey } from "../notifications.js";
import { diffuserCollecte, recalculerStatut, MOIS_FR } from "./collectes.js";

/**
 * État de souche de chèques : l'admin pour toutes les sociétés ; le responsable ou le délégué d'une société (compte société,
 * « Ma souche ») pour la sienne seulement. Les collaborateurs du cabinet n'y ont pas accès.
 */
export const soucheChequesRouter = safeRouter(Router());

const estCompteSociete = (s) => s?.role === "employe" && s?.poste === "societe_employe";

soucheChequesRouter.use(requireAuth, (req, res, next) => {
  if (req.session?.role === "admin" || estCompteSociete(req.session)) return next();
  return res.status(403).json({ error: "Accès réservé à l'administrateur" });
});

/** L'admin voit toutes les sociétés ; un compte société, la sienne seulement. */
const peutSociete = (session, societeId) =>
  session.role === "admin" || (session.societeIds || []).includes(societeId);
const refus = (res) => res.status(403).json({ error: "Accès refusé à cette société" });

const DEVISES = ["TND", "EUR", "USD"];

const ligneSchema = z.object({
  banque: z.string().trim().default(""),
  numCheque: z.string().trim().default(""),
  dateEmission: z.string().nullish(),
  beneficiaire: z.string().trim().default(""),
  motif: z.string().trim().default(""),
  montant: z.coerce.number().default(0),
  devise: z.enum(DEVISES).default("TND"),
  debite: z.boolean().default(false),
  dateDebit: z.string().nullish(),
});
const createSchema = ligneSchema.extend({ societeId: z.string().uuid() });

/** Un chèque non débité n'a pas de date de débit. */
const normaliser = (v) => ({
  ...v,
  dateEmission: v.dateEmission || null,
  dateDebit: v.debite ? v.dateDebit || null : null,
});

/** Les chèques avec l'état de leur envoi : lu sur le tableau « souche de chèques » de la collecte où ils sont partis. */
const AVEC_ENVOI = `select s.*, c.id as envoi_collecte, cs.statut as envoi_statut, cs.motif_renvoi as envoi_motif
  from souche_cheques s
  left join collectes c on c.id = s.envoi_collecte_id
  left join collecte_sections cs on cs.collecte_id = c.id and cs.onglet = 'souche_cheques'`;

async function lignesFor(societeId) {
  const { rows } = await query(`${AVEC_ENVOI} where s.societe_id = $1 order by s.ordre, s.cree_le`, [societeId]);
  return rows.map(soucheChequeDto);
}

const chequeAvecEnvoi = async (id) => (await query(`${AVEC_ENVOI} where s.id = $1`, [id])).rows[0];

/** Un chèque parti au cabinet est figé pour la société tant que le cabinet ne le lui renvoie pas. */
const fige = (session, ligne) => session.role !== "admin" && ["envoye", "valide"].includes(soucheChequeDto(ligne).envoi);
const MESSAGE_FIGE = "Ce chèque est parti au cabinet : il ne peut plus être modifié ni supprimé.";

/** Même n° de chèque déjà saisi pour cette banque et cette société ? */
async function doublon(client, societeId, banque, numCheque, excludeId = null) {
  if (!numCheque) return false;
  const { rows } = await client.query(
    `select 1 from souche_cheques
      where societe_id = $1 and lower(banque) = lower($2) and n_cheque = $3
        and ($4::uuid is null or id <> $4::uuid) limit 1`,
    [societeId, banque, numCheque, excludeId],
  );
  return rows.length > 0;
}

const messageDoublon = (numCheque) =>
  `Le chèque n° ${numCheque} existe déjà pour cette banque.`;

/** Au-delà de ce délai, un chèque émis et toujours pas débité est « en attente » (même seuil que src/lib/soucheCheques/model.ts). */
const SEUIL_ATTENTE_JOURS = 30;

/**
 * Entrée du module : pour chaque société, par devise, le nombre de chèques, ceux qui restent à débiter, leur montant et ceux en attente.
 * Une seule requête groupée, jamais une par société (route réservée à l'admin, comme tout ce routeur).
 */
soucheChequesRouter.get("/synthese", requireAdmin, async (_req, res) => {
  const { rows } = await query(
    `select societe_id, devise, count(*)::int as nb,
            count(*) filter (where not debite and (montant <> 0 or beneficiaire <> ''))::int as a_debiter,
            coalesce(sum(montant) filter (where not debite), 0) as reste,
            count(*) filter (where not debite and date_emission < current_date - $1::int)::int as attente
       from souche_cheques group by societe_id, devise`,
    [SEUIL_ATTENTE_JOURS],
  );
  res.json(
    rows.map((r) => ({ societeId: r.societe_id, devise: r.devise || "TND", nb: r.nb, aDebiter: r.a_debiter, reste: Number(r.reste) || 0, attente: r.attente })),
  );
});

soucheChequesRouter.get("/", async (req, res) => {
  const societeId = req.query.societeId;
  if (!societeId) return res.status(400).json({ error: "societeId requis" });
  if (!peutSociete(req.session, societeId)) return refus(res);
  res.json(await lignesFor(societeId));
});

soucheChequesRouter.post("/", async (req, res) => {
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = normaliser(parsed.data);
  if (!peutSociete(req.session, v.societeId)) return refus(res);
  const soc = (
    await query("select raison_sociale from societes where id = $1", [v.societeId])
  ).rows[0];
  if (!soc) return res.status(400).json({ error: "Société introuvable" });
  if (await doublon({ query }, v.societeId, v.banque, v.numCheque))
    return res.status(409).json({ error: messageDoublon(v.numCheque) });

  const { rows: ordreRows } = await query(
    "select coalesce(max(ordre), 0) + 1 as n from souche_cheques where societe_id = $1",
    [v.societeId],
  );
  await query(
    `insert into souche_cheques
       (societe_id, ordre, banque, n_cheque, date_emission, beneficiaire, motif,
        montant, devise, debite, date_debit)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      v.societeId, ordreRows[0].n, v.banque, v.numCheque, v.dateEmission, v.beneficiaire,
      v.motif, v.montant, v.devise, v.debite, v.dateDebit,
    ],
  );
  logAction(
    req.session.nom, "creation", "souche_cheque",
    `Chèque ${v.numCheque || "—"} ${v.beneficiaire} — ${soc.raison_sociale}`,
  );
  res.status(201).json(await lignesFor(v.societeId));
});

// Import en masse depuis un fichier Excel (voir src/pages/soucheCheques/carnets/ImportCheques.tsx) :
// s'ajoute aux chèques existants ; un n° déjà présent pour la même banque
// (en base ou plus haut dans le fichier) est ignoré, jamais dupliqué.
soucheChequesRouter.post("/import", async (req, res) => {
  const parsed = z
    .object({ societeId: z.string().uuid(), lignes: z.array(ligneSchema).min(1) })
    .safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const { societeId, lignes } = parsed.data;
  if (!peutSociete(req.session, societeId)) return refus(res);
  const soc = (
    await query("select raison_sociale from societes where id = $1", [societeId])
  ).rows[0];
  if (!soc) return res.status(400).json({ error: "Société introuvable" });

  let importes = 0;
  let ignores = 0;
  await withTransaction(async (client) => {
    const { rows } = await client.query(
      "select coalesce(max(ordre), 0) as n from souche_cheques where societe_id = $1",
      [societeId],
    );
    let ordre = rows[0].n;
    for (const brut of lignes) {
      const v = normaliser(brut);
      if (await doublon(client, societeId, v.banque, v.numCheque)) {
        ignores += 1;
        continue;
      }
      ordre += 1;
      await client.query(
        `insert into souche_cheques
           (societe_id, ordre, banque, n_cheque, date_emission, beneficiaire, motif,
            montant, devise, debite, date_debit)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
        [
          societeId, ordre, v.banque, v.numCheque, v.dateEmission, v.beneficiaire,
          v.motif, v.montant, v.devise, v.debite, v.dateDebit,
        ],
      );
      importes += 1;
    }
  });
  logAction(
    req.session.nom, "creation", "souche_cheque",
    `Import ${importes} chèque(s) — ${soc.raison_sociale}`,
  );
  res.status(201).json({ lignes: await lignesFor(societeId), importes, ignores });
});

soucheChequesRouter.patch("/:id", async (req, res) => {
  const existing = await chequeAvecEnvoi(req.params.id);
  if (!existing) return res.status(404).json({ error: "Chèque introuvable" });
  if (!peutSociete(req.session, existing.societe_id)) return refus(res);
  const parsed = ligneSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = normaliser(parsed.data);
  if (fige(req.session, existing)) {
    // Seul le pointage « débité » reste possible : tout le reste doit revenir tel qu'il est parti.
    const avant = soucheChequeDto(existing);
    const change = ["banque", "numCheque", "dateEmission", "beneficiaire", "motif", "montant", "devise"].some((k) => (v[k] ?? null) !== (avant[k] ?? null));
    if (change) return res.status(409).json({ error: MESSAGE_FIGE });
  }
  if (await doublon({ query }, existing.societe_id, v.banque, v.numCheque, existing.id))
    return res.status(409).json({ error: messageDoublon(v.numCheque) });

  await query(
    `update souche_cheques set banque=$1, n_cheque=$2, date_emission=$3, beneficiaire=$4,
       motif=$5, montant=$6, devise=$7, debite=$8, date_debit=$9, maj_le=now()
     where id=$10`,
    [
      v.banque, v.numCheque, v.dateEmission, v.beneficiaire, v.motif, v.montant,
      v.devise, v.debite, v.dateDebit, req.params.id,
    ],
  );
  logAction(
    req.session.nom, "modification", "souche_cheque",
    `Chèque ${v.numCheque || "—"}${v.debite && !existing.debite ? " débité" : ""}`,
  );
  res.json(await lignesFor(existing.societe_id));
});

soucheChequesRouter.delete("/:id", async (req, res) => {
  const existing = await chequeAvecEnvoi(req.params.id);
  if (!existing) return res.status(404).json({ error: "Chèque introuvable" });
  if (!peutSociete(req.session, existing.societe_id)) return refus(res);
  if (fige(req.session, existing)) return res.status(409).json({ error: MESSAGE_FIGE });
  // Renvoyé par le cabinet puis supprimé par la société : sa ligne quitte aussi le tableau de la collecte.
  if (soucheChequeDto(existing).envoi === "a_corriger" && existing.envoi_ligne_id)
    await query("delete from collecte_lignes where id = $1 and collecte_id = $2", [existing.envoi_ligne_id, existing.envoi_collecte]);
  const { rows } = await query(
    "delete from souche_cheques where id = $1 returning societe_id, n_cheque",
    [req.params.id],
  );
  if (!rows[0]) return res.status(404).json({ error: "Chèque introuvable" });
  logAction(req.session.nom, "suppression", "souche_cheque", `Chèque ${rows[0].n_cheque || "—"}`);
  res.json(await lignesFor(rows[0].societe_id));
});

/** La ligne du tableau « souche de chèques » de la collecte, écrite à partir d'un chèque. */
const ligneCollecte = (c) => ({
  date: c.dateEmission ?? "",
  num_cheque: c.numCheque,
  beneficiaire: c.beneficiaire,
  motif: c.motif,
  montant: c.montant,
  banque: c.banque,
  observations: c.debite ? "Débité" : "",
  devise: c.devise,
});

/** La collecte du mois en cours qui porte la souche de la société ; ouverte au besoin. */
async function collecteDuMois(client, societeId) {
  const maintenant = new Date();
  const periode = `${MOIS_FR[maintenant.getMonth()]} ${maintenant.getFullYear()}`;
  const existante = (
    await client.query(
      `select id, periode, statut from collectes where societe_id = $1 and lower(periode) = lower($2) and onglets @> '["souche_cheques"]'::jsonb
        order by (statut = 'archive'), cree_le desc limit 1 for update`,
      [societeId, periode],
    )
  ).rows[0];
  if (existante) return existante;
  return (
    await client.query(
      `insert into collectes (societe_id, periode, onglets, devise, relance_cadence_jours, envoi_par_lignes)
       values ($1,$2,'["souche_cheques"]'::jsonb,'TND',3,false) returning id, periode, statut`,
      [societeId, periode],
    )
  ).rows[0];
}

/**
 * « Envoyer au cabinet » (compte société) : les chèques remplis et pas encore partis de la banque choisie, plus ceux que le cabinet a renvoyés,
 * vont dans le tableau « souche de chèques » de la collecte (celle du mois d'envoi ; un chèque renvoyé retourne dans la sienne), qui passe « transmis ».
 */
soucheChequesRouter.post("/envoyer", async (req, res) => {
  const parsed = z.object({ societeId: z.string().uuid(), banque: z.string().trim() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.issues[0].message });
  const { societeId, banque } = parsed.data;
  if (!estCompteSociete(req.session) || !peutSociete(req.session, societeId)) return refus(res);
  const soc = (await query("select raison_sociale from societes where id = $1", [societeId])).rows[0];
  if (!soc) return res.status(400).json({ error: "Société introuvable" });

  const resultat = await withTransaction(async (client) => {
    // Une société n'envoie qu'une fois à la fois : deux clics ne recopient pas les mêmes chèques.
    await client.query("select id from societes where id = $1 for update", [societeId]);
    const { rows } = await client.query(`${AVEC_ENVOI} where s.societe_id = $1 order by s.ordre, s.cree_le`, [societeId]);
    const aEnvoyer = rows
      .map((ligne) => ({ ligne, c: soucheChequeDto(ligne) }))
      .filter(({ c }) => c.montant !== 0 || c.beneficiaire !== "")
      .filter(({ c }) => c.envoi === "a_corriger" || (!c.envoi && c.banque.toLowerCase() === banque.toLowerCase()));
    if (aEnvoyer.length === 0) return { erreur: "Aucun chèque à envoyer." };

    const duMois = aEnvoyer.some(({ c }) => !c.envoi) ? await collecteDuMois(client, societeId) : null;
    if (duMois?.statut === "archive")
      return { erreur: `La collecte de ${duMois.periode.toLowerCase()} est archivée : demandez au cabinet de la désarchiver.` };
    const cibles = new Set();
    for (const { ligne, c } of aEnvoyer) {
      const collecteId = c.envoi ? ligne.envoi_collecte : duMois.id;
      const data = JSON.stringify(ligneCollecte(c));
      let ligneId = c.envoi ? ligne.envoi_ligne_id : null;
      if (ligneId) {
        const maj = await client.query("update collecte_lignes set data = $1::jsonb, envoyee_le = now() where id = $2 and collecte_id = $3", [data, ligneId, collecteId]);
        if (!maj.rowCount) ligneId = null;
      }
      if (!ligneId)
        ligneId = (
          await client.query(
            `insert into collecte_lignes (collecte_id, onglet, ordre, data, envoyee_le)
             values ($1, 'souche_cheques', (select coalesce(max(ordre), -1) + 1 from collecte_lignes where collecte_id = $1 and onglet = 'souche_cheques'), $2::jsonb, now())
             returning id`,
            [collecteId, data],
          )
        ).rows[0].id;
      await client.query("update souche_cheques set envoyee_le = now(), envoi_collecte_id = $1, envoi_ligne_id = $2 where id = $3", [collecteId, ligneId, c.id]);
      cibles.add(collecteId);
    }
    for (const collecteId of cibles) {
      await client.query(
        `insert into collecte_sections (collecte_id, onglet, statut, transmis_le) values ($1, 'souche_cheques', 'transmis', now())
         on conflict (collecte_id, onglet) do update set statut = 'transmis', transmis_le = now(), motif_renvoi = '',
           recap_statut = case when collecte_sections.recap_statut = 'envoye' then 'repondu' else collecte_sections.recap_statut end`,
        [collecteId],
      );
      await client.query("update collectes set maj_le = now() where id = $1", [collecteId]);
      await recalculerStatut(client, collecteId);
    }
    return { envoyes: aEnvoyer.length, collectes: [...cibles] };
  });
  if (resultat.erreur) return res.status(409).json({ error: resultat.erreur });

  const n = resultat.envoyes;
  const detail = `${n} chèque${n > 1 ? "s" : ""} · par ${req.session.nom}`;
  logAction(req.session.nom, "modification", "souche_cheque", `${n} chèque(s) envoyé(s) au cabinet — ${soc.raison_sociale}`);
  const collabs = (await concernedBySociete(societeId, { includeAdmin: false })).filter((k) => k !== notifKey(req.session));
  for (const collecteId of resultat.collectes) {
    const titre = `Souche de chèques reçue : ${soc.raison_sociale}`;
    const lien = `/collectes/${collecteId}?tab=souche_cheques`;
    notify("admin", "collecte", titre, detail, lien);
    notifyMany(collabs, "collecte", titre, detail, lien);
    diffuserCollecte(collecteId, req.session).catch(() => {});
  }
  res.json({ envoyes: n, lignes: await lignesFor(societeId) });
});
