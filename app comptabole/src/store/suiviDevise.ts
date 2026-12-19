import { create } from "zustand";
import { toast } from "sonner";
import { api, ApiError } from "@/lib/api";
import type {
  SuiviDevise,
  SuiviDeviseFull,
  SuiviDeviseLot,
  SuiviDeviseFacture,
  SuiviDeviseMouvement,
  SuiviDeviseSansFacture,
  SuiviDeviseStockClient,
  SuiviDeviseStockVente,
  SyntheseDevise,
} from "@/types";

function fail(err: unknown): never {
  toast.error(err instanceof ApiError ? err.message : "Opération impossible");
  throw err;
}

/** Ligne de la liste : la fiche + solde et total ventes déjà calculés
 * (voir GET /suivi-devise côté serveur). */
export type SuiviDeviseResume = SuiviDevise & {
  solde: number;
  totalVentes: number;
  stockAReprendre?: number;
  /** Pour le volet du registre. */
  nbFactures?: number;
  totalReglements?: number;
  dernierReglement?: string | null;
  apercu?: {
    factures: { nFacture: string; dateFacture: string | null; montantTotal: number; reste: number }[];
    reglements: { date: string | null; libelle: string; montant: number }[];
  };
};

/** La ligne de liste d'une fiche, recalculée depuis la fiche complète renvoyée par le serveur. */
function resumeDe(full: SuiviDeviseFull, avant?: SuiviDeviseResume): SuiviDeviseResume {
  const { lots: _l, factures, mouvements, totalVentesLots: _v, totalCharges: _c, totalAvoir: _a, totalEcartsLots: _e, ...fiche } = full;
  const dates = mouvements.filter((m) => m.type === "reglement" && m.date).map((m) => m.date as string).sort();
  return { ...avant, ...fiche, nbFactures: factures.length, dernierReglement: dates.at(-1) ?? null };
}

/** Garde la ligne de la liste alignée sur la fiche ouverte après chaque geste. */
const avecCourant = (list: SuiviDeviseResume[], current: SuiviDeviseFull) => list.map((x) => (x.id === current.id ? resumeDe(current, x) : x));

export type LotInput = Omit<SuiviDeviseLot, "id" | "suiviId" | "ordre" | "ecart">;
export type FactureInput = Omit<
  SuiviDeviseFacture,
  "id" | "suiviId" | "ordre" | "mouvementStockId" | "achatNumFacture" | "achatDate" | "achatDevise" | "achatMontant" | "regle" | "reste"
>;
/** Un règlement peut être relié à un encaissement du suivi bancaire et réparti sur des factures de la fiche. */
export type MouvementInput = Omit<SuiviDeviseMouvement, "id" | "suiviId" | "ordre" | "mouvementBancaireId" | "banqueDate" | "banqueLibelle" | "automatique" | "affectations"> & {
  mouvementBancaireId?: string | null;
  affectations?: { factureId: string; montant: number }[];
};

interface SuiviDeviseState {
  list: SuiviDeviseResume[];
  loadingList: boolean;
  current: SuiviDeviseFull | null;
  loadingCurrent: boolean;
  /** Entrée du module : une ligne par société du périmètre. */
  synthese: SyntheseDevise[] | null;
  fetchSynthese: () => Promise<void>;

  fetchList: (societeId: string) => Promise<void>;
  clearList: () => void;
  create: (data: {
    societeId: string;
    client: string;
    exercice?: string;
    devise?: string;
    note?: string;
    soldeOuverture?: number;
  }) => Promise<SuiviDeviseFull>;
  update: (
    id: string,
    data: Partial<{
      client: string;
      exercice: string;
      devise: string;
      note: string;
      soldeOuverture: number;
    }>,
  ) => Promise<void>;
  remove: (id: string) => Promise<void>;

  fetchOne: (id: string) => Promise<void>;
  clearCurrent: () => void;

  addLot: (suiviId: string, data: LotInput) => Promise<void>;
  updateLot: (lotId: string, data: Partial<LotInput>) => Promise<void>;
  removeLot: (lotId: string) => Promise<void>;

  addFacture: (suiviId: string, data: FactureInput) => Promise<void>;
  /** Ajoute plusieurs factures en une fois (import Excel) — vient s'ajouter
   * aux factures existantes, ne les remplace jamais. */
  importFactures: (suiviId: string, data: FactureInput[]) => Promise<void>;
  /** Clients de la gestion de stock qui n'ont pas encore de fiche. */
  fetchStockClients: (societeId: string) => Promise<SuiviDeviseStockClient[]>;
  /** Ventes du stock sans n° de facture de vente (signalées, hors des fiches). */
  fetchSansFacture: (societeId: string) => Promise<SuiviDeviseSansFacture[]>;
  /** Rattache un nom de client du stock à une fiche : ses ventes y vont, maintenant et ensuite. Renvoie le nombre de ventes reprises. */
  rattacherClient: (suiviId: string, client: string) => Promise<number>;
  /** Ventes de la gestion de stock que la fiche peut encore reprendre (même client, devise et exercice). */
  fetchStockVentes: (suiviId: string) => Promise<SuiviDeviseStockVente[]>;
  /** Reprend des ventes du stock : une facture liée à chaque mouvement. */
  reprendreDuStock: (suiviId: string, mouvementIds: string[]) => Promise<void>;
  updateFacture: (factureId: string, data: Partial<FactureInput>) => Promise<void>;
  removeFacture: (factureId: string) => Promise<void>;

