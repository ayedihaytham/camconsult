import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type { CompteBancaire, EtatBanque, SyntheseBanque } from "@/types";
import type { MouvementImport } from "@/lib/banque";

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

export type CompteInput = Omit<CompteBancaire, "id">;
export type MouvementInput = MouvementImport;
export type EnCoursInput = { designation: string; debit: number; credit: number };
/** Soldes réels et opérations en cours des mois lus dans un classeur : posés avec l'import. */
export interface ImportMensuel {
  releves: { mois: string; soldeReel: number | null }[];
  enCours: (EnCoursInput & { mois: string })[];
}

interface BanqueState extends EtatBanque {
  loading: boolean;
  /** Nombre d'actions (enregistrement, import…) en cours : allume la barre fine de chargement. */
  occupe: number;
  /** Situation bancaire de chaque société (page de choix), et si elle est arrivée. */
  synthese: Record<string, SyntheseBanque>;
  syntheseChargee: boolean;
  fetchSynthese: () => Promise<void>;
  fetchEtat: (societeId: string) => Promise<void>;
  clear: () => void;
  createCompte: (societeId: string, data: CompteInput) => Promise<void>;
  updateCompte: (id: string, data: CompteInput) => Promise<void>;
  removeCompte: (id: string) => Promise<void>;
  addMouvement: (compteId: string, data: MouvementInput) => Promise<void>;
  /** Importe un relevé : renvoie le nombre de mouvements créés et ignorés (déjà présents). */
  importMouvements: (compteId: string, mouvements: MouvementInput[], mensuel?: ImportMensuel) => Promise<{ importes: number; ignores: number }>;
  /** Solde réel de la banque en fin de mois (celui du relevé) et note du mois. */
  saveReleve: (compteId: string, mois: string, soldeReel: number | null, note?: string) => Promise<void>;
  addEnCours: (compteId: string, mois: string, data: EnCoursInput) => Promise<void>;
  updateEnCours: (id: string, data: EnCoursInput) => Promise<void>;
  removeEnCours: (id: string) => Promise<void>;
  /** Marque ou démarque une ligne « à revoir ». */
  marquerARevoir: (id: string, aRevoir: boolean, note?: string) => Promise<void>;
  /** Défait le rapprochement automatique d'une ligne (règlement fournisseur ou client créé depuis la banque). */
  defaireAuto: (id: string) => Promise<void>;
  /** Relie des paires de lignes comme les deux jambes d'un même change. */
  lierChanges: (paires: { a: string; b: string }[]) => Promise<void>;
  delierChange: (id: string) => Promise<void>;
  /** Remplace la liste des changes qui ont converti un encaissement en devise (part en devise de chacun). */
  convertirEncaissement: (id: string, conversions: { changeId: string; montant: number }[]) => Promise<void>;
  updateMouvement: (id: string, data: MouvementInput) => Promise<void>;
  removeMouvement: (id: string) => Promise<void>;
}

const vide: EtatBanque = { comptes: [], mouvements: [], releves: [], enCours: [] };

export const useBanque = create<BanqueState>((set) => {
  const run = async (action: () => Promise<EtatBanque>) => {
    set((s) => ({ occupe: s.occupe + 1 }));
    try {
      const { comptes, mouvements, releves, enCours } = await action();
      set({ comptes, mouvements, releves, enCours });
    } catch (e) {
      fail(e);
    } finally {
      set((s) => ({ occupe: s.occupe - 1 }));
    }
  };
  return {
    ...vide,
    loading: false,
    occupe: 0,
    synthese: {},
    syntheseChargee: false,
    fetchSynthese: async () => {
      try {
        const liste = await api.get<SyntheseBanque[]>("/banque/synthese");
        set({ synthese: Object.fromEntries(liste.map((x) => [x.societeId, x])), syntheseChargee: true });
      } catch (e) {
        set({ syntheseChargee: true });
        fail(e);
      }
    },
    fetchEtat: async (societeId) => {
      set({ loading: true });
      try {
        set({ ...(await api.get<EtatBanque>(`/banque?societeId=${societeId}`)), loading: false });
      } catch (e) {
        set({ loading: false });
        fail(e);
      }
    },
    clear: () => set(vide),
    createCompte: (societeId, data) => run(() => api.post<EtatBanque>("/banque/comptes", { ...data, societeId })),
    updateCompte: (id, data) => run(() => api.patch<EtatBanque>(`/banque/comptes/${id}`, data)),
    removeCompte: (id) => run(() => api.del<EtatBanque>(`/banque/comptes/${id}`)),
    addMouvement: (compteId, data) => run(() => api.post<EtatBanque>(`/banque/comptes/${compteId}/mouvements`, data)),
    importMouvements: async (compteId, mouvements, mensuel) => {
      set((s) => ({ occupe: s.occupe + 1 }));
      try {
        const r = await api.post<EtatBanque & { importes: number; ignores: number }>(`/banque/comptes/${compteId}/import`, { mouvements, ...(mensuel ?? {}) });
        set({ comptes: r.comptes, mouvements: r.mouvements, releves: r.releves, enCours: r.enCours });
        return { importes: r.importes, ignores: r.ignores };
      } catch (e) {
        return fail(e);
      } finally {
        set((s) => ({ occupe: s.occupe - 1 }));
      }
    },
    saveReleve: (compteId, mois, soldeReel, note = "") => run(() => api.put<EtatBanque>(`/banque/comptes/${compteId}/mois/${mois}`, { soldeReel, note })),
    addEnCours: (compteId, mois, data) => run(() => api.post<EtatBanque>(`/banque/comptes/${compteId}/mois/${mois}/en-cours`, data)),
    updateEnCours: (id, data) => run(() => api.patch<EtatBanque>(`/banque/en-cours/${id}`, data)),
    removeEnCours: (id) => run(() => api.del<EtatBanque>(`/banque/en-cours/${id}`)),
    marquerARevoir: (id, aRevoir, note) => run(() => api.patch<EtatBanque>(`/banque/mouvements/${id}/revoir`, { aRevoir, ...(note === undefined ? {} : { note }) })),
    defaireAuto: (id) => run(() => api.post<EtatBanque>(`/banque/mouvements/${id}/defaire-auto`, {})),
    lierChanges: (paires) => run(() => api.post<EtatBanque>("/banque/changes-lies", { paires })),
    delierChange: (id) => run(() => api.del<EtatBanque>(`/banque/mouvements/${id}/change-lie`)),
    convertirEncaissement: (id, conversions) => run(() => api.post<EtatBanque>(`/banque/mouvements/${id}/conversions`, { conversions })),
    updateMouvement: (id, data) => run(() => api.patch<EtatBanque>(`/banque/mouvements/${id}`, data)),
    removeMouvement: (id) => run(() => api.del<EtatBanque>(`/banque/mouvements/${id}`)),
  };
});
