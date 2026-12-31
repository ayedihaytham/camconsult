import type { ReactNode } from "react";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { ChevronDown } from "lucide-react";
import "./choix-liste.css";

export interface OptionListe {
  valeur: string;
  libelle: ReactNode;
  /** À droite : un nombre, un total. */
  detail?: ReactNode;
}

/** Un bouton qui ouvre une liste à choix unique (mois, personne, module), aux couleurs des pages sombres. */
export function ChoixListe({ nom, valeur, options, onChoisir, className }: { nom: string; valeur: string; options: OptionListe[]; onChoisir: (valeur: string) => void; className?: string }) {
  const courant = options.find((o) => o.valeur === valeur);
  return (
    <MenuPrimitive.Root modal={false}>
      <MenuPrimitive.Trigger className={className ? `choix-liste ${className}` : "choix-liste"} title={nom}>
        {courant?.libelle}
        <ChevronDown aria-hidden="true" />
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content align="end" sideOffset={6} collisionPadding={12} className="choix-liste__menu" aria-label={nom}>
          <MenuPrimitive.RadioGroup value={valeur} onValueChange={onChoisir}>
            {options.map((o) => (
              <MenuPrimitive.RadioItem key={o.valeur} value={o.valeur} className="choix-liste__option">
                <span>{o.libelle}</span>
                {o.detail !== undefined && <small>{o.detail}</small>}
              </MenuPrimitive.RadioItem>
            ))}
          </MenuPrimitive.RadioGroup>
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}
