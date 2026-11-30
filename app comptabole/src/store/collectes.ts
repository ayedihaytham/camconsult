import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type {
  Collecte,
  CollecteFull,
  CollecteJournalEntry,
  CollecteLigne,
  CollecteFichier,
  CollecteSection,
  CollecteStatut,
} from "@/types";

const enSynchro = new Set<string>();
/** Dernier filtre de société de la liste, pour la relire en silence à l'identique. */
let listeSocieteId: string | undefined;
let listeEnSynchro = false;
const resynchroniser = new Set<string>();

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

interface CollectesState {
  list: Collecte[];
  current: CollecteFull | null;
  loadingList: boolean;
  loadingOne: boolean;

  fetchList: (societeId?: string) => Promise<void>;
  fetchOne: (id: string) => Promise<void>;
  /** Relit en silence la collecte ouverte (changement fait par quelqu'un d'autre) ; sans effet si ce n'est pas elle. `id` absent : la collecte ouverte, quelle qu'elle soit. */
  synchroniser: (id?: string) => Promise<void>;
  clearCurrent: () => void;

  create: (data: {
    societeId: string;
    periode: string;
    onglets: string[];
    devise?: string;
    echeance?: string | null;
    relanceCadenceJours?: number;
    envoiParLignes?: boolean;
  }) => Promise<CollecteFull>;
  update: (
    id: string,
    patch: Partial<
      Pick<
        Collecte,
        "periode" | "onglets" | "devise" | "statut" | "echeance" | "relanceCadenceJours" | "envoiParLignes" | "consigne"
      >
    >,
  ) => Promise<void>;
  setStatut: (id: string, statut: CollecteStatut) => Promise<void>;
  remove: (id: string) => Promise<void>;

  fetchJournal: (id: string) => Promise<CollecteJournalEntry[]>;
  relanceNow: (id: string) => Promise<void>;
  uploadFichier: (
    id: string,
    fichier: { onglet?: string; nom: string; format: string; taille: string; dataUrl: string },
  ) => Promise<void>;
  /** Comme uploadFichier, mais renvoie le fichier créé (pour le rattacher à une ligne de tableau). */
  joindreFichier: (
    id: string,
    fichier: { onglet?: string; nom: string; format: string; taille: string; dataUrl: string },
  ) => Promise<CollecteFichier>;
  deleteFichier: (id: string, fichierId: string) => Promise<void>;
  /** Le cabinet demande une pièce au client (note sans pièce jointe) ; le client est notifié. */
  demanderPiece: (id: string, demande: { texte: string; categorie: "client" | "fournisseur"; tiers: string }) => Promise<void>;
  supprimerDemandePiece: (id: string, demandeId: string) => Promise<void>;
  /** Réponse à une demande : un document ajouté. */
  fournirPiece: (
    id: string,
    demandeId: string,
    fichier: { nom: string; format: string; taille: string; dataUrl: string },
  ) => Promise<void>;

  saveLignes: (
    id: string,
    onglet: string,
    lignes: { id?: string; data: Record<string, unknown>; ordre?: number; envoyee?: boolean }[],
  ) => Promise<void>;
  /** La société reprend une ligne envoyée au cabinet par erreur : elle redevient modifiable. */
  reprendreLigne: (id: string, onglet: string, ligneId: string) => Promise<void>;
  /** Le cabinet demande à la société la pièce jointe d'une ligne (même complète) ; la société est prévenue. */
  demanderPieceLigne: (id: string, onglet: string, ligneId: string) => Promise<void>;
  saveComment: (id: string, onglet: string, commentaire: string) => Promise<void>;
  /** Suivi de checklist d'une pièce : reçue à la main, date de suivi, total saisi (seuls les champs fournis changent). */
  saveSuivi: (
    id: string,
    onglet: string,
    patch: Partial<Pick<CollecteSection, "recuManuel" | "dateSuivi" | "totalSaisi">>,
  ) => Promise<void>;
  /** Marque plusieurs pièces reçues (ou en attente) en un seul appel. */
  marquerRecu: (id: string, onglets: string[], recu: boolean) => Promise<void>;

  addNote: (id: string, onglet: string, texte: string) => Promise<void>;
  /** Envoie le récap d'UN tableau précis — indépendant des autres. */
  sendRecapSection: (id: string, onglet: string, count: number) => Promise<void>;
  closeRecapSection: (id: string, onglet: string) => Promise<void>;
  submitRecap: (id: string) => Promise<void>;

  /** Circuit d'un tableau : le client le transmet (même incomplet), le cabinet le valide ou le renvoie avec un motif, puis l'archive. */
  actionSection: (id: string, onglet: string, action: string, body?: Record<string, unknown>) => Promise<void>;
  transmettreSection: (id: string, onglet: string, incomplet?: boolean) => Promise<void>;
  validerSection: (id: string, onglet: string) => Promise<void>;
  renvoyerSection: (id: string, onglet: string, motif: string) => Promise<void>;
  archiverSection: (id: string, onglet: string) => Promise<void>;
  desarchiverSection: (id: string, onglet: string) => Promise<void>;
}

