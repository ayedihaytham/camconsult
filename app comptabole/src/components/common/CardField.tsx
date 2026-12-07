import { cloneElement, isValidElement, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Classes à donner au champ de saisie placé dans un CardField (sans cadre propre). */
export const CARD_FIELD_INPUT =
  "mt-1 block w-full bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground/50 disabled:cursor-not-allowed disabled:opacity-60";

/** Champ « carte » : l'étiquette est dans le cadre, au-dessus de la saisie. L'aide et l'erreur sont reliées au champ
 * (aria-describedby, aria-invalid) quand l'enfant est un seul élément de saisie. */
export function CardField({
  id,
  label,
  hint,
  error,
  className,
  children,
}: {
  id: string;
  label: string;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  const decrit = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  const controle = isValidElement<{ "aria-describedby"?: string; "aria-invalid"?: boolean }>(children)
    ? cloneElement(children, {
        "aria-describedby": [...new Set([...(children.props["aria-describedby"] ?? "").split(" "), decrit ?? ""].filter(Boolean))].join(" ") || undefined,
        "aria-invalid": error ? true : children.props["aria-invalid"],
      })
    : children;
  return (
    <div className={cn("min-w-0", className)}>
      <div
        className={cn(
          "card-field group rounded-lg border bg-card px-4 pb-2.5 pt-3 transition-[border-color,box-shadow] duration-rapide hover:border-faint focus-within:border-ring focus-within:shadow-[0_0_0_3px_hsl(var(--ring)/0.2)]",
          error ? "border-destructive" : "border-input",
        )}
      >
        <label
          htmlFor={id}
          className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground group-focus-within:text-primary"
        >
          {label}
        </label>
        {controle}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 text-xs font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Intertitre de section : libellé en petites majuscules suivi d'un filet. */
export function CardSectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-4 pt-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        {children}
      </p>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
}
