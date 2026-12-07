import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { cn, formatDate, formatRelative } from "@/lib/utils";
import { collectesParAnnee } from "@/lib/dossier/portefeuille";
import { collectionLabel, collectionProgress, daysBetween, isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { usePermissions } from "@/hooks/usePermissions";
import { useCollectes } from "@/store/collectes";
import type { Collecte } from "@/types";
import { CollecteFormDrawer } from "../collectes/CollecteFormDrawer";
import { useCreerCollecte } from "../collectes/useCreerCollecte";
import { useDossierCourant } from "./useDossier";
import { AvancementCollecte, PastilleCollecte } from "./PastilleCollecte";

type Filtre = "toutes" | "en_cours" | "a_traiter" | "validees";

const FILTRES: Array<{ cle: Filtre; libelle: string; garde: (c: Collecte) => boolean }> = [
  { cle: "toutes", libelle: "Toutes", garde: () => true },
  { cle: "en_cours", libelle: "Chez le client", garde: (c) => c.statut === "brouillon" },
  { cle: "a_traiter", libelle: "À traiter", garde: (c) => c.statut === "transmis" || c.statut === "a_corriger" },
  { cle: "validees", libelle: "Validées", garde: (c) => c.statut === "valide" },
];

function detailTableaux(c: Collecte) {
  const demandes = c.tableauxDemandes ?? 0;
  if (!demandes) return undefined;
  return `${(c.tableauxTransmis ?? 0) + (c.tableauxValides ?? 0)}/${demandes} tableaux`;
}

function Echeance({ collecte, now }: { collecte: Collecte; now: Date }) {
  if (!collecte.echeance) return <span className="text-muted-foreground">—</span>;
  const retard = isOverdueCollection(collecte, now);
  const jours = daysBetween(collecte.echeance, now);
  return (
    <span className={cn("tabular-nums", retard ? "font-semibold text-destructive" : "text-foreground")}>
      {formatDate(collecte.echeance)}
      {retard && <span className="block text-xs font-medium">{-jours} j de retard</span>}
    </span>
  );
}

/** Section « Collectes » d'un dossier : les collectes du client par année, filtrées par étape, et la création d'une collecte pour lui. */
export function SectionCollectes() {
  const { societe } = useDossierCourant();
  const navigate = useNavigate();
  const { isCollaborateur: peutCreer } = usePermissions();
  const collectes = useCollectes((s) => s.list);
  const creerCollecte = useCreerCollecte();
  const [creation, setCreation] = useState(false);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const now = useMemo(() => new Date(), []);

  const annees = useMemo(() => collectesParAnnee(societe.id, collectes), [societe.id, collectes]);
  const [anneeChoisie, setAnneeChoisie] = useState<string | null>(null);
  const annee = anneeChoisie && annees.some((a) => a.annee === anneeChoisie) ? anneeChoisie : (annees[0]?.annee ?? null);
  const deLAnnee = annees.find((a) => a.annee === annee)?.collectes ?? [];
  const garde = FILTRES.find((f) => f.cle === filtre)!.garde;
  const lignes = deLAnnee.filter(garde);
  const ouvrir = (c: Collecte) => navigate(`/dossiers/${societe.id}/collectes/${c.id}`);

  const colonnes: DataTableColumn<Collecte>[] = [
    {
      id: "periode",
      header: "Période",
      cell: (c) => <span className="font-medium text-foreground">{collectionLabel(c)}</span>,
      sortAccessor: (c) => c.echeance ?? c.creeLe,
      sortable: true,
    },
    { id: "etat", header: "Étape", cell: (c) => <PastilleCollecte statut={c.statut} /> },
    { id: "avancement", header: "Avancement", cell: (c) => <AvancementCollecte valeur={collectionProgress(c)} detail={detailTableaux(c)} /> },
    { id: "echeance", header: "Échéance", cell: (c) => <Echeance collecte={c} now={now} />, sortAccessor: (c) => c.echeance ?? "9999", sortable: true },
    { id: "relance", header: "Dernière relance", cell: (c) => <span className="text-muted-foreground">{c.derniereRelanceLe ? formatRelative(c.derniereRelanceLe) : "Jamais"}</span> },
    {
      id: "ouvrir",
      header: <span className="sr-only">Ouvrir</span>,
      align: "right",
      fixed: true,
      cell: (c) => (
        <Link to={`/dossiers/${societe.id}/collectes/${c.id}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sm font-semibold text-foreground hover:underline" aria-label={`Ouvrir la collecte ${collectionLabel(c)}`}>
          Ouvrir
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      ),
    },
  ];

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-foreground">Collectes de pièces</h2>
          <p className="text-sm text-muted-foreground">Les pièces et tableaux demandés à {societe.raisonSociale}, période par période.</p>
        </div>
        {peutCreer && (
          <Button onClick={() => setCreation(true)}>
            <Plus className="size-4" aria-hidden="true" />
            Nouvelle collecte
          </Button>
        )}
      </div>

      {annees.length === 0 ? (
        <div className="bloc bloc__vide text-center">
          <p className="font-medium text-foreground">Aucune collecte pour ce dossier.</p>
          {peutCreer && <p className="mt-1">Créez la première pour demander les pièces du mois au client.</p>}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <div role="group" aria-label="Année" className="flex flex-wrap gap-1">
              {annees.map((a) => (
                <button
                  key={a.annee}
                  type="button"
                  aria-pressed={a.annee === annee}
                  onClick={() => setAnneeChoisie(a.annee)}
                  className={cn(
                    "h-8 rounded-md px-2.5 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    a.annee === annee ? "bg-primary text-primary-foreground" : "text-foreground-soft hover:bg-muted",
                  )}
                >
                  {a.annee}
                  <span className="ml-1.5 text-xs font-medium opacity-80">{a.collectes.length}</span>
                </button>
              ))}
            </div>
            <div role="group" aria-label="Étape" className="flex flex-wrap gap-1 border-l border-border pl-4">
              {FILTRES.map((f) => {
                const n = deLAnnee.filter(f.garde).length;
                return (
                  <button
                    key={f.cle}
                    type="button"
                    aria-pressed={f.cle === filtre}
                    onClick={() => setFiltre(f.cle)}
                    className={cn(
                      "h-8 rounded-md border px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      f.cle === filtre ? "border-primary bg-card text-foreground" : "border-transparent text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {f.libelle} <span className="tabular-nums">{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ≥ 1024 px : tableau dense ; en dessous, une carte par collecte (pas de défilement horizontal de la page). */}
          <div className="hidden lg:block">
            <DataTable columns={colonnes} data={lignes} getRowId={(c) => c.id} onRowClick={ouvrir} hidePagination={lignes.length <= 25} pageSize={25} emptyState={<p className="py-6 text-sm text-muted-foreground">Aucune collecte à cette étape.</p>} />
          </div>
          <ul className="grid gap-2 lg:hidden">
            {lignes.map((c) => (
              <li key={c.id}>
                <Link to={`/dossiers/${societe.id}/collectes/${c.id}`} className="bloc block p-3.5 transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-medium text-foreground">{collectionLabel(c)}</span>
                    <PastilleCollecte statut={c.statut} />
                  </span>
                  <span className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <AvancementCollecte valeur={collectionProgress(c)} detail={detailTableaux(c)} />
                    <Echeance collecte={c} now={now} />
                  </span>
                </Link>
              </li>
            ))}
            {lignes.length === 0 && <li className="bloc bloc__vide">Aucune collecte à cette étape.</li>}
          </ul>
        </>
      )}

      {peutCreer && (
        <CollecteFormDrawer
          open={creation}
          onOpenChange={setCreation}
          defaultSocieteId={societe.id}
          onCreate={async (data, prerempli) => {
            const collecte = await creerCollecte(data, prerempli);
            toast.success(`Nouvelle collecte créée — ${collectionLabel(collecte)}.`);
            navigate(`/dossiers/${collecte.societeId}/collectes/${collecte.id}`);
          }}
        />
      )}
    </div>
  );
}
