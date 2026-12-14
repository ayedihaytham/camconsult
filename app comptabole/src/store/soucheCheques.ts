import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { SoucheCheque } from "@/types";
// [mock] Données fictives de test (désactivées par défaut) — voir src/mocks/soucheBordereaux.ts.
import { idMock, SOUCHE_MOCK_ACTIF, soucheMock } from "@/mocks/soucheBordereaux";

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

/** Une ligne de la synthèse du cabinet : une société, une devise (GET /souche-cheques/synthese). */
export interface SyntheseSouche {
  societeId: string;
  devise: SoucheCheque["devise"];
  nb: number;
  aDebiter: number;
  reste: number;
  attente: number;
}

export type SoucheChequeInput = Omit<
  SoucheCheque,
  "id" | "societeId" | "ordre" | "creeLe" | "majLe"
>;

interface SoucheChequesState {
  list: SoucheCheque[];
  loading: boolean;
  synthese: SyntheseSouche[];
  syntheseChargee: boolean;

  /** Toutes les sociétés en une requête : l'entrée du module. */
  fetchSynthese: () => Promise<void>;

  fetchList: (societeId: string) => Promise<void>;
  clear: () => void;
  create: (societeId: string, data: SoucheChequeInput) => Promise<void>;
  update: (id: string, data: SoucheChequeInput) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Ajoute les chèques d'un fichier Excel ; les n° déjà présents sont ignorés. */
  importLignes: (
    societeId: string,
    lignes: SoucheChequeInput[],
  ) => Promise<{ importes: number; ignores: number }>;
}

export const useSoucheCheques = create<SoucheChequesState>((set, get) => ({
  list: [],
  loading: false,
  synthese: [],
  syntheseChargee: false,

  fetchSynthese: async () => {
    if (SOUCHE_MOCK_ACTIF) return set({ synthese: [], syntheseChargee: true }); // [mock]
    try {
      const synthese = await api.get<SyntheseSouche[]>("/souche-cheques/synthese");
      set({ synthese, syntheseChargee: true });
    } catch (e) {
      set({ syntheseChargee: true });
      fail(e);
    }
  },

  fetchList: async (societeId) => {
    if (SOUCHE_MOCK_ACTIF) return set({ list: soucheMock(societeId), loading: false }); // [mock]
    set({ loading: true });
    try {
      const list = await api.get<SoucheCheque[]>(`/souche-cheques?societeId=${societeId}`);
      set({ list, loading: false });
    } catch (e) {
      set({ loading: false });
      fail(e);
    }
  },

  clear: () => set({ list: [] }),

  create: async (societeId, data) => {
    // [mock] En mode fictif, le chèque reste dans la page.
    if (SOUCHE_MOCK_ACTIF) {
      const now = new Date().toISOString();
      return set({ list: [...get().list, { ...data, id: idMock("souche"), societeId, ordre: get().list.length + 1, creeLe: now, majLe: now }] });
    }
    try {
      const list = await api.post<SoucheCheque[]>("/souche-cheques", { ...data, societeId });
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  update: async (id, data) => {
    if (SOUCHE_MOCK_ACTIF) return set({ list: get().list.map((c) => (c.id === id ? { ...c, ...data, majLe: new Date().toISOString() } : c)) }); // [mock]
    try {
      const list = await api.patch<SoucheCheque[]>(`/souche-cheques/${id}`, data);
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  remove: async (id) => {
    if (SOUCHE_MOCK_ACTIF) return set({ list: get().list.filter((c) => c.id !== id) }); // [mock]
    try {
      const list = await api.del<SoucheCheque[]>(`/souche-cheques/${id}`);
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  importLignes: async (societeId, lignes) => {
    // [mock] Import en mode fictif : les n° déjà présents sont ignorés, comme sur le serveur.
    if (SOUCHE_MOCK_ACTIF) {
      const now = new Date().toISOString();
      const deja = new Set(get().list.map((c) => `${c.banque}|${c.numCheque}`));
      const nouveaux = lignes.filter((l) => !deja.has(`${l.banque}|${l.numCheque}`));
      set({ list: [...get().list, ...nouveaux.map((l, i) => ({ ...l, id: idMock("souche"), societeId, ordre: get().list.length + i + 1, creeLe: now, majLe: now }))] });
      return { importes: nouveaux.length, ignores: lignes.length - nouveaux.length };
    }
    try {
      const res = await api.post<{ lignes: SoucheCheque[]; importes: number; ignores: number }>(
        "/souche-cheques/import",
        { societeId, lignes },
      );
      set({ list: res.lignes });
      return { importes: res.importes, ignores: res.ignores };
    } catch (e) {
      return fail(e);
    }
  },
}));
