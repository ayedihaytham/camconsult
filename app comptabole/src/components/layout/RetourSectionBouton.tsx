import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useUi } from "@/store/ui";

const sectionDe = (chemin: string) => chemin.split("?")[0].split("/").filter(Boolean)[0] ?? "";

/** Page « de second niveau » d'une section : un chemin à plusieurs segments (ex. /stock/:id, /collectes/:id)
 * ou la vue d'une société dans Collectes (/collectes?societe=…). */
export function estPageSecondaire(pathname: string, search: string): boolean {
  if (pathname.split("/").filter(Boolean).length >= 2) return true;
  return pathname === "/collectes" && new URLSearchParams(search).has("societe");
}

/**
 * Retour à la page précédente, dans la barre du haut : visible seulement sur la deuxième interface d'une section
 * (détail ouvert depuis la liste). Revient à la page d'où l'on vient si elle est dans la même section, sinon à
 * l'accueil de la section.
 */
export function RetourSectionBouton() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const precedente = useUi((s) => s.pagePrecedente);
  if (!estPageSecondaire(pathname, search)) return null;
  const section = sectionDe(pathname);
  const cible = precedente && sectionDe(precedente) === section && precedente !== pathname + search ? precedente : `/${section}`;
  return (
    <button
      type="button"
      onClick={() => navigate(cible)}
      aria-label="Retour à la page précédente"
      title="Retour à la page précédente"
      // Collectes d'une société : sur petit écran, le retour est dans la page (à côté du nom), pas dans la barre du haut.
      className={`topbar-ctrl topbar-ctrl--icone shrink-0${pathname === "/collectes" ? " max-lg:hidden" : ""}`}
    >
      <ArrowLeft className="h-[18px] w-[18px]" aria-hidden="true" />
    </button>
  );
}
