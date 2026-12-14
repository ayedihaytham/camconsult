import { lazy, Suspense, type ReactNode } from "react";
import { create } from "zustand";

export interface DemandeConfirmation {
  titre: string;
  message?: ReactNode;
  sousTitre?: ReactNode;
  apercu?: ReactNode;
  confirmer?: string;
  resoudre: (ok: boolean) => void;
}

export const useDemandeConfirmation = create<{ courante: DemandeConfirmation | null; poser: (d: DemandeConfirmation | null) => void }>((set) => ({
  courante: null,
  poser: (courante) => set({ courante }),
}));

/**
 * Demande une confirmation avant une suppression, depuis n'importe quel écran (carte « Confirmer » de la table).
 * Résout `true` si l'utilisateur confirme, `false` s'il annule ou ferme.
 */
export function demanderConfirmation(options: { titre: string; message?: ReactNode; sousTitre?: ReactNode; apercu?: ReactNode; confirmer?: string }): Promise<boolean> {
  return new Promise((resoudre) => {
    // Une demande encore ouverte est considérée comme annulée.
    useDemandeConfirmation.getState().courante?.resoudre(false);
    useDemandeConfirmation.getState().poser({ ...options, resoudre });
  });
}

// La carte (et ses styles) ne se charge qu'à la première demande : rien de plus au démarrage de l'application.
const CarteConfirmation = lazy(() => import("./CarteConfirmation"));

/** Fenêtre de confirmation commune, montée une seule fois dans App. */
export function ConfirmationGlobale() {
  const courante = useDemandeConfirmation((s) => s.courante);
  if (!courante) return null;
  return (
    <Suspense fallback={null}>
      <CarteConfirmation demande={courante} />
    </Suspense>
  );
}
