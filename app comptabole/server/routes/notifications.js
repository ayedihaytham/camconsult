import { Router } from "express";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { porteeSocietes } from "../auth.js";
import { isCabinet } from "../apurement/permissions.js";
import { notifKey } from "../notifications.js";
import { notificationDto } from "../mappers.js";
import { safeRouter } from "../asyncRoutes.js";

export const notificationsRouter = safeRouter(Router());
notificationsRouter.use(requireAuth);

notificationsRouter.get("/", async (req, res) => {
  const { rows } = await query(
    "select * from notifications where user_key = $1 and (type <> 'apurement' or ($2::boolean and ($3::text[] is null or split_part(lien,'/',3)=any($3)))) order by cree_le desc limit 50",
    [notifKey(req.session),isCabinet(req.session),porteeSocietes(req.session)],
  );
  res.json(rows.map(notificationDto));
});

notificationsRouter.post("/mark-read", async (req, res) => {
  const key = notifKey(req.session);
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : null;
  if (ids && ids.length > 0) {
    await query(
      "update notifications set lu = true where user_key = $1 and id = any($2::uuid[])",
      [key, ids],
    );
  } else {
    await query(
      "update notifications set lu = true where user_key = $1 and lu = false",
      [key],
    );
  }
  res.json({ ok: true });
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Ids de notifications valides reçus dans le corps (les autres sont ignorés plutôt que de faire échouer la requête). */
const idsValides = (ids) => (Array.isArray(ids) ? ids.filter((id) => typeof id === "string" && UUID_RE.test(id)) : []);

// Remet en « non lue » des notifications de l'utilisateur.
notificationsRouter.post("/mark-unread", async (req, res) => {
  const ids = idsValides(req.body?.ids);
  if (ids.length === 0) return res.status(400).json({ error: "Aucune notification indiquée" });
  await query("update notifications set lu = false where user_key = $1 and id = any($2::uuid[])", [notifKey(req.session), ids]);
  res.json({ ok: true });
});

// Efface toutes les notifications déjà lues de l'utilisateur.
notificationsRouter.post("/clear-read", async (req, res) => {
  await query("delete from notifications where user_key = $1 and lu = true", [notifKey(req.session)]);
  res.json({ ok: true });
});

// Supprime une notification de l'utilisateur (jamais celle d'un autre : filtre sur user_key).
notificationsRouter.delete("/:id", async (req, res) => {
  if (!UUID_RE.test(req.params.id)) return res.status(400).json({ error: "Notification invalide" });
  await query("delete from notifications where user_key = $1 and id = $2::uuid", [notifKey(req.session), req.params.id]);
  res.json({ ok: true });
});
