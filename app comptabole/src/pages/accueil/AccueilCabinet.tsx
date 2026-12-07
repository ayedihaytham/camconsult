import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, ListChecks, RotateCcw } from "lucide-react";
import { cn, formatRelative, toTitleCase } from "@/lib/utils";
import { fileCabinet, type ActionDossier } from "@/lib/dossier/portefeuille";
import { isOpenTask } from "@/lib/dashboard/dashboardData";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/store/auth";
import { useSocietes, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { PortefeuilleDossiers } from "../dossiers/PortefeuilleDossiers";
import { usePortefeuille } from "../dossiers/useDossier";
import "../dossiers/dossier.css";

const ICONE: Record<ActionDossier["type"], { icone: typeof AlertTriangle; classe: string }> = {
  retard: { icone: AlertTriangle, classe: "text-destructive" },
  valider: { icone: ClipboardCheck, classe: "text-warning" },
  corriger: { icone: RotateCcw, classe: "text-destructive" },
  tache: { icone: ListChecks, classe: "text-muted-foreground" },
};

function salutation(date: Date) {
  const h = date.getHours();
  return h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
}

/**
 * Accueil du cabinet, organisé autour des dossiers clients : ce qui attend une action (tous dossiers confondus), mes tâches, puis le
 * portefeuille. Toutes les données viennent du bootstrap et d'une seule liste de collectes — aucune requête par société.
 */
export function AccueilCabinet() {
  const nom = toTitleCase(useAuth((s) => s.session?.nom ?? ""));
  const prenom = nom.split(" ")[0] ?? "";
  const { employeId, canSeeSociete } = usePermissions();
  const { dossiers, chargement, erreur, recharger } = usePortefeuille();
  const societes = useSocietes();
  const collectes = useCollectes((s) => s.list);
  const taches = useTaches();
  const now = useMemo(() => new Date(), []);

  const visibles = useMemo(() => societes.filter((s) => canSeeSociete(s.id)), [societes, canSeeSociete]);
  const file = useMemo(() => fileCabinet(visibles, collectes, now), [visibles, collectes, now]);
  const nomSociete = useMemo(() => new Map(visibles.map((s) => [s.id, s.raisonSociale])), [visibles]);
  const mesTaches = useMemo(
    // L'administrateur n'a pas de fiche collaborateur : il voit les tâches ouvertes de l'équipe.
    () => taches.filter((t) => isOpenTask(t) && (employeId ? t.assigneId === employeId : true) && nomSociete.has(t.societeId)).sort((a, b) => b.majLe.localeCompare(a.majLe)),
    [taches, employeId, nomSociete],
  );

  const enRetard = dossiers.filter((d) => d.niveau === "retard").length;
  const aValider = dossiers.reduce((n, d) => n + d.aValider, 0);
  const aCorriger = dossiers.reduce((n, d) => n + d.aCorriger, 0);
  const chezClient = dossiers.reduce((n, d) => n + d.chezClient, 0);
  const aAgir = dossiers.filter((d) => d.niveau === "retard" || d.niveau === "action").length;
  const date = toTitleCase(new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(now));

  return (
    <div className="grid min-w-0 gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{date}</p>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight text-foreground">
            {salutation(now)}
            {prenom && ` ${prenom}`}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {chargement
              ? "Lecture des dossiers…"
              : `${dossiers.length} dossier${dossiers.length > 1 ? "s" : ""} clients · ${aAgir === 0 ? "aucun n'attend d'action" : `${aAgir} demande${aAgir > 1 ? "nt" : ""} une action`}`}
          </p>
        </div>
        <Link to="/dossiers" className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Tous les dossiers
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      {erreur && (
        <p role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          Les collectes n'ont pas pu être chargées : la file et les états des dossiers sont incomplets.
          <button type="button" onClick={recharger} className="font-semibold underline underline-offset-4">
            Réessayer
          </button>
        </p>
      )}

      <dl className="chiffres" data-tour="accueil-chiffres">
        <div className="chiffre">
          <dt className="chiffre__libelle">Dossiers en retard</dt>
          <dd className={cn("chiffre__valeur", enRetard > 0 && "chiffre__valeur--retard")}>{enRetard}</dd>
          <dd className="chiffre__note">Une échéance de collecte dépassée</dd>
        </div>
        <div className="chiffre">
          <dt className="chiffre__libelle">À valider</dt>
          <dd className={cn("chiffre__valeur", aValider > 0 && "chiffre__valeur--action")}>{aValider}</dd>
          <dd className="chiffre__note">Collectes transmises par les clients</dd>
        </div>
        <div className="chiffre">
          <dt className="chiffre__libelle">À corriger</dt>
          <dd className="chiffre__valeur">{aCorriger}</dd>
          <dd className="chiffre__note">Renvoyées aux clients</dd>
        </div>
        <div className="chiffre">
          <dt className="chiffre__libelle">Chez les clients</dt>
          <dd className="chiffre__valeur">{chezClient}</dd>
          <dd className="chiffre__note">Collectes en cours de saisie</dd>
        </div>
      </dl>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="bloc" aria-labelledby="accueil-file" data-tour="accueil-file">
          <div className="bloc__tete">
            <div>
              <h2 id="accueil-file" className="bloc__titre">
                À traiter
              </h2>
              <p className="bloc__sous-titre">Collectes qui attendent le cabinet, tous dossiers confondus</p>
            </div>
            {file.length > 0 && <span className="text-sm tabular-nums text-muted-foreground">{file.length}</span>}
          </div>
          {file.length === 0 ? (
            <p className="bloc__vide flex items-center gap-2">
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              {chargement ? "Lecture des collectes…" : "Aucune collecte n'attend le cabinet."}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {file.slice(0, 10).map((a) => {
                const { icone: Icone, classe } = ICONE[a.type];
                return (
                  <li key={a.id}>
                    <Link to={a.chemin} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                      <Icone className={cn("mt-0.5 size-4 shrink-0", classe)} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">{a.societe.raisonSociale}</span>
                        <span className="block text-sm font-medium text-foreground">{a.titre}</span>
                        <span className="block text-xs text-muted-foreground">{a.detail}</span>
                      </span>
                      <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
          {file.length > 10 && <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Et {file.length - 10} autres : ouvrez les dossiers en retard ci-dessous.</p>}
        </section>

        <section className="bloc" aria-labelledby="accueil-taches" data-tour="accueil-taches">
          <div className="bloc__tete">
            <div>
              <h2 id="accueil-taches" className="bloc__titre">
                {employeId ? "Mes tâches" : "Tâches de l'équipe"}
              </h2>
              <p className="bloc__sous-titre">{employeId ? "À faire ou en cours, assignées à moi" : "À faire ou en cours, tous collaborateurs"}</p>
            </div>
            <Link to="/taches" className="text-sm font-semibold text-foreground underline-offset-4 hover:underline">
              Toutes les tâches
            </Link>
          </div>
          {mesTaches.length === 0 ? (
            <p className="bloc__vide">{employeId ? "Aucune tâche ouverte ne vous est assignée." : "Aucune tâche ouverte."}</p>
          ) : (
            <ul className="divide-y divide-border">
              {mesTaches.slice(0, 6).map((t) => (
                <li key={t.id} className="px-4 py-3">
                  <Link to={`/dossiers/${t.societeId}`} className="block truncate text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground hover:text-foreground hover:underline">
                    {nomSociete.get(t.societeId)}
                  </Link>
                  <p className="text-sm font-medium text-foreground">{t.titre}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.statut === "en_cours" ? "En cours" : "À faire"} · modifiée {formatRelative(t.majLe)}
                  </p>
                </li>
              ))}
            </ul>
          )}
          {mesTaches.length > 6 && <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Et {mesTaches.length - 6} autres.</p>}
        </section>
      </div>

      <PortefeuilleDossiers dossiers={dossiers} chargement={chargement} limite={10} titre="Portefeuille" />
    </div>
  );
}
