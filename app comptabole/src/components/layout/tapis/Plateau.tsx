import type { ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import "./tapis.css";

export interface PointATraiter {
  cle: string;
  /** Ce dont il s'agit, en gras (client, fournisseur, libellé du relevé). */
  quoi: ReactNode;
  /** La phrase qui dit ce qui manque. */
  detail: ReactNode;
  /** L'action, une seule de préférence : l'étape suivante. */
  actions?: ReactNode;
}

/**
 * Le plateau « À traiter » (section 11, « plus léger ») : en haut d'un module, le seul endroit où attend son travail ;
 * une ligne par point, une phrase, une action.
 */
export function PlateauATraiter({ points, libelle = "À traiter", dataTour }: { points: PointATraiter[]; libelle?: string; dataTour?: string }) {
  if (points.length === 0) return null;
  return (
    <section className="pl-plateau" aria-label={libelle} data-tour={dataTour}>
      <span className="pl-plateau__signe" aria-hidden="true">
        <TriangleAlert />
      </span>
      <div className="pl-plateau__corps">
        <h2>
          {libelle}, {points.length}
        </h2>
        <ul>
        {points.map((p) => (
          <li key={p.cle}>
            <p>
              <b>{p.quoi}</b> <span>{p.detail}</span>
            </p>
            {p.actions && <div className="pl-plateau__actions">{p.actions}</div>}
          </li>
        ))}
        </ul>
      </div>
    </section>
  );
}
