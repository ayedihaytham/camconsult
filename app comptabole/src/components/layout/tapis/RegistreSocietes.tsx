import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import "./registre.css";

/**
 * Le registre des sociétés (maquette W, section 20, choisie le 2026-12-19) : une rangée de verre par société, la même pour toutes
 * les listes « par société » (Apurement, Fournisseurs, Stock, Banque, Souches, Suivi devise, SWIFT, États financiers, Paie).
 * Initiales colorées, nom, code et détail ; au milieu la barre d'avancement ou l'élément propre au module ; le montant ; les pastilles.
 */

/** Une part de la barre d'avancement : nombre et ton (rouge, ambre, bleu, vert). */
export type PartBarre = { n: number; ton: "rouge" | "ambre" | "bleu" | "vert" };

const TEINTES = ["#c9563f", "#7c5cd6", "#2f9e6a", "#c78a1f", "#4f6bd8", "#2a93a8", "#b3602e", "#a04f8f"];

/** Deux lettres tirées du nom (sans « (démo) », SARL, SA…), une teinte stable tirée du code. */
export function initialesSociete(nom: string): string {
  const mots = nom
    .replace(/\(.*?\)/g, " ")
    .split(/[\s'’&-]+/)
    .filter((m) => /\p{L}/u.test(m) && !/^(sarl|sa|suarl|sas|ste|société|de|du|des|la|le|les|et)$/i.test(m));
  const lettres = mots.slice(0, 2).map((m) => m.match(/\p{L}/u)![0]);
  return (lettres.join("") || "?").toUpperCase();
}

export function teinte(cle: string): string {
  let h = 0;
  for (const c of cle) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TEINTES[h % TEINTES.length];
}

export function RegistreSocietes({ children, className, ...reste }: { children: ReactNode; className?: string; "aria-label"?: string; "data-tour"?: string }) {
  return (
    <ul className={cn("rg-liste", className)} {...reste}>
      {children}
    </ul>
  );
}

export function RangSociete({
  to,
  nom,
  code,
  detail,
  barre,
  barreTexte,
  milieu,
  sous,
  montant,
  puces,
  vide,
  className,
}: {
  to: string;
  nom: string;
  code?: string | null;
  detail?: ReactNode;
  /** Barre d'avancement (les parts à zéro sont ignorées). */
  barre?: PartBarre[];
  barreTexte?: ReactNode;
  /** À la place de la barre : l'élément propre au module (les mois de la banque). */
  milieu?: ReactNode;
  /** Sous la barre : un complément propre au module (les plus gros soldes des fournisseurs). */
  sous?: ReactNode;
  montant?: ReactNode;
  puces?: ReactNode;
  /** Société sans données dans ce module : rangée atténuée. */
  vide?: boolean;
  className?: string;
}) {
  const parts = (barre ?? []).filter((p) => p.n > 0);
  return (
    <li>
      <Link className={cn("rg-rang", vide && "is-vide", className)} to={to}>
        <span className="rg-nom">
          <span className="rg-ini" style={{ "--rg-teinte": teinte(code || nom) } as CSSProperties} aria-hidden="true">
            {initialesSociete(nom)}
          </span>
          <b>{nom}</b>
          <small>
            {code || "···"}
            {detail ? <> · {detail}</> : null}
          </small>
        </span>
        <span className="rg-milieu">
          {milieu ??
            (parts.length > 0 && (
              <>
                <span className="rg-barre" aria-hidden="true">
                  {parts.map((p, i) => (
                    <span key={i} className={`is-${p.ton}`} style={{ flexGrow: p.n }} />
                  ))}
                </span>
                {barreTexte && <small>{barreTexte}</small>}
              </>
            ))}
          {sous}
        </span>
        <span className="rg-montant">{montant}</span>
        <span className="rg-puces">{puces}</span>
        <ChevronRight className="rg-fleche" aria-hidden="true" />
      </Link>
    </li>
  );
}