export const useCollectes = create<CollectesState>((set, get) => ({
  list: [],
  current: null,
  loadingList: false,
  loadingOne: false,

  fetchList: async (societeId) => {
    set({ loadingList: true });
    listeSocieteId = societeId;
    try {
      const q = societeId ? `?societeId=${societeId}` : "";
      const list = await api.get<Collecte[]>(`/collectes${q}`);
      set({ list, loadingList: false });
    } catch (e) {
      set({ loadingList: false });
      fail(e);
    }
  },

  fetchOne: async (id) => {
    set({ loadingOne: true });
    try {
      const c = await api.get<CollecteFull>(`/collectes/${id}`);
      set({ current: c, loadingOne: false });
    } catch (e) {
      set({ loadingOne: false });
      fail(e);
    }
  },

  synchroniser: async (id) => {
    const ouverte = get().current;
    if (!ouverte || (id && ouverte.id !== id)) {
      // Pas la collecte ouverte : si une liste est affichée, ses statuts et compteurs ont peut-être changé.
      if (id && get().list.length > 0 && !listeEnSynchro) {
        listeEnSynchro = true;
        try {
          const liste = await api.get<Collecte[]>(`/collectes${listeSocieteId ? `?societeId=${listeSocieteId}` : ""}`);
          set({ list: liste });
        } catch {
          // silencieux
        } finally {
          listeEnSynchro = false;
        }
      }
      return;
    }
    // Plusieurs signaux d'affilée (une saisie de plusieurs lignes) : une seule relecture à la fois.
    if (enSynchro.has(ouverte.id)) {
      resynchroniser.add(ouverte.id);
      return;
    }
    enSynchro.add(ouverte.id);
    try {
      do {
        resynchroniser.delete(ouverte.id);
        const c = await api.get<CollecteFull>(`/collectes/${ouverte.id}`);
        // L'utilisateur a pu changer de collecte pendant la relecture.
        if (get().current?.id === c.id) {
          set((st) => ({ current: c, list: st.list.map((x) => (x.id === c.id ? { ...x, ...c, tableauxTransmis: x.tableauxTransmis, tableauxValides: x.tableauxValides, tableauxArchives: x.tableauxArchives } : x)) }));
        }
      } while (resynchroniser.has(ouverte.id));
    } catch {
      // relecture d'arrière-plan : silencieuse, la suivante réessaiera
    } finally {
      enSynchro.delete(ouverte.id);
    }
  },

  clearCurrent: () => set({ current: null }),

  create: async (data) => {
    try {
      const c = await api.post<CollecteFull>("/collectes", data);
      set((st) => ({ list: [c, ...st.list] }));
      return c;
    } catch (e) {
      return fail(e);
    }
  },

  update: async (id, patch) => {
    try {
      const c = await api.patch<CollecteFull>(`/collectes/${id}`, patch);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },

  setStatut: async (id, statut) => {
    await get().update(id, { statut });
  },

  remove: async (id) => {
    try {
      await api.del(`/collectes/${id}`);
      set((st) => ({
        list: st.list.filter((x) => x.id !== id),
        current: st.current?.id === id ? null : st.current,
      }));
    } catch (e) {
      fail(e);
    }
  },

  saveLignes: async (id, onglet, lignes) => {
    try {
      // Le serveur ne renvoie que les lignes de CET onglet (pas toute la
      // collecte, jusque-là rechargée intégralement à chaque sauvegarde —
      // lent dès que la collecte a plusieurs tableaux bien remplis) : on
      // fusionne localement plutôt que de remplacer `current` en bloc.
      const { lignes: saved } = await api.put<{ onglet: string; lignes: CollecteLigne[] }>(
        `/collectes/${id}/lignes/${onglet}`,
        { lignes },
      );
      set((st) => {
        if (st.current?.id !== id) return {};
        const autres = st.current.lignes.filter((l) => l.onglet !== onglet);
        return { current: { ...st.current, lignes: [...autres, ...saved] } };
      });
    } catch (e) {
      fail(e);
    }
  },

  reprendreLigne: async (id, onglet, ligneId) => {
    try {
      const { ligne } = await api.post<{ onglet: string; ligne: CollecteLigne }>(`/collectes/${id}/lignes/${onglet}/${ligneId}/reprendre`, {});
      set((st) => {
        if (st.current?.id !== id) return {};
        return { current: { ...st.current, lignes: st.current.lignes.map((l) => (l.id === ligne.id ? ligne : l)) } };
      });
    } catch (e) {
      fail(e);
    }
  },

  demanderPieceLigne: async (id, onglet, ligneId) => {
    try {
      const { ligne } = await api.post<{ onglet: string; ligne: CollecteLigne }>(`/collectes/${id}/lignes/${onglet}/${ligneId}/demander-piece`, {});
      set((st) => {
        if (st.current?.id !== id) return {};
        return { current: { ...st.current, lignes: st.current.lignes.map((l) => (l.id === ligne.id ? ligne : l)) } };
      });
      toast.success("Pièce demandée à la société");
    } catch (e) {
      fail(e);
    }
  },

  saveComment: async (id, onglet, commentaire) => {
    try {
      const { section } = await api.patch<{ section: CollecteSection }>(
        `/collectes/${id}/sections/${onglet}`,
        { commentaire },
      );
      set((st) => {
        if (st.current?.id !== id) return {};
        const autres = st.current.sections.filter((s) => s.onglet !== onglet);
        return { current: { ...st.current, sections: [...autres, section] } };
      });
    } catch (e) {
      fail(e);
    }
  },

  saveSuivi: async (id, onglet, patch) => {
    try {
      const { section } = await api.patch<{ section: CollecteSection }>(
        `/collectes/${id}/sections/${onglet}`,
        patch,
      );
      set((st) => {
        if (st.current?.id !== id) return {};
        const autres = st.current.sections.filter((s) => s.onglet !== onglet);
        return { current: { ...st.current, sections: [...autres, section] } };
      });
    } catch (e) {
      fail(e);
    }
  },

  marquerRecu: async (id, onglets, recu) => {
    try {
      const { sections } = await api.post<{ sections: CollecteSection[] }>(`/collectes/${id}/sections-recu`, { onglets, recu });
      set((st) => (st.current?.id === id ? { current: { ...st.current, sections } } : {}));
    } catch (e) {
      fail(e);
    }
  },

  addNote: async (id, onglet, texte) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/notes`, {
        onglet,
        texte,
      });
      set((st) => ({ current: st.current?.id === id ? c : st.current }));
    } catch (e) {
      fail(e);
    }
  },
  sendRecapSection: async (id, onglet, count) => {
    try {
      const c = await api.post<CollecteFull>(
        `/collectes/${id}/sections/${onglet}/recap/send`,
        { count },
      );
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },
  closeRecapSection: async (id, onglet) => {
    try {
      const c = await api.post<CollecteFull>(
        `/collectes/${id}/sections/${onglet}/recap/close`,
      );
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },
  submitRecap: async (id) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/recap/submit`);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },

  transmettreSection: (id, onglet, incomplet = false) => get().actionSection(id, onglet, "transmettre", { incomplet }),
  validerSection: (id, onglet) => get().actionSection(id, onglet, "valider"),
  renvoyerSection: (id, onglet, motif) => get().actionSection(id, onglet, "renvoyer", { motif }),
  archiverSection: (id, onglet) => get().actionSection(id, onglet, "archiver"),
  desarchiverSection: (id, onglet) => get().actionSection(id, onglet, "desarchiver"),
  actionSection: async (id, onglet, action, body) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/sections/${onglet}/${action}`, body);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },

  fetchJournal: async (id) => {
    try {
      return await api.get<CollecteJournalEntry[]>(`/collectes/${id}/journal`);
    } catch (e) {
      return fail(e);
    }
  },

  relanceNow: async (id) => {
    try {
      await api.post(`/collectes/${id}/relance`);
    } catch (e) {
      fail(e);
    }
  },

  uploadFichier: async (id, fichier) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/fichiers`, fichier);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },

  joindreFichier: async (id, fichier) => {
    try {
      const avant = new Set(get().current?.fichiers.map((f) => f.id));
      const c = await api.post<CollecteFull>(`/collectes/${id}/fichiers`, fichier);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
      const cree = c.fichiers.find((f) => !avant.has(f.id));
      if (!cree) throw new Error("Fichier introuvable après l'envoi");
      return cree;
    } catch (e) {
      return fail(e);
    }
  },

  demanderPiece: async (id, demande) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/demandes-pieces`, demande);
      set((st) => ({ current: st.current?.id === id ? c : st.current }));
    } catch (e) {
      fail(e);
    }
  },

  supprimerDemandePiece: async (id, demandeId) => {
    try {
      const c = await api.del<CollecteFull>(`/collectes/${id}/demandes-pieces/${demandeId}`);
      set((st) => ({ current: st.current?.id === id ? c : st.current }));
    } catch (e) {
      fail(e);
    }
  },

  fournirPiece: async (id, demandeId, fichier) => {
    try {
      const c = await api.post<CollecteFull>(`/collectes/${id}/demandes-pieces/${demandeId}/fichiers`, fichier);
      set((st) => ({ current: st.current?.id === id ? c : st.current }));
    } catch (e) {
      fail(e);
    }
  },

  deleteFichier: async (id, fichierId) => {
    try {
      const c = await api.del<CollecteFull>(`/collectes/${id}/fichiers/${fichierId}`);
      set((st) => ({
        current: st.current?.id === id ? c : st.current,
        list: st.list.map((x) => (x.id === id ? c : x)),
      }));
    } catch (e) {
      fail(e);
    }
  },
}));
