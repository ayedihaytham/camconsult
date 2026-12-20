import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { create } from "zustand";
import { safeLocalStorage } from "@/lib/safeStorage";

/** « Reprendre » : la dernière page quittée (retenue d'une session à l'autre), pour y revenir d'un clic depuis la barre du haut. */
const CLE = "cc.reprise.v1";
/** Le dernier module quitté (une page d'une autre section que celle où l'on est), pour le bouton du rail (20/12/2026). */
const CLE_MODULE = "cc.reprise.module.v1";
export const sectionDe = (chemin: string) => chemin.split("?")[0].split("/").filter(Boolean)[0] ?? "";

function lire(cle = CLE): string | null {
  const v = safeLocalStorage.getItem(cle);
  return v && v.startsWith("/") && v !== "/" && !v.startsWith("/login") ? v : null;
}

interface RepriseState {
  chemin: string | null;
  /** Dernier module quitté pour un autre module. */
  module: string | null;
  noter: (chemin: string) => void;
  noterModule: (chemin: string) => void;
}

export const useReprise = create<RepriseState>((set) => ({
  chemin: lire(),
  module: lire(CLE_MODULE),
  noter: (chemin) => {
    if (chemin === "/" || chemin.startsWith("/login") || chemin.startsWith("/activation")) return;
    safeLocalStorage.setItem(CLE, chemin);
    set({ chemin });
  },
  noterModule: (chemin) => {
    if (chemin === "/" || chemin.startsWith("/login") || chemin.startsWith("/activation")) return;
    safeLocalStorage.setItem(CLE_MODULE, chemin);
    set({ module: chemin });
  },
}));

/** À monter une fois dans l'application : retient la page que l'on vient de quitter. */
export function useSuiviReprise() {
  const { pathname, search } = useLocation();
  const precedent = useRef<string | null>(null);
  useEffect(() => {
    const courant = pathname + search;
    if (precedent.current && precedent.current !== courant) {
      useReprise.getState().noter(precedent.current);
      // Changement de module (pas l'accueil) : la page quittée devient « le module précédent ».
      if (sectionDe(precedent.current) && sectionDe(precedent.current) !== sectionDe(courant)) useReprise.getState().noterModule(precedent.current);
    }
    precedent.current = courant;
  }, [pathname, search]);
}
