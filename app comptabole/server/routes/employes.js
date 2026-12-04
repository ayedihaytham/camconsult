import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth, requireAdmin, requireEquipeManager } from "../auth.js";
import { logAction } from "../journal.js";
import { notify } from "../notifications.js";
import { employeDto, employeDtoFor } from "../mappers.js";
import { sendAccessLinkEmail } from "../mailer.js";
import { leverBlocage } from "../loginGuard.js";
import { revoquerAutres, revoquerSession, sessionsDuCompte } from "../sessions.js";
import { creerJeton, lienAcces } from "../passwords.js";
import {
  defaultPermissions,
  societeEmployePermissions,
  fullPermissions,
} from "../permissions.js";
import { safeRouter } from "../asyncRoutes.js";

export const employesRouter = safeRouter(Router());
// Gestion d'équipe ouverte à l'admin ET au responsable des collaborateurs
// (voir requireEquipeManager) — la suppression reste strictement admin
// (voir POST /bulk-delete ci-dessous, seule route avec son propre requireAdmin).
employesRouter.use(requireAuth, requireEquipeManager);

const schema = z.object({
  nom: z.string().min(2),
  prenom: z.string().min(2),
  identifiant: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-z][a-z0-9._-]*$/, "Identifiant invalide"),
  type: z
    .enum(["Comptable", "Assistant", "Stagiaire", "Gestionnaire de paie"])
    .default("Assistant"),
  role: z
    .enum(["collaborateur", "societe_employe", "responsable_collaborateurs"])
    .default("collaborateur"),
  societeId: z.string().uuid().nullish(),
  email: z
    .string()
    .email("Email invalide")
    .or(z.literal(""))
    .optional()
    .default(""),
  statut: z.enum(["actif", "inactif", "en_attente"]).default("actif"),
  societesAssignees: z.array(z.string()).default([]),
  permissions: z.record(z.boolean()).optional(),
  delegue: z.boolean().default(false),
});

/** Un responsable des collaborateurs (pas admin) ne peut créer/modifier que
 * de simples comptes collaborateurs — jamais un autre responsable des
 * collaborateurs, ni un employé de société — pour ne jamais pouvoir
 * s'accorder plus de droits que ce qu'on lui a explicitement donné. */
function forbiddenRoleEscalation(req, role) {
  if (req.session.role === "admin") return false;
  // Le responsable des collaborateurs gère aussi les comptes des sociétés (responsable ou délégué de société) : ils ont moins de droits que lui.
  const permis = req.session.poste === "responsable_collaborateurs" ? ["collaborateur", "societe_employe"] : ["collaborateur"];
  return !permis.includes(role);
}

/** Normalise droits / périmètre selon le rôle. */
function scopeForRole(v) {
  if (v.role === "societe_employe") {
    return {
      societeId: v.societeId ?? null,
      societesAssignees: [],
      permissions: societeEmployePermissions(),
    };
  }
  if (v.role === "responsable_collaborateurs") {
    return {
      societeId: null,
      societesAssignees: [],
      permissions: fullPermissions(),
    };
  }
  return {
    societeId: null,
    societesAssignees: v.societesAssignees ?? [],
    permissions: { ...defaultPermissions(v.type), ...(v.permissions || {}) },
  };
}

employesRouter.get("/", async (req, res) => {
  const role = req.query.role;
  const { rows } = role
    ? await query(
        "select * from employes where role = $1 order by nom, prenom",
        [role],
      )
    : await query("select * from employes order by nom, prenom");
  res.json(rows.map(employeDtoFor(req.session)));
});

employesRouter.post("/", async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success)
    return res.status(400).json({ error: parsed.error.issues[0].message });
  const v = parsed.data;
  if (forbiddenRoleEscalation(req, v.role))
    return res.status(403).json({ error: "Seul l'administrateur peut attribuer ce rôle" });
  if (v.role === "societe_employe" && !v.societeId)
    return res.status(400).json({ error: "Société requise pour un employé de société" });
  // Le responsable et le délégué d'une société se contactent par email : il est obligatoire.
  if (v.role === "societe_employe" && !v.email)
    return res.status(400).json({ error: "Email requis pour un responsable ou un délégué de société" });
  const sc = scopeForRole(v);
  // Un identifiant d'administrateur ne peut pas servir à un employé : la connexion les confondrait.
  if ((await query("select 1 from administrateurs where lower(identifiant) = lower($1)", [v.identifiant])).rows.length)
    return res.status(409).json({ error: "Cet identifiant existe déjà" });
  try {
    const { rows } = await query(
      `insert into employes (nom, prenom, identifiant, mot_de_passe, type, role, societe_id, email, statut, societes_assignees, permissions, doit_changer_mdp, delegue)
       values ($1,$2,$3,'',$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,true,$11) returning *`,
      [
        v.nom, v.prenom, v.identifiant, v.type, v.role, sc.societeId,
        v.email, v.statut, JSON.stringify(sc.societesAssignees),
        JSON.stringify(sc.permissions), v.role === "societe_employe" && v.delegue,
      ],
    );
    logAction(
      req.session.nom,
      "creation",
      v.role === "societe_employe" ? "employe_societe" : "employe",
      `${v.prenom} ${v.nom}`,
    );
    // L'accès se crée par un lien à usage unique (72 h) : l'employé choisit lui-même son mot de passe. Le lien est renvoyé ici
    // une seule fois pour que le cabinet puisse le transmettre si l'envoi d'email n'est pas configuré.
    const lien = lienAcces(await creerJeton(rows[0].id, "activation", req.session.nom));
    // Jamais bloquant : la création du compte réussit même si l'email échoue.
    const emailEnvoi = await sendAccessLinkEmail(employeDto(rows[0]), lien, "activation").catch((err) => {
      console.error("[mailer] envoi du lien d'accès échoué", err.message);
      return "echec";
    });
    res.status(201).json({ ...employeDtoFor(req.session)(rows[0]), emailEnvoi, lienAcces: lien });
  } catch (err) {
    if (err.code === "23505")
      return res.status(409).json({ error: "Cet identifiant existe déjà" });
    throw err;
  }
});

