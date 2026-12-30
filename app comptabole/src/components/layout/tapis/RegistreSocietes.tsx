import { Children, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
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

/** La liste, paginée cinq par cinq (2026-12-21) ; `parPage={0}` l'affiche d'un bloc. Une recherche qui change le nombre de sociétés ramène à la page 1. */
export function RegistreSocietes({ children, className, parPage = SOCIETES_PAR_PAGE, ...reste }: { children: ReactNode; className?: string; parPage?: number; "aria-label"?: string; "data-tour"?: string }) {
  const rangs = Children.toArray(children);
  const total = rangs.length;
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [total]);
  const pages = parPage > 0 ? Math.max(1, Math.ceil(total / parPage)) : 1;
  const p = Math.min(page, pages - 1);
  return (
    <>
      <ul className={cn("rg-liste", className)} {...reste}>
        {parPage > 0 ? rangs.slice(p * parPage, (p + 1) * parPage) : rangs}
      </ul>
      {parPage > 0 && <PagesRegistre page={p} total={total} parPage={parPage} onPage={setPage} />}
    </>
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

/** Pages du registre : nombre de sociétés par page (Paie, 2026-12-21 : cinq par cinq). */
export const SOCIETES_PAR_PAGE = 5;

/** Numéros affichés : tous jusqu'à sept pages ; au-delà, la première, la dernière et les voisines de la page ouverte. */
function numeros(page: number, pages: number): (number | null)[] {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i);
  const debut = Math.max(1, Math.min(page - 1, pages - 4));
  const milieu = [debut, debut + 1, debut + 2];
  return [0, ...(debut > 1 ? [null] : []), ...milieu, ...(debut + 3 < pages - 1 ? [null] : []), pages - 1];
}

/** La barre de pages sous le registre : « 1 à 5 sur 12 sociétés » et les numéros ; rien quand tout tient sur une page. */
export function PagesRegistre({ page, total, parPage = SOCIETES_PAR_PAGE, unite = "sociétés", onPage }: { page: number; total: number; parPage?: number; unite?: string; onPage: (i: number) => void }) {
  const pages = Math.ceil(total / parPage);
  if (pages <= 1) return null;
  const debut = page * parPage + 1;
  const fin = Math.min(total, (page + 1) * parPage);
  return (
    <nav className="rg-pages" aria-label={`Pages des ${unite}`}>
      <span>
        {debut} à {fin} sur {total} {unite}
      </span>
      <span className="rg-pages__nums">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page === 0} aria-label="Page précédente">
          <ChevronLeft aria-hidden="true" />
        </button>
        {numeros(page, pages).map((i, k) =>
          i === null ? (
            <span key={`saut-${k}`} aria-hidden="true">
              …
            </span>
          ) : (
            <button key={i} type="button" aria-current={i === page ? "page" : undefined} aria-label={`Page ${i + 1}`} onClick={() => onPage(i)}>
              {i + 1}
            </button>
          ),
        )}
        <button type="button" onClick={() => onPage(page + 1)} disabled={page === pages - 1} aria-label="Page suivante">
          <ChevronRight aria-hidden="true" />
        </button>
      </span>
    </nav>
  );
}
