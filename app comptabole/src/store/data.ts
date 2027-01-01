import { useMemo } from "react";
import { jouerSonNotification } from "@/lib/notificationSound";
import { typeNotificationActif } from "@/store/notificationPrefs";
import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type {
  AppNotification,
  Conversation,
  Employe,
  EmployePermissions,
  EmployeType,
  GroupConversation,
  Message,
  Noeud,
  Societe,
  Tache,
  TacheStatut,
} from "@/types";

/** Droits par défaut proposés selon le rôle du collaborateur. */
export function defaultPermissions(type: EmployeType): EmployePermissions {
  switch (type) {
    case "Comptable":
      return {
        consulterDossiers: true,
        deposerFichiers: true,
        modifierSocietes: true,
        supprimer: true,
        messagerie: true,
      };
    case "Gestionnaire de paie":
    case "Assistant":
      return {
        consulterDossiers: true,
        deposerFichiers: true,
        modifierSocietes: false,
        supprimer: false,
        messagerie: true,
      };
    case "Stagiaire":
      return {
        consulterDossiers: true,
        deposerFichiers: false,
        modifierSocietes: false,
        supprimer: false,
        messagerie: true,
      };
  }
}

export const PERMISSION_LABELS: Record<keyof EmployePermissions, string> = {
  consulterDossiers: "Consulter les dossiers",
  deposerFichiers: "Déposer des fichiers",
  modifierSocietes: "Modifier les fiches sociétés",
  supprimer: "Supprimer des éléments",
  messagerie: "Accès à la messagerie",
};

// Relecture de l'arborescence : une seule à la fois, et une seule de plus si un signal arrive pendant ce temps.
let noeudsEnCours: Promise<void> | null = null;

/** Champs d'un dossier ou fichier comparés pour savoir si une relecture a changé quelque chose (maj_le n'est qu'une date). */
const CHAMPS_NOEUD = ["id", "libelle", "description", "type", "societeId", "parentId", "format", "taille", "aContenu", "cabinetOnly", "creeLe", "majLe", "dataUrl"] as const;

/** Deux listes de dossiers et fichiers identiques, élément par élément et dans le même ordre. */
export function memesNoeuds(a: Noeud[], b: Noeud[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    const y = b[i];
    for (const champ of CHAMPS_NOEUD) if (x[champ] !== y[champ]) return false;
  }
  return true;
}
let noeudsRelance = false;

function fail(err: unknown): never {
  const msg = err instanceof ApiError ? err.message : "Opération impossible";
  toast.error(msg);
  throw err;
}

/**
 * Annonce une notification fraîche : toast in-app (toujours) + notification
 * système du navigateur si l'onglet n'est pas au premier plan — pour qu'elle
 * soit vue même quand l'utilisateur regarde ailleurs.
 */
const announcedIds = new Set<string>();
function announceNotification(n: AppNotification) {
  if (announcedIds.has(n.id)) return;
  announcedIds.add(n.id);
  // Type décoché dans les préférences d'alerte de la cloche : ni toast, ni son, ni notification système.
  if (!typeNotificationActif(n.type)) return;

  toast(n.titre, { description: n.corps || undefined, duration: 6000 });
  jouerSonNotification();

  try {
    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted" &&
      typeof document !== "undefined" &&
      document.visibilityState !== "visible"
    ) {
      const native = new Notification(n.titre, {
        body: n.corps || undefined,
        tag: n.id,
      });
      native.onclick = () => {
        window.focus();
        try {
          window.location.assign(n.lien || "/");
        } catch {
          /* ignore */
        }
      };
    }
  } catch {
    /* Notification API indisponible / bloquée */
  }
}

interface DataState {
  hydrated: boolean;
  /** Ids des employés qui ont un onglet ouvert en ce moment (plus « admin » pour le cabinet), relus toutes les 30 s. */
  enLigneIds: string[];
  refreshPresence: () => Promise<void>;
  societes: Societe[];
  employes: Employe[];
  noeuds: Noeud[];
  messages: Message[];
  groupConversations: GroupConversation[];
  taches: Tache[];
  notifications: AppNotification[];

