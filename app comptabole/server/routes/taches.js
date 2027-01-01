import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../auth.js";
import { logAction } from "../journal.js";
import { notify } from "../notifications.js";
import { pushToUser } from "../sse.js";
import { tacheDto } from "../mappers.js";
import { isPlanningDate, taskPlanningError } from "../../shared/taskPlanning.js";
import { safeRouter } from "../asyncRoutes.js";

/** Notification liée à une tâche (lien → /taches). */
const notifT = (userKey, type, titre, corps = "") =>
  notify(userKey, type, titre, corps, "/taches");

/** Signal temps réel : « les tâches ont changé » (jamais leur contenu). Aux administrateurs, aux responsables des collaborateurs et aux
 * personnes à qui la tâche est ou était confiée, auteur compris. */
async function diffuserTaches(...assignes) {
  try {
    const cibles = new Set(["admin", ...assignes.filter(Boolean)]);
    const responsables = await query("select id from employes where role = 'responsable_collaborateurs' and statut = 'actif'");
    for (const r of responsables.rows) cibles.add(r.id);
    for (const cle of cibles) pushToUser(cle, "taches");
  } catch {
    // le signal est un confort : son échec ne doit jamais faire échouer l'opération déjà enregistrée
  }
}

export const tachesRouter = safeRouter(Router());
tachesRouter.use(requireAuth);

const STATUTS = ["a_faire", "en_cours", "termine"];
const STATUT_LABEL = {
  a_faire: "À faire",
  en_cours: "En cours",
  termine: "Terminé",
};
const MODULES = ["collectes", "structuration", "messagerie"];
const planningDateSchema = z.string().refine(isPlanningDate, "Date de planification invalide").nullable().optional();

const createSchema = z.object({
  titre: z.string().min(2),
  description: z.string().default(""),
  societeId: z.string().uuid(),
  assigneId: z.string().uuid().nullish(),
  statut: z.enum(STATUTS).default("a_faire"),
  module: z.enum(MODULES).nullish(),
  debutPrevu: planningDateSchema,
  finPrevue: planningDateSchema,
});

const patchSchema = z.object({
  titre: z.string().min(2).optional(),
  description: z.string().optional(),
  societeId: z.string().uuid().optional(),
  assigneId: z.string().uuid().nullable().optional(),
  statut: z.enum(STATUTS).optional(),
  module: z.enum(MODULES).nullable().optional(),
  debutPrevu: planningDateSchema,
  finPrevue: planningDateSchema,
});

// Les tâches sont internes au cabinet : l'administrateur les confie au responsable des collaborateurs ou à un
// collaborateur, le responsable des collaborateurs les confie aux collaborateurs. Aucun compte de société
// (responsable ou délégué) ne crée, ne voit ni ne reçoit de tâche. Les anciennes tâches créées par une société
// (origine « societe ») restent en base, intactes, mais ne sont plus servies.
const isSocieteSide = (s) => s.poste === "societe_employe";
// Le responsable des collaborateurs gère les tâches au même titre que l'admin (création, visibilité de toute
// l'équipe, statuts).
const isCabinetManager = (s) => s.role === "admin" || s.poste === "responsable_collaborateurs";

/** Tâches visibles par la session (lignes brutes). */
export async function tachesVisibles(s) {
  if (isSocieteSide(s)) return [];
  if (isCabinetManager(s))
    return (await query("select * from taches where origine = 'cabinet' order by cree_le desc")).rows;
  // Collaborateur : les tâches qui lui sont confiées.
  return (
    await query(
      "select * from taches where origine = 'cabinet' and assigne_id = $1 order by cree_le desc",
      [s.employeId],
    )
  ).rows;
}

/** Qui peut recevoir une tâche de cette session : l'admin confie au responsable des collaborateurs ou à un
 * collaborateur ; le responsable des collaborateurs, aux collaborateurs. */
async function peutRecevoir(s, employeId) {
  const roles = s.role === "admin" ? ["collaborateur", "responsable_collaborateurs"] : ["collaborateur"];
  return Boolean(
    (await query("select 1 from employes where id = $1 and role = any($2::text[])", [employeId, roles])).rows[0],
  );
}

