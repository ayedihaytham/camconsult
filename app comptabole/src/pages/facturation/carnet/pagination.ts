import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { MoisCarnet } from "@/lib/facturationCarnet";

/** Estimation de départ : hauteur d'une souche et de la barre de pages en écran fixe (carnet.css). */
const RANG = 62;
const PIED = 64;

/**
 * Le carnet en écran fixe (ordinateur, 2026-12-21 : pas de défilement) : nombre de factures par page. On part d'une estimation à la
 * hauteur de la zone, puis on retire une facture tant que la page déborde (un objet sur deux lignes, un en-tête de mois de plus) :
 * rien n'est coupé. 0 quand le carnet n'est pas paginé (`--pagine` absent : tablette, mobile, facture ou saisie ouverte).
 * `cle` change avec la liste affichée (filtre, recherche) : l'estimation repart et la page revient à la première.
 */
export function useCarnetPagine(cle: unknown) {
  const ref = useRef<HTMLElement>(null);
  const [parPage, setParPage] = useState(0);
  const [page, setPage] = useState(0);
  const [tour, setTour] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => {
      const actif = getComputedStyle(el).getPropertyValue("--pagine").trim() === "1";
      setParPage(actif ? Math.max(1, Math.floor((el.clientHeight - PIED) / RANG)) : 0);
      setTour((t) => t + 1);
    };
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cle]);

  useEffect(() => setPage(0), [cle]);

  // Ajustement : la page déborde encore → une facture de moins (la boucle s'arrête à 1).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || parPage <= 1) return;
    if (el.scrollHeight > el.clientHeight + 1) setParPage((n) => Math.max(1, n - 1));
  }, [parPage, page, tour]);

  return { ref, parPage, page, setPage };
}

/** Les mois de la page : les factures de la page, regroupées sous leur mois (l'en-tête garde le total du mois entier). */
export function moisDeLaPage(mois: MoisCarnet[], parPage: number, page: number) {
  const total = mois.reduce((n, m) => n + m.factures.length, 0);
  if (!parPage) return { vues: mois, page: 0, total };
  const pages = Math.max(1, Math.ceil(total / parPage));
  const p = Math.min(page, pages - 1);
  const debut = p * parPage;
  const fin = debut + parPage;
  const vues: MoisCarnet[] = [];
  let i = 0;
  for (const m of mois) {
    const ici = m.factures.filter((_, k) => i + k >= debut && i + k < fin);
    if (ici.length) vues.push({ ...m, factures: ici });
    i += m.factures.length;
  }
  return { vues, page: p, total };
}
