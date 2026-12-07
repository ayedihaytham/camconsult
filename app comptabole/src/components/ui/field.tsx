import { Children, cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Label } from "./label";
import { Select, SelectTrigger } from "./select";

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
 * L'enfant doit être un seul élément qui transmet ces attributs à son <input>/<textarea>/<button> (Input, Textarea…).
 * Un <Select> est accepté tel quel : les attributs vont à son <SelectTrigger>, le vrai contrôle.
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
  const estSelect = enfant?.type === Select;
  const controle = estSelect ? trouverDeclencheur(enfant) : enfant;
  const id = idImpose ?? controle?.props.id ?? `champ-${auto}`;
  const idAide = hint ? `${id}-aide` : undefined;
  const idErreur = error ? `${id}-erreur` : undefined;
  const decrit = [...new Set([...(controle?.props["aria-describedby"] ?? "").split(" "), idAide ?? "", idErreur ?? ""].filter(Boolean))].join(" ") || undefined;
  const lier = (el: ReactElement<ControleProps>) =>
    cloneElement(el, {
      id,
      "aria-describedby": decrit,
      "aria-invalid": error ? true : el.props["aria-invalid"],
      "aria-required": required || el.props["aria-required"] || undefined,
    });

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
      {enfant ? (estSelect ? remplacerDeclencheur(enfant, lier) : lier(enfant)) : children}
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

type AvecEnfants = { children?: ReactNode };

/** Le <SelectTrigger> d'un <Select>, où qu'il soit parmi ses descendants. */
function trouverDeclencheur(el: ReactElement): ReactElement<ControleProps> | null {
  let trouve: ReactElement<ControleProps> | null = null;
  Children.forEach((el.props as AvecEnfants).children, (c) => {
    if (trouve || !isValidElement(c)) return;
    trouve = c.type === SelectTrigger ? (c as ReactElement<ControleProps>) : trouverDeclencheur(c);
  });
  return trouve;
}

/** Copie de l'arbre du <Select> où seul le <SelectTrigger> est relié au champ. */
function remplacerDeclencheur(el: ReactElement, lier: (c: ReactElement<ControleProps>) => ReactElement): ReactElement {
  const enfants = (el.props as AvecEnfants).children;
  if (enfants === undefined) return el;
  return cloneElement(
    el as ReactElement<AvecEnfants>,
    undefined,
    ...Children.toArray(enfants).map((c) =>
      !isValidElement(c) ? c : c.type === SelectTrigger ? lier(c as ReactElement<ControleProps>) : remplacerDeclencheur(c, lier),
    ),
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
