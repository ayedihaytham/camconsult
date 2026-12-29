import { canReadNoeud } from "../noeudAccess.js";
import { Router } from "express";
import { z } from "zod";
import { query, withTransaction } from "../db.js";
import { requireAuth, canSeeSociete, porteeSocietes } from "../auth.js";
import { can } from "../permissions.js";
import { logAction } from "../journal.js";
import {
  notifyMany,
  notifKey,
  concernedBySociete,
} from "../notifications.js";
import { noeudDto, noeudDtoLeger, NOEUD_COLONNES_LEGERES } from "../mappers.js";
import { pushToUser } from "../sse.js";
import { safeRouter } from "../asyncRoutes.js";
import { EXTENSIONS_REFUSEES, nomDeFichier, refusDataUrl } from "../fichiersRefuses.js";

/** Prévient les personnes concernées par la société (sauf l'auteur). */
async function notifyStructure(req, societeId, titre, corps) {
  if (!societeId) return;
  const soc = (
    await query("select raison_sociale from societes where id = $1", [societeId])
  ).rows[0];
  const targets = (
    await concernedBySociete(societeId, { includeAdmin: true })
  ).filter((k) => k !== notifKey(req.session));
  notifyMany(
    targets,
    "document",
    titre,
    `${soc ? `Société ${soc.raison_sociale} — ` : ""}par ${req.session.nom}${corps ? ` — ${corps}` : ""}`,
    "/structuration",
  );
}

/** Signal temps réel : « l'arborescence a changé » (jamais son contenu : le client relit la liste habituelle). Envoyé à tous ceux qui voient la
 * société — admin, collaborateurs affectés, responsables des collaborateurs, employés de la société — y compris l'auteur, dont l'écran se
 * réconcilie ainsi avec le serveur. Un dossier sans société n'est visible que de l'admin et des responsables des collaborateurs. */
async function diffuserNoeuds(societeIds) {
  try {
    const cibles = new Set();
    for (const societeId of new Set(societeIds)) for (const cle of await concernedBySociete(societeId ?? null, { includeAdmin: true })) cibles.add(cle);
    const responsables = await query("select id from employes where role = 'responsable_collaborateurs' and statut = 'actif'");
    for (const r of responsables.rows) cibles.add(r.id);
    for (const cle of cibles) pushToUser(cle, "noeuds");
  } catch {
    // le signal est un confort : son échec ne doit jamais faire échouer l'opération déjà enregistrée
  }
}

export const noeudsRouter = safeRouter(Router());
noeudsRouter.use(requireAuth);

const schema = z.object({
  libelle: z.string().min(1),
  description: z.string().default(""),
  type: z.enum(["dossier", "fichier"]).default("dossier"),
  societeId: z.string().nullable().default(null),
  parentId: z.string().nullable().default(null),
  format: z.string().optional(),
  taille: z.string().optional(),
  dataUrl: z.string().optional(),
  /** Mois de rangement d'un fichier (AAAA-MM-JJ) : déposé dans un mois passé de la Structuration, il y est daté. Jamais dans le futur. */
  creeLe: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date de rangement invalide").optional(),
});

/** Le responsable (ou délégué) d'une société peut déposer des FICHIERS dans les dossiers de sa société (voir la vérification de la route) ;
 * il ne crée pas de dossier. Les autres comptes ont besoin du droit « déposer des fichiers ». */
const estCompteSociete = (session) => session.role === "societe_employe" || session.poste === "societe_employe";
function requireCreate(req, res, next) {
  if (req.session.role === "admin" || can(req.session, "deposerFichiers"))
    return next();
  if (estCompteSociete(req.session) && req.body?.type === "fichier") return next();
  res.status(403).json({ error: "Droit « déposer des fichiers » requis" });
}
function requireStructEdit(req, res, next) {
  if (req.session.role === "admin" || can(req.session, "modifierSocietes"))
    return next();
  res.status(403).json({ error: "Droit « modifier les sociétés » requis" });
}
// Structuration : seuls l'administrateur et le responsable des collaborateurs suppriment (le droit « supprimer » ne suffit pas).
function requireDelete(req, res, next) {
  if (req.session.role === "admin" || req.session.poste === "responsable_collaborateurs")
    return next();
  res.status(403).json({ error: "Suppression réservée à l'administrateur et au responsable" });
}