employesRouter.patch("/:id", async (req, res) => {
  const existing = (await query("select * from employes where id = $1", [req.params.id])).rows[0];
  if (!existing) return res.status(404).json({ error: "Collaborateur introuvable" });
  const merged = schema.partial().safeParse(req.body);
  if (!merged.success)
    return res.status(400).json({ error: merged.error.issues[0].message });
  const v = { ...employeDto(existing), ...merged.data };
  // Bloque une élévation explicite (role dans le payload) ET, séparément,
  // toute modification d'un compte déjà élevé — sinon un responsable des
  // collaborateurs pourrait rétrograder un pair en soumettant simplement
  // "collaborateur" comme role, ce que la première vérification seule
  // laisserait passer (elle ne regarde que la valeur cible, pas l'existant).
  if (
    forbiddenRoleEscalation(req, v.role) ||
    forbiddenRoleEscalation(req, existing.role ?? "collaborateur")
  )
    return res.status(403).json({ error: "Seul l'administrateur peut modifier ce compte" });
  // Modifier l'email d'un responsable ou d'un délégué de société ne peut pas le vider.
  if (v.role === "societe_employe" && merged.data.email !== undefined && !merged.data.email)
    return res.status(400).json({ error: "Email requis pour un responsable ou un délégué de société" });
  const sc = scopeForRole(v);
  // Le mot de passe ne se modifie plus ici : seul l'employé le choisit, par un lien d'activation (POST /:id/envoyer-acces).
  if ((await query("select 1 from administrateurs where lower(identifiant) = lower($1)", [v.identifiant])).rows.length)
    return res.status(409).json({ error: "Cet identifiant existe déjà" });
  let rows;
  try {
    ({ rows } = await query(
      `update employes set nom=$1, prenom=$2, identifiant=$3, type=$4,
         role=$5, societe_id=$6, email=$7, statut=$8, societes_assignees=$9::jsonb, permissions=$10::jsonb,
         delegue=$12
       where id=$11 returning *`,
      [
        v.nom, v.prenom, v.identifiant, v.type, v.role, sc.societeId,
        v.email, v.statut, JSON.stringify(sc.societesAssignees),
        JSON.stringify(sc.permissions), req.params.id,
        v.role === "societe_employe" &&
          (merged.data.delegue ?? Boolean(existing.delegue)),
      ],
    ));
  } catch (err) {
    if (err.code === "23505")
      return res.status(409).json({ error: "Cet identifiant existe déjà" });
    throw err;
  }
  logAction(req.session.nom, "modification", "employe", `${v.prenom} ${v.nom}`);
  notify(
    req.params.id,
    "compte",
    "Votre fiche a été mise à jour",
    `Par ${req.session.nom}`,
    v.role === "societe_employe" ? "/structuration" : "/",
  );
  res.json(employeDtoFor(req.session)(rows[0]));
});

employesRouter.patch("/:id/acces", async (req, res) => {
  const { societesAssignees, permissions } = req.body ?? {};
  const existing = (await query("select * from employes where id = $1", [req.params.id])).rows[0];
  if (!existing) return res.status(404).json({ error: "Collaborateur introuvable" });
  const { rows } = await query(
    `update employes set societes_assignees=$1::jsonb, permissions=$2::jsonb where id=$3 returning *`,
    [
      JSON.stringify(Array.isArray(societesAssignees) ? societesAssignees : []),
      JSON.stringify(permissions || {}),
      req.params.id,
    ],
  );
  logAction(
    req.session.nom,
    "acces",
    "employe",
    `Droits mis à jour — ${existing.prenom} ${existing.nom}`,
  );
  notify(
    req.params.id,
    "acces",
    "Vos droits d'accès ont été modifiés",
    `Par ${req.session.nom}`,
    "/",
  );
  res.json(employeDtoFor(req.session)(rows[0]));
});

