import { create } from "zustand";
import { api } from "@/lib/api";

export type JournalAction =
  | "creation"
  | "modification"
  | "suppression"
  | "duplication"
  | "connexion"
  | "deconnexion"
  | "reinitialisation"
  | "import"
  | "acces";

export type JournalEntity =
  | "societe"
  | "employe"
  | "employe_societe"
  | "tache"
  | "collecte"
  | "bordereau"
  | "stock"
  | "balance"
  | "dossier"
  | "fichier"
  | "message"
  | "compte"
  | "donnees";

export interface JournalEntry {
  id: string;
  at: string;
  actor: string;
  action: JournalAction;
  entity: JournalEntity;
  label: string;
}

export interface MoisJournal {
  /** AAAA-MM. */
  mois: string;
  total: number;
  sansConnexions: number;
}

interface JournalState {
  entries: JournalEntry[];
  loading: boolean;
  error: boolean;
  fetch: () => Promise<void>;
  /** Les mois qui ont des gestes, et les gestes des mois déjà lus (écran Journal). */
  mois: MoisJournal[];
  parMois: Record<string, JournalEntry[]>;
  fetchMois: () => Promise<void>;
  fetchDuMois: (mois: string) => Promise<void>;
}

export const useJournal = create<JournalState>((set) => ({
  entries: [],
  loading: false,
  error: false,
  mois: [],
  parMois: {},
  fetchMois: async () => {
    try {
      set({ mois: await api.get<MoisJournal[]>("/journal/mois") });
    } catch {
      set({ error: true });
    }
  },
  fetchDuMois: async (mois) => {
    set({ loading: true, error: false });
    try {
      const entries = await api.get<JournalEntry[]>(`/journal?mois=${mois}`);
      set((st) => ({ parMois: { ...st.parMois, [mois]: entries }, loading: false }));
    } catch {
      set({ loading: false, error: true });
    }
  },
  fetch: async () => {
    set({ loading: true, error: false });
    try {
      const entries = await api.get<JournalEntry[]>("/journal");
      set({ entries, loading: false });
    } catch {
      set({ loading: false, error: true });
    }
  },
}));

/**
 * Conservé pour compatibilité : le journal est désormais alimenté
 * automatiquement côté serveur à chaque action. No-op côté client.
 */
export function logJournal(
  _action: JournalAction,
  _entity: JournalEntity,
  _label: string,
  _actor?: string,
): void {
  /* no-op — journalisation serveur */
}

export function registerActorResolver(_fn: () => string): void {
  /* no-op — l'acteur est déterminé côté serveur via le jeton */
}
