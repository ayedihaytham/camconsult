import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";
import { useUi } from "@/store/ui";
import { cn } from "@/lib/utils";
import { TourProvider } from "@/components/tour/TourProvider";
import { useSocieteRouteSync } from "@/hooks/useSocieteActive";
import { useSuiviReprise } from "@/store/reprise";
import { BandeExercice } from "./BandeExercice";
import { useConfig } from "@/store/config";
import { Sommaire } from "./shell/Sommaire";
import { ShellEntete } from "./shell/ShellEntete";
import { echapOuvreSommaire } from "./shell/raccourcis";
import { useSuiviPagesRecentes } from "./sidebar/PagesRecentes";
import { useNavigationGroups } from "./sidebar/useNavigationGroups";

const EDGE_TO_EDGE_REGISTERS = new Set(["/societes", "/employes", "/collectes", "/taches", "/etats-financiers"]);
/** Le Sommaire s'ouvre seul une fois par session de navigateur, à l'arrivée sur le tableau de bord. */
const CLE_SOMMAIRE_VU = "cabinet-sommaire-vu";

/**
 * Coque « Sommaire → plein écran » : chaque module occupe toute la fenêtre, sous un en-tête intégré à la page (bouton Sommaire,
 * dossiers ouverts, cartouche). Le Sommaire (tous les modules) s'ouvre par ce bouton, par Échap ou à l'arrivée ; Ctrl K ouvre « Aller à… ».
 */
export function AppLayout() {
  const { pathname, search } = useLocation();
  const noterPage = useUi((state) => state.noterPage);
  // Retient la page précédente (bouton « Retour à … » des pages de détail).
  useEffect(() => noterPage(pathname, search), [pathname, search, noterPage]);
  const bandeauIntegre = useUi((state) => state.bandeauIntegre > 0);
  const setSommaireOpen = useUi((state) => state.setSommaireOpen);
  const edgeToEdgeMobile = EDGE_TO_EDGE_REGISTERS.has(pathname);
  const environnement = useConfig((s) => s.environnement);
  const groups = useNavigationGroups();
  useSocieteRouteSync();
  useSuiviReprise();
  useSuiviPagesRecentes(groups);

  // Échap depuis un module : retour au Sommaire (sauf si un dialogue, un menu ou un champ en cours d'édition en a besoin).
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (useUi.getState().sommaireOpen || !echapOuvreSommaire(e)) return;
      setSommaireOpen(true);
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [setSommaireOpen]);

  // Arrivée sur le tableau de bord : le Sommaire est l'accueil (une fois par session ; un lien profond ouvre directement son module).
  useEffect(() => {
    if (pathname !== "/") return;
    try {
      if (window.sessionStorage.getItem(CLE_SOMMAIRE_VU)) return;
      window.sessionStorage.setItem(CLE_SOMMAIRE_VU, "1");
    } catch {
      return;
    }
    setSommaireOpen(true);
    // Seulement au montage de la coque.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <TourProvider>
      <a href="#contenu" className="lien-evitement">
        Aller au contenu
      </a>
      {environnement === "test" && (
        <div role="status" className="no-print pointer-events-none fixed bottom-3 left-3 z-[60] rounded-full bg-accent px-2.5 py-px text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-accent-foreground shadow-md">
          Environnement de test
        </div>
      )}
      <div className="shell flex h-full min-h-0 flex-col bg-[hsl(var(--sheet))] print:bg-white">
        <ShellEntete />
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto print-full">
          {/* Dans la zone qui défile : même largeur utile que le tableau, et reste en haut. */}
          {!bandeauIntegre && pathname !== "/messagerie" && <BandeExercice />}
          {/* flex-1 plutôt que min-h-full (%) : une page courte remplit vraiment la hauteur restante. */}
          <main
            id="contenu"
            tabIndex={-1}
            key={pathname.split("/")[1] ?? ""}
            data-tour="page-workspace"
            className={cn(
              "authenticated-page-shell module-entree flex w-full min-w-0 flex-1 flex-col outline-none",
              edgeToEdgeMobile ? "authenticated-page-shell--bord-a-bord px-0 pt-0 pb-2 sm:p-4" : "p-3 sm:p-4",
            )}
          >
            <Outlet />
          </main>
        </div>
      </div>
      <Sommaire />
      <CommandPalette />
    </TourProvider>
  );
}
