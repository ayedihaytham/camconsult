import { useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronLeft, Search, X } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useSocieteActiveStore } from "@/store/societeActive";
import { useAuth } from "@/store/auth";
import { useNotifications } from "@/store/data";
import { useUi } from "@/store/ui";
import { cn, toTitleCase } from "@/lib/utils";
import { PagesRecentes } from "../sidebar/PagesRecentes";
import { hasPendingNotification, isChildRouteActive, isRouteActive, type NavGroup, type NavItem } from "../sidebar/navigation";
import { useCompteursMenu } from "../sidebar/useCompteursMenu";
import { useNavigationGroups } from "../sidebar/useNavigationGroups";
import { CHOIX_PALETTE_VISIBLE } from "@/lib/theme";
import { ChoixPalette } from "./ChoixPalette";
import { RegistreClients } from "./RegistreClients";
import { indexSuivant } from "./raccourcis";
import "./shell.css";

type Compteurs = ReturnType<typeof useCompteursMenu>;

/** Pastille d'un module : nombre et ce qu'il compte (jamais la couleur seule). */
export function decompteModule(item: NavItem, { compteurs, unreadMessages }: Compteurs): { n: number; libelle: string } | null {
  if (item.badgeKey === "unread" && unreadMessages > 0) return { n: unreadMessages, libelle: unreadMessages > 1 ? "non lus" : "non lu" };
  if (item.badgeKey === "taches" && (compteurs.taches ?? 0) > 0) return { n: compteurs.taches, libelle: compteurs.taches > 1 ? "ouvertes" : "ouverte" };
  if (item.badgeKey === "collectes" && (compteurs.collectes ?? 0) > 0) return { n: compteurs.collectes, libelle: "à examiner" };
  return null;
}

const libelleModule = (pathname: string, groups: NavGroup[]) =>
  groups.flatMap((g) => g.items).find((i) => (i.to && isRouteActive(pathname, i.to)) || isChildRouteActive(pathname, i.children))?.label;

/**
 * Sommaire plein écran. Pour le cabinet, il s'ouvre sur le registre des dossiers clients (à gauche) : on entre par le client ;
 * les modules du compte, regroupés par domaine avec leurs compteurs vivants, sont rangés à droite.
 * S'ouvre par le bouton « Sommaire », par Échap depuis un module ou à l'arrivée ; se referme sur le module choisi (ou celui d'avant).
 * C'est une couche au-dessus du module affiché : rien n'est perdu quand on l'ouvre puis la referme.
 */
