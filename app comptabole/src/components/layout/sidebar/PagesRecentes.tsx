import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { isRouteActive, type NavGroup } from "./navigation";

interface PageRecente {
  label: string;
  to: string;
}

const CLE_RECENTES = "cabinet-menu-recents";

const lire = (): PageRecente[] => {
  try {
    const brut = window.localStorage.getItem(CLE_RECENTES);
    const liste = brut ? (JSON.parse(brut) as unknown) : [];
    return Array.isArray(liste) ? liste.filter((p): p is PageRecente => typeof p?.label === "string" && typeof p?.to === "string").slice(0, 4) : [];
  } catch {
    return [];
  }
};

/** Place la page affichée en tête des pages récentes (4 gardées au plus). */
function memoriser(groups: NavGroup[], pathname: string, avant: PageRecente[]): PageRecente[] {
  const entrees = groups.flatMap((g) => g.items.flatMap((i) => (i.children ? i.children.map((c) => ({ label: c.label, to: c.to })) : i.to ? [{ label: i.label, to: i.to }] : [])));
  const courante = entrees.find((e) => isRouteActive(pathname, e.to));
  if (!courante) return avant;
  const suivantes = [courante, ...avant.filter((p) => p.label !== courante.label)].slice(0, 4);
  try {
    window.localStorage.setItem(CLE_RECENTES, JSON.stringify(suivantes));
  } catch {
    /* stockage bloqué : la liste n'est pas gardée */
  }
  return suivantes;
}

/** Enregistre chaque module visité, même quand le Sommaire est fermé (monté par la coque de navigation). */
export function useSuiviPagesRecentes(groups: NavGroup[]) {
  const { pathname } = useLocation();
  useEffect(() => {
    memoriser(groups, pathname, lire());
  }, [pathname, groups]);
}

/** Pages visitées en dernier (3 au plus, sans la page affichée), en tête du Sommaire. Le suivi des visites est fait ici
 * et par `useSuiviPagesRecentes` (coque), pour que l'historique avance même Sommaire fermé. */
export function PagesRecentes({ groups, onChoisir }: { groups: NavGroup[]; onChoisir?: () => void }) {
  const { pathname } = useLocation();
  const [recentes, setRecentes] = useState<PageRecente[]>(lire);

  useEffect(() => {
    setRecentes((avant) => memoriser(groups, pathname, avant));
  }, [pathname, groups]);

  // Seules les entrées encore visibles pour ce compte, hors page affichée.
  const visibles = new Set(groups.flatMap((g) => g.items.flatMap((i) => (i.children ? i.children.map((c) => c.label) : [i.label]))));
  // Icône de chaque page (une sous-page reprend celle de son menu parent).
  const icones = new Map(groups.flatMap((g) => g.items.flatMap((i) => (i.children ? i.children.map((c) => [c.label, i.icon] as const) : [[i.label, i.icon] as const]))));
  const autres = recentes.filter((p) => visibles.has(p.label) && !isRouteActive(pathname, p.to)).slice(0, 3);
  if (autres.length === 0) return null;

  return (
    <nav aria-label="Pages récentes" className="sommaire__recents">
      <p>Récents</p>
      {autres.map((p) => {
        const Icone = icones.get(p.label);
        return (
          <NavLink key={p.label} to={p.to} onClick={onChoisir}>
            {Icone && <Icone className="size-4" aria-hidden="true" />}
            {p.label}
          </NavLink>
        );
      })}
    </nav>
  );
}
