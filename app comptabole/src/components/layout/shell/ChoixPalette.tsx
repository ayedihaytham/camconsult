import { useRef } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { THEMES, type ThemeId } from "@/lib/theme";
import { useUi } from "@/store/ui";

/**
 * Choix de la palette de l'interface : un groupe de boutons radio (flèches pour changer, comme un groupe radio natif).
 * `surFonce` : posé sur l'encre du Sommaire plutôt que sur le papier.
 */
export function ChoixPalette({ surFonce = false, className }: { surFonce?: boolean; className?: string }) {
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const groupe = useRef<HTMLDivElement>(null);

  function surTouche(e: React.KeyboardEvent, index: number) {
    const pas = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!pas) return;
    e.preventDefault();
    const suivant = THEMES[(index + pas + THEMES.length) % THEMES.length];
    setTheme(suivant.id);
    groupe.current?.querySelector<HTMLButtonElement>(`[data-theme-id="${suivant.id}"]`)?.focus();
  }

  return (
    <div ref={groupe} role="radiogroup" aria-label="Palette de couleurs" className={cn("flex flex-wrap gap-1.5", className)}>
      {THEMES.map((t, i) => {
        const actif = t.id === theme;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={actif}
            tabIndex={actif ? 0 : -1}
            data-theme-id={t.id}
            title={t.description}
            onClick={() => setTheme(t.id as ThemeId)}
            onKeyDown={(e) => surTouche(e, i)}
            className={cn(
              "group inline-flex h-9 items-center gap-2 rounded-md border px-2.5 text-[13px] font-medium transition-colors duration-rapide focus-visible:outline-none focus-visible:ring-2",
              surFonce
                ? "border-sidebar-border text-sidebar-foreground hover:bg-sidebar-accent focus-visible:ring-sidebar-ring aria-checked:border-sidebar-primary aria-checked:text-white"
                : "border-border text-foreground-soft hover:bg-muted focus-visible:ring-ring aria-checked:border-primary aria-checked:text-foreground",
            )}
          >
            <span aria-hidden="true" className="flex overflow-hidden rounded-[3px] ring-1 ring-black/10">
              {t.apercu.map((c) => (
                <span key={c} className="h-4 w-2" style={{ background: c }} />
              ))}
            </span>
            {t.label}
            {actif && <Check className="size-3.5" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}
