import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "./label";

interface ControleProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean | "true" | "false";
  "aria-required"?: boolean | "true" | "false";
}

/**
 * Champ de formulaire complet : étiquette visible, aide courte, erreur en clair sous le champ.
 * Relie tout au contrôle enfant (id, aria-describedby, aria-invalid, aria-required) : un lecteur d'écran annonce l'aide et l'erreur,
 * et le contrôle prend l'état d'erreur visuel des primitives (bordure rouge) — doublé du message, jamais la couleur seule.
 * L'enfant doit être un seul élément qui transmet ces attributs à son <input>/<textarea>/<button> (Input, Textarea, SelectTrigger…).
 */
export function Field({
  label,
  hint,
  error,
  required = false,
  optional = false,
  id: idImpose,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  required?: boolean;
  /** Affiche « facultatif » à côté de l'étiquette (formulaires où la plupart des champs sont obligatoires). */
  optional?: boolean;
  id?: string;
  className?: string;
  children: ReactElement<ControleProps>;
}) {
  const auto = useId();
  const enfant = isValidElement<ControleProps>(children) ? children : null;
  const id = idImpose ?? enfant?.props.id ?? `champ-${auto}`;
  const idAide = hint ? `${id}-aide` : undefined;
  const idErreur = error ? `${id}-erreur` : undefined;
  const decrit = [...new Set([...(enfant?.props["aria-describedby"] ?? "").split(" "), idAide ?? "", idErreur ?? ""].filter(Boolean))].join(" ") || undefined;

  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id} className="flex items-baseline gap-1.5">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        )}
        {optional && <span className="text-[12px] font-normal text-muted-foreground">facultatif</span>}
      </Label>
      {enfant
        ? cloneElement(enfant, {
            id,
            "aria-describedby": decrit,
            "aria-invalid": error ? true : enfant.props["aria-invalid"],
            "aria-required": required || enfant.props["aria-required"] || undefined,
          })
        : children}
      {hint && !error && (
        <p id={idAide} className="text-[12.5px] leading-snug text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={idErreur} className="flex items-start gap-1.5 text-[12.5px] font-medium leading-snug text-destructive">
          <AlertCircle className="mt-px size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

/** Intertitre d'un groupe de champs : libellé en petites capitales suivi d'un filet. */
export function FieldGroupTitle({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 pt-2", className)}>
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{children}</h3>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  );
}
