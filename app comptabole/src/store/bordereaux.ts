import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { Bordereau, BordereauLigne, BordereauType, BordereauVolet } from "@/types";
// [mock] Données fictives de test (désactivées par défaut) — voir src/mocks/soucheBordereaux.ts.
import { BORDEREAUX_MOCK_ACTIF, bordereauxMock, idMock } from "@/mocks/soucheBordereaux";

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

export interface BordereauInput {
  type: BordereauType;
  volet: BordereauVolet;
  numero: string;
  dateOperation: string | null;
  pointe: boolean;
  note: string;
  lignes: Omit<BordereauLigne, "id">[];
}

interface BordereauxState {
  list: Bordereau[];
  loading: boolean;
  fetchList: () => Promise<void>;
  create: (data: BordereauInput) => Promise<Bordereau>;
  update: (id: string, data: Partial<BordereauInput>) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

export const useBordereaux = create<BordereauxState>((set, get) => ({
  list: [],
  loading: false,

  fetchList: async () => {
    // [mock] Le registre fictif n'est chargé qu'une fois : les ajouts faits dans la page restent jusqu'au rechargement.
    if (BORDEREAUX_MOCK_ACTIF) return set({ list: get().list.length > 0 ? get().list : bordereauxMock(), loading: false });
    set({ loading: true });
    try {
      const list = await api.get<Bordereau[]>("/bordereaux");
      set({ list, loading: false });
    } catch (e) {
      set({ loading: false });
      fail(e);
    }
  },

  create: async (data) => {
    // [mock]
    if (BORDEREAUX_MOCK_ACTIF) {
      const now = new Date().toISOString();
      const b: Bordereau = { ...data, id: idMock("bord"), creeLe: now, majLe: now, lignes: data.lignes.map((l, i) => ({ ...l, id: idMock("bord-l"), ordre: l.ordre ?? i + 1 })) };
      set((st) => ({ list: [b, ...st.list] }));
      return b;
    }
    try {
      const b = await api.post<Bordereau>("/bordereaux", data);
      set((st) => ({ list: [b, ...st.list] }));
      return b;
    } catch (e) {
      return fail(e);
    }
  },

  update: async (id, data) => {
    // [mock]
    if (BORDEREAUX_MOCK_ACTIF) {
      return set((st) => ({
        list: st.list.map((x) => (x.id === id ? { ...x, ...data, lignes: data.lignes ? data.lignes.map((l, i) => ({ ...l, id: idMock("bord-l"), ordre: l.ordre ?? i + 1 })) : x.lignes, majLe: new Date().toISOString() } : x)),
      }));
    }
    try {
      const b = await api.patch<Bordereau>(`/bordereaux/${id}`, data);
      set((st) => ({ list: st.list.map((x) => (x.id === id ? b : x)) }));
    } catch (e) {
      fail(e);
    }
  },

  remove: async (id) => {
    if (BORDEREAUX_MOCK_ACTIF) return set((st) => ({ list: st.list.filter((x) => x.id !== id) })); // [mock]
    try {
      await api.del(`/bordereaux/${id}`);
      set((st) => ({ list: st.list.filter((x) => x.id !== id) }));
    } catch (e) {
      fail(e);
    }
  },
}));
