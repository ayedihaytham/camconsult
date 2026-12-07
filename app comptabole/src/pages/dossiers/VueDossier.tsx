import { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CheckCircle2, ClipboardCheck, ListChecks, RotateCcw } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { actionsDossier, type ActionDossier } from "@/lib/dossier/portefeuille";
import { cheminSection } from "@/lib/dossier/sections";
import { collectionLabel, collectionProgress } from "@/lib/dashboard/dashboardData";
import { useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { useDossierCourant, useSectionsDossier } from "./useDossier";
import { AvancementCollecte, PastilleCollecte } from "./PastilleCollecte";

const ICONE_ACTION: Record<ActionDossier["type"], { icone: typeof AlertTriangle; classe: string }> = {
  retard: { icone: AlertTriangle, classe: "text-destructive" },
  valider: { icone: ClipboardCheck, classe: "text-warning" },
  corriger: { icone: RotateCcw, classe: "text-destructive" },
  tache: { icone: ListChecks, classe: "text-muted-foreground" },
};

/** Vue d'ensemble d'un dossier : ses chiffres, ce qu'il y a à faire, ses dernières collectes et l'accès à ses sections. */
export function VueDossier() {
  const { societe, resume } = useDossierCourant();
  const collectes = useCollectes((s) => s.list);
  const taches = useTaches();
  const sections = useSectionsDossier();
  const now = useMemo(() => new Date(), []);
  const actions = useMemo(() => actionsDossier(societe.id, collectes, taches, now), [societe.id, collectes, taches, now]);
  const recentes = useMemo(
    () => collectes.filter((c) => c.societeId === societe.id && c.statut !== "archive").sort((a, b) => b.majLe.localeCompare(a.majLe)).slice(0, 5),
    [collectes, societe.id],
  );
  const autresSections = sections.filter((s) => s.cle !== "vue" && s.cle !== "collectes");
  const voitCollectes = sections.some((s) => s.cle === "collectes");

  return (
    <div className="grid gap-5">
      {resume && (
        <dl className="chiffres">
          <div className="chiffre">
            <dt className="chiffre__libelle">Collectes en cours</dt>
            <dd className="chiffre__valeur">{resume.ouvertes}</dd>
            <dd className="chiffre__note">{resume.chezClient} chez le client</dd>
          </div>
          <div className="chiffre">
            <dt className="chiffre__libelle">En retard</dt>
            <dd className={cn("chiffre__valeur", resume.enRetard > 0 && "chiffre__valeur--retard")}>{resume.enRetard}</dd>
            <dd className="chiffre__note">{resume.prochaine ? `Prochaine échéance ${formatDate(resume.prochaine.echeance)}` : "Aucune échéance"}</dd>
          </div>
          <div className="chiffre">
            <dt className="chiffre__libelle">À valider ou corriger</dt>
            <dd className={cn("chiffre__valeur", resume.aValider + resume.aCorriger > 0 && "chiffre__valeur--action")}>{resume.aValider + resume.aCorriger}</dd>
            <dd className="chiffre__note">
              {resume.aValider} à valider · {resume.aCorriger} à corriger
            </dd>
          </div>
          <div className="chiffre">
            <dt className="chiffre__libelle">Tâches ouvertes</dt>
            <dd className="chiffre__valeur">{resume.tachesOuvertes}</dd>
            <dd className="chiffre__note">À faire ou en cours</dd>
          </div>
        </dl>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <section className="bloc" aria-labelledby="dossier-a-faire">
          <div className="bloc__tete">
            <div>
              <h2 id="dossier-a-faire" className="bloc__titre">
                À faire
              </h2>
              <p className="bloc__sous-titre">Le plus urgent d'abord</p>
            </div>
          </div>
          {actions.length === 0 ? (
            <p className="bloc__vide flex items-center gap-2">
              <CheckCircle2 className="size-4 text-success" aria-hidden="true" />
              Rien en attente pour ce dossier.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {actions.slice(0, 8).map((a) => {
                const { icone: Icone, classe } = ICONE_ACTION[a.type];
                return (
                  <li key={a.id}>
                    <Link to={a.chemin} className="group flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                      <Icone className={cn("mt-0.5 size-4 shrink-0", classe)} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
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
          {actions.length > 8 && <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground">Et {actions.length - 8} autres éléments.</p>}
        </section>

        {voitCollectes && (
          <section className="bloc" aria-labelledby="dossier-collectes-recentes">
            <div className="bloc__tete">
              <div>
                <h2 id="dossier-collectes-recentes" className="bloc__titre">
                  Dernières collectes
                </h2>
                <p className="bloc__sous-titre">Modifiées récemment</p>
              </div>
              <Link to={`/dossiers/${societe.id}/collectes`} className="text-sm font-semibold text-foreground underline-offset-4 hover:underline">
                Toutes les collectes
              </Link>
            </div>
            {recentes.length === 0 ? (
              <p className="bloc__vide">Aucune collecte pour ce dossier.</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentes.map((c) => (
                  <li key={c.id}>
                    <Link to={`/dossiers/${societe.id}/collectes/${c.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3 transition-colors hover:bg-muted focus-visible:bg-muted focus-visible:outline-none">
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{collectionLabel(c)}</span>
                      <AvancementCollecte valeur={collectionProgress(c)} />
                      <PastilleCollecte statut={c.statut} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>

      {autresSections.length > 0 && (
        <section aria-labelledby="dossier-sections">
          <h2 id="dossier-sections" className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Autres espaces du dossier
          </h2>
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            {autresSections.map((s) => {
              const Icone = s.icone;
              return (
                <li key={s.cle}>
                  <Link to={cheminSection(societe.id, s)} className="flex h-full items-center gap-2.5 rounded-lg border border-border bg-card px-3 py-3 text-sm font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <Icone className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    {s.libelle}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
