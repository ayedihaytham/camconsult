import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db.js";
import { requireAuth, requireAdmin, requireEquipeManager } from "../auth.js";
import { logAction } from "../journal.js";
import { safeRouter } from "../asyncRoutes.js";

/**
 * Paie des sociétés clientes (docs/paie/README.md).
 * - Cabinet (admin, responsable des collaborateurs : toutes les sociétés ; collaborateur : ses sociétés) : saisie, calcul, clôture,
 *   déclarations.
 * - Compte de société : le responsable ne fait qu'ajouter les salariés de SA société (décision du 18/12/2026) ; le cabinet saisit
 *   tout le reste (fiches, variables, primes, groupes), contrôle, clôture et déclare. Seul l'administrateur rouvre un mois clôturé.
 *   Le délégué ne fait que lire. Bulletins et documents : seulement les mois clôturés et mis à disposition.
 * - Paramètres légaux (corrections du barème) : écriture réservée à l'administrateur, lecture pour toute session (Simulation de paie).
 * Les bulletins sont calculés par l'application (src/lib/paie) et figés ici à la clôture : un mois clôturé n'est jamais recalculé.
 */
export const paieRouter = safeRouter(Router());
paieRouter.use(requireAuth);

const estSociete = (s) => s.poste === "societe_employe";
const estCabinet = (s, societeId) =>
  s.role === "admin" || s.poste === "responsable_collaborateurs" || (!estSociete(s) && (s.societeIds || []).includes(societeId));
const estSaSociete = (s, societeId) => estSociete(s) && (s.societeIds || []).includes(societeId);
/** Le responsable de la société (pas son délégué) ajoute les salariés de sa société ; c'est son seul droit d'écriture. */
const saisitPourSaSociete = (s, societeId) => estSaSociete(s, societeId) && !s.delegue;

const MOIS = /^\d{4}-(0[1-9]|1[0-2])$/;
const millimes = z.coerce.number().int().min(0).max(1e13);
const nombre = z.coerce.number().finite().min(0);
const texte = (max = 200) => z.string().trim().max(max).default("");
const dateOuNull = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullish().or(z.literal("").transform(() => null));

const num = (v) => (v === null || v === undefined ? 0 : Number(v));
// Colonne « date » : le pilote la rend à minuit, heure locale. La relire en heure locale, sinon elle recule d'un jour à l'est de Greenwich.
const deux = (n) => String(n).padStart(2, "0");
const jour = (d) => (d instanceof Date ? `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}` : d ? String(d).slice(0, 10) : null);

const parametresDto = (r) => ({
  cnssMatricule: r?.cnss_matricule ?? "",
  cnssCle: r?.cnss_cle ?? "",
  codeExploitation: r?.code_exploitation ?? "0000",
  tauxAtBp: r?.taux_at_bp ?? 50,
  tauxTfpBp: r?.taux_tfp_bp ?? 200,
  tauxFoprolosBp: r?.taux_foprolos_bp ?? 100,
  echeanceMensuelle: r?.echeance_mensuelle ?? 28,
});

const salarieDto = (r) => ({
  id: r.id,
  societeId: r.societe_id,
  nom: r.nom,
  prenom: r.prenom,
  fonction: r.fonction,
  cin: r.cin,
  cnssMatricule: r.cnss_matricule,
  cnssCle: r.cnss_cle,
  dateEntree: jour(r.date_entree),
  dateSortie: jour(r.date_sortie),
  chefFamille: r.chef_famille,
  etatCivil: r.etat_civil ?? "",
  enfants: r.enfants,
  base: num(r.base),
  transport: num(r.transport),
  primeFixe: num(r.prime_fixe),
  netConvenu: r.net_convenu == null ? null : num(r.net_convenu),
  regime: r.regime,
  banque: r.banque,
  rib: r.rib,
  groupeId: r.groupe_id ?? null,
});

const primeDto = (r) => ({ id: r.id, code: r.code, libelle: r.libelle, type: r.type, calcul: r.calcul, cnss: r.cnss, irpp: r.irpp, ordre: r.ordre, actif: r.actif });

/** Primes de la société : catalogue actif, primes choisies, groupes avec leurs montants, indemnités de chaque salarié. */
async function primesSociete(societeId) {
  const [cat, choix, grp, mont, sal] = await Promise.all([
    query("select * from paie_primes where actif order by ordre, libelle"),
    query("select prime_id from paie_societe_primes where societe_id = $1", [societeId]),
    query("select * from paie_groupes where societe_id = $1 order by ordre, nom", [societeId]),
    query("select gm.* from paie_groupe_montants gm join paie_groupes g on g.id = gm.groupe_id where g.societe_id = $1", [societeId]),
    query("select sp.* from paie_salarie_primes sp join paie_salaries s on s.id = sp.salarie_id where s.societe_id = $1", [societeId]),
  ]);
  const groupes = grp.rows.map((g) => ({
    id: g.id,
    nom: g.nom,
    ordre: g.ordre,
    montants: Object.fromEntries(mont.rows.filter((m) => m.groupe_id === g.id).map((m) => [m.prime_id, num(m.montant)])),
  }));
  const parSalarie = new Map();
  for (const r of sal.rows) {
    if (!parSalarie.has(r.salarie_id)) parSalarie.set(r.salarie_id, []);
    parSalarie.get(r.salarie_id).push({ primeId: r.prime_id, montant: num(r.montant) });
  }
  return { catalogue: cat.rows.map(primeDto), primesChoisies: choix.rows.map((r) => r.prime_id), groupes, parSalarie };
}

