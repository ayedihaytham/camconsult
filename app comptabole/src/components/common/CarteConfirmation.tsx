import { Confirmer } from "@/pages/etatsFinanciers/cloture/pieces";
import { useDemandeConfirmation, type DemandeConfirmation } from "./ConfirmationGlobale";

/** La demande ouverte, sur la carte « Confirmer » de la table : Annuler (ou fermer) résout `false`, l'action résout `true`. */
export default function CarteConfirmation({ demande }: { demande: DemandeConfirmation }) {
  const terminer = (ok: boolean) => {
    // Une demande déjà remplacée ou résolue ne se ferme pas une seconde fois.
    if (useDemandeConfirmation.getState().courante !== demande) return;
    demande.resoudre(ok);
    useDemandeConfirmation.getState().poser(null);
  };
  return (
    <Confirmer
      titre={demande.titre}
      texte={
        <>
          {demande.message}
          {demande.sousTitre && <span className="block">{demande.sousTitre}</span>}
          {demande.apercu && <span className="block">{demande.apercu}</span>}
        </>
      }
      action={demande.confirmer ?? "Supprimer"}
      onOui={() => terminer(true)}
      onFermer={() => terminer(false)}
    />
  );
}
