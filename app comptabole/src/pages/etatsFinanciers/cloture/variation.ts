import { create } from "zustand";
import { persist } from "zustand/middleware";

/** Colonne « Variation » des bilans et de l'état de résultat : affichée seulement si on la demande (22/12/2026), choix gardé. */
export const useVariation = create<{ visible: boolean; basculer: () => void }>()(
  persist((set) => ({ visible: false, basculer: () => set((s) => ({ visible: !s.visible })) }), { name: "ef-variation" }),
);