// Listes et réponses : sans le contenu des fichiers (noeudDtoLeger).
noeudsRouter.get("/", async (req, res) => {
  const { rows } = await query(`select ${NOEUD_COLONNES_LEGERES} from noeuds where ($1::uuid[] is null or societe_id is null or societe_id = any($1::uuid[])) order by maj_le desc`, [porteeSocietes(req.session)]);
  const visible = rows.filter((r) => canReadNoeud(req.session, r));
  res.json(visible.map(noeudDtoLeger));
});

/** Contenu d'un fichier (data URL), à la demande — aperçu / téléchargement. */
noeudsRouter.get("/:id/contenu", async (req, res) => {
  const n = (
    await query("select societe_id, data_url, cabinet_only from noeuds where id = $1", [req.params.id])
  ).rows[0];
  if (!n?.data_url) return res.status(404).json({ error: "Contenu introuvable" });
  if (!canReadNoeud(req.session, n))
    return res.status(403).json({ error: "Élément hors périmètre" });
  res.json({ dataUrl: n.data_url });
});

noeudsRouter.post("/", requireCreate, async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  if (!canSeeSociete(req.session, v.societeId ?? null))
    return res.status(403).json({ error: "Société hors périmètre" });
  // Compte de société : un fichier, dans un dossier existant de sa société (jamais à la racine, jamais dans un dossier réservé au cabinet).
  const deposeParSociete = estCompteSociete(req.session) && req.session.role !== "admin" && !can(req.session, "deposerFichiers");
  if (deposeParSociete && (v.type !== "fichier" || !v.parentId || !v.societeId))
    return res.status(403).json({ error: "Vous pouvez seulement ajouter des fichiers dans un dossier de votre société" });
  // Un compte société ne dépose ni page web, ni script, ni exécutable, ni contenu illisible (mêmes règles que Collectes et Messagerie).
  if (deposeParSociete && v.type === "fichier") {
    const refus = v.dataUrl ? refusDataUrl(v.dataUrl, v.libelle) : EXTENSIONS_REFUSEES.test(v.libelle) ? "Ce type de fichier n'est pas accepté" : null;
    if (refus) return res.status(400).json({ error: refus });
    v.libelle = nomDeFichier(v.libelle);
    if (!v.libelle) return res.status(400).json({ error: "Nom de fichier invalide" });
  }
  // Date de rangement : seulement pour un fichier, une vraie date, pas après aujourd'hui (le serveur la vérifie aussi en SQL).
  let creeLe = null;
  if (v.creeLe && v.type === "fichier") {
    const d = new Date(`${v.creeLe}T12:00:00`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v.creeLe) return res.status(400).json({ error: "Date de rangement invalide" });
    creeLe = v.creeLe;
  }
  const parent = v.parentId ? (await query("select * from noeuds where id=$1", [v.parentId])).rows[0] : null;
  if (v.parentId && (!parent || parent.type !== "dossier" || parent.societe_id !== v.societeId || !canReadNoeud(req.session, parent)))
    return res.status(403).json({ error: "Dossier parent inaccessible dans cette société" });
  const { rows } = await query(
    `insert into noeuds (libelle, description, type, societe_id, parent_id, format, taille, data_url, maj_le, cabinet_only, cree_le)
     values ($1,$2,$3,$4,$5,$6,$7,$8, current_date,$9, least(coalesce($10::date, current_date), current_date)) returning *`,
    [
      v.libelle, v.description, v.type, v.societeId, v.parentId,
      v.format ?? null, v.taille ?? null, v.dataUrl ?? null, Boolean(parent?.cabinet_only), creeLe,
    ],
  );
  logAction(
    req.session.nom,
    "creation",
    v.type === "fichier" ? "fichier" : "dossier",
    v.libelle,
  );
  if (!parent?.cabinet_only) await notifyStructure(
    req,
    rows[0].societe_id,
    `Nouveau ${v.type === "fichier" ? "fichier" : "dossier"} : ${v.libelle}`,
  );
  void diffuserNoeuds([rows[0].societe_id]);
  res.status(201).json(noeudDtoLeger(rows[0]));
});

