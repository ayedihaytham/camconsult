import { useLocation } from "react-router-dom";
import { LayoutGrid } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useDossiersOuverts } from "@/store/dossiersOuverts";
import { useSocietes } from "@/store/data";
import { useUi } from "@/store/ui";
import { cn } from "@/lib/utils";
import { TourHelpButton } from "@/components/tour/TourHelpButton";
import { labelDeChemin } from "../breadcrumbs";
import { DossierTabs } from "../DossierTabs";
import { NotificationBell } from "../NotificationBell";
import { RepriseBouton } from "../RepriseBouton";
import { RetourSectionBouton } from "../RetourSectionBouton";
import { SocieteActiveSelect } from "../SocieteActiveSelect";
import { CompteMenu } from "./CompteMenu";
import "./shell.css";

/**
 * En-tête intégré à la page (pas de barre pleine largeur) : à gauche le bouton « Sommaire » et le retour de section, au centre
 * les dossiers ouverts (grand écran) ou le nom du module (petit écran), à droite le cartouche — société active, aide,
 * notifications, compte.
 */
export function ShellEntete() {
  const { pathname } = useLocation();
  const ouvrirSommaire = useUi((s) => s.setSommaireOpen);
  const { canSeeSociete, lectureSeule } = usePermissions();
  const societes = useSocietes();
  const idsOuverts = useDossiersOuverts((s) => s.ids);
  // Des dossiers sont ouverts en onglets : le cartouche se resserre pour leur laisser la place.
  const compacte = !lectureSeule && idsOuverts.some((id) => societes.some((s) => s.id === id) && canSeeSociete(id));

  return (
    <header className={cn("shell-entete no-print", compacte && "topbar--compacte")}>
      <div className="shell-pastille">
        <button type="button" className="shell-sommaire" onClick={() => ouvrirSommaire(true)} aria-keyshortcuts="Escape" title="Sommaire (Échap)">
          <LayoutGrid className="size-[18px]" aria-hidden="true" />
          <span>Sommaire</span>
        </button>
        <RetourSectionBouton />
      </div>

      <div className="shell-dossiers">
        <DossierTabs />
      </div>
      <p className="shell-module" aria-hidden="true">
        {labelDeChemin(pathname)}
      </p>

      <div className="cartouche" role="group" aria-label="Société active, notifications et compte">
        <SocieteActiveSelect />
        <span className="cartouche__reprise">
          <RepriseBouton />
        </span>
        <TourHelpButton />
        <NotificationBell />
        <CompteMenu />
      </div>
    </header>
  );
}