  hydrate: () => Promise<void>;
  clearLocal: () => void;
  refreshNotifications: () => Promise<void>;
  markNotificationsRead: (ids?: string[]) => Promise<void>;
  /** Remet des notifications en « non lue ». */
  markNotificationsUnread: (ids: string[]) => Promise<void>;
  /** Supprime une notification. */
  deleteNotification: (id: string) => Promise<void>;
  /** Supprime toutes les notifications déjà lues. */
  clearReadNotifications: () => Promise<void>;

  addGroupConversation: (data: {
    titre: string;
    membreIds: string[];
  }) => Promise<GroupConversation>;
  updateGroupConversation: (
    id: string,
    patch: { titre?: string; membreIds?: string[] },
  ) => Promise<void>;
  deleteGroupConversation: (id: string) => Promise<void>;

  addSociete: (data: Omit<Societe, "id" | "creeLe">) => Promise<Societe>;
  updateSociete: (id: string, patch: Partial<Societe>) => Promise<void>;
  duplicateSociete: (id: string, nextCode: string) => Promise<void>;
  /** `definitive` : suppression en cascade confirmée, y compris les factures et opérations qui bloquent la suppression simple. */
  deleteSocietes: (ids: string[], definitive?: boolean) => Promise<void>;

  addEmploye: (data: Omit<Employe, "id" | "creeLe">) => Promise<Employe>;
  updateEmploye: (id: string, patch: Partial<Employe>) => Promise<Employe | undefined>;
  duplicateEmploye: (id: string) => Promise<void>;
  deleteEmployes: (ids: string[]) => Promise<void>;
  setEmployeAcces: (
    id: string,
    societesAssignees: string[],
    permissions: EmployePermissions,
  ) => Promise<void>;

  /** `creeLe` (AAAA-MM-JJ) : range un fichier dans un mois passé de la Structuration ; sans lui, le jour du dépôt. */
  addNoeud: (data: Omit<Noeud, "id" | "majLe" | "creeLe"> & { creeLe?: string }) => Promise<Noeud>;
  updateNoeud: (id: string, patch: Partial<Noeud>) => Promise<void>;
  duplicateArborescence: (id: string) => Promise<void>;
  /** Relit l'arborescence auprès du serveur (temps réel, ou réconciliation après un dépôt). Les appels simultanés sont regroupés. */
  refreshNoeuds: () => Promise<void>;
  refreshTaches: () => Promise<void>;
  deleteNoeudsCascade: (ids: string[]) => Promise<void>;

  addMessage: (msg: Omit<Message, "id">) => Promise<void>;
  refreshMessages: () => Promise<void>;
  /** Pose ou retire (bascule) la réaction de la personne `cle` sur un message ; le serveur fait foi. */
  toggleReaction: (messageId: string, emoji: string, cle: string) => Promise<void>;
  markConversationRead: (
    conversationId: string,
    viewerAuthorId?: string,
  ) => Promise<void>;

  addTache: (data: {
    titre: string;
    description?: string;
    societeId: string;
    assigneId?: string | null;
    module?: Tache["module"];
    debutPrevu?: string | null;
    finPrevue?: string | null;
  }) => Promise<Tache>;
  updateTache: (
    id: string,
    patch: Partial<
      Pick<Tache, "titre" | "description" | "societeId" | "assigneId" | "statut" | "module" | "debutPrevu" | "finPrevue">
    >,
  ) => Promise<void>;
  setTacheStatut: (id: string, statut: TacheStatut) => Promise<void>;
  deleteTache: (id: string) => Promise<void>;

  resetAll: () => Promise<void>;
  importAll: (payload: {
    societes?: Societe[];
    employes?: Employe[];
    noeuds?: Noeud[];
    messages?: Message[];
    conversations?: GroupConversation[];
    taches?: Tache[];
  }) => Promise<void>;
}

