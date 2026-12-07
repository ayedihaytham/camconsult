import type { CollecteStatut } from "@/types";
import { cn } from "@/lib/utils";

/** Où en est une collecte, vu du cabinet : qui doit agir. Toujours un libellé, jamais la couleur seule. */
export const ETAT_COLLECTE: Record<CollecteStatut, { libelle: string; point: string }> = {
  brouillon: { libelle: "Chez le client", point: "bg-info" },
  transmis: { libelle: "À valider", point: "bg-warning" },
  a_corriger: { libelle: "À corriger", point: "bg-destructive" },
  valide: { libelle: "Validée", point: "bg-success" },
  archive: { libelle: "Archivée", point: "bg-faint" },
};

export function PastilleCollecte({ statut, className }: { statut: CollecteStatut; className?: string }) {
  const etat = ETAT_COLLECTE[statut];
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground", className)}>
      <span className={cn("size-1.5 rounded-full", etat.point)} aria-hidden="true" />
      {etat.libelle}
    </span>
  );
}

/** Barre d'avancement des tableaux transmis ou validés. */
export function AvancementCollecte({ valeur, detail }: { valeur: number | null; detail?: string }) {
  if (valeur === null) return <span className="text-xs text-muted-foreground">Rien de demandé</span>;
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={valeur} aria-valuemin={0} aria-valuemax={100} aria-label="Avancement">
        <span className={cn("block h-full rounded-full", valeur === 100 ? "bg-success" : "bg-primary")} style={{ width: `${valeur}%` }} />
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">{detail ?? `${valeur} %`}</span>
    </span>
  );
}
