import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { cn, formatDate, formatRelative } from "@/lib/utils";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { POINT_NIVEAU } from "./EspaceDossier";
import { usePortefeuille } from "./useDossier";

const NIVEAUX: Array<NiveauDossier | "tous"> = ["tous", "retard", "action", "suivi", "calme"];

function Etat({ niveau }: { niveau: NiveauDossier }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-foreground">
      <span className={cn("size-2 rounded-full", POINT_NIVEAU[niveau])} aria-hidden="true" />
      {LIBELLE_NIVEAU[niveau]}
    </span>
  );
}

function Circuit({ d }: { d: ResumeDossier }) {
  if (d.ouvertes === 0) return <span className="text-muted-foreground">Aucune en cours</span>;
  const parts = [
    d.chezClient && `${d.chezClient} chez le client`,
    d.aValider && `${d.aValider} à valider`,
    d.aCorriger && `${d.aCorriger} à corriger`,
  ].filter(Boolean);
  return <span className="text-foreground-soft">{parts.join(" · ")}</span>;
}

function Prochaine({ d }: { d: ResumeDossier }) {
  if (!d.prochaine) return <span className="text-muted-foreground">—</span>;
  const retard = d.prochaine.jours < 0;
  return (
    <span className={cn("tabular-nums", retard ? "font-semibold text-destructive" : "text-foreground")}>
      {formatDate(d.prochaine.echeance)}
      <span className="block text-xs font-normal text-muted-foreground">{d.prochaine.libelle}</span>
    </span>
  );
}

/**
 * Portefeuille des dossiers clients : une ligne par client, la plus urgente d'abord. Filtre par état et recherche ; tableau dense
 * dès 1024 px, cartes en dessous. `limite` : nombre de lignes affichées (tableau de bord), avec un lien vers la liste complète.
 */
