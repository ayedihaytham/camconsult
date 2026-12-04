import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, Home, Layers, Plus, X } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useChoisirSociete, useSocieteActive } from "@/hooks/useSocieteActive";
import { cn } from "@/lib/utils";
import { useDossiersOuverts } from "@/store/dossiersOuverts";
import { useSocietes } from "@/store/data";
import { useUi } from "@/store/ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const CABINET = "__cabinet__";
/** Onglets de sociétés affichés dans la barre : les plus récents ; les plus anciens passent dans le bouton doré. */
const ONGLETS_VISIBLES = 3;

/** Onglets de dossiers de la barre du haut (maquette) : « Cabinet » (toutes les sociétés, avec le « + » qui ouvre la recherche pour ouvrir
 * une autre société) et les trois sociétés ouvertes le plus récemment ; un clic change la société active, la croix ferme l'onglet.
 * Les onglets plus anciens sont rangés dans le bouton doré « calques » ; en choisir un le remet parmi les onglets visibles.
 * Aucun droit nouveau : mêmes sociétés que le sélecteur. */
export function DossierTabs() {
  const { canSeeSociete, lectureSeule } = usePermissions();
  const societes = useSocietes();
  const active = useSocieteActive();
  const choisir = useChoisirSociete();
  const ids = useDossiersOuverts((s) => s.ids);
  const ouvrir = useDossiersOuverts((s) => s.ouvrir);
  const fermer = useDossiersOuverts((s) => s.fermer);
  const remonter = useDossiersOuverts((s) => s.remonter);

  const listeRef = useRef<HTMLDivElement>(null);
  const [peutGauche, setPeutGauche] = useState(false);
  const [peutDroite, setPeutDroite] = useState(false);

  // Toute société rendue active (sélecteur, adresse, palette) devient un onglet.
  useEffect(() => {
    if (active) ouvrir(active.id);
  }, [active, ouvrir]);

  const onglets = useMemo(
    () => ids.map((id) => societes.find((s) => s.id === id)).filter((s): s is NonNullable<typeof s> => Boolean(s) && canSeeSociete(s!.id)),
    // canSeeSociete change à chaque rendu : la liste ne dépend que des onglets et des sociétés.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ids, societes],
  );
  // Les plus récents restent en onglet ; les plus anciens passent dans le bouton doré.
  const visibles = onglets.slice(-ONGLETS_VISIBLES);
  const masques = onglets.slice(0, Math.max(0, onglets.length - ONGLETS_VISIBLES));

  // Société active rangée dans le bouton doré (choisie dans sa liste, le sélecteur ou la palette) : elle redevient un onglet visible.
  useEffect(() => {
    if (active && masques.some((s) => s.id === active.id)) remonter(active.id);
  }, [active, masques, remonter]);

  const mesurer = useCallback(() => {
    const el = listeRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setPeutGauche(el.scrollLeft > 1);
    setPeutDroite(el.scrollLeft < max - 1);
  }, []);

  // Recalcule les flèches quand la largeur disponible ou le nombre d'onglets change.
  useLayoutEffect(() => {
    const el = listeRef.current;
    if (!el) return;
    mesurer();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mesurer, onglets.length, lectureSeule]);

  // L'onglet actif reste toujours visible (ouverture depuis le sélecteur, la palette ou le menu « calques »).
  const cleActive = active?.id ?? CABINET;
  useEffect(() => {
    const el = listeRef.current;
    if (!el) return;
    const onglet = Array.from(el.querySelectorAll<HTMLElement>("[data-onglet]")).find((n) => n.dataset.onglet === cleActive);
    if (!onglet) return;
    const gauche = onglet.offsetLeft;
    const droite = gauche + onglet.offsetWidth;
    if (gauche < el.scrollLeft) el.scrollTo({ left: gauche - 12, behavior: "smooth" });
    else if (droite > el.scrollLeft + el.clientWidth) el.scrollTo({ left: droite - el.clientWidth + 12, behavior: "smooth" });
  }, [cleActive, onglets.length]);

  if (lectureSeule) return null;

  function fermerOnglet(id: string) {
    fermer(id);
    if (active?.id === id) choisir(null);
  }

  function defiler(sens: -1 | 1) {
    const el = listeRef.current;
    if (!el) return;
    el.scrollBy({ left: sens * Math.max(140, el.clientWidth * 0.7), behavior: "smooth" });
  }

  return (
    <div className="dossier-barre">
      {peutGauche && (
        <button type="button" onClick={() => defiler(-1)} className="dossier-fleche" aria-label="Faire défiler les onglets vers la gauche">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </button>
      )}
      <div ref={listeRef} onScroll={mesurer} role="tablist" aria-label="Dossiers ouverts" className="dossier-tabs">
        <div className="dossier-tab dossier-tab--cabinet" data-actif={!active} data-onglet={CABINET}>
          <button type="button" role="tab" aria-selected={!active} onClick={() => choisir(null)} className="dossier-tab__corps">
            <Home className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">Cabinet</span>
          </button>
          <button type="button" onClick={() => useUi.getState().setPaletteOpen(true)} className="dossier-tab__ajouter" aria-label="Ouvrir un autre dossier" title="Ouvrir un autre dossier">
            <Plus className="size-4" aria-hidden="true" />
          </button>
        </div>
        {visibles.map((s) => {
          const actif = active?.id === s.id;
          return (
            <div key={s.id} className={cn("dossier-tab", "dossier-tab--societe")} data-actif={actif} data-onglet={s.id}>
              <button type="button" role="tab" aria-selected={actif} onClick={() => choisir(s.id)} className="dossier-tab__corps" title={s.raisonSociale}>
                <span className="truncate">{s.raisonSociale}</span>
              </button>
              <button type="button" onClick={() => fermerOnglet(s.id)} className="dossier-tab__fermer" aria-label={`Fermer le dossier ${s.raisonSociale}`}>
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
      <div className="dossier-barre__actions">
        {peutDroite && (
          <button type="button" onClick={() => defiler(1)} className="dossier-fleche" aria-label="Faire défiler les onglets vers la droite">
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        )}
        {masques.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button type="button" className="dossier-calques" aria-label={`Autres onglets ouverts (${masques.length})`} title="Autres onglets ouverts">
                <Layers className="size-4 shrink-0 text-accent" aria-hidden="true" />
                <span>{masques.length}</span>
                <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" sideOffset={10} className="w-[18rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border-primary/10 p-1.5 shadow-pop">
              <DropdownMenuLabel className="px-2.5 pb-1.5 pt-2 text-[11px] font-extrabold uppercase tracking-[0.14em] text-muted-foreground">
                Autres onglets ouverts · {masques.length}
              </DropdownMenuLabel>
              <DropdownMenuSeparator className="my-1" />
              <div className="max-h-80 overflow-y-auto">
                {[...masques].reverse().map((s) => {
                  const actif = active?.id === s.id;
                  return (
                    <DropdownMenuItem
                      key={s.id}
                      onSelect={() => choisir(s.id)}
                      title={s.raisonSociale}
                      className={cn("group gap-3 rounded-xl px-2.5 py-2 text-sm", actif && "bg-accent/15 font-semibold text-primary")}
                    >
                      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", actif ? "bg-accent" : "bg-[#7a8ca0]")} />
                      <span className="min-w-0 flex-1 truncate">{s.raisonSociale}</span>
                      {actif && <Check className="size-4 shrink-0 text-accent" aria-hidden="true" />}
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          fermerOnglet(s.id);
                        }}
                        className="grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground opacity-60 hover:bg-muted hover:opacity-100"
                        aria-label={`Fermer le dossier ${s.raisonSociale}`}
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </DropdownMenuItem>
                  );
                })}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
