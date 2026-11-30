import type { ReactNode } from "react";
import { create } from "zustand";
import { ConfirmDialog } from "./ConfirmDialog";

interface Demande {
  titre: string;
  message?: ReactNode;
  sousTitre?: ReactNode;
  apercu?: ReactNode;
  confirmer?: string;
  resoudre: (ok: boolean) => void;
}

const useDemande = create<{ courante: Demande | null; poser: (d: Demande | null) => void }>((set) => ({
  courante: null,
  poser: (courante) => set({ courante }),
}));

/**
 * Demande une confirmation avant une suppression, depuis n'importe quel écran (même fenêtre que ConfirmDialog).
 * Résout `true` si l'utilisateur confirme, `false` s'il annule ou ferme.
 */
export function demanderConfirmation(options: { titre: string; message?: ReactNode; sousTitre?: ReactNode; apercu?: ReactNode; confirmer?: string }): Promise<boolean> {
  return new Promise((resoudre) => {
    // Une demande encore ouverte est considérée comme annulée.
    useDemande.getState().courante?.resoudre(false);
    useDemande.getState().poser({ ...options, resoudre });
  });
}

/** Fenêtre de confirmation commune, montée une seule fois dans App. */
export function ConfirmationGlobale() {
  const courante = useDemande((s) => s.courante);
  const poser = useDemande((s) => s.poser);
  return (
    <ConfirmDialog
      open={Boolean(courante)}
      onOpenChange={(open) => {
        if (!open && courante) {
          courante.resoudre(false);
          poser(null);
        }
      }}
      title={courante?.titre ?? ""}
      description={courante?.message}
      sousTitre={courante?.sousTitre}
      apercu={courante?.apercu}
      confirmLabel={courante?.confirmer ?? "Supprimer"}
      destructive
      onConfirm={() => {
        if (courante) {
          courante.resoudre(true);
          poser(null);
        }
      }}
    />
  );
}