export function PortefeuilleDossiers({
  dossiers,
  chargement,
  limite,
  titre = "Dossiers clients",
  sousTitre,
  niveau: niveauControle,
  onNiveauChange,
}: {
  dossiers: ResumeDossier[];
  chargement: boolean;
  limite?: number;
  titre?: string;
  sousTitre?: string;
  /** Filtre d'état piloté par la page (barre de répartition de l'accueil). */
  niveau?: NiveauDossier | "tous";
  onNiveauChange?: (n: NiveauDossier | "tous") => void;
}) {
  const navigate = useNavigate();
  const [niveauLocal, setNiveauLocal] = useState<NiveauDossier | "tous">("tous");
  const niveau = niveauControle ?? niveauLocal;
  const setNiveau = onNiveauChange ?? setNiveauLocal;
  const [recherche, setRecherche] = useState("");

  const filtres = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr");
    return dossiers.filter(
      (d) => (niveau === "tous" || d.niveau === niveau) && (!q || `${d.societe.raisonSociale} ${d.societe.code}`.toLocaleLowerCase("fr").includes(q)),
    );
  }, [dossiers, niveau, recherche]);
  const affiches = limite ? filtres.slice(0, limite) : filtres;
  const compte = (n: NiveauDossier | "tous") => (n === "tous" ? dossiers.length : dossiers.filter((d) => d.niveau === n).length);
  const ouvrir = (d: ResumeDossier) => navigate(`/dossiers/${d.societe.id}`);

  const colonnes: DataTableColumn<ResumeDossier>[] = [
    {
      id: "client",
      header: "Client",
      sortable: true,
      sortAccessor: (d) => d.societe.raisonSociale,
      cell: (d) => (
        <Link to={`/dossiers/${d.societe.id}`} onClick={(e) => e.stopPropagation()} className="block min-w-0 hover:underline">
          <span className="block truncate font-medium text-foreground">{d.societe.raisonSociale}</span>
          {d.societe.code && <span className="font-mono text-xs text-muted-foreground">{d.societe.code}</span>}
        </Link>
      ),
    },
    { id: "etat", header: "État", cell: (d) => <Etat niveau={d.niveau} /> },
    { id: "collectes", header: "Collectes en cours", cell: (d) => <Circuit d={d} /> },
    { id: "retard", header: "En retard", align: "right", sortable: true, sortAccessor: (d) => d.enRetard, cell: (d) => <span className={cn("tabular-nums", d.enRetard > 0 ? "font-semibold text-destructive" : "text-muted-foreground")}>{d.enRetard}</span> },
    { id: "prochaine", header: "Prochaine échéance", sortable: true, sortAccessor: (d) => d.prochaine?.echeance ?? "9999", cell: (d) => <Prochaine d={d} /> },
    { id: "taches", header: "Tâches", align: "right", sortable: true, sortAccessor: (d) => d.tachesOuvertes, cell: (d) => <span className="tabular-nums text-foreground">{d.tachesOuvertes}</span> },
    { id: "activite", header: "Activité", sortable: true, sortAccessor: (d) => d.derniereActivite ?? "", cell: (d) => <span className="whitespace-nowrap text-muted-foreground">{d.derniereActivite ? formatRelative(d.derniereActivite) : "—"}</span> },
  ];

  return (
    <section id="portefeuille" className="bloc scroll-mt-20" aria-labelledby="portefeuille-titre" data-tour="accueil-portefeuille">
      <div className="bloc__tete">
        <div>
          <h2 id="portefeuille-titre" className="bloc__titre">
            {titre}
          </h2>
          <p className="bloc__sous-titre">{sousTitre ?? "Le plus urgent d'abord. Ouvrez un dossier pour tout voir du client."}</p>
        </div>
        <label className="dossier__recherche w-full sm:w-64" data-tour="dossiers-recherche">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Rechercher un client</span>
          <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un client…" />
        </label>
      </div>
      <div role="group" aria-label="État des dossiers" data-tour="dossiers-etats" className="flex flex-wrap gap-1 border-b border-border px-3 py-2">
        {NIVEAUX.map((n) => (
          <button
            key={n}
            type="button"
            aria-pressed={n === niveau}
            onClick={() => setNiveau(n)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              n === niveau ? "bg-primary text-primary-foreground" : "text-foreground-soft hover:bg-muted",
            )}
          >
            {n !== "tous" && <span className={cn("size-1.5 rounded-full", POINT_NIVEAU[n])} aria-hidden="true" />}
            {n === "tous" ? "Tous" : LIBELLE_NIVEAU[n]}
            <span className="tabular-nums opacity-80">{compte(n)}</span>
          </button>
        ))}
      </div>

      <div className="hidden lg:block [&_.rounded-xl]:rounded-none [&_.rounded-xl]:border-0">
        <DataTable columns={colonnes} data={affiches} getRowId={(d) => d.societe.id} onRowClick={ouvrir} isLoading={chargement} hidePagination={Boolean(limite) || affiches.length <= 25} pageSize={25} emptyState={<p className="py-6 text-sm text-muted-foreground">Aucun dossier dans cet état.</p>} />
      </div>
      <ul className="divide-y divide-border lg:hidden">
        {affiches.map((d) => (
          <li key={d.societe.id}>
            <Link to={`/dossiers/${d.societe.id}`} className="block px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0 font-medium text-foreground">{d.societe.raisonSociale}</span>
                <Etat niveau={d.niveau} />
              </span>
              <span className="mt-1.5 block text-sm">
                <Circuit d={d} />
              </span>
              {d.prochaine && (
                <span className={cn("mt-1 block text-xs", d.prochaine.jours < 0 ? "font-semibold text-destructive" : "text-muted-foreground")}>
                  Échéance {formatDate(d.prochaine.echeance)} · {d.prochaine.libelle}
                </span>
              )}
            </Link>
          </li>
        ))}
        {!chargement && affiches.length === 0 && <li className="bloc__vide">Aucun dossier dans cet état.</li>}
      </ul>
      {limite && filtres.length > limite && (
        <div className="border-t border-border px-4 py-2.5">
          <Link to="/dossiers" className="text-sm font-semibold text-foreground underline-offset-4 hover:underline">
            Voir les {filtres.length} dossiers
          </Link>
        </div>
      )}
    </section>
  );
}

/** Page « Dossiers clients » : le portefeuille complet. */
export function DossiersPage() {
  const { dossiers, chargement, erreur, recharger } = usePortefeuille();
  return (
    <div className="grid gap-4">
      <header>
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Cabinet</p>
        <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight text-foreground">Dossiers clients</h1>
        <p className="mt-1 text-sm text-muted-foreground">Chaque client, son état et ce qui l'attend. Un dossier regroupe ses collectes, sa banque, ses états financiers et le reste.</p>
      </header>
      {erreur && (
        <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Les collectes n'ont pas pu être chargées : les états des dossiers sont incomplets.
          <button type="button" onClick={recharger} className="font-semibold underline underline-offset-4">
            Réessayer
          </button>
        </p>
      )}
      <PortefeuilleDossiers dossiers={dossiers} chargement={chargement} />
    </div>
  );
}
