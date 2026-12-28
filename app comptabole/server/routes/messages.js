import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { can } from "../permissions.js";
import { logAction } from "../journal.js";
import { notify, notifyMany } from "../notifications.js";
import { pushToUser } from "../sse.js";
import { messageDtoLeger } from "../mappers.js";
import { lireMessages } from "../messagesLecture.js";
import { notifKey } from "../notifications.js";
import { safeRouter } from "../asyncRoutes.js";
import { refusDataUrl } from "../fichiersRefuses.js";

export const messagesRouter = safeRouter(Router());
messagesRouter.use(requireAuth);

function requireMessagerie(req, res, next) {
  if (req.session.role === "admin" || can(req.session, "messagerie"))
    return next();
  res.status(403).json({ error: "Accès à la messagerie non autorisé" });
}

const schema = z.object({
  conversationId: z.string().min(1),
  auteurId: z.string().min(1),
  contenu: z.string().max(20_000, "Message trop long").default(""),
  envoyeLe: z.string().datetime({ offset: true }).optional(),
  clientId: z.string().min(8).max(64).optional(),
  pieceJointe: z
    .object({
      libelle: z.string(),
      dataUrl: z.string().max(12_000_000).optional(),
      mime: z.string().optional(),
      tailleOctets: z.number().optional(),
      // Ancien format — référence à un document de la Structuration.
      noeudId: z.string().optional(),
    })
    .nullish(),
});

/**
 * L'employé voit : sa conversation directe + les groupes dont il est membre.
 * En plus, un collaborateur peut échanger avec les employés des sociétés de son périmètre.
 */
async function ownConversation(req, conversationId) {
  const s = req.session;
  if (s.role === "admin") return true;
  if (conversationId === `conv-${s.employeId}`) return true;

  // Collaborateur <-> employé d'une société de son périmètre
  const UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const otherId = conversationId.startsWith("conv-")
    ? conversationId.slice("conv-".length)
    : "";
  if (s.poste !== "societe_employe" && UUID_RE.test(otherId)) {
    const other = (
      await query(
        "select societe_id from employes where id = $1 and role = 'societe_employe'",
        [otherId],
      )
    ).rows[0];
    if (
      other &&
      other.societe_id &&
      (s.societeIds || []).includes(other.societe_id)
    )
      return true;
  }

  // groupe : vérifier l'appartenance — conversations.id est une vraie
  // colonne uuid, jamais préfixée "conv-" ; sans cette garde, un
  // conversationId direct qui n'est ni le sien ni dans son périmètre (ex.
  // "conv-<uuid-d'un-autre-employé>") fait planter cette requête avec une
  // erreur de cast uuid plutôt que de renvoyer "aucune ligne" — repéré en
  // usage réel sur GET /messages (voir plus bas), qui appelait cette même
  // logique par message et provoquait des 504 en boucle.
  if (!UUID_RE.test(conversationId)) return false;
  const g = (
    await query(
      "select membre_ids from conversations where id = $1 and type = 'groupe'",
      [conversationId],
    )
  ).rows[0];
  if (!g) return false;
  return (Array.isArray(g.membre_ids) ? g.membre_ids : []).includes(s.employeId);
}

/**
 * IDs de conversation visibles par cette session, en quelques requêtes —
 * jamais une par message. L'ancienne version chargeait TOUS les messages du
 * système puis rappelait `ownConversation` (donc une requête réseau de plus,
 * parfois deux) pour CHAQUE message un par un, y compris plusieurs fois pour
 * le même groupe : sondé toutes les 5 s par chaque session connectée (voir
 * Topbar.tsx), ça grossit avec le nombre de messages jusqu'à saturer le pool
 * de connexions et provoquer des 504 en usage réel — repéré via les logs
 * navigateur d'un client.
 */
async function visibleConversationIds(req) {
  const s = req.session;
  const ids = new Set([`conv-${s.employeId}`]);

  // Collaborateur <-> employés de société de son périmètre.
  if (s.poste !== "societe_employe" && (s.societeIds || []).length > 0) {
    const { rows } = await query(
      "select id from employes where role = 'societe_employe' and societe_id = any($1::uuid[])",
      [s.societeIds],
    );
    for (const r of rows) ids.add(`conv-${r.id}`);
  }

  // Groupes dont il est membre.
  const { rows: groupes } = await query(
    "select id from conversations where type = 'groupe' and membre_ids @> $1::jsonb",
    [JSON.stringify([s.employeId])],
  );
  for (const g of groupes) ids.add(g.id);

  return [...ids];
}