noeudsRouter.patch("/:id", requireStructEdit, async (req, res) => {
  const existing = (await query("select * from noeuds where id = $1", [req.params.id])).rows[0];
  if (!existing) return res.status(404).json({ error: "Élément introuvable" });
  if (!canReadNoeud(req.session, existing))
    return res.status(403).json({ error: "Élément hors périmètre" });

  const wants = schema.partial().safeParse(req.body);
  if (!wants.success)
    return res.status(400).json({ error: wants.error.issues[0].message });
  // Base = la ligne complète en base (contenu compris) : un simple
  // renommage/déplacement, qui n'envoie pas de dataUrl, ne l'efface jamais.
  const v = { ...noeudDto(existing), ...wants.data };
  if (v.dataUrl === undefined) v.dataUrl = existing.data_url ?? undefined;
  if (!canSeeSociete(req.session, v.societeId ?? null))
    return res.status(403).json({ error: "Société hors périmètre" });
  const targetParent = v.parentId ? (await query("select * from noeuds where id=$1", [v.parentId])).rows[0] : null;
  if (v.parentId && (!targetParent || targetParent.type !== "dossier" || targetParent.societe_id !== v.societeId || !canReadNoeud(req.session, targetParent)))
    return res.status(403).json({ error: "Dossier parent inaccessible dans cette société" });
  // Un dossier ne se déplace ni dans lui-même ni dans l'un de ses descendants (la branche disparaîtrait de l'arborescence).
  if (v.parentId && v.parentId !== existing.parent_id) {
    const cycle = (await query(
      `with recursive descendants as (
         select id from noeuds where parent_id = $1
         union select n.id from noeuds n join descendants d on n.parent_id = d.id
       ) select 1 from descendants where id = $2`,
      [existing.id, v.parentId],
    )).rows.length > 0;
    if (cycle || v.parentId === existing.id)
      return res.status(400).json({ error: "Un dossier ne peut pas être déplacé dans lui-même ni dans l'un de ses sous-dossiers" });
  }
  const cabinetOnly = Boolean(existing.cabinet_only || targetParent?.cabinet_only);
  const { rows } = await query(
    `update noeuds set libelle=$1, description=$2, societe_id=$3, parent_id=$4,
       format=$5, taille=$6, data_url=$7, maj_le=current_date, cabinet_only=$9
     where id=$8 returning *`,
    [
      v.libelle, v.description, v.societeId, v.parentId,
      v.format ?? null, v.taille ?? null, v.dataUrl ?? null, req.params.id, cabinetOnly,
    ],
  );
  if (cabinetOnly) await query(`with recursive subtree as (
    select id from noeuds where parent_id=$1 union select n.id from noeuds n join subtree s on n.parent_id=s.id
  ) update noeuds set cabinet_only=true where id in (select id from subtree)`, [existing.id]);
  const moved = existing.parent_id !== rows[0].parent_id;
  logAction(
    req.session.nom,
    "modification",
    existing.type === "fichier" ? "fichier" : "dossier",
    moved ? `Déplacement de « ${v.libelle} »` : v.libelle,
  );
  if (!cabinetOnly) await notifyStructure(
    req,
    rows[0].societe_id,
    `${existing.type === "fichier" ? "Fichier" : "Dossier"} ${moved ? "déplacé" : "modifié"} : ${v.libelle}`,
  );
  void diffuserNoeuds([existing.societe_id, rows[0].societe_id]);
  res.json(noeudDtoLeger(rows[0]));
});

