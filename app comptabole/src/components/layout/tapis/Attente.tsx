import { RotateCw } from "lucide-react";
import "./tapis.css";
import "./attente.css";

/*
 * Les écrans d'attente et de reprise, sur la table à cartes (docs/performance.md, règle 7) :
 * rien de l'ancien gabarit (squelettes gris, cercle qui tourne, bouton shadcn).
 */

/** Plein écran, avant l'arrivée de la session ou des données : un paquet de feuilles qu'on distribue. */
export function EcranAttente({ libelle }: { libelle: string }) {
  return (
    <div className="tt at-ecran" role="status" aria-live="polite">
      <div className="at-paquet" aria-hidden="true">
        <span className="at-feuille" />
        <span className="at-feuille" />
        <span className="at-feuille is-dessus" />
      </div>
      <p className="at-libelle">{libelle}</p>
    </div>
  );
}

/** Pendant l'ouverture d'un module : la place du titre, de la ligne de compte et des feuilles, déjà sur la table. */
export function TableEnAttente() {
  return (
    <div className="tt at-table" role="status" aria-busy="true">
      <span className="sr-only">Ouverture du module…</span>
      <div className="tt__large" aria-hidden="true">
        <span className="at-trait is-retour" />
        <span className="at-trait is-titre" />
        <span className="at-trait is-ligne" />
        <span className="at-trait is-outils" />
        <div className="at-feuilles">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

/** Plein écran, quand le serveur n'a pas répondu : une feuille qui dit quoi faire, et un seul geste. */
export function EcranReessayer({ titre, texte, onReessayer }: { titre: string; texte: string; onReessayer: () => void }) {
  return (
    <div className="tt at-ecran">
      <section className="at-avis" role="alert" aria-labelledby="at-avis-titre">
        <h1 id="at-avis-titre">{titre}</h1>
        <p>{texte}</p>
        <button type="button" className="at-b" onClick={onReessayer}>
          <RotateCw aria-hidden="true" />
          Réessayer
        </button>
      </section>
    </div>
  );
}
