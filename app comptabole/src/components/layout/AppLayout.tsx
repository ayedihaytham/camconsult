import { noterNavigation } from "@/hooks/useSocieteAOuvrir";
import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";
import { useUi } from "@/store/ui";
import { TourProvider } from "@/components/tour/TourProvider";
import { useSocieteRouteSync } from "@/hooks/useSocieteActive";
import { useSuiviReprise } from "@/store/reprise";
import { useConfig } from "@/store/config";
import { Sommaire } from "./shell/Sommaire";
import { echapOuvreSommaire } from "./shell/raccourcis";
import { useSuiviPagesRecentes } from "./sidebar/PagesRecentes";
import { useNavigationGroups } from "./sidebar/useNavigationGroups";

/**
 * Coque « Sommaire → plein écran » : chaque module occupe toute la fenêtre et porte son propre coin (flèche de retour, outils du compte).
 * Échap ramène à l'accueil (tous les modules), pour le cabinet comme pour un compte de société. Ctrl K ouvre « Aller à… ».
 */
export function AppLayout() {
  const { pathname, search, key } = useLocation();
  useEffect(() => noterNavigation(key), [key]);
  const noterPage = useUi((state) => state.noterPage);
  // Retient la page précédente (bouton « Retour à … » des pages de détail).
  useEffect(() => noterPage(pathname, search), [pathname, search, noterPage]);
  const environnement = useConfig((s) => s.environnement);
  const groups = useNavigationGroups();
  useSocieteRouteSync();
  useSuiviReprise();
  useSuiviPagesRecentes(groups);

  // Échap depuis un module (sauf si un dialogue, un menu ou un champ en cours d'édition en a besoin) : on revient à l'accueil,
  // qui montre tous les modules (cabinet comme compte de société).
  const navigate = useNavigate();
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (useUi.getState().sommaireOpen || !echapOuvreSommaire(e)) return;
      if (window.location.pathname !== "/") navigate("/");
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [navigate]);

  return (
    <TourProvider>
      <a href="#contenu" className="lien-evitement">
        Aller au contenu
      </a>
      {environnement === "test" && (
        <div role="status" className="no-print pointer-events-none fixed bottom-3 left-3 z-[60] rounded-full bg-accent px-2.5 py-px text-[12.5px] font-bold uppercase tracking-[0.14em] text-accent-foreground shadow-md">
          Environnement de test
        </div>
      )}
      <div className="shell flex h-full min-h-0 flex-col bg-[hsl(var(--sheet))] print:bg-card">
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto print-full">
          {/* Module Collectes seulement : dans la zone qui défile, même largeur utile que le tableau, et reste en haut. */}
          {/* flex-1 plutôt que min-h-full (%) : une page courte remplit vraiment la hauteur restante. */}
          <main
            id="contenu"
            tabIndex={-1}
            key={pathname.split("/")[1] ?? ""}
            data-tour="page-workspace"
            className="authenticated-page-shell module-entree flex w-full min-w-0 flex-1 flex-col p-3 outline-none sm:p-4"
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
