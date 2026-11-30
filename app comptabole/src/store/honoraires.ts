import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { HonoraireLigne, HonoraireRecapClient } from "@/types";
// [mock] Données fictives de test (désactivées par défaut) — voir src/mocks/honoraires.ts.
import { estLigneMock, estSocieteMock, HONORAIRES_MOCK_ACTIF, honorairesLignesMock, honorairesRecapMock } from "@/mocks/honoraires";

// [mock] Les données fictives ne sont jamais envoyées au serveur : toute modification est refusée avec un message.
function refusMock(): never {
  toast.info("Données de démonstration : modification désactivée.");
  throw new Error("Données de démonstration");
}

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

export type HonoraireLigneInput = Omit<
  HonoraireLigne,
  "id" | "ordre" | "total" | "solde" | "creeLe" | "majLe" | "aPiece" | "pieceNom" | "pieceFormat" | "pieceTaille"
> & {
  pieceNom?: string;
  pieceFormat?: string;
  pieceTaille?: string;
  /** absent = pièce inchangée, null = retirée, chaîne = nouveau fichier (data URL) */
  pieceDataUrl?: string | null;
};

interface HonorairesState {
  list: HonoraireLigne[];
  loading: boolean;
  /** Récapitulatif de tous les clients (un seul appel). */
  recap: HonoraireRecapClient[];
  loadingRecap: boolean;
  fetchRecap: () => Promise<void>;

  fetchList: (societeId: string) => Promise<void>;
  clear: () => void;
  create: (data: HonoraireLigneInput) => Promise<void>;
  /** Ajoute plusieurs lignes (import Excel) sans remplacer les existantes. */
  importLignes: (
    societeId: string,
    lignes: Omit<HonoraireLigneInput, "societeId">[],
  ) => Promise<void>;
  update: (id: string, data: Partial<HonoraireLigneInput>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Contenu de la pièce jointe d'une ligne (chargé à la demande). */
  fetchPiece: (id: string) => Promise<{ nom: string; dataUrl: string }>;
}

export const useHonoraires = create<HonorairesState>((set) => ({
  list: [],
  loading: false,
  recap: [],
  loadingRecap: false,

  fetchRecap: async () => {
    // [mock]
    if (HONORAIRES_MOCK_ACTIF) {
      set({ recap: honorairesRecapMock(), loadingRecap: false });
      return;
    }
    set({ loadingRecap: true });
    try {
      set({ recap: await api.get<HonoraireRecapClient[]>("/honoraires/recap"), loadingRecap: false });
    } catch (e) {
      set({ loadingRecap: false });
      fail(e);
    }
  },

  fetchList: async (societeId) => {
    // [mock]
    if (HONORAIRES_MOCK_ACTIF && estSocieteMock(societeId)) {
      set({ list: honorairesLignesMock(societeId), loading: false });
      return;
    }
    set({ loading: true });
    try {
      const list = await api.get<HonoraireLigne[]>(
        `/honoraires?societeId=${societeId}`,
      );
      set({ list, loading: false });
    } catch (e) {
      set({ loading: false });
      fail(e);
    }
  },

  clear: () => set({ list: [] }),

  create: async (data) => {
    if (estSocieteMock(data.societeId)) return refusMock(); // [mock]
    try {
      const list = await api.post<HonoraireLigne[]>("/honoraires", data);
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  fetchPiece: async (id) => {
    if (estLigneMock(id)) throw new Error("Aucune pièce jointe sur une ligne de démonstration"); // [mock]
    try {
      return await api.get<{ nom: string; dataUrl: string }>(`/honoraires/${id}/piece`);
    } catch (e) {
      return fail(e);
    }
  },

  importLignes: async (societeId, lignes) => {
    if (estSocieteMock(societeId)) return refusMock(); // [mock]
    try {
      const list = await api.post<HonoraireLigne[]>("/honoraires/import", { societeId, lignes });
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  update: async (id, data) => {
    if (estLigneMock(id)) return refusMock(); // [mock]
    try {
      const list = await api.patch<HonoraireLigne[]>(`/honoraires/${id}`, data);
      set({ list });
    } catch (e) {
      fail(e);
    }
  },

  remove: async (id) => {
    if (estLigneMock(id)) return refusMock(); // [mock]
    try {
      const list = await api.del<HonoraireLigne[]>(`/honoraires/${id}`);
      set({ list });
    } catch (e) {
      fail(e);
    }
  },
}));