// Liste re-demandée régulièrement (temps réel) : jamais le contenu des
// pièces jointes, récupéré à la demande (GET /:id/piece-jointe).
messagesRouter.get("/", requireMessagerie, async (req, res) => {
  if (req.session.role === "admin") {
    return res.json((await lireMessages({ adminId: req.session.adminId })).map(messageDtoLeger));
  }
  const convIds = await visibleConversationIds(req);
  res.json((await lireMessages({ employeId: req.session.employeId, conversationIds: convIds })).map(messageDtoLeger));
});

/** Contenu de la pièce jointe d'un message — mêmes droits que la conversation. */
messagesRouter.get("/:id/piece-jointe", requireMessagerie, async (req, res) => {
  const m = (
    await query("select conversation_id, piece_jointe from messages where id = $1", [req.params.id])
  ).rows[0];
  if (!m?.piece_jointe?.dataUrl) return res.status(404).json({ error: "Pièce jointe introuvable" });
  if (!(await ownConversation(req, m.conversation_id)))
    return res.status(403).json({ error: "Conversation hors périmètre" });
  res.json({ dataUrl: m.piece_jointe.dataUrl });
});

messagesRouter.post("/", requireMessagerie, async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  if (v.pieceJointe?.dataUrl) {
    const refus = refusDataUrl(v.pieceJointe.dataUrl, v.pieceJointe.libelle ?? "");
    if (refus) return res.status(400).json({ error: refus });
  }
  // L'auteur est celui de la session, jamais celui que le client déclare : « me » pour le cabinet, l'identifiant de l'employé sinon.
  v.auteurId = req.session.role === "admin" ? "me" : req.session.employeId;
  // L'heure d'envoi est celle du serveur ; celle du client n'est gardée que si elle est proche (horloge décalée), jamais antidatée.
  if (v.envoyeLe && Math.abs(Date.parse(v.envoyeLe) - Date.now()) > 10 * 60_000) v.envoyeLe = undefined;
  if (!(await ownConversation(req, v.conversationId)))
    return res.status(403).json({ error: "Conversation hors périmètre" });
  // Un document de la Structuration ne peut être joint que dans la conversation du responsable de sa société : jamais celui d'une autre société, ni dans un groupe.
  if (v.pieceJointe?.noeudId) {
    const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const autreId = v.conversationId.startsWith("conv-") ? v.conversationId.slice("conv-".length) : "";
    const refuse = () => res.status(403).json({ error: "Ce document n'appartient pas à la société de cette conversation" });
    if (!UUID.test(v.pieceJointe.noeudId) || !UUID.test(autreId)) return refuse();
    const { rows: ok } = await query(
      `select 1 from noeuds n join employes e on e.id = $2 and e.role = 'societe_employe' and e.societe_id = n.societe_id
        where n.id = $1 and n.societe_id is not null`,
      [v.pieceJointe.noeudId, autreId],
    );
    if (ok.length === 0) return refuse();
  }
  const { rows } = await query(
    `insert into messages (conversation_id, auteur_id, contenu, envoye_le, statut, piece_jointe, admin_id, client_id)
     values ($1,$2,$3, coalesce($4::timestamptz, now()), $5, $6::jsonb, $7, $8)
     on conflict (conversation_id, auteur_id, client_id) where client_id is not null do nothing
     returning *`,
    [
      v.conversationId,
      v.auteurId,
      v.contenu,
      v.envoyeLe ?? null,
      "envoye",
      v.pieceJointe ? JSON.stringify(v.pieceJointe) : null,
      // Un message du cabinet porte l'administrateur qui l'écrit ; l'état « lu » du message envoyé est celui de l'employé.
      req.session.role === "admin" && v.auteurId === "me" ? req.session.adminId : null,
      v.clientId ?? null,
    ],
  );
  // Envoi déjà enregistré (même identifiant d'envoi) : on renvoie le message existant, sans le notifier une seconde fois.
  if (rows.length === 0) {
    const existant = (await query("select * from messages where conversation_id = $1 and auteur_id = $2 and client_id = $3", [v.conversationId, v.auteurId, v.clientId])).rows[0];
    return res.status(200).json(messageDtoLeger({ ...existant, auteur_nom: existant.admin_id ? req.session.nom : null }));
  }
  logAction(
    req.session.nom,
    "creation",
    "message",
    `Message${v.pieceJointe ? " + pièce jointe" : ""} — ${v.conversationId}`,
  );

  // Notifier le(s) destinataire(s)
  const s = req.session;
  const apercu =
    (v.contenu || (v.pieceJointe ? "📎 Pièce jointe" : "")).slice(0, 120);
  const convId = v.conversationId;
  if (convId.startsWith("conv-")) {
    const otherId = convId.slice("conv-".length);
    if (s.role === "admin") {
      notify(otherId, "message", "Nouveau message du cabinet", apercu, "/messagerie");
    } else if (otherId === s.employeId) {
      notify("admin", "message", `Message de ${s.nom}`, apercu, "/messagerie");
    } else {
      notify(otherId, "message", `Nouveau message de ${s.nom}`, apercu, "/messagerie");
    }
  } else {
    const g = (
      await query(
        "select titre, membre_ids from conversations where id = $1",
        [convId],
      )
    ).rows[0];
    if (g) {
      const members = (Array.isArray(g.membre_ids) ? g.membre_ids : []).filter(
        (id) => id !== s.employeId,
      );
      notifyMany(
        members,
        "message",
        `${g.titre} · ${s.nom}`,
        apercu,
        "/messagerie",
      );
      if (s.role !== "admin")
        notify("admin", "message", `${g.titre} · ${s.nom}`, apercu, "/messagerie");
    }
  }
  res.status(201).json(messageDtoLeger({ ...rows[0], auteur_nom: rows[0].admin_id ? req.session.nom : null }));
});