noeudsRouter.post("/:id/duplicate", requireStructEdit, async (req, res) => {
  const all = (await query("select * from noeuds")).rows;
  const byId = new Map(all.map((n) => [n.id, n]));
  const root = byId.get(req.params.id);
  if (!root) return res.status(404).json({ error: "Élément introuvable" });

  if (!canReadNoeud(req.session, root)) return res.status(403).json({ error: "Élément hors périmètre" });
  const subtree = [];
  const collect = (id) => {
    const node = byId.get(id);
    if (!node) return;
    subtree.push(node);
    all.filter((n) => n.parent_id === id).forEach((c) => collect(c.id));
  };
  collect(root.id);
  if (subtree.some(n => !canReadNoeud(req.session, n)))
    return res.status(403).json({ error: "Cette arborescence contient des documents hors de votre périmètre" });

  const created = await withTransaction(async (client) => {
    const idMap = new Map();
    const out = [];
    for (let i = 0; i < subtree.length; i++) {
      const n = subtree[i];
      // La copie se range à côté de l'original : sans son dossier parent, elle disparaissait de l'écran.
      const newParent =
        i === 0 ? root.parent_id : (idMap.get(n.parent_id) ?? null);
      const libelle = i === 0 ? `${n.libelle} (copie)` : n.libelle;
      const { rows } = await client.query(
        `insert into noeuds (libelle, description, type, societe_id, parent_id, format, taille, data_url, maj_le, cabinet_only)
         values ($1,$2,$3,$4,$5,$6,$7,$8, current_date,$9) returning *`,
        [
          libelle, n.description, n.type, n.societe_id, newParent,
          n.format, n.taille, n.data_url, Boolean(n.cabinet_only),
        ],
      );
      idMap.set(n.id, rows[0].id);
      out.push(rows[0]);
    }
    return out;
  });

  logAction(req.session.nom, "duplication", "dossier", root.libelle);
  void diffuserNoeuds([root.societe_id]);
  res.status(201).json(created.map(noeudDtoLeger));
});

noeudsRouter.post("/bulk-delete", requireDelete, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) return res.json({ deleted: 0 });
  const subtree = (await query(`with recursive tree as (
    select id,societe_id,cabinet_only from noeuds where id=any($1::uuid[])
    union select n.id,n.societe_id,n.cabinet_only from noeuds n join tree t on n.parent_id=t.id
  ) select * from tree`, [ids])).rows;
  if (subtree.some(n => !canReadNoeud(req.session, n)))
    return res.status(403).json({ error: "Cette arborescence contient des documents hors de votre périmètre" });
  // ON DELETE CASCADE gère les descendants
  const { rows } = await query(
    "delete from noeuds where id = any($1::uuid[]) returning libelle, type, societe_id, cabinet_only",
    [ids],
  );
  logAction(
    req.session.nom,
    "suppression",
    rows[0]?.type === "fichier" ? "fichier" : "dossier",
    rows.length > 1 ? `${rows.length} éléments` : (rows[0]?.libelle ?? "élément"),
  );
  const bySoc = new Map();
  for (const r of rows) {
    if (r.societe_id && !r.cabinet_only)
      bySoc.set(r.societe_id, [...(bySoc.get(r.societe_id) ?? []), r.libelle]);
  }
  for (const [socId, libelles] of bySoc) {
    await notifyStructure(
      req,
      socId,
      libelles.length > 1
        ? `${libelles.length} éléments supprimés`
        : `Élément supprimé : ${libelles[0]}`,
    );
  }
  void diffuserNoeuds(rows.map((r) => r.societe_id));
  res.json({ deleted: rows.length });
});
