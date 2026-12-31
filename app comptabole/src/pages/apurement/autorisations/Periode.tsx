import { ChevronLeft, ChevronRight } from "lucide-react";
import { TRIMESTRES } from "@/lib/apurementAutorisations";
import type { Quarter } from "@/types/apurement";

/** L'année et le trimestre : ils valent pour la liste des sociétés puis pour la société ouverte. */
export function Periode({ annee, trimestre, onChoisir }: { annee: number; trimestre: Quarter; onChoisir: (annee: number, trimestre: Quarter) => void }) {
  return (
    <div className="ap-periode" data-tour="apurement-periode">
      <button type="button" className="ap-periode__an" aria-label={`Année ${annee - 1}`} onClick={() => onChoisir(annee - 1, trimestre)}>
        <ChevronLeft aria-hidden="true" />
      </button>
      <span>{annee}</span>
      <button type="button" className="ap-periode__an" aria-label={`Année ${annee + 1}`} onClick={() => onChoisir(annee + 1, trimestre)}>
        <ChevronRight aria-hidden="true" />
      </button>
      <div role="group" aria-label="Trimestre">
        {TRIMESTRES.map((t) => (
          <button key={t} type="button" className="ap-b is-petit" aria-pressed={t === trimestre} onClick={() => onChoisir(annee, t)}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}
