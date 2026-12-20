import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

/** Hauteur d'une ligne des vues en écran fixe (égale à celle de tableau-de-bord.css) et de la barre de pages. */
export const LIGNE_VUE = 48;
const PIED = 48;

/**
 * Les vues du tableau de bord tiennent dans l'écran (20/12/2026 : ni défilement vertical ni horizontal). Nombre de lignes qui tiennent
 * dans la carte ; 0 quand la vue n'est pas paginée (tablette, mobile, fenêtre basse : `--pagine` absent, la page défile normalement).
 */
export function useLignesVue() {
  const ref = useRef<HTMLDivElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => {
      if (getComputedStyle(el).getPropertyValue("--pagine").trim() !== "1") return setN(0);
      const entete = el.querySelector("thead")?.getBoundingClientRect().height ?? 44;
      setN(Math.max(1, Math.floor((el.clientHeight - entete - PIED) / LIGNE_VUE)));
    };
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, parPage: n };
}

/** Découpe une liste en pages de `parPage` éléments (tout d'un bloc quand `parPage` vaut 0). */
export function paginer<T>(liste: T[], parPage: number, page: number) {
  const pages = parPage ? Math.max(1, Math.ceil(liste.length / parPage)) : 1;
  const p = Math.min(page, pages - 1);
  return { p, pages, vues: parPage ? liste.slice(p * parPage, (p + 1) * parPage) : liste };
}

/** La barre de pages, sous le tableau : « 1 à 8 sur 14 » et les numéros. */
export function PagineVue({ debut, fin, total, unite, p, pages, onPage }: { debut: number; fin: number; total: number; unite: string; p: number; pages: number; onPage: (i: number) => void }) {
  if (total === 0) return null;
  return (
    <footer className="tdb-pagine">
      <span>
        {debut} à {fin} sur {total} {unite}
      </span>
      {pages > 1 && (
        <span className="tdb-pagine__pages" role="group" aria-label="Pages du tableau">
          <button type="button" onClick={() => onPage(p - 1)} disabled={p === 0} aria-label="Page précédente">
            <ChevronLeft aria-hidden="true" />
          </button>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" aria-current={i === p ? "page" : undefined} aria-label={`Page ${i + 1}`} onClick={() => onPage(i)}>
              {i + 1}
            </button>
          ))}
          <button type="button" onClick={() => onPage(p + 1)} disabled={p === pages - 1} aria-label="Page suivante">
            <ChevronRight aria-hidden="true" />
          </button>
        </span>
      )}
    </footer>
  );
}
