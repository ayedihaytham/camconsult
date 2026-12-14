import { useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { CommandPalette } from "./CommandPalette";
import { useUi } from "@/store/ui";
import { TourProvider } from "@/components/tour/TourProvider";
import { useSocieteRouteSync } from "@/hooks/useSocieteActive";
import { useSuiviReprise } from "@/store/reprise";
import { useConfig } from "@/store/config";
import { useAuth } from "@/store/auth";
import { Sommaire } from "./shell/Sommaire";
import { BarreCasier } from "./casier/BarreCasier";
import { echapOuvreSommaire } from "./shell/raccourcis";
import { useSuiviPagesRecentes } from "./sidebar/PagesRecentes";
import { useNavigationGroups } from "./sidebar/useNavigationGroups";

/** Pages du cabinet posées sur la table de l'accueil : pas de barre, elles portent leur propre coin (src/components/layout/tapis). */
const PAGES_TABLE = new Set(["/", "/tableau-de-bord", "/taches", "/societes", "/employes", "/messagerie", "/collectes", "/structuration", "/conversions", "/parametres"]);
/** Le classeur d'une collecte (/collectes/:id) est posé sur la table, comme la liste des enveloppes. */
const estClasseur = (pathname: string) => /^\/collectes\/[^/]+$/.test(pathname);
/** Les dossiers clients (/dossiers et chaque dossier, sections comprises) sont posés sur la table : le répertoire porte son coin. */
const estDossiers = (pathname: string) => pathname === "/dossiers" || pathname.startsWith("/dossiers/");
/** Les États financiers (sociétés, clôture, liasse) et la grille AFFECTAT sont posés sur la table (docs/etats-financiers-cloture.md). */
const estEtats = (pathname: string) => pathname === "/etats-financiers" || pathname.startsWith("/etats-financiers/") || pathname === "/grille-affectat";
/** Le stock (sociétés et fiches de lot) est posé sur la table (docs/stock-fiches.md). */
const estStock = (pathname: string) => pathname === "/stock" || pathname.startsWith("/stock/");
/** Modules posés sur la table, qui portent leur coin (CoinEtats) : banque, fournisseurs, souche de chèques, facturation, honoraires,
 * bordereaux, journal (docs/banque-releve.md, fournisseurs-compte.md, souche-carnets.md, facturation-carnet.md, honoraires-compte.md,
 * bordereaux-liasse.md, journal-main-courante.md). */
const MODULES_TABLE = ["/banque", "/fournisseurs", "/souche-cheques", "/facturation", "/honoraires", "/bordereaux", "/journal", "/apurement"];
const estModuleTable = (pathname: string) => MODULES_TABLE.some((r) => pathname === r || pathname.startsWith(`${r}/`));
/** Compte de société : le Sommaire s'ouvre seul une fois par session de navigateur, à l'arrivée sur son tableau de bord. */
const CLE_SOMMAIRE_VU = "cabinet-sommaire-vu";

/**
 * Coque « Sommaire → plein écran » : chaque module occupe toute la fenêtre, sous la barre du casier (poignée du Sommaire,
 * porte-étiquette, ruban de recherche, outils) ; l'accueil du cabinet n'a pas de barre. Pour le cabinet, la poignée et Échap ramènent à l'accueil (tous les modules) ; un compte de société a le Sommaire. Ctrl K ouvre « Aller à… ».
 */
export function AppLayout() {
  const { pathname, search } = useLocation();
  const noterPage = useUi((state) => state.noterPage);
  // Retient la page précédente (bouton « Retour à … » des pages de détail).
  useEffect(() => noterPage(pathname, search), [pathname, search, noterPage]);
  const setSommaireOpen = useUi((state) => state.setSommaireOpen);
  const environnement = useConfig((s) => s.environnement);
  const groups = useNavigationGroups();
  const espaceSociete = useAuth((s) => s.session?.poste === "societe_employe");
  useSocieteRouteSync();
  useSuiviReprise();
  useSuiviPagesRecentes(groups);

  // Échap depuis un module (sauf si un dialogue, un menu ou un champ en cours d'édition en a besoin) : le cabinet revient à l'accueil,
  // qui montre tous les modules ; un compte de société ouvre le Sommaire.
  const navigate = useNavigate();
  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if (useUi.getState().sommaireOpen || !echapOuvreSommaire(e)) return;
      if (espaceSociete) setSommaireOpen(true);
      else if (window.location.pathname !== "/") navigate("/");
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, [setSommaireOpen, espaceSociete, navigate]);

  // Arrivée sur le tableau de bord d'un compte de société : le Sommaire s'ouvre (une fois par session). Pour le cabinet, l'accueil
  // présente déjà tous les modules en piles de cartes : le Sommaire ne le recouvre pas.
  useEffect(() => {
    if (pathname !== "/" || !espaceSociete) return;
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
        <div role="status" className="no-print pointer-events-none fixed bottom-3 left-3 z-[60] rounded-full bg-accent px-2.5 py-px text-[9.5px] font-bold uppercase tracking-[0.14em] text-accent-foreground shadow-md">
          Environnement de test
        </div>
      )}
      <div className="shell flex h-full min-h-0 flex-col bg-[hsl(var(--sheet))] print:bg-card">
        {/* L'accueil, le tableau de bord et Mes tâches du cabinet n'ont pas de barre : la table porte son propre coin du compte. */}
        {!((PAGES_TABLE.has(pathname) || estClasseur(pathname) || estDossiers(pathname) || estEtats(pathname) || estStock(pathname) || estModuleTable(pathname)) && !espaceSociete) && <BarreCasier />}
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
