import { CircleHelp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { usePageTour } from "./TourProvider";
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar";

/** Aide de la barre du haut : une icône, et — tant que la visite de la page n'a pas été vue — une bulle ancrée dessous (rien ne se pose sur le contenu). */
export function TourHelpButton({ variante = "barre" }: { /** « menu » : ligne « Aide » du menu de gauche (sous Paramètres). */ variante?: "barre" | "menu" } = {}) {
  const { tour, contextTour, invitation, dismissInvitation, start, startContext } = usePageTour();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [bubble, setBubble] = useState(invitation);
  useEffect(() => setBubble(invitation), [invitation]);
  if (!tour) return null;

  function lancer() {
    setBubble(false);
    if (contextTour) startContext(triggerRef.current);
    else start(triggerRef.current);
  }

  const bouton = variante === "menu" ? (
    <SidebarMenuButton
      ref={triggerRef}
      tooltip="Aide"
      aria-label={`Aide · ${tour.title}`}
      aria-expanded={invitation ? bubble : undefined}
      onClick={() => (invitation ? setBubble((open) => !open) : lancer())}
      className="relative z-[1] text-[#C5D3E0] transition-colors duration-200 hover:bg-[rgba(254,244,232,.07)] hover:text-white"
    >
      <CircleHelp aria-hidden="true" />
      <span>Aide</span>
      {invitation && <span className="ml-auto size-[8px] rounded-full bg-accent motion-safe:animate-pulse" aria-hidden="true" />}
    </SidebarMenuButton>
  ) : null;

  const contenu = (
    <Popover open={bubble && invitation} onOpenChange={setBubble}>
      <PopoverAnchor asChild>
        {bouton ?? <button
          ref={triggerRef}
          type="button"
          aria-label={`Aide · ${tour.title}`}
          aria-expanded={invitation ? bubble : undefined}
          title="Aide"
          onClick={() => (invitation ? setBubble((open) => !open) : lancer())}
          className="topbar-ctrl topbar-ctrl--icone relative"
        >
          <CircleHelp className="h-[18px] w-[18px]" aria-hidden="true" />
          {invitation && <span className="absolute -right-0.5 -top-0.5 size-[9px] rounded-full bg-accent ring-2 ring-sidebar motion-safe:animate-pulse" aria-hidden="true" />}
        </button>}
      </PopoverAnchor>
      <PopoverContent align={variante === "menu" ? "start" : "end"} side={variante === "menu" ? "right" : "bottom"} sideOffset={12} aria-label="Découvrir cette page" className="w-[272px] rounded-xl border-0 bg-card p-4 shadow-[0_18px_40px_-12px_hsl(var(--primary)/0.45),0_0_0_1px_hsl(var(--primary)/0.08)]">
        <p className="text-sm font-semibold text-primary">Découvrir cette page</p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Une courte visite vous montre les commandes utiles.</p>
        <div className="mt-3 flex items-center gap-1.5">
          <button
            type="button"
            className="min-h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={lancer}
          >
            Lancer la visite
          </button>
          <button
            type="button"
            className="min-h-9 rounded-lg px-2.5 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={dismissInvitation}
          >
            Plus tard
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
  // Dans le menu de gauche, la ligne « Aide » est un élément de menu comme les autres.
  return variante === "menu" ? (
    <SidebarMenu className="px-2 pb-2">
      <SidebarMenuItem>{contenu}</SidebarMenuItem>
    </SidebarMenu>
  ) : contenu;
}
