import type { ReactNode } from "react";
import { EcranAcces } from "@/components/auth/EcranAcces";

/** Habillage des écrans d'accès à une seule carte (mot de passe oublié, activation, mot de passe obligatoire) : la même table et la même
 * carte que la connexion. `cachet` pose une marque sur la carte quand l'étape est faite (« Envoyé »). Styles : src/pages/acces.css. */
export function FicheAcces({
  titre,
  texte,
  cachet,
  children,
  pied,
}: {
  titre: string;
  texte: ReactNode;
  cachet?: string;
  children: ReactNode;
  pied?: ReactNode;
}) {
  return (
    <EcranAcces>
      {cachet && (
        <span className="lc-solo__cachet" aria-hidden="true">
          {cachet}
        </span>
      )}
      <h1>{titre}</h1>
      <p className="lc-aide">{texte}</p>
      {children}
      {pied && <div className="lc-fiche__pied">{pied}</div>}
    </EcranAcces>
  );
}

/** Champ des écrans d'accès : étiquette au-dessus, le même champ que la connexion ; `trailing` se pose dans le champ. */
export function ChampAcces({ label, htmlFor, trailing, children }: { label: string; htmlFor: string; trailing?: ReactNode; children: ReactNode }) {
  return (
    <div className="lc-champ">
      <label htmlFor={htmlFor}>{label}</label>
      {trailing ? (
        <span className="lc-mdp">
          {children}
          {trailing}
        </span>
      ) : (
        children
      )}
    </div>
  );
}
