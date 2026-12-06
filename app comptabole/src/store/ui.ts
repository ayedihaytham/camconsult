import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { safeLocalStorage } from "@/lib/safeStorage";
import { enregistrerTheme, lireTheme, type ThemeId } from "@/lib/theme";

interface UiState {
  /** Sommaire plein écran (liste de tous les modules) ouvert : jamais persisté. */
  sommaireOpen: boolean;
  setSommaireOpen: (v: boolean) => void;

  /** Palette de couleurs de l'interface (stockée à part, voir src/lib/theme.ts). */
  theme: ThemeId;
  setTheme: (id: ThemeId) => void;

  /** « Aller à… » (Ctrl K) ouvert : jamais persisté. */
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;

  /** La page affiche la rangée Exercice dans son propre bandeau : la rangée globale du haut s'efface. Jamais persisté. */
  bandeauIntegre: number;
  ajusterBandeauIntegre: (delta: number) => void;

  /** Page ouverte avant la page actuelle (chemin + paramètres), pour un bouton « Retour à … ». Jamais persisté. */
  pagePrecedente: string | null;
  pageActuelle: string | null;
  noterPage: (pathname: string, search: string) => void;

  /** Compteur global de messages non lus (badge sidenav) */
  unreadMessages: number;
  setUnreadMessages: (n: number) => void;
}

export const useUi = create<UiState>()(
  persist(
    (set, get) => ({
      sommaireOpen: false,
      setSommaireOpen: (v) => set({ sommaireOpen: v }),

      theme: typeof window === "undefined" ? "registre" : lireTheme(),
      setTheme: (id) => {
        enregistrerTheme(id);
        set({ theme: id });
      },

      paletteOpen: false,
      setPaletteOpen: (v) => set({ paletteOpen: v }),

      bandeauIntegre: 0,
      ajusterBandeauIntegre: (delta) => set((s) => ({ bandeauIntegre: Math.max(0, s.bandeauIntegre + delta) })),

      pagePrecedente: null,
      pageActuelle: null,
      noterPage: (pathname, search) => {
        const actuelle = get().pageActuelle;
        const chemin = pathname + search;
        if (actuelle === chemin) return;
        // Même page avec d'autres paramètres (onglet, filtre) : la page précédente ne change pas.
        if (actuelle && actuelle.split("?")[0] === pathname) return set({ pageActuelle: chemin });
        set({ pagePrecedente: actuelle, pageActuelle: chemin });
      },

      unreadMessages: 0,
      setUnreadMessages: (n) => set({ unreadMessages: n }),
    }),
    {
      name: "cabinet-ui",
      storage: createJSONStorage(() => safeLocalStorage),
      // Rien d'autre à garder entre deux visites (la palette a sa propre clé).
      partialize: () => ({}),
    },
  ),
);