const ERREUR_ASSIGNE = (s) =>
  s.role === "admin"
    ? "Une tâche se confie au responsable des collaborateurs ou à un collaborateur"
    : "Le responsable des collaborateurs confie une tâche à un collaborateur";

tachesRouter.get("/", async (req, res) => {
  const s = req.session;
  const q = req.query;
  const rows = (await tachesVisibles(s)).filter(
    (r) =>
      (!q.societeId || r.societe_id === q.societeId) &&
      (!q.assigneId || !isCabinetManager(s) || r.assigne_id === q.assigneId) &&
      (!q.statut || !STATUTS.includes(q.statut) || r.statut === q.statut),
  );
  res.json(rows.map(tacheDto));
});

tachesRouter.post("/", async (req, res) => {
  const s = req.session;
  const parsed = createSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;

  const planningError = taskPlanningError(v.debutPrevu, v.finPrevue);
  if (planningError) return res.status(400).json({ error: planningError });

  if (!isCabinetManager(s))
    return res
      .status(403)
      .json({ error: "Seul l'administrateur ou le responsable des collaborateurs peut créer une tâche" });

  const soc = (
    await query("select raison_sociale from societes where id = $1", [v.societeId])
  ).rows[0];
  if (!soc) return res.status(400).json({ error: "Société introuvable" });

  if (v.assigneId && !(await peutRecevoir(s, v.assigneId)))
    return res.status(400).json({ error: ERREUR_ASSIGNE(s) });

  const { rows } = await query(
    `insert into taches (titre, description, societe_id, assigne_id, statut, cree_par, origine, module, debut_prevu, fin_prevue)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning *`,
    [
      v.titre, v.description, v.societeId, v.assigneId ?? null, v.statut, s.nom,
      "cabinet", v.module ?? null,
      v.debutPrevu ?? null, v.finPrevue ?? null,
    ],
  );
  logAction(s.nom, "creation", "tache", `${v.titre} — ${soc.raison_sociale}`);
  if (v.assigneId) {
    notifT(
      v.assigneId,
      "tache_assignee",
      `Nouvelle tâche : ${v.titre}`,
      `Société ${soc.raison_sociale} — assignée par ${s.nom}`,
    );
  }
  void diffuserTaches(v.assigneId);
  res.status(201).json(tacheDto(rows[0]));
});