const avecPrimes = (dto, parSalarie) => ({ ...dto, primes: parSalarie.get(dto.id) ?? [] });

const variablesDto = (r) => ({
  salarieId: r.salarie_id,
  mois: r.mois,
  jours: num(r.jours),
  absences: num(r.absences),
  hsHeures: num(r.hs_heures),
  hsMontant: num(r.hs_montant),
  prime: num(r.prime),
  panier: num(r.panier),
  avance: num(r.avance),
  congesPris: num(r.conges_pris),
});

const moisDto = (r, mois) => ({
  mois,
  statut: r?.statut ?? "ouvert",
  publie: r?.publie ?? false,
  confirmations: r?.confirmations ?? [],
  clotureLe: r?.cloture_le ?? null,
  cloturePar: r?.cloture_par ?? null,
});

const bulletinDto = (r) => ({ salarieId: r.salarie_id, mois: r.mois, donnees: r.donnees });

const declarationDto = (r) => ({ type: r.type, periode: r.periode, deposeeLe: jour(r.deposee_le), reference: r.reference, par: r.par });

async function societeExiste(id) {
  return (await query("select raison_sociale from societes where id = $1", [id])).rows[0] ?? null;
}

function verifierLecture(req, res, societeId) {
  if (estCabinet(req.session, societeId) || estSaSociete(req.session, societeId)) return true;
  res.status(403).json({ error: "Accès non autorisé" });
  return false;
}

/** Ajout d'un salarié : le cabinet, ou le responsable de la société. */
function verifierSaisie(req, res, societeId) {
  if (estCabinet(req.session, societeId) || saisitPourSaSociete(req.session, societeId)) return true;
  res.status(403).json({ error: "Accès non autorisé" });
  return false;
}

const auteur = (req, societeId) => (estCabinet(req.session, societeId) ? req.session.nom : `${req.session.nom} (société)`);

function verifierCabinet(req, res, societeId) {
  if (estCabinet(req.session, societeId)) return true;
  res.status(403).json({ error: "Accès réservé au cabinet" });
  return false;
}