  addMouvement: (suiviId: string, data: MouvementInput) => Promise<void>;
  updateMouvement: (mouvementId: string, data: Partial<MouvementInput>) => Promise<void>;
  removeMouvement: (mouvementId: string) => Promise<void>;
}

export const useSuiviDevise = create<SuiviDeviseState>((set) => ({
  list: [],
  loadingList: false,
  current: null,
  loadingCurrent: false,
  synthese: null,

  fetchSynthese: async () => {
    try {
      set({ synthese: await api.get<SyntheseDevise[]>("/suivi-devise/synthese") });
    } catch (e) {
      set({ synthese: [] });
      fail(e);
    }
  },

  fetchList: async (societeId) => {
    set({ loadingList: true });
    try {
      const list = await api.get<SuiviDeviseResume[]>(`/suivi-devise?societeId=${societeId}`);
      set({ list, loadingList: false });
    } catch (e) {
      set({ loadingList: false });
      fail(e);
    }
  },

  clearList: () => set({ list: [] }),

  create: async (data) => {
    try {
      const full = await api.post<SuiviDeviseFull>("/suivi-devise", data);
      set((st) => ({
        list: [resumeDe(full), ...st.list],
      }));
      return full;
    } catch (e) {
      return fail(e);
    }
  },

  update: async (id, data) => {
    try {
      const full = await api.patch<SuiviDeviseFull>(`/suivi-devise/${id}`, data);
      set((st) => ({
        list: st.list.map((x) => (x.id === id ? resumeDe(full, x) : x)),
        current: st.current && st.current.id === id ? full : st.current,
      }));
    } catch (e) {
      fail(e);
    }
  },

  remove: async (id) => {
    try {
      await api.del(`/suivi-devise/${id}`);
      set((st) => ({ list: st.list.filter((x) => x.id !== id), current: st.current?.id === id ? null : st.current }));
    } catch (e) {
      fail(e);
    }
  },

  fetchOne: async (id) => {
    set({ loadingCurrent: true });
    try {
      const current = await api.get<SuiviDeviseFull>(`/suivi-devise/${id}`);
      set((st) => ({ current, loadingCurrent: false, list: avecCourant(st.list, current) }));
    } catch (e) {
      set({ loadingCurrent: false });
      fail(e);
    }
  },

  clearCurrent: () => set({ current: null }),

  addLot: async (suiviId, data) => {
    try {
      const current = await api.post<SuiviDeviseFull>(`/suivi-devise/${suiviId}/lots`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  updateLot: async (lotId, data) => {
    try {
      const current = await api.patch<SuiviDeviseFull>(`/suivi-devise/lots/${lotId}`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  removeLot: async (lotId) => {
    try {
      const current = await api.del<SuiviDeviseFull>(`/suivi-devise/lots/${lotId}`);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },

  addFacture: async (suiviId, data) => {
    try {
      const current = await api.post<SuiviDeviseFull>(`/suivi-devise/${suiviId}/factures`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  importFactures: async (suiviId, data) => {
    try {
      const current = await api.post<SuiviDeviseFull>(`/suivi-devise/${suiviId}/factures/import`, {
        factures: data,
      });
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  fetchStockClients: async (societeId) => {
    try {
      return await api.get<SuiviDeviseStockClient[]>(`/suivi-devise/stock-clients?societeId=${societeId}`);
    } catch (e) {
      return fail(e);
    }
  },
  fetchSansFacture: async (societeId) => {
    try {
      return await api.get<SuiviDeviseSansFacture[]>(`/suivi-devise/stock-sans-facture?societeId=${societeId}`);
    } catch (e) {
      return fail(e);
    }
  },
  rattacherClient: async (suiviId, client) => {
    try {
      const r = await api.post<{ reprises: number; fiche: SuiviDeviseFull }>(`/suivi-devise/${suiviId}/rattacher`, { client });
      set((st) => ({ list: avecCourant(st.list, r.fiche), current: st.current?.id === r.fiche.id ? r.fiche : st.current }));
      return r.reprises;
    } catch (e) {
      return fail(e);
    }
  },
  fetchStockVentes: async (suiviId) => {
    try {
      return await api.get<SuiviDeviseStockVente[]>(`/suivi-devise/${suiviId}/stock-ventes`);
    } catch (e) {
      return fail(e);
    }
  },
  reprendreDuStock: async (suiviId, mouvementIds) => {
    try {
      const current = await api.post<SuiviDeviseFull>(`/suivi-devise/${suiviId}/factures/depuis-stock`, { mouvementIds });
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  updateFacture: async (factureId, data) => {
    try {
      const current = await api.patch<SuiviDeviseFull>(`/suivi-devise/factures/${factureId}`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  removeFacture: async (factureId) => {
    try {
      const current = await api.del<SuiviDeviseFull>(`/suivi-devise/factures/${factureId}`);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },

  addMouvement: async (suiviId, data) => {
    try {
      const current = await api.post<SuiviDeviseFull>(`/suivi-devise/${suiviId}/mouvements`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  updateMouvement: async (mouvementId, data) => {
    try {
      const current = await api.patch<SuiviDeviseFull>(`/suivi-devise/mouvements/${mouvementId}`, data);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
  removeMouvement: async (mouvementId) => {
    try {
      const current = await api.del<SuiviDeviseFull>(`/suivi-devise/mouvements/${mouvementId}`);
      set((st) => ({ current, list: avecCourant(st.list, current) }));
    } catch (e) {
      fail(e);
    }
  },
}));