export function Sommaire() {
  const open = useUi((s) => s.sommaireOpen);
  const setOpen = useUi((s) => s.setSommaireOpen);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const groups = useNavigationGroups();
  const compteurs = useCompteursMenu();
  const notifications = useNotifications().filter((n) => !n.lu);
  const { pathname } = useLocation();
  const { session } = useAuth();
  const { poste } = usePermissions();
  const societe = useSocieteActive();
  const quitterDossier = useSocieteActiveStore((s) => s.setSocieteId);
  const grille = useRef<HTMLElement>(null);

  const moduleCourant = libelleModule(pathname, groups);
  const nom = toTitleCase(session?.nom ?? "");
  const colonnes = groups.map((g) => g.items.length);
  const fermer = () => setOpen(false);

  function surTouche(e: React.KeyboardEvent<HTMLElement>) {
    const liens = [...(grille.current?.querySelectorAll<HTMLAnchorElement>("[data-sommaire-lien]") ?? [])];
    const courant = liens.indexOf(document.activeElement as HTMLAnchorElement);
    if (courant < 0) return;
    const suivant = indexSuivant(e.key, courant, colonnes);
    if (suivant === null) return;
    e.preventDefault();
    liens[suivant]?.focus();
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          className="sommaire"
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            // Le focus va au module affiché (ou au premier) : Entrée y revient, les flèches parcourent les autres.
            e.preventDefault();
            const cible =
              grille.current?.querySelector<HTMLElement>('[data-sommaire-lien][aria-current="page"]') ??
              grille.current?.querySelector<HTMLElement>("[data-sommaire-lien]");
            cible?.focus();
          }}
          onCloseAutoFocus={(e) => {
            // De retour dans le module : le focus va au contenu principal, pas au bouton qui a ouvert le Sommaire.
            e.preventDefault();
            document.getElementById("contenu")?.focus({ preventScroll: true });
          }}
        >
          <header className="sommaire__entete">
            <img src="/brand/logo-cabinet-white-640.webp" alt="Cabinet Ayadi Mohamed" width={640} height={163} className="sommaire__logo" loading="lazy" />
            <DialogPrimitive.Title className="sommaire__titre">Sommaire</DialogPrimitive.Title>
            <div className="sommaire__outils">
              <button
                type="button"
                className="sommaire__recherche"
                onClick={() => {
                  fermer();
                  setPaletteOpen(true);
                }}
              >
                <Search className="size-4" aria-hidden="true" />
                <span>Aller à une page ou une société</span>
                <kbd>Ctrl K</kbd>
              </button>
              <DialogPrimitive.Close className="sommaire__fermer">
                <X className="size-4" aria-hidden="true" />
                <span>{moduleCourant ? `Revenir à ${moduleCourant}` : "Fermer"}</span>
                <kbd className="max-lg:hidden">Échap</kbd>
              </DialogPrimitive.Close>
            </div>
          </header>

          {/* Masquée par le CSS quand elle est vide (aucun dossier ouvert, aucune page récente). */}
          <div className="sommaire__contexte">
            {societe && poste !== "societe_employe" && (
              <p className="sommaire__dossier">
                <span>
                  Dossier ouvert : <b>{societe.raisonSociale}</b>
                </span>
                <button type="button" onClick={() => quitterDossier(null)}>
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  Revenir au cabinet
                </button>
              </p>
            )}
            <PagesRecentes groups={groups} onChoisir={fermer} />
          </div>

          <div className={cn("sommaire__plan", poste === "societe_employe" && "sommaire__plan--seul")}>
          {poste !== "societe_employe" && <RegistreClients onChoisir={fermer} />}
          <nav ref={grille} aria-label="Modules" className="sommaire__grille" onKeyDown={surTouche}>
            {groups.map((g) => (
              <section key={g.label ?? "modules"} className="sommaire__groupe" aria-labelledby={`sommaire-${g.label}`}>
                <h2 id={`sommaire-${g.label}`} className="sommaire__rubrique">{g.label}</h2>
                <ol>
                  {g.items.map((item) => {
                    const to = item.to ?? item.children?.[0]?.to;
                    if (!to) return null;
                    const actif = (item.to && isRouteActive(pathname, item.to)) || isChildRouteActive(pathname, item.children);
                    const decompte = decompteModule(item, compteurs);
                    const nouveau = item.to ? hasPendingNotification(notifications, item.to) : false;
                    const Icone = item.icon;
                    return (
                      <li key={item.label}>
                        <NavLink
                          to={to}
                          end={to === "/"}
                          data-sommaire-lien=""
                          aria-current={actif ? "page" : undefined}
                          className="sommaire__module"
                          onClick={fermer}
                        >
                          <Icone className="sommaire__icone" aria-hidden="true" />
                          <span className="sommaire__nom">{item.label}</span>
                          {decompte && (
                            <span className="sommaire__compteur">
                              {decompte.n}
                              <span className="sr-only"> {decompte.libelle}</span>
                            </span>
                          )}
                          {nouveau && !decompte && (
                            <span className="sommaire__nouveau">
                              <span className="sr-only">nouveauté</span>
                            </span>
                          )}
                        </NavLink>
                        {item.children && item.children.length > 0 && (
                          <ul className="sommaire__sous">
                            {item.children.map((c) => (
                              <li key={c.to}>
                                <NavLink to={c.to} onClick={fermer} className={cn(pathname.startsWith(c.to) && "is-actif")}>
                                  {c.label}
                                </NavLink>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </nav>
          </div>

          <footer className="sommaire__pied">
            {nom && (
              <p className="sommaire__compte">
                {nom}
                {session?.fonction && <span>{session.fonction}</span>}
              </p>
            )}
            {CHOIX_PALETTE_VISIBLE && <ChoixPalette surFonce />}
          </footer>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