async function moisCloture(societeId, mois) {
  const r = (await query("select statut from paie_mois where societe_id = $1 and mois = $2", [societeId, mois])).rows[0];
  return r?.statut === "cloture";
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Synthèse : une ligne par société visible (salariés actifs, dernier mois clôturé et où en est le mois demandé). Lecture seule.
paieRouter.get("/synthese", async (req, res) => {
  const s = req.session;
  const toutes = s.role === "admin" || s.poste === "responsable_collaborateurs";
  const mois = MOIS.test(String(req.query.mois ?? "")) ? String(req.query.mois) : new Date().toISOString().slice(0, 7);
  // Salarié de la paie du mois : entré avant le mois suivant, pas sorti avant le premier (comme actifDansMois côté client).
  const duMois = `ps.societe_id = so.id
     and (ps.date_entree is null or ps.date_entree < ($2 || '-01')::date + interval '1 month')
     and (ps.date_sortie is null or ps.date_sortie >= ($2 || '-01')::date)`;
  const { rows } = await query(
    `select so.id as societe_id,
            (select count(*)::int from paie_salaries ps where ps.societe_id = so.id and ps.date_sortie is null) as salaries,
            (select max(pm.mois) from paie_mois pm where pm.societe_id = so.id and pm.statut = 'cloture') as dernier_cloture,
            (select count(*)::int from paie_salaries ps where ${duMois}) as actifs,
            (select count(*)::int from paie_salaries ps join paie_variables v on v.salarie_id = ps.id and v.mois = $2 where ${duMois}) as saisis,
            exists (select 1 from paie_mois pm where pm.societe_id = so.id and pm.mois = $2 and pm.statut = 'cloture') as cloture,
            exists (select 1 from paie_declarations d where d.societe_id = so.id and d.type = 'mensuelle' and d.periode = $2) as declaree,
            coalesce((select p.echeance_mensuelle from paie_societes p where p.societe_id = so.id), 28) as echeance
       from societes so
      where ($1::uuid[] is null or so.id = any($1::uuid[]))`,
    [toutes ? null : s.societeIds || [], mois],
  );
  res.json(
    Object.fromEntries(
      rows.map((r) => [
        r.societe_id,
        { salaries: r.salaries, dernierCloture: r.dernier_cloture, actifs: r.actifs, saisis: r.saisis, cloture: r.cloture, declaree: r.declaree, echeance: r.echeance },
      ]),
    ),
  );
});

// Le dossier d'un mois : paramètres, salariés, variables, état du mois, bulletins figés et déclarations déposées.
paieRouter.get("/societes/:id", async (req, res) => {
  const societeId = req.params.id;
  if (!z.string().uuid().safeParse(societeId).success) return res.status(400).json({ error: "Société invalide" });
  if (!verifierLecture(req, res, societeId)) return;
  const mois = String(req.query.mois ?? "");
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide (AAAA-MM)" });
  const [y, m] = mois.split("-").map(Number);
  const precedent = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const lecteurSociete = !estCabinet(req.session, societeId);
  const saisieSociete = lecteurSociete && saisitPourSaSociete(req.session, societeId);

  const [param, sal, vars, etat, etatPrec, bulls, bullsPrec, decl] = await Promise.all([
    query("select * from paie_societes where societe_id = $1", [societeId]),
    query("select * from paie_salaries where societe_id = $1 order by nom, prenom", [societeId]),
    query("select v.* from paie_variables v join paie_salaries s on s.id = v.salarie_id where s.societe_id = $1 and v.mois = $2", [societeId, mois]),
    query("select * from paie_mois where societe_id = $1 and mois = $2", [societeId, mois]),
    query("select * from paie_mois where societe_id = $1 and mois = $2", [societeId, precedent]),
    query("select * from paie_bulletins where societe_id = $1 and mois = $2", [societeId, mois]),
    query("select * from paie_bulletins where societe_id = $1 and mois = $2", [societeId, precedent]),
    query("select * from paie_declarations where societe_id = $1 order by periode desc", [societeId]),
  ]);
  const etatMois = moisDto(etat.rows[0], mois);
  const pr = await primesSociete(societeId);
  const primesDossier = { catalogue: pr.catalogue, primesChoisies: pr.primesChoisies, groupes: pr.groupes };
  if (lecteurSociete && !(etatMois.statut === "cloture" && etatMois.publie)) {
    // Le responsable prépare le mois (fiches, variables) ; les bulletins restent invisibles tant que le cabinet ne les a pas publiés.
    return res.json({
      parametres: null,
      salaries: saisieSociete ? sal.rows.map((r) => avecPrimes(salarieDto(r), pr.parSalarie)) : [],
      variables: saisieSociete ? vars.rows.map(variablesDto) : [],
      mois: { ...etatMois, confirmations: [] },
      bulletins: [],
      bulletinsPrecedent: [],
      declarations: [],
      lectureSeule: true,
      saisieSociete,
      ...(saisieSociete ? primesDossier : {}),
    });
  }
  const precPublie = etatPrec.rows[0]?.publie === true;
  res.json({
    parametres: parametresDto(param.rows[0]),
    salaries: sal.rows.map((r) => avecPrimes(salarieDto(r), pr.parSalarie)),
    variables: lecteurSociete && !saisieSociete ? [] : vars.rows.map(variablesDto),
    mois: etatMois,
    bulletins: bulls.rows.map(bulletinDto),
    bulletinsPrecedent: lecteurSociete && !precPublie ? [] : bullsPrec.rows.map(bulletinDto),
    declarations: decl.rows.map(declarationDto),
    lectureSeule: lecteurSociete,
    saisieSociete,
    ...(lecteurSociete && !saisieSociete ? {} : primesDossier),
  });
});

// Mois d'une période (déclarations trimestrielle et annuelle) : état et bulletins figés de chaque mois.
paieRouter.get("/societes/:id/periode", async (req, res) => {
  const societeId = req.params.id;
  if (!z.string().uuid().safeParse(societeId).success) return res.status(400).json({ error: "Société invalide" });
  if (!verifierLecture(req, res, societeId)) return;
  const de = String(req.query.de ?? "");
  const a = String(req.query.a ?? "");
  if (!MOIS.test(de) || !MOIS.test(a) || de > a) return res.status(400).json({ error: "Période invalide" });
  const lecteurSociete = !estCabinet(req.session, societeId);
  const [etats, bulls] = await Promise.all([
    query("select * from paie_mois where societe_id = $1 and mois between $2 and $3 order by mois", [societeId, de, a]),
    query("select * from paie_bulletins where societe_id = $1 and mois between $2 and $3", [societeId, de, a]),
  ]);
  const visibles = new Set(etats.rows.filter((r) => r.statut === "cloture" && (!lecteurSociete || r.publie)).map((r) => r.mois));
  res.json({
    mois: etats.rows.filter((r) => !lecteurSociete || visibles.has(r.mois)).map((r) => moisDto(r, r.mois)),
    bulletins: bulls.rows.filter((r) => visibles.has(r.mois)).map(bulletinDto),
  });
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Paramètres employeur de la société (CNSS, accident du travail, TFP, FOPROLOS, échéance de la déclaration mensuelle).
const parametresSchema = z.object({
  cnssMatricule: z.string().trim().regex(/^\d{0,8}$/, "Matricule CNSS : 8 chiffres").default(""),
  cnssCle: z.string().trim().regex(/^\d{0,2}$/, "Clé : 2 chiffres").default(""),
  codeExploitation: z.string().trim().regex(/^\d{4}$/, "Code d'exploitation : 4 chiffres").default("0000"),
  tauxAtBp: z.coerce.number().int().min(0).max(1000),
  tauxTfpBp: z.coerce.number().int().min(0).max(1000),
  tauxFoprolosBp: z.coerce.number().int().min(0).max(1000),
  echeanceMensuelle: z.union([z.literal(15), z.literal(28)]),
});

paieRouter.put("/societes/:id/parametres", async (req, res) => {
  const societeId = req.params.id;
  if (!verifierCabinet(req, res, societeId)) return;
  const soc = await societeExiste(societeId);
  if (!soc) return res.status(404).json({ error: "Société introuvable" });
  const p = parametresSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const v = p.data;
  const { rows } = await query(
    `insert into paie_societes (societe_id, cnss_matricule, cnss_cle, code_exploitation, taux_at_bp, taux_tfp_bp, taux_foprolos_bp, echeance_mensuelle)
     values ($1,$2,$3,$4,$5,$6,$7,$8)
     on conflict (societe_id) do update set cnss_matricule = excluded.cnss_matricule, cnss_cle = excluded.cnss_cle,
       code_exploitation = excluded.code_exploitation, taux_at_bp = excluded.taux_at_bp, taux_tfp_bp = excluded.taux_tfp_bp,
       taux_foprolos_bp = excluded.taux_foprolos_bp, echeance_mensuelle = excluded.echeance_mensuelle, maj_le = now()
     returning *`,
    [societeId, v.cnssMatricule, v.cnssCle, v.codeExploitation, v.tauxAtBp, v.tauxTfpBp, v.tauxFoprolosBp, v.echeanceMensuelle],
  );
  logAction(req.session.nom, "modification", "paie", `Paramètres de paie de ${soc.raison_sociale}`, societeId);
  res.json(parametresDto(rows[0]));
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Salariés.
const salarieSchema = z.object({
  nom: z.string().trim().min(1, "Nom requis").max(120),
  prenom: texte(120),
  fonction: texte(120),
  cin: z.string().trim().regex(/^\d{0,8}$/, "CIN : 8 chiffres").default(""),
  cnssMatricule: z.string().trim().regex(/^\d{0,8}$/, "N° CNSS : 8 chiffres").default(""),
  cnssCle: z.string().trim().regex(/^\d{0,2}$/, "Clé CNSS : 2 chiffres").default(""),
  dateEntree: dateOuNull,
  dateSortie: dateOuNull,
  chefFamille: z.boolean().default(false),
  etatCivil: z.enum(["", "celibataire", "marie", "divorce", "veuf"]).default(""),
  enfants: z.coerce.number().int().min(0).max(20).default(0),
  base: millimes.default(0),
  transport: millimes.default(0),
  primeFixe: millimes.default(0),
  netConvenu: millimes.nullish().transform((v) => (v ? v : null)),
  regime: z.union([z.literal(40), z.literal(48)]).default(48),
  banque: texte(120),
  rib: z.string().trim().max(40).default(""),
  groupeId: z.string().uuid().nullish().transform((v) => v ?? null),
  primes: z.array(z.object({ primeId: z.string().uuid(), montant: millimes })).max(100).optional(),
});

/** Le groupe doit être un groupe de la même société. */
async function groupeValide(groupeId, societeId) {
  if (!groupeId) return true;
  return (await query("select 1 from paie_groupes where id = $1 and societe_id = $2", [groupeId, societeId])).rowCount > 0;
}

/** Remplace les indemnités individuelles du salarié (montant nul : retirée). Seules les primes individuelles du catalogue comptent. */
async function enregistrerPrimesSalarie(salarieId, primes) {
  if (!primes) return;
  const ids = (await query("select id from paie_primes where type = 'individuelle'")).rows.map((r) => r.id);
  await withTransaction(async (c) => {
    await c.query("delete from paie_salarie_primes where salarie_id = $1", [salarieId]);
    for (const p of primes) {
      if (p.montant > 0 && ids.includes(p.primeId)) {
        await c.query("insert into paie_salarie_primes (salarie_id, prime_id, montant) values ($1, $2, $3) on conflict (salarie_id, prime_id) do update set montant = excluded.montant", [salarieId, p.primeId, p.montant]);
      }
    }
  });
}

async function primesDe(salarieId) {
  return (await query("select prime_id, montant from paie_salarie_primes where salarie_id = $1", [salarieId])).rows.map((r) => ({ primeId: r.prime_id, montant: num(r.montant) }));
}

const COLONNES_SAL = ["nom", "prenom", "fonction", "cin", "cnss_matricule", "cnss_cle", "date_entree", "date_sortie", "chef_famille", "etat_civil", "enfants", "base", "transport", "prime_fixe", "regime", "banque", "rib", "groupe_id", "net_convenu"];
const valeursSal = (v) => [v.nom, v.prenom, v.fonction, v.cin, v.cnssMatricule, v.cnssCle, v.dateEntree ?? null, v.dateSortie ?? null, v.chefFamille, v.etatCivil, v.enfants, v.base, v.transport, v.primeFixe, v.regime, v.banque, v.rib, v.groupeId ?? null, v.netConvenu ?? null];

paieRouter.post("/societes/:id/salaries", async (req, res) => {
  const societeId = req.params.id;
  if (!verifierSaisie(req, res, societeId)) return;
  const soc = await societeExiste(societeId);
  if (!soc) return res.status(404).json({ error: "Société introuvable" });
  const p = salarieSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  if (!(await groupeValide(p.data.groupeId, societeId))) return res.status(400).json({ error: "Groupe d'une autre société" });
  const { rows } = await query(
    `insert into paie_salaries (societe_id, ${COLONNES_SAL.join(", ")}) values ($1, ${COLONNES_SAL.map((_, i) => `$${i + 2}`).join(", ")}) returning *`,
    [societeId, ...valeursSal(p.data)],
  );
  await enregistrerPrimesSalarie(rows[0].id, p.data.primes);
  logAction(auteur(req, societeId), "création", "paie", `Salarié ${p.data.nom} ${p.data.prenom} (${soc.raison_sociale})`.trim(), rows[0].id);
  res.status(201).json({ ...salarieDto(rows[0]), primes: await primesDe(rows[0].id) });
});

paieRouter.patch("/salaries/:id", async (req, res) => {
  const actuel = (await query("select * from paie_salaries where id = $1", [req.params.id])).rows[0];
  if (!actuel) return res.status(404).json({ error: "Salarié introuvable" });
  if (!verifierCabinet(req, res, actuel.societe_id)) return;
  const p = salarieSchema.safeParse({ ...salarieDto(actuel), ...req.body });
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  if (!(await groupeValide(p.data.groupeId, actuel.societe_id))) return res.status(400).json({ error: "Groupe d'une autre société" });
  const { rows } = await query(
    `update paie_salaries set ${COLONNES_SAL.map((c, i) => `${c} = $${i + 2}`).join(", ")}, maj_le = now() where id = $1 returning *`,
    [req.params.id, ...valeursSal(p.data)],
  );
  await enregistrerPrimesSalarie(req.params.id, p.data.primes);
  logAction(auteur(req, actuel.societe_id), "modification", "paie", `Salarié ${p.data.nom} ${p.data.prenom}`.trim(), req.params.id);
  res.json({ ...salarieDto(rows[0]), primes: await primesDe(req.params.id) });
});

// Un salarié qui a des bulletins n'est jamais supprimé : on renseigne sa date de sortie.
paieRouter.delete("/salaries/:id", async (req, res) => {
  const actuel = (await query("select * from paie_salaries where id = $1", [req.params.id])).rows[0];
  if (!actuel) return res.status(404).json({ error: "Salarié introuvable" });
  if (!verifierCabinet(req, res, actuel.societe_id)) return;
  const n = (await query("select count(*)::int as n from paie_bulletins where salarie_id = $1", [req.params.id])).rows[0].n;
  if (n > 0) return res.status(409).json({ error: "Ce salarié a des bulletins : indiquez sa date de sortie au lieu de le supprimer." });
  await query("delete from paie_salaries where id = $1", [req.params.id]);
  logAction(auteur(req, actuel.societe_id), "suppression", "paie", `Salarié ${actuel.nom} ${actuel.prenom}`.trim(), req.params.id);
  res.status(204).end();
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Variables du mois (enregistrées pour tous les salariés en une fois).
const ligneVariables = z.object({
  salarieId: z.string().uuid(),
  jours: nombre.max(31).default(26),
  absences: nombre.max(31).default(0),
  hsHeures: nombre.max(400).default(0),
  hsMontant: millimes.default(0),
  prime: millimes.default(0),
  panier: millimes.default(0),
  avance: millimes.default(0),
  congesPris: nombre.max(31).default(0),
});

paieRouter.put("/societes/:id/variables/:mois", async (req, res) => {
  const { id: societeId, mois } = req.params;
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const p = z.object({ lignes: z.array(ligneVariables).max(2000) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  if (await moisCloture(societeId, mois)) return res.status(409).json({ error: "Ce mois est clôturé : ses variables ne changent plus." });
  const ids = (await query("select id from paie_salaries where societe_id = $1", [societeId])).rows.map((r) => r.id);
  const lignes = p.data.lignes.filter((l) => ids.includes(l.salarieId));
  if (lignes.length !== p.data.lignes.length) return res.status(400).json({ error: "Salarié d'une autre société" });
  await withTransaction(async (c) => {
    for (const l of lignes) {
      await c.query(
        `insert into paie_variables (salarie_id, mois, jours, absences, hs_heures, hs_montant, prime, panier, avance, conges_pris)
         values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         on conflict (salarie_id, mois) do update set jours = excluded.jours, absences = excluded.absences, hs_heures = excluded.hs_heures,
           hs_montant = excluded.hs_montant, prime = excluded.prime, panier = excluded.panier, avance = excluded.avance,
           conges_pris = excluded.conges_pris, maj_le = now()`,
        [l.salarieId, mois, l.jours, l.absences, l.hsHeures, l.hsMontant, l.prime, l.panier, l.avance, l.congesPris],
      );
    }
  });
  const soc = await societeExiste(societeId);
  logAction(auteur(req, societeId), "modification", "paie", `Variables de ${mois} (${soc?.raison_sociale ?? ""})`, societeId);
  const { rows } = await query("select v.* from paie_variables v join paie_salaries s on s.id = v.salarie_id where s.societe_id = $1 and v.mois = $2", [societeId, mois]);
  res.json(rows.map(variablesDto));
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Le mois : confirmation d'un contrôle, clôture (bulletins figés), réouverture (admin), mise à disposition de la société.
paieRouter.post("/societes/:id/mois/:mois/confirmer", async (req, res) => {
  const { id: societeId, mois } = req.params;
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const p = z.object({ salarieId: z.string().uuid() }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Salarié invalide" });
  const { rows } = await query(
    `insert into paie_mois (societe_id, mois, confirmations) values ($1, $2, jsonb_build_array($3::text))
     on conflict (societe_id, mois) do update set confirmations =
       case when paie_mois.confirmations ? $3 then paie_mois.confirmations else paie_mois.confirmations || jsonb_build_array($3::text) end
     returning *`,
    [societeId, mois, p.data.salarieId],
  );
  res.json(moisDto(rows[0], mois));
});

const clotureSchema = z.object({
  bulletins: z.array(z.object({ salarieId: z.string().uuid(), donnees: z.record(z.unknown()) })).min(1, "Aucun bulletin à clôturer").max(2000),
});

paieRouter.post("/societes/:id/mois/:mois/cloture", async (req, res) => {
  const { id: societeId, mois } = req.params;
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const p = clotureSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const ids = (await query("select id from paie_salaries where societe_id = $1", [societeId])).rows.map((r) => r.id);
  if (p.data.bulletins.some((b) => !ids.includes(b.salarieId))) return res.status(400).json({ error: "Salarié d'une autre société" });
  const resultat = await withTransaction(async (c) => {
    const etat = (await c.query("select statut from paie_mois where societe_id = $1 and mois = $2 for update", [societeId, mois])).rows[0];
    if (etat?.statut === "cloture") return null;
    await c.query("delete from paie_bulletins where societe_id = $1 and mois = $2", [societeId, mois]);
    for (const b of p.data.bulletins) {
      await c.query("insert into paie_bulletins (salarie_id, mois, societe_id, donnees) values ($1,$2,$3,$4)", [b.salarieId, mois, societeId, JSON.stringify(b.donnees)]);
    }
    return (
      await c.query(
        `insert into paie_mois (societe_id, mois, statut, cloture_le, cloture_par) values ($1, $2, 'cloture', now(), $3)
         on conflict (societe_id, mois) do update set statut = 'cloture', cloture_le = now(), cloture_par = excluded.cloture_par
         returning *`,
        [societeId, mois, req.session.nom ?? ""],
      )
    ).rows[0];
  });
  if (!resultat) return res.status(409).json({ error: "Ce mois est déjà clôturé." });
  const soc = await societeExiste(societeId);
  logAction(req.session.nom, "clôture", "paie", `Paie de ${mois} clôturée (${soc?.raison_sociale ?? ""}, ${p.data.bulletins.length} bulletins)`, societeId);
  res.json(moisDto(resultat, mois));
});

paieRouter.post("/societes/:id/mois/:mois/reouvrir", requireAdmin, async (req, res) => {
  const { id: societeId, mois } = req.params;
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide" });
  const { rows } = await withTransaction(async (c) => {
    await c.query("delete from paie_bulletins where societe_id = $1 and mois = $2", [societeId, mois]);
    return c.query("update paie_mois set statut = 'ouvert', publie = false, cloture_le = null, cloture_par = null where societe_id = $1 and mois = $2 returning *", [societeId, mois]);
  });
  const soc = await societeExiste(societeId);
  logAction(req.session.nom, "réouverture", "paie", `Paie de ${mois} rouverte (${soc?.raison_sociale ?? ""})`, societeId);
  res.json(moisDto(rows[0], mois));
});

paieRouter.post("/societes/:id/mois/:mois/publier", async (req, res) => {
  const { id: societeId, mois } = req.params;
  if (!MOIS.test(mois)) return res.status(400).json({ error: "Mois invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const publie = req.body?.publie !== false;
  const { rows } = await query("update paie_mois set publie = $3 where societe_id = $1 and mois = $2 and statut = 'cloture' returning *", [societeId, mois, publie]);
  if (!rows[0]) return res.status(409).json({ error: "Clôturez le mois avant de le mettre à disposition de la société." });
  const soc = await societeExiste(societeId);
  logAction(req.session.nom, "modification", "paie", `Paie de ${mois} ${publie ? "mise à disposition" : "retirée"} (${soc?.raison_sociale ?? ""})`, societeId);
  res.json(moisDto(rows[0], mois));
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Déclarations : marquer déposée (date et référence du reçu), ou annuler ce marquage.
const declarationSchema = z.object({
  type: z.enum(["mensuelle", "cnss", "annuelle"]),
  periode: z.string().regex(/^\d{4}(-(0[1-9]|1[0-2])|-T[1-4])?$/, "Période invalide"),
  deposeeLe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide"),
  reference: texte(120),
});

paieRouter.put("/societes/:id/declarations", async (req, res) => {
  const societeId = req.params.id;
  if (!verifierCabinet(req, res, societeId)) return;
  const p = declarationSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const v = p.data;
  const { rows } = await query(
    `insert into paie_declarations (societe_id, type, periode, deposee_le, reference, par) values ($1,$2,$3,$4,$5,$6)
     on conflict (societe_id, type, periode) do update set deposee_le = excluded.deposee_le, reference = excluded.reference, par = excluded.par
     returning *`,
    [societeId, v.type, v.periode, v.deposeeLe, v.reference, req.session.nom ?? ""],
  );
  const soc = await societeExiste(societeId);
  logAction(req.session.nom, "modification", "paie", `Déclaration ${v.type} ${v.periode} déposée (${soc?.raison_sociale ?? ""})`, societeId);
  res.json(declarationDto(rows[0]));
});

paieRouter.delete("/societes/:id/declarations/:type/:periode", async (req, res) => {
  const { id: societeId, type, periode } = req.params;
  if (!verifierCabinet(req, res, societeId)) return;
  await query("delete from paie_declarations where societe_id = $1 and type = $2 and periode = $3", [societeId, type, periode]);
  res.status(204).end();
});

// ---------------------------------------------------------------------------------------------------------------------------------
// Paramètres légaux : corrections du barème par l'administrateur (jamais modifiées ; « revenir au barème d'origine » les retire).
const CLES = ["cnssSalarieBp", "cnssPatronaleBp", "fondsPerteEmploiBp", "cssBp", "cssSeuilExoneration", "fraisProBp", "fraisProPlafond", "deductionChefFamille", "deductionParEnfant", "enfantsMax", "smigMensuel48h", "smigMensuel40h", "tranches"];
const correctionSchema = z
  .object({
    cle: z.enum(CLES),
    valeur: z.union([
      z.number().int().min(0).max(1e12),
      z.null(),
      z.array(z.object({ jusqua: z.number().int().positive().nullable(), tauxBp: z.number().int().min(0).max(10000) })).min(1).max(20),
    ]),
    dateEffet: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date d'effet invalide"),
    source: z.string().trim().min(3, "Indiquez le texte légal ou la source").max(300),
  })
  .refine((v) => (v.cle === "tranches") === Array.isArray(v.valeur), "Valeur incompatible avec ce paramètre")
  .refine((v) => v.valeur !== null || v.cle === "cssSeuilExoneration" || v.cle === "smigMensuel48h" || v.cle === "smigMensuel40h", "Valeur requise");

const correctionDto = (r) => ({ id: r.id, cle: r.cle, valeur: r.valeur, dateEffet: jour(r.date_effet), source: r.source, creePar: r.cree_par, creeLe: r.cree_le });

// ---------------------------------------------------------------------------------------------------------------------------------
// Catalogue des primes : lu par toute session de la paie, réglé par l'administrateur (Paramètres › Paie).
const primeSchema = z.object({
  libelle: z.string().trim().min(1, "Libellé requis").max(80),
  type: z.enum(["individuelle", "groupe"]),
  calcul: z.enum(["mensuel", "jour"]).default("mensuel"),
  cnss: z.boolean().default(true),
  irpp: z.boolean().default(true),
});

paieRouter.get("/primes", async (_req, res) => {
  const { rows } = await query("select * from paie_primes order by ordre, libelle");
  res.json(rows.map(primeDto));
});

paieRouter.post("/primes", requireAdmin, async (req, res) => {
  const p = primeSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const v = p.data;
  const ordre = (await query("select coalesce(max(ordre), 0) + 1 as o from paie_primes where type = $1", [v.type])).rows[0].o;
  const code = `X_${Date.now().toString(36).toUpperCase()}`;
  const { rows } = await query("insert into paie_primes (code, libelle, type, calcul, cnss, irpp, ordre) values ($1,$2,$3,$4,$5,$6,$7) returning *", [code, v.libelle, v.type, v.calcul, v.cnss, v.irpp, ordre]);
  logAction(req.session.nom, "création", "paie", `Prime ${v.libelle} ajoutée au catalogue`, rows[0].id);
  res.status(201).json(primeDto(rows[0]));
});

paieRouter.patch("/primes/:id", requireAdmin, async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.id).success) return res.status(400).json({ error: "Prime invalide" });
  const actuel = (await query("select * from paie_primes where id = $1", [req.params.id])).rows[0];
  if (!actuel) return res.status(404).json({ error: "Prime introuvable" });
  const p = primeSchema.omit({ type: true }).extend({ actif: z.boolean() }).partial().safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const v = { libelle: actuel.libelle, calcul: actuel.calcul, cnss: actuel.cnss, irpp: actuel.irpp, actif: actuel.actif, ...p.data };
  const { rows } = await query("update paie_primes set libelle = $2, calcul = $3, cnss = $4, irpp = $5, actif = $6, maj_le = now() where id = $1 returning *", [
    req.params.id,
    v.libelle,
    v.calcul,
    v.cnss,
    v.irpp,
    v.actif,
  ]);
  logAction(req.session.nom, "modification", "paie", `Prime ${v.libelle} du catalogue modifiée`, req.params.id);
  res.json(primeDto(rows[0]));
});

// Primes choisies par une société : le cabinet, ou le responsable de la société.
paieRouter.put("/societes/:id/primes", async (req, res) => {
  const societeId = req.params.id;
  if (!z.string().uuid().safeParse(societeId).success) return res.status(400).json({ error: "Société invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const soc = await societeExiste(societeId);
  if (!soc) return res.status(404).json({ error: "Société introuvable" });
  const p = z.object({ primeIds: z.array(z.string().uuid()).max(200) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const actives = new Set((await query("select id from paie_primes where actif")).rows.map((r) => r.id));
  const ids = [...new Set(p.data.primeIds)].filter((id) => actives.has(id));
  await withTransaction(async (c) => {
    await c.query("delete from paie_societe_primes where societe_id = $1", [societeId]);
    for (const id of ids) await c.query("insert into paie_societe_primes (societe_id, prime_id) values ($1, $2)", [societeId, id]);
  });
  logAction(auteur(req, societeId), "modification", "paie", `Primes de ${soc.raison_sociale} : ${ids.length} choisie${ids.length > 1 ? "s" : ""}`, societeId);
  res.json(ids);
});

// Groupes de salariés d'une société et montants de leurs primes de groupe.
const groupeDto = async (g) => ({
  id: g.id,
  nom: g.nom,
  ordre: g.ordre,
  montants: Object.fromEntries((await query("select prime_id, montant from paie_groupe_montants where groupe_id = $1", [g.id])).rows.map((m) => [m.prime_id, num(m.montant)])),
});

paieRouter.post("/societes/:id/groupes", async (req, res) => {
  const societeId = req.params.id;
  if (!z.string().uuid().safeParse(societeId).success) return res.status(400).json({ error: "Société invalide" });
  if (!verifierCabinet(req, res, societeId)) return;
  const soc = await societeExiste(societeId);
  if (!soc) return res.status(404).json({ error: "Société introuvable" });
  const p = z.object({ nom: z.string().trim().min(1, "Nom du groupe requis").max(60) }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const ordre = (await query("select coalesce(max(ordre), 0) + 1 as o from paie_groupes where societe_id = $1", [societeId])).rows[0].o;
  const { rows } = await query("insert into paie_groupes (societe_id, nom, ordre) values ($1, $2, $3) returning *", [societeId, p.data.nom, ordre]);
  logAction(auteur(req, societeId), "création", "paie", `Groupe de salariés ${p.data.nom} (${soc.raison_sociale})`, rows[0].id);
  res.status(201).json(await groupeDto(rows[0]));
});

paieRouter.patch("/groupes/:id", async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.id).success) return res.status(400).json({ error: "Groupe invalide" });
  const actuel = (await query("select * from paie_groupes where id = $1", [req.params.id])).rows[0];
  if (!actuel) return res.status(404).json({ error: "Groupe introuvable" });
  if (!verifierCabinet(req, res, actuel.societe_id)) return;
  const p = z
    .object({ nom: z.string().trim().min(1, "Nom du groupe requis").max(60).optional(), montants: z.record(z.string().uuid(), millimes).optional() })
    .safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const deGroupe = new Set((await query("select id from paie_primes where type = 'groupe'")).rows.map((r) => r.id));
  const ligne = await withTransaction(async (c) => {
    const g = (await c.query("update paie_groupes set nom = coalesce($2, nom) where id = $1 returning *", [req.params.id, p.data.nom ?? null])).rows[0];
    for (const [primeId, montant] of Object.entries(p.data.montants ?? {})) {
      if (!deGroupe.has(primeId)) continue;
      if (montant > 0) {
        await c.query("insert into paie_groupe_montants (groupe_id, prime_id, montant) values ($1, $2, $3) on conflict (groupe_id, prime_id) do update set montant = excluded.montant", [g.id, primeId, montant]);
      } else {
        await c.query("delete from paie_groupe_montants where groupe_id = $1 and prime_id = $2", [g.id, primeId]);
      }
    }
    return g;
  });
  logAction(auteur(req, actuel.societe_id), "modification", "paie", `Groupe de salariés ${ligne.nom}`, req.params.id);
  res.json(await groupeDto(ligne));
});

// Un groupe supprimé laisse ses salariés sans groupe ; les bulletins déjà clôturés restent figés.
paieRouter.delete("/groupes/:id", async (req, res) => {
  if (!z.string().uuid().safeParse(req.params.id).success) return res.status(400).json({ error: "Groupe invalide" });
  const actuel = (await query("select * from paie_groupes where id = $1", [req.params.id])).rows[0];
  if (!actuel) return res.status(404).json({ error: "Groupe introuvable" });
  if (!verifierCabinet(req, res, actuel.societe_id)) return;
  await query("delete from paie_groupes where id = $1", [req.params.id]);
  logAction(auteur(req, actuel.societe_id), "suppression", "paie", `Groupe de salariés ${actuel.nom}`, req.params.id);
  res.status(204).end();
});

paieRouter.get("/parametres", async (_req, res) => {
  const { rows } = await query("select * from paie_parametres order by date_effet, cree_le");
  res.json(rows.map(correctionDto));
});

paieRouter.post("/parametres", requireEquipeManager, async (req, res) => {
  const p = correctionSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: p.error.issues[0].message });
  const v = p.data;
  const { rows } = await query("insert into paie_parametres (cle, valeur, date_effet, source, cree_par) values ($1, $2, $3, $4, $5) returning *", [
    v.cle,
    JSON.stringify(v.valeur),
    v.dateEffet,
    v.source,
    req.session.nom ?? "",
  ]);
  logAction(req.session.nom, "modification", "paie", `Paramètre de paie ${v.cle} corrigé au ${v.dateEffet} (${v.source})`, rows[0].id);
  res.status(201).json(correctionDto(rows[0]));
});

paieRouter.delete("/parametres", requireEquipeManager, async (req, res) => {
  const { rowCount } = await query("delete from paie_parametres");
  logAction(req.session.nom, "suppression", "paie", `Retour au barème d'origine (${rowCount} correction${rowCount > 1 ? "s" : ""} retirée${rowCount > 1 ? "s" : ""})`);
  res.status(204).end();
});
