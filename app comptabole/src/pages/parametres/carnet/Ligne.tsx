import { type ReactNode } from "react";

/** Une ligne des paramètres : ce que c'est, sa valeur actuelle, un seul geste ; le formulaire s'ouvre dessous. */
export function Ligne({ titre, valeur, aide, aFaire, geste, principal, ouvert, bloque, onBasculer, bouton, children }: {
  titre: string;
  valeur?: ReactNode;
  aide?: ReactNode;
  aFaire?: boolean;
  /** Texte du bouton qui ouvre le formulaire ; sans lui (ni `bouton`), la ligne est en lecture seule. */
  geste?: string;
  principal?: boolean;
  ouvert?: boolean;
  bloque?: boolean;
  onBasculer?: () => void;
  /** Un bouton qui agit tout de suite, à la place du geste qui ouvre. */
  bouton?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="pm-ligne">
      <h2>
        {titre}
        {aFaire && <span className="efq-ton is-ambre">À faire</span>}
      </h2>
      <div className="pm-ligne__valeur">
        {valeur && <span>{valeur}</span>}
        {aide && !ouvert && <small>{aide}</small>}
      </div>
      {bouton ? (
        <div className="pm-ligne__geste">{bouton}</div>
      ) : geste ? (
        <div className="pm-ligne__geste">
          <button type="button" className={principal && !ouvert ? "efq-b is-vif" : "efq-b"} aria-expanded={Boolean(ouvert)} aria-label={`${ouvert ? "Fermer" : geste} : ${titre}`} disabled={bloque} onClick={onBasculer}>
            {ouvert ? "Fermer" : geste}
          </button>
        </div>
      ) : null}
      {ouvert && <div className="pm-ligne__form">{children}</div>}
    </div>
  );
}