/** Messages en cours d'envoi (clé : conversation + contenu + pièce jointe), pour ne jamais en envoyer deux identiques en même temps. */
/** Dernier envoi des accès de chaque compte : les suivants l'attendent. */
const envoisAcces = new Map<string, Promise<unknown>>();
const envoisEnCours = new Set<string>();

/** Identifiant propre à un envoi : le serveur n'enregistre jamais deux fois le même (nouvel essai réseau). */
const idEnvoi = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

export const useData = create<DataState>((set, get) => ({
  hydrated: false,
  enLigneIds: [],
  refreshPresence: async () => {
    try {
      const r = await api.get<{ ids: string[] }>("/events/presence");
      set({ enLigneIds: r.ids });
    } catch {
      // la présence se rafraîchit au prochain passage
    }
  },
  societes: [],
  employes: [],
  noeuds: [],
  messages: [],
  groupConversations: [],
  taches: [],
  notifications: [],

  hydrate: async () => {
    const data = await api.get<{
      societes: Societe[];
      employes: Employe[];
      noeuds: Noeud[];
      messages: Message[];
      groupConversations: GroupConversation[];
      taches: Tache[];
      notifications: AppNotification[];
    }>("/data/bootstrap");
    // Ne pas ré-annoncer l'historique présent au chargement.
    (data.notifications ?? []).forEach((n) => announcedIds.add(n.id));
    set({
      societes: data.societes,
      employes: data.employes,
      noeuds: data.noeuds,
      messages: data.messages,
      groupConversations: data.groupConversations ?? [],
      taches: data.taches ?? [],
      notifications: data.notifications ?? [],
      hydrated: true,
    });
  },

  clearLocal: () =>
    set({
      hydrated: false,
      societes: [],
      employes: [],
      noeuds: [],
      messages: [],
      groupConversations: [],
      taches: [],
      notifications: [],
    }),

  refreshNotifications: async () => {
    try {
      const list = await api.get<AppNotification[]>("/notifications");
      const known = new Set(get().notifications.map((n) => n.id));
      set({ notifications: list });
      // Annonce les nouvelles (non lues) apparues depuis le dernier passage.
      list
        .filter((n) => !known.has(n.id) && !n.lu)
        .reverse()
        .forEach(announceNotification);
    } catch {
      /* silencieux : rafraîchissement d'arrière-plan */
    }
  },
  markNotificationsRead: async (ids) => {
    set((st) => ({
      notifications: st.notifications.map((n) =>
        !ids || ids.includes(n.id) ? { ...n, lu: true } : n,
      ),
    }));
    try {
      await api.post("/notifications/mark-read", { ids: ids ?? [] });
    } catch {
      /* silencieux */
    }
  },
  // Les trois actions suivantes appliquent le changement tout de suite, puis relisent la liste du serveur si l'appel échoue.
  markNotificationsUnread: async (ids) => {
    set((st) => ({ notifications: st.notifications.map((n) => (ids.includes(n.id) ? { ...n, lu: false } : n)) }));
    try {
      await api.post("/notifications/mark-unread", { ids });
    } catch {
      toast.error("Impossible de marquer la notification comme non lue");
      void get().refreshNotifications();
    }
  },
  deleteNotification: async (id) => {
    set((st) => ({ notifications: st.notifications.filter((n) => n.id !== id) }));
    try {
      await api.del(`/notifications/${id}`);
    } catch {
      toast.error("Impossible de supprimer la notification");
      void get().refreshNotifications();
    }
  },
  clearReadNotifications: async () => {
    set((st) => ({ notifications: st.notifications.filter((n) => !n.lu) }));
    try {
      await api.post("/notifications/clear-read", {});
    } catch {
      toast.error("Impossible d'effacer les notifications lues");
      void get().refreshNotifications();
    }
  },

  addGroupConversation: async (data) => {
    try {
      const g = await api.post<GroupConversation>("/conversations", data);
      set((st) => ({ groupConversations: [g, ...st.groupConversations] }));
      return g;
    } catch (e) {
      return fail(e);
    }
  },
  updateGroupConversation: async (id, patch) => {
    try {
      const g = await api.patch<GroupConversation>(`/conversations/${id}`, patch);
      set((st) => ({
        groupConversations: st.groupConversations.map((x) =>
          x.id === id ? g : x,
        ),
      }));
    } catch (e) {
      fail(e);
    }
  },
  deleteGroupConversation: async (id) => {
    try {
      await api.del(`/conversations/${id}`);
      set((st) => ({
        groupConversations: st.groupConversations.filter((x) => x.id !== id),
        messages: st.messages.filter((m) => m.conversationId !== id),
      }));
    } catch (e) {
      fail(e);
    }
  },

  // ── Sociétés ────────────────────────────────
  addSociete: async (data) => {
    try {
      const s = await api.post<Societe>("/societes", data);
      set((st) => ({ societes: [s, ...st.societes] }));
      return s;
    } catch (e) {
      return fail(e);
    }
  },
  updateSociete: async (id, patch) => {
    try {
      const s = await api.patch<Societe>(`/societes/${id}`, patch);
      set((st) => ({
        societes: st.societes.map((x) => (x.id === id ? s : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },
  duplicateSociete: async (id, nextCode) => {
    try {
      const s = await api.post<Societe>(`/societes/${id}/duplicate`, {
        nextCode,
      });
      set((st) => ({ societes: [s, ...st.societes] }));
    } catch (e) {
      fail(e);
    }
  },
  deleteSocietes: async (ids, definitive = false) => {
    try {
      await api.post("/societes/bulk-delete", { ids, ...(definitive ? { confirmationDefinitive: "SUPPRIMER DEFINITIVEMENT" } : {}) });
      set((st) => ({
        societes: st.societes.filter((x) => !ids.includes(x.id)),
        // les noeuds rattachés sont supprimés côté serveur (cascade)
        noeuds: st.noeuds.filter(
          (n) => !n.societeId || !ids.includes(n.societeId),
        ),
      }));
    } catch (e) {
      fail(e);
    }
  },

  // ── Employés ────────────────────────────────
  addEmploye: async (data) => {
    try {
      const cree = await api.post<Employe>("/employes", data);
      // Le lien d'accès à usage unique n'est rendu qu'à l'appelant : il n'entre pas dans l'état partagé.
      const { lienAcces: _lien, ...e } = cree;
      set((st) => ({ employes: [e, ...st.employes] }));
      return cree;
    } catch (err) {
      return fail(err);
    }
  },
  updateEmploye: async (id, patch) => {
    try {
      const e = await api.patch<Employe>(`/employes/${id}`, patch);
      set((st) => ({
        employes: st.employes.map((x) => (x.id === id ? e : x)),
      }));
      return e;
    } catch (err) {
      fail(err);
    }
  },
  duplicateEmploye: async (id) => {
    try {
      const e = await api.post<Employe>(`/employes/${id}/duplicate`);
      set((st) => ({ employes: [e, ...st.employes] }));
    } catch (err) {
      fail(err);
    }
  },
  deleteEmployes: async (ids) => {
    try {
      await api.post("/employes/bulk-delete", { ids });
      set((st) => ({
        employes: st.employes.filter((x) => !ids.includes(x.id)),
      }));
    } catch (err) {
      fail(err);
    }
  },
  setEmployeAcces: async (id, societesAssignees, permissions) => {
    // Plusieurs cases cochées à la suite : la fiche change tout de suite (la case suivante part de la bonne liste) et les envois se
    // suivent dans l'ordre ; seule la réponse du dernier envoi est reprise.
    set((st) => ({
      employes: st.employes.map((x) => (x.id === id ? { ...x, societesAssignees, permissions } : x)),
    }));
    const envoi = (envoisAcces.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => api.patch<Employe>(`/employes/${id}/acces`, { societesAssignees, permissions }));
    envoisAcces.set(id, envoi);
    try {
      const e = await envoi;
      if (envoisAcces.get(id) === envoi)
        set((st) => ({
          employes: st.employes.map((x) => (x.id === id ? e : x)),
        }));
    } catch (err) {
      // La fiche reprend ce que le serveur a réellement enregistré.
      const employes = await api.get<Employe[]>("/employes").catch(() => null);
      if (employes) set({ employes });
      fail(err);
    }
  },

  // ── Structuration ───────────────────────────
  addNoeud: async (data) => {
    try {
      const n = await api.post<Noeud>("/noeuds", data);
      // Le signal temps réel peut avoir déjà ramené ce nœud avant la réponse : jamais de doublon.
      set((st) => ({ noeuds: [...st.noeuds.filter((x) => x.id !== n.id), n] }));
      return n;
    } catch (e) {
      return fail(e);
    }
  },
  updateNoeud: async (id, patch) => {
    try {
      const n = await api.patch<Noeud>(`/noeuds/${id}`, patch);
      set((st) => ({ noeuds: st.noeuds.map((x) => (x.id === id ? n : x)) }));
    } catch (e) {
      fail(e);
    }
  },
  duplicateArborescence: async (id) => {
    try {
      const clones = await api.post<Noeud[]>(`/noeuds/${id}/duplicate`);
      set((st) => ({ noeuds: [...clones, ...st.noeuds] }));
    } catch (e) {
      fail(e);
    }
  },
  refreshTaches: async () => {
    try {
      const taches = await api.get<Tache[]>("/taches");
      set({ taches });
    } catch {
      // lecture de confort : la prochaine relecture rattrapera
    }
  },
  refreshNoeuds: async () => {
    if (noeudsEnCours) {
      noeudsRelance = true;
      return noeudsEnCours;
    }
    noeudsEnCours = (async () => {
      try {
        do {
          noeudsRelance = false;
          const liste = await api.get<Noeud[]>("/noeuds");
          // Liste inchangée : on garde le même tableau, pour ne pas recalculer toutes les vues qui en dépendent.
          if (!memesNoeuds(get().noeuds, liste)) set({ noeuds: liste });
        } while (noeudsRelance);
      } catch {
        // lecture de confort : un échec (réseau coupé) ne doit rien afficher, la prochaine relecture rattrapera
      } finally {
        noeudsEnCours = null;
      }
    })();
    return noeudsEnCours;
  },
  deleteNoeudsCascade: async (ids) => {
    try {
      await api.post("/noeuds/bulk-delete", { ids });
      // Recalcule les descendants localement pour retirer l'arbre entier
      set((st) => {
        const toRemove = new Set<string>();
        const walk = (nid: string) => {
          toRemove.add(nid);
          st.noeuds
            .filter((n) => n.parentId === nid)
            .forEach((c) => walk(c.id));
        };
        ids.forEach(walk);
        return { noeuds: st.noeuds.filter((n) => !toRemove.has(n.id)) };
      });
    } catch (e) {
      fail(e);
    }
  },

  // ── Messagerie ──────────────────────────────
  addMessage: async (msg) => {
    // Un même message encore en cours d'envoi (double clic, touche Entrée répétée) n'est jamais envoyé deux fois.
    const cle = `${msg.conversationId}|${msg.contenu}|${msg.pieceJointe?.libelle ?? ""}|${msg.pieceJointe?.dataUrl?.length ?? 0}`;
    if (envoisEnCours.has(cle)) return;
    envoisEnCours.add(cle);
    try {
      const m = await api.post<Message>("/messages", { ...msg, clientId: idEnvoi() });
      set((st) => ({ messages: [...st.messages, m] }));
    } catch (e) {
      fail(e);
    } finally {
      envoisEnCours.delete(cle);
    }
  },
  // Appelée au fil de l'eau par le signal temps réel (voir
  // src/lib/liveEvents.ts) — pas de payload dans le push, juste un signal
  // qui déclenche ce refetch REST classique.
  refreshMessages: async () => {
    try {
      const list = await api.get<Message[]>("/messages");
      set({ messages: list });
    } catch {
      /* silencieux : rafraîchissement d'arrière-plan */
    }
  },
  toggleReaction: async (messageId, emoji, cle) => {
    const maj = (reactions: Record<string, string[]>) =>
      set((st) => ({ messages: st.messages.map((m) => (m.id === messageId ? { ...m, reactions } : m)) }));
    const avant = get().messages.find((m) => m.id === messageId)?.reactions ?? {};
    const deja = avant[emoji] ?? [];
    const suivantes = deja.includes(cle) ? deja.filter((k) => k !== cle) : [...deja, cle];
    const optimiste = { ...avant, [emoji]: suivantes };
    if (suivantes.length === 0) delete optimiste[emoji];
    maj(optimiste);
    try {
      const r = await api.post<{ reactions: Record<string, string[]> }>(`/messages/${messageId}/reaction`, { emoji });
      maj(r.reactions);
    } catch (e) {
      maj(avant);
      fail(e);
    }
  },
  markConversationRead: async (conversationId, viewerAuthorId = "me") => {
    // Optimiste : on marque localement puis on notifie le serveur
    set((st) => ({
      messages: st.messages.map((m) =>
        m.conversationId === conversationId && m.auteurId !== viewerAuthorId
          ? { ...m, statut: "lu" }
          : m,
      ),
    }));
    try {
      await api.post("/messages/mark-read", { conversationId, viewerAuthorId });
    } catch {
      /* silencieux : simple accusé de lecture */
    }
  },

  // ── Tâches ──────────────────────────────────
  addTache: async (data) => {
    try {
      const t = await api.post<Tache>("/taches", data);
      set((st) => ({ taches: [t, ...st.taches] }));
      return t;
    } catch (e) {
      return fail(e);
    }
  },
  updateTache: async (id, patch) => {
    try {
      const t = await api.patch<Tache>(`/taches/${id}`, patch);
      set((st) => ({ taches: st.taches.map((x) => (x.id === id ? t : x)) }));
    } catch (e) {
      fail(e);
    }
  },
  setTacheStatut: async (id, statut) => {
    try {
      const t = await api.patch<Tache>(`/taches/${id}`, { statut });
      set((st) => ({ taches: st.taches.map((x) => (x.id === id ? t : x)) }));
    } catch (e) {
      fail(e);
    }
  },
  deleteTache: async (id) => {
    try {
      await api.del(`/taches/${id}`);
      set((st) => ({ taches: st.taches.filter((x) => x.id !== id) }));
    } catch (e) {
      fail(e);
    }
  },

  resetAll: async () => {
    try {
      await api.post("/data/reset", { confirmation: "RÉINITIALISER" });
      await get().hydrate();
    } catch (e) {
      fail(e);
    }
  },
  importAll: async (payload) => {
    try {
      await api.post("/data/restore", { ...payload, confirmation: "RESTAURER" });
      await get().hydrate();
    } catch (e) {
      fail(e);
    }
  },
}));

// ── Sélecteurs / helpers ──────────────────────────────────────────
export const useSocietes = () => useData((s) => s.societes);
export const useEmployes = () => useData((s) => s.employes);
export const useNoeuds = () => useData((s) => s.noeuds);
export const useTaches = () => useData((s) => s.taches);
export const useNotifications = () => useData((s) => s.notifications);

/** Équipe interne du cabinet (role = collaborateur, ou ancien compte sans rôle). */
export const useCollaborateurs = () => {
  const employes = useData((s) => s.employes);
  return useMemo(
    () => employes.filter((e) => e.role !== "societe_employe"),
    [employes],
  );
};

/** Employés d'une société cliente donnée. */
export const useSocieteEmployes = (societeId: string | null | undefined) => {
  const employes = useData((s) => s.employes);
  return useMemo(
    () =>
      employes.filter(
        (e) => e.role === "societe_employe" && e.societeId === societeId,
      ),
    [employes, societeId],
  );
};

export const useSocieteById = (id: string | null | undefined) =>
  useData((s) => s.societes.find((x) => x.id === id) ?? null);
export const useEmployeById = (id: string | null | undefined) =>
  useData((s) => s.employes.find((x) => x.id === id) ?? null);
export const useTacheById = (id: string | null | undefined) =>
  useData((s) => s.taches.find((x) => x.id === id) ?? null);

const ONLINE_WINDOW_MS = 5 * 60 * 1000;

/** Conversations : une directe par employé + les groupes. */
export function useConversations(viewerAuthorId = "me"): Conversation[] {
  const employes = useData((s) => s.employes);
  const messages = useData((s) => s.messages);
  const groups = useData((s) => s.groupConversations);
  const enLigneIds = useData((s) => s.enLigneIds);
  return useMemo(
    () => construireConversations({ employes, messages, groups, enLigneIds, viewerAuthorId, maintenant: Date.now() }),
    [employes, messages, groups, enLigneIds, viewerAuthorId],
  );
}

/**
 * Calcul des conversations, en un seul passage sur les messages (et non un filtre complet par employé) :
 * dernier message (le plus récent ; à égalité, le dernier reçu) et nombre de non-lus de chaque fil.
 */
export function construireConversations({
  employes,
  messages,
  groups,
  enLigneIds,
  viewerAuthorId,
  maintenant,
}: {
  employes: Employe[];
  messages: Message[];
  groups: GroupConversation[];
  enLigneIds: string[];
  viewerAuthorId: string;
  maintenant: number;
}): Conversation[] {
  const fils = new Map<string, { dernier: Message; nonLus: number }>();
  for (const m of messages) {
    const nonLu = m.auteurId !== viewerAuthorId && m.statut !== "lu" ? 1 : 0;
    const fil = fils.get(m.conversationId);
    if (!fil) fils.set(m.conversationId, { dernier: m, nonLus: nonLu });
    else {
      fil.nonLus += nonLu;
      if (m.envoyeLe.localeCompare(fil.dernier.envoyeLe) >= 0) fil.dernier = m;
    }
  }
  const enLigne = new Set(enLigneIds);

  const direct: Conversation[] = employes.map((e) => {
    const convId = `conv-${e.id}`;
    const fil = fils.get(convId);
    const last = fil?.dernier;
    const online =
      enLigne.has(e.id) ||
      (!!e.derniereConnexion && maintenant - new Date(e.derniereConnexion).getTime() < ONLINE_WINDOW_MS);
    return {
      id: convId,
      type: "direct",
      employeId: e.id,
      // Un responsable de société (role societe_employe) porte sa société
      // dans son propre champ societeId — societesAssignees n'existe que
      // pour les collaborateurs (affectés à plusieurs sociétés), donc ne
      // devait servir qu'en repli, jamais en premier : sinon la conversation
      // d'un vrai responsable de société n'avait jamais de société associée.
      societeId: e.societeId ?? e.societesAssignees[0] ?? null,
      dernierMessage: last?.contenu || "Aucun message",
      dernierMessageLe: last?.envoyeLe || e.creeLe,
      nonLus: fil?.nonLus ?? 0,
      enLigne: online,
      derniereConnexion: e.derniereConnexion ?? null,
    };
  });

  const grouped: Conversation[] = groups.map((g) => {
    const fil = fils.get(g.id);
    const last = fil?.dernier;
    return {
      id: g.id,
      type: "groupe",
      titre: g.titre,
      membreIds: g.membreIds,
      employeId: null,
      societeId: null,
      dernierMessage: last?.contenu || "Aucun message",
      dernierMessageLe: last?.envoyeLe || g.creeLe,
      nonLus: fil?.nonLus ?? 0,
      enLigne: false,
    };
  });

  return [...direct, ...grouped];
}

export const societeNom = (societes: Societe[], id: string | null | undefined) =>
  societes.find((s) => s.id === id)?.raisonSociale ?? null;

export function nextSocieteCode(societes: Societe[]): string {
  const max = societes.reduce((m, s) => {
    const n = Number(s.code.replace(/\D/g, ""));
    return Number.isFinite(n) ? Math.max(m, n) : m;
  }, 0);
  return `CLI-${String(max + 1).padStart(4, "0")}`;
}