// Émet un lien d'accès à usage unique (activation d'un nouveau compte, ou réinitialisation du mot de passe) et l'envoie par email si
// possible. Le lien n'est renvoyé qu'ici, une seule fois, pour être transmis à la personne par un autre canal si besoin.
/** Sessions ouvertes d'un employé : l'administrateur les voit et les ferme (compte à surveiller, appareil perdu, départ). */
employesRouter.get("/:id/sessions", requireAdmin, async (req, res) => {
  const e = (await query("select id from employes where id = $1", [req.params.id])).rows[0];
  if (!e) return res.status(404).json({ error: "Compte introuvable" });
  res.json(await sessionsDuCompte(String(e.id), null));
});

employesRouter.post("/:id/sessions/:sid/revoquer", requireAdmin, async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.sid)) return res.status(400).json({ error: "Session invalide" });
  const e = (await query("select id, prenom, nom from employes where id = $1", [req.params.id])).rows[0];
  if (!e) return res.status(404).json({ error: "Compte introuvable" });
  if (!(await revoquerSession(String(e.id), req.params.sid))) return res.status(404).json({ error: "Cette session n'existe plus." });
  logAction(req.session.nom, "modification", "employe", `Session fermée pour ${e.prenom} ${e.nom}`);
  res.json({ ok: true });
});

employesRouter.post("/:id/sessions/revoquer-toutes", requireAdmin, async (req, res) => {
  const e = (await query("select id, prenom, nom from employes where id = $1", [req.params.id])).rows[0];
  if (!e) return res.status(404).json({ error: "Compte introuvable" });
  const n = await revoquerAutres(String(e.id), null);
  logAction(req.session.nom, "modification", "employe", `${n} session(s) fermée(s) pour ${e.prenom} ${e.nom}`);
  res.json({ ok: true, revoquees: n });
});

employesRouter.post("/:id/envoyer-acces", async (req, res) => {
  const existant = (await query("select * from employes where id = $1", [req.params.id])).rows[0];
  if (!existant) return res.status(404).json({ error: "Compte introuvable" });
  if (forbiddenRoleEscalation(req, existant.role ?? "collaborateur"))
    return res.status(403).json({ error: "Action non autorisée pour ce compte" });
  if (existant.statut !== "actif") return res.status(409).json({ error: "Ce compte n'est pas actif." });
  const but = existant.mdp_hash || (existant.mot_de_passe && !existant.doit_changer_mdp) ? "reset" : "activation";
  const lien = lienAcces(await creerJeton(existant.id, but, req.session.nom));
  // La personne demande un nouvel accès : son éventuel blocage de connexion (trop d'échecs) est levé sans attendre. Jamais pour l'administrateur.
  const blocageLeve = await leverBlocage(existant.identifiant);
  logAction(req.session.nom, "modification", "employe", `Lien d'accès émis pour ${existant.prenom} ${existant.nom}${blocageLeve ? " (blocage de connexion levé)" : ""}`);
  const emailEnvoi = await sendAccessLinkEmail(employeDto(existant), lien, but).catch((err) => {
    console.error("[mailer] envoi du lien d'accès échoué", err.message);
    return "echec";
  });
  res.json({ emailEnvoi, lienAcces: lien, but });
});

employesRouter.post("/:id/duplicate", async (req, res) => {
  const src = (await query("select * from employes where id = $1", [req.params.id])).rows[0];
  if (!src) return res.status(404).json({ error: "Collaborateur introuvable" });
  if (forbiddenRoleEscalation(req, src.role ?? "collaborateur"))
    return res.status(403).json({ error: "Seul l'administrateur peut dupliquer ce compte" });
  let identifiant = `${src.identifiant}.copie`;
  let n = 1;
  while (
    (await query("select 1 from employes where identifiant = $1", [identifiant])).rows.length
  ) {
    identifiant = `${src.identifiant}.copie${++n}`;
  }
  const { rows } = await query(
    `insert into employes (nom, prenom, identifiant, mot_de_passe, type, role, societe_id, email, statut, societes_assignees, permissions, doit_changer_mdp)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11::jsonb,true) returning *`,
    [
      `${src.nom} (copie)`, src.prenom, identifiant, "", src.type,
      src.role ?? "collaborateur", src.societe_id ?? null,
      src.email, src.statut, JSON.stringify(src.societes_assignees),
      JSON.stringify(src.permissions),
    ],
  );
  logAction(req.session.nom, "duplication", "employe", `${src.prenom} ${src.nom}`);
  res.status(201).json(employeDtoFor(req.session)(rows[0]));
});

employesRouter.post("/bulk-delete", requireAdmin, async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids : [];
  if (ids.length === 0) return res.json({ deleted: 0 });
  const { rows } = await query(
    "delete from employes where id = any($1::uuid[]) returning prenom, nom",
    [ids],
  );
  // Nettoie les conversations orphelines
  await query(
    "delete from messages where conversation_id = any($1)",
    [ids.map((id) => `conv-${id}`)],
  );
  logAction(
    req.session.nom,
    "suppression",
    "employe",
    rows.length > 1
      ? `${rows.length} collaborateurs`
      : rows[0]
        ? `${rows[0].prenom} ${rows[0].nom}`
        : "collaborateur",
  );
  res.json({ deleted: rows.length });
});
