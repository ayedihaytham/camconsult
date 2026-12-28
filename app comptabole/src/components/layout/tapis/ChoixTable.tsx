import type { ReactNode } from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Radix refuse une valeur vide pour une option : « aucune » passe par cette valeur interne. */
const VIDE = "__vide__";

export interface OptionChoix {
  value: string;
  label: string;
}

/**
 * La liste déroulante de la table (docs/tableau-de-bord.md) : remplace le `<select>` natif, dont la liste ouverte prend l'aspect du
 * système. `ton="sombre"` se pose sur la table (filtres), `ton="clair"` dans une carte blanche. L'étiquette reste liée au bouton
 * (`id` + `<label htmlFor>`, ou `aria-label`).
 */
export function ChoixTable({
  id,
  value,
  onChange,
  options,
  placeholder,
  ton = "clair",
  icone,
  className,
  "aria-label": ariaLabel,
  "aria-describedby": ariaDescribedby,
  "aria-invalid": ariaInvalid,
  "aria-required": ariaRequired,
  disabled,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: OptionChoix[];
  /** Libellé de l'option vide (valeur ""), affiché en premier. */
  placeholder?: string;
  ton?: "clair" | "sombre";
  icone?: ReactNode;
  className?: string;
  "aria-label"?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  "aria-required"?: boolean;
  disabled?: boolean;
}) {
  const liste =
    placeholder !== undefined
      ? [{ value: "", label: placeholder }, ...options]
      : options;
  return (
    <SelectPrimitive.Root
      value={value === "" ? VIDE : value}
      onValueChange={(v) => onChange(v === VIDE ? "" : v)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedby}
        aria-invalid={ariaInvalid}
        aria-required={ariaRequired}
        className={cn("tt-choix", `is-${ton}`, className)}
      >
        {icone}
        <span className="tt-choix__valeur">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown aria-hidden="true" className="tt-choix__fleche" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          className="tt-jetons tt-choix__liste"
          position="popper"
          sideOffset={6}
          align="start"
        >
          <SelectPrimitive.Viewport className="tt-choix__vue">
            {liste.map((o) => (
              <SelectPrimitive.Item
                key={o.value || VIDE}
                value={o.value === "" ? VIDE : o.value}
                className={cn("tt-choix__option", o.value === "" && "is-vide")}
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="tt-choix__coche">
                  <Check aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
