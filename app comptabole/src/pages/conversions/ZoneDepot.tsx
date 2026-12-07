import { useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { cn } from "@/lib/utils";

/** Nombre maximal de fichiers acceptés par dépôt : au-delà, la conversion locale devient pénible pour le navigateur. */
export const MAX_FICHIERS = 20;

interface Props {
  /** Valeur de l'attribut `accept` de l'entrée fichier. */
  accept: string;
  /** Extensions acceptées (minuscules, sans point) : filtre aussi les fichiers glissés. */
  extensions: string[];
  occupe: boolean;
  libelleOccupe: string;
  /** Texte affiché à la fin de la phrase, ex. « .xlsx / .xls ». */
  types: string;
  onFiles: (fichiers: File[]) => void;
  /** Bandeau réduit : des fichiers sont déjà déposés, la zone ne sert plus qu'à en ajouter. */
  compact?: boolean;
  /** Identifiant de l'entrée fichier (ouverte par les boutons « Ajouter » / « Importer un fichier »). */
  inputId?: string;
  /** Tuile « Ajouter des fichiers » en tête de la grille des fichiers déposés. */
  tuile?: boolean;
}

/** Zone de dépôt commune aux deux conversions : clic ou glisser-déposer, plusieurs fichiers, tri par extension. */
export function ZoneDepot({ accept, extensions, occupe, libelleOccupe, types, onFiles, compact = false, inputId, tuile = false }: Props) {
  const [survol, setSurvol] = useState(false);

  function recevoir(liste: File[]) {
    if (liste.length === 0) return;
    const valides = liste.filter((f) => extensions.includes(f.name.split(".").pop()?.toLowerCase() ?? ""));
    const ignores = liste.length - valides.length;
    if (ignores > 0) toast.error(`${ignores} fichier${ignores > 1 ? "s" : ""} ignoré${ignores > 1 ? "s" : ""} : format non accepté (${types})`);
    if (valides.length > MAX_FICHIERS) toast.error(`${MAX_FICHIERS} fichiers au maximum à la fois : les ${valides.length - MAX_FICHIERS} derniers sont ignorés`);
    const retenus = valides.slice(0, MAX_FICHIERS);
    if (retenus.length > 0) onFiles(retenus);
  }

  return (
    <label
      data-tour="conversions-upload"
      onDragOver={(e) => {
        e.preventDefault();
        if (!occupe) setSurvol(true);
      }}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        if (!occupe) recevoir(Array.from(e.dataTransfer.files));
      }}
      className={cn(
        compact ? "flex cursor-pointer items-center justify-center gap-2.5 rounded-lg border-2 border-dashed border-input bg-ivoire px-3 py-3 text-center transition-colors duration-rapide focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:bg-card" : "flex cursor-pointer flex-col items-center gap-2 rounded-[calc(var(--radius)+4px)] border-2 border-dashed border-input bg-ivoire px-4 py-7 text-center transition-colors duration-rapide focus-within:ring-2 focus-within:ring-ring hover:border-primary/50 hover:bg-card",
        tuile && "h-full min-h-[150px] justify-center py-5",
        survol && "border-primary bg-card",
        occupe && "cursor-wait opacity-70",
      )}
    >
      {compact ? <Upload className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <span className="grid size-10 place-items-center rounded-[calc(var(--radius)+2px)] bg-primary text-primary-foreground"><Upload className="size-5" aria-hidden="true" /></span>}
      <p className="text-sm font-semibold text-primary">
        {occupe ? libelleOccupe : compact ? <>Ajouter d'autres fichiers <span className="font-normal text-muted-foreground">· {types}</span></> : tuile ? <>Ajouter des fichiers</> : <>Glissez vos fichiers ici ou cliquez pour choisir</>}
      </p>
      {!compact && <p className="text-xs text-muted-foreground">Jusqu'à {MAX_FICHIERS} fichiers ({types}){tuile ? "" : " · la conversion démarre tout de suite"}</p>}
      <input
        id={inputId}
        type="file"
        accept={accept}
        multiple
        disabled={occupe}
        className="sr-only"
        onChange={(e) => {
          const liste = Array.from(e.target.files ?? []);
          e.target.value = "";
          recevoir(liste);
        }}
      />
    </label>
  );
}