/** Réactions autorisées (les mêmes que celles proposées par l'écran). */
export const REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "✅"];

/** Clé de la personne qui réagit : un administrateur est reconnu par son compte, un employé par son identifiant. */
const cleReaction = (s) => (s.role === "admin" ? `admin:${s.adminId}` : s.employeId);

/** Pose ou retire (bascule) la réaction de l'utilisateur sur un message de sa conversation. */
messagesRouter.post("/:id/reaction", requireMessagerie, async (req, res) => {
  const emoji = req.body?.emoji;
  if (!REACTIONS.includes(emoji)) return res.status(400).json({ error: "Réaction non proposée" });
  const m = (await query("select conversation_id, reactions from messages where id = $1", [req.params.id]).catch(() => ({ rows: [] }))).rows[0];
  if (!m) return res.status(404).json({ error: "Message introuvable" });
  if (!(await ownConversation(req, m.conversation_id)))
    return res.status(403).json({ error: "Conversation hors périmètre" });
  const cle = cleReaction(req.session);
  const reactions = m.reactions && typeof m.reactions === "object" ? { ...m.reactions } : {};
  const deja = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
  const suivantes = deja.includes(cle) ? deja.filter((k) => k !== cle) : [...deja, cle];
  if (suivantes.length > 0) reactions[emoji] = suivantes;
  else delete reactions[emoji];
  await query("update messages set reactions = $2::jsonb where id = $1", [req.params.id, JSON.stringify(reactions)]);
  // Signal temps réel aux autres personnes de la conversation.
  const conv = m.conversation_id;
  const cibles = new Set(["admin"]);
  if (conv.startsWith("conv-")) cibles.add(conv.slice("conv-".length));
  else {
    const g = (await query("select membre_ids from conversations where id = $1", [conv])).rows[0];
    for (const id of Array.isArray(g?.membre_ids) ? g.membre_ids : []) cibles.add(id);
  }
  for (const k of cibles) pushToUser(k, "message");
  res.json({ reactions });
});

messagesRouter.post("/mark-read", requireMessagerie, async (req, res) => {
  const { conversationId } = req.body ?? {};
  if (typeof conversationId !== "string" || !conversationId) return res.status(400).json({ error: "conversationId requis" });
  if (!(await ownConversation(req, conversationId)))
    return res.status(403).json({ error: "Conversation hors périmètre" });
  const admin = req.session.role === "admin";
  // Administrateur : la lecture est enregistrée à son nom (les autres administrateurs gardent la conversation non lue).
  if (admin)
    await query(
      `insert into messages_lus_admin (message_id, admin_id)
       select id, $2 from messages where conversation_id = $1 and auteur_id <> 'me' on conflict do nothing`,
      [conversationId, req.session.adminId],
    );
  // Employé dans un groupe : la lecture est enregistrée à son nom (les autres membres gardent le message non lu).
  else if (!conversationId.startsWith("conv-"))
    await query(
      `insert into messages_lus_employe (message_id, employe_id)
       select id, $2 from messages where conversation_id = $1 and auteur_id <> $3 on conflict do nothing`,
      [conversationId, req.session.employeId, req.session.employeId],
    );
  // Coches de l'expéditeur : « lu » dès qu'une autre personne a ouvert la conversation.
  const { rows } = await query(
    `update messages set statut = 'lu'
      where conversation_id = $1 and auteur_id <> $2 and statut <> 'lu'
      returning auteur_id`,
    [conversationId, admin ? "me" : req.session.employeId],
  );
  // Signal temps réel à l'expéditeur : ses coches passent à "lu" sans qu'il
  // ait besoin de recharger la page.
  const authors = new Set(rows.map((r) => (r.auteur_id === "me" ? "admin" : r.auteur_id)));
  for (const key of authors) pushToUser(key, "message");
  // Les autres onglets de la même personne mettent à jour leurs compteurs.
  pushToUser(notifKey(req.session), "message");
  res.json({ ok: true });
});