tachesRouter.patch("/:id", async (req, res) => {
  const s = req.session;
  const existing = (
    await query("select * from taches where id = $1", [req.params.id])
  ).rows[0];
  if (!existing) return res.status(404).json({ error: "Tâche introuvable" });

  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  // Tâche d'une société (ancien circuit) ou compte de société : hors des tâches du cabinet.
  if (existing.origine !== "cabinet") return res.status(404).json({ error: "Tâche introuvable" });
  if (isSocieteSide(s)) return res.status(403).json({ error: "Accès aux tâches non autorisé" });
  const isManager = isCabinetManager(s);

  if (!isManager) {
    // L'assigné ne peut changer que le statut, et seulement vers l'avant :
    // revenir en arrière reste la décision de celui qui a donné la tâche.
    if (existing.assigne_id !== s.employeId)
      return res.status(403).json({ error: "Tâche hors de votre périmètre" });
    const keys = Object.keys(v);
    if (keys.length !== 1 || keys[0] !== "statut")
      return res
        .status(403)
        .json({ error: "Vous pouvez seulement changer le statut" });
    if (STATUTS.indexOf(v.statut) < STATUTS.indexOf(existing.statut))
      return res.status(403).json({
        error: "Seul l'administrateur ou le responsable des collaborateurs peut faire reculer une tâche",
      });
  }

  if (isManager && v.societeId && v.societeId !== existing.societe_id) {
    const soc = (
      await query("select 1 from societes where id = $1", [v.societeId])
    ).rows[0];
    if (!soc) return res.status(400).json({ error: "Société introuvable" });
  }
  // Une nouvelle personne seulement : garder l'assigné actuel reste permis.
  if (isManager && v.assigneId && v.assigneId !== existing.assigne_id && !(await peutRecevoir(s, v.assigneId)))
    return res.status(400).json({ error: ERREUR_ASSIGNE(s) });

  // node-postgres peut renvoyer les colonnes date comme des Date locales.
  const existingDto = tacheDto(existing);
  const next = {
    titre: v.titre ?? existing.titre,
    description: v.description ?? existing.description,
    societe_id: v.societeId ?? existing.societe_id,
    assigne_id: v.assigneId === undefined ? existing.assigne_id : v.assigneId,
    statut: v.statut ?? existing.statut,
    module: v.module === undefined ? existing.module : v.module,
    debut_prevu: v.debutPrevu === undefined ? existingDto.debutPrevu : v.debutPrevu,
    fin_prevue: v.finPrevue === undefined ? existingDto.finPrevue : v.finPrevue,
  };
  const planningError = taskPlanningError(next.debut_prevu, next.fin_prevue);
  if (planningError) return res.status(400).json({ error: planningError });
  const termineLe =
    next.statut === "termine" ? existing.termine_le ?? new Date() : null;
  // Le temps passé court du premier « Commencer » à « Terminer » ; « Rouvrir » le reprend, « Remettre à faire » l'efface.
  const commenceLe =
    next.statut === "a_faire"
      ? null
      : existing.commence_le ?? (next.statut === "en_cours" ? new Date() : null);

  const { rows } = await query(
    `update taches set titre=$1, description=$2, societe_id=$3, assigne_id=$4,
       statut=$5, termine_le=$6, module=$8, debut_prevu=$9, fin_prevue=$10, commence_le=$11, maj_le=now()
     where id=$7 returning *`,
    [
      next.titre, next.description, next.societe_id, next.assigne_id,
      next.statut, termineLe, req.params.id, next.module,
      next.debut_prevu ?? null, next.fin_prevue ?? null, commenceLe,
    ],
  );
  const statutChange = v.statut && v.statut !== existing.statut;
  const action = statutChange
    ? `Statut « ${v.statut} » — ${next.titre}`
    : `Tâche modifiée — ${next.titre}`;
  logAction(s.nom, "modification", "tache", action);

  // Notifications
  if (!isManager && statutChange) {
    // L'assigné a fait avancer la tâche → prévenir qui l'a donnée.
    const titre = `${s.nom} : « ${next.titre} » → ${STATUT_LABEL[next.statut]}`;
    notifT("admin", "tache_statut", titre, "");
  }
  if (isManager) {
    const oldAssignee = existing.assigne_id;
    const newAssignee = next.assigne_id;
    if (newAssignee && newAssignee !== oldAssignee) {
      notifT(
        newAssignee,
        "tache_assignee",
        `Tâche assignée : ${next.titre}`,
        `Assignée par ${s.nom}`,
      );
    } else if (newAssignee) {
      notifT(
        newAssignee,
        statutChange ? "tache_statut" : "tache_modifiee",
        statutChange
          ? `« ${next.titre} » → ${STATUT_LABEL[next.statut]}`
          : `Tâche mise à jour : ${next.titre}`,
        `Par ${s.nom}`,
      );
    }
    if (oldAssignee && newAssignee !== oldAssignee) {
      notifT(
        oldAssignee,
        "tache_modifiee",
        `Tâche retirée : ${next.titre}`,
        `Réassignée par ${s.nom}`,
      );
    }
  }
  void diffuserTaches(existing.assigne_id, next.assigne_id);
  res.json(tacheDto(rows[0]));
});

tachesRouter.delete("/:id", async (req, res) => {
  const s = req.session;
  const existing = (
    await query("select origine, societe_id, statut from taches where id = $1", [req.params.id])
  ).rows[0];
  if (!existing) return res.status(404).json({ error: "Tâche introuvable" });
  if (existing.origine !== "cabinet") return res.status(404).json({ error: "Tâche introuvable" });
  if (!isCabinetManager(s))
    return res.status(403).json({ error: "Accès réservé à l'administrateur ou au responsable des collaborateurs" });
  const { rows } = await query(
    "delete from taches where id = $1 returning titre, assigne_id",
    [req.params.id],
  );
  logAction(s.nom, "suppression", "tache", rows[0].titre);
  if (rows[0].assigne_id) {
    notifT(
      rows[0].assigne_id,
      "tache_modifiee",
      `Tâche supprimée : ${rows[0].titre}`,
      `Par ${s.nom}`,
    );
  }
  void diffuserTaches(rows[0].assigne_id);
  res.json({ ok: true });
});
