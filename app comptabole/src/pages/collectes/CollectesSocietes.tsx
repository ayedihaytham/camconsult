import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { Collecte, Societe } from "@/types";
import { cn, initials } from "@/lib/utils";
import { aExaminer, grouperParSociete, titreCollecte } from "./CollectesRegistre";

/** Tableaux reçus (transmis ou validés) sur tableaux demandés, pour un ensemble de collectes. */
export function tableauxRecus(collectes: Collecte[]): { recus: number; total: number; pourcent: number } {
  const total = collectes.reduce((n, c) => n + (c.onglets?.length ?? 0), 0);
  const recus = collectes.reduce((n, c) => n + (c.tableauxTransmis ?? 0) + (c.tableauxValides ?? 0), 0);
  return { recus, total, pourcent: total > 0 ? Math.min(100, Math.round((recus / total) * 100)) : 0 };
}

/** Colonnes du registre (grand écran) : société · état · tableaux reçus · actions. */
const GRILLE = "lg:grid-cols-[minmax(0,1fr)_11rem_minmax(12rem,16rem)_10.5rem]";

/**
 * Collectes regroupées par société, en registre dense : une ligne par société sur une seule feuille, filets fins entre les lignes.
 * L'état (retard, à examiner) est écrit en clair et doublé d'un filet de couleur à gauche de la ligne — jamais la couleur seule.
 */
export function CollectesSocietes({
  collectes,
  socNom,
  societes,
  onOuvrirSociete,
}: {
  collectes: Collecte[];
  socNom: (societeId: string) => string;
  societes: Map<string, Societe>;
  onOuvrirSociete: (societeId: string) => void;
}) {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const groupes = useMemo(() => grouperParSociete(collectes, socNom, now), [collectes, socNom, now]);

  return (
    <div className="min-w-0">
      <div aria-hidden="true" className={cn("hidden border-b border-border bg-ivoire px-5 py-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground lg:grid lg:gap-x-5", GRILLE)}>
        <span>Société</span>
        <span>État</span>
        <span>Tableaux reçus</span>
        <span className="text-right">Actions</span>
      </div>
      <ul className="divide-y divide-border" aria-label="Sociétés" data-testid="collectes-societes">
        {groupes.map((g) => {
          const societe = societes.get(g.societeId);
          const { recus, total, pourcent } = tableauxRecus(g.collectes);
          const aVerifier = g.collectes.find((c) => aExaminer(c) > 0);
          const details = [societe?.email, societe?.telephone].filter(Boolean);
          const retard = g.enRetard > 0;
          return (
            <li key={g.societeId}>
              <article
                aria-label={g.nom}
                className={cn(
                  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 px-5 py-3 transition-colors duration-rapide hover:bg-muted/60",
                  GRILLE,
                  retard ? "shadow-[inset_3px_0_0_hsl(var(--destructive))]" : g.aExaminer > 0 && "shadow-[inset_3px_0_0_hsl(var(--info))]",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-md border border-border bg-secondary text-[11px] font-semibold text-primary">
                    {initials(g.nom)}
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-[14px] font-semibold leading-tight text-foreground">{g.nom}</h3>
                    <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                      {societe?.code && <span className="font-mono">{societe.code}</span>}
                      {details.map((d, i) => (
                        <span key={d}>
                          {(societe?.code || i > 0) && <span className="mx-1.5 text-faint" aria-hidden="true">·</span>}
                          {d}
                        </span>
                      ))}
                    </p>
                  </div>
                </div>

                <div className="col-start-2 row-start-1 flex flex-wrap items-center justify-end gap-1.5 lg:col-auto lg:row-auto lg:justify-start">
                  {retard && (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-destructive/10 px-2 py-0.5 text-[11.5px] font-semibold text-destructive">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-destructive" />
                      {g.enRetard} en retard
                    </span>
                  )}
                  {g.aExaminer > 0 && (
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-info/10 px-2 py-0.5 text-[11.5px] font-semibold text-info">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-info" />
                      {g.aExaminer} à examiner
                    </span>
                  )}
                  {!retard && g.aExaminer === 0 && <span className="text-[12px] text-muted-foreground">À jour</span>}
                </div>

                <div className="col-span-2 min-w-0 lg:col-span-1">
                  <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                    <span className="min-w-0 truncate text-muted-foreground">
                      <b className="font-semibold text-foreground">
                        {g.collectes.length} collecte{g.collectes.length > 1 ? "s" : ""}
                      </b>
                      <span className="mx-1" aria-hidden="true">·</span>
                      {titreCollecte(g.collectes[0])}
                    </span>
                    <b className="shrink-0 font-semibold tabular-nums text-foreground">
                      {recus}/{total} ({pourcent}%)
                    </b>
                  </div>
                  <span
                    className="mt-1.5 block h-1 overflow-hidden rounded-full bg-border"
                    role="progressbar"
                    aria-label={`Tableaux reçus pour ${g.nom}`}
                    aria-valuenow={pourcent}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <span className={cn("block h-full rounded-full", pourcent >= 100 ? "bg-success" : "bg-primary")} style={{ width: `${pourcent}%` }} />
                  </span>
                </div>

                <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1">
                  {aVerifier && (
                    <button
                      type="button"
                      onClick={() => navigate(`/collectes/${aVerifier.id}`)}
                      aria-label={`Vérifier la collecte ${g.nom} — ${titreCollecte(aVerifier)}`}
                      className="inline-flex h-8 items-center rounded-md bg-primary px-3 text-[12.5px] font-semibold text-primary-foreground transition-colors duration-rapide hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      Vérifier
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOuvrirSociete(g.societeId)}
                    aria-label={`Ouvrir les collectes de ${g.nom}`}
                    className="inline-flex h-8 items-center gap-1.5 rounded-md border border-input bg-card px-3 text-[12.5px] font-semibold text-foreground transition-colors duration-rapide hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Ouvrir
                    <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </button>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
