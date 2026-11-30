import { useCallback, useEffect, useRef, useState, type MouseEvent } from "react";
import { createPortal } from "react-dom";

type Apercu = { texte: string; haut: number; gauche: number; largeur: number; hauteur: number };

/** Délai avant de retirer le flou : le temps de passer d'une cellule longue à la suivante sans que le fond clignote. */
const DELAI_FERMETURE = 160;
/** Temps de pose du pointeur avant d'ouvrir l'aperçu : un simple passage de la souris ne floute rien. */
const DELAI_OUVERTURE = 650;

/**
 * Aperçu au survol d'une cellule de saisie dont le texte est coupé : le fond se floute et la valeur complète
 * s'affiche au-dessus de la cellule. En passant d'une cellule longue à une autre, le fond reste flou et seule
 * la bulle change ; il disparaît quand le pointeur quitte les cellules longues.
 * Rien ne s'affiche pendant la saisie (cellule active) ni quand le texte tient dans la cellule.
 */
export function useApercuCellule() {
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const minuterie = useRef<number | null>(null);
  const ouverture = useRef<number | null>(null);
  const ouvert = useRef(false);
  ouvert.current = apercu !== null;

  const annulerOuverture = useCallback(() => {
    if (ouverture.current !== null) {
      window.clearTimeout(ouverture.current);
      ouverture.current = null;
    }
  }, []);

  const annulerFermeture = useCallback(() => {
    if (minuterie.current !== null) {
      window.clearTimeout(minuterie.current);
      minuterie.current = null;
    }
  }, []);

  const fermer = useCallback(() => {
    annulerFermeture();
    annulerOuverture();
    setApercu(null);
  }, [annulerFermeture, annulerOuverture]);

  const fermerBientot = useCallback(() => {
    annulerOuverture();
    annulerFermeture();
    minuterie.current = window.setTimeout(() => {
      minuterie.current = null;
      setApercu(null);
    }, DELAI_FERMETURE);
  }, [annulerFermeture, annulerOuverture]);

  const onMouseEnter = useCallback(
    (e: MouseEvent<HTMLInputElement>) => {
      const el = e.currentTarget;
      if (el.type === "date" || document.activeElement === el || !el.value || el.scrollWidth <= el.clientWidth + 1) return;
      annulerFermeture();
      annulerOuverture();
      const montrer = () => {
        ouverture.current = null;
        // Entre-temps la cellule a pu être activée pour la saisie.
        if (document.activeElement === el || !el.isConnected) return;
        const r = el.getBoundingClientRect();
        setApercu({ texte: el.value, haut: r.top, gauche: r.left, largeur: r.width, hauteur: r.height });
      };
      // Aperçu déjà ouvert (passage d'une cellule longue à l'autre) : la bulle change tout de suite.
      if (ouvert.current) montrer();
      else ouverture.current = window.setTimeout(montrer, DELAI_OUVERTURE);
    },
    [annulerFermeture, annulerOuverture],
  );

  // Défilement, saisie au clavier ou fenêtre redimensionnée : l'aperçu ne suit pas, on le ferme.
  useEffect(() => {
    if (!apercu) return;
    window.addEventListener("scroll", fermer, true);
    window.addEventListener("resize", fermer);
    window.addEventListener("keydown", fermer);
    return () => {
      window.removeEventListener("scroll", fermer, true);
      window.removeEventListener("resize", fermer);
      window.removeEventListener("keydown", fermer);
    };
  }, [apercu, fermer]);

  useEffect(() => () => { annulerFermeture(); annulerOuverture(); }, [annulerFermeture, annulerOuverture]);

  const proprietes = { onMouseEnter, onMouseLeave: fermerBientot, onMouseDown: fermer };

  const largeurMax = Math.min(460, window.innerWidth - 24);
  const largeur = apercu ? Math.max(apercu.largeur, Math.min(largeurMax, apercu.texte.length * 8 + 32)) : 0;
  const gauche = apercu ? Math.max(12, Math.min(apercu.gauche, window.innerWidth - largeur - 12)) : 0;

  // Le fond reste monté tant qu'un aperçu est ouvert ; seule la bulle est remplacée (clé = position de la cellule).
  const rendu = apercu
    ? createPortal(
        <div aria-hidden="true" className="apercu-cellule">
          <div className="apercu-cellule__fond" />
          <div
            key={`${apercu.haut}:${apercu.gauche}`}
            className="apercu-cellule__bulle"
            style={{ top: apercu.haut - 4, left: gauche, width: largeur, minHeight: apercu.hauteur + 8 }}
          >
            {apercu.texte}
          </div>
        </div>,
        document.body,
      )
    : null;

  return { proprietes, rendu };
}
