import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";
import { isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { TAB_BY_KEY } from "@/lib/collecte/tabs";
import type { Collecte } from "@/types";
import { cn, formatDate, formatRelative } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useCollectes } from "@/store/collectes";
import { action, avancement, rangsHomonymes, titreCollecte } from "./CollectesRegistre";
import { etapeCircuit } from "./CollectesVolet";

/** Filtre présenté en carte (maquette) : icône et intitulé en petites capitales, valeur choisie en dessous. */
export function FiltreCarte({
  label,
  icon: Icone,
  couleur,
  value,
  onValueChange,
  children,
}: {
  label: string;
  icon: ComponentType<{ className?: string }>;
  couleur: string;
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = `collectes-filtre-carte-${label.toLocaleLowerCase("fr").replace(/\s+/g, "-")}`;
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card px-3.5 pb-1 pt-2 shadow-[0_1px_2px_rgba(13,33,66,0.04)] transition-colors focus-within:border-accent">
      <label htmlFor={id} className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
        <Icone className={cn("size-[13px]", couleur)} aria-hidden="true" />
        {label}
      </label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} className="mt-0 h-7 w-full border-0 bg-transparent px-0 text-[14px] font-semibold text-primary shadow-none focus:ring-0 focus-visible:ring-0 [&>svg]:text-muted-foreground">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

const ETAPES = ["À remplir", "Transmise", "Validée"] as const;

const PASTILLE: Record<Collecte["statut"], { label: string; classe: string; point: string }> = {
  brouillon: { label: "Chez le client", classe: "border-[#BFDBFE] bg-info/10 text-info", point: "bg-info" },
  transmis: { label: "Transmise", classe: "border-[#BAE6FD] bg-[#F0F9FF] text-info", point: "bg-info" },
  a_corriger: { label: "À corriger", classe: "border-warning/25 bg-accent/10 text-warning", point: "bg-accent" },
  valide: { label: "Validée", classe: "border-[#A7F3D0] bg-success/10 text-success", point: "bg-success" },
  archive: { label: "Archivée", classe: "border-border bg-muted text-muted-foreground", point: "bg-faint" },
};

/** Tableaux montrés d'emblée ; les autres s'ouvrent avec « Voir les N autres tableaux ». */
const TABLEAUX_VISIBLES = 4;

/** Jours entiers depuis l'échéance (AAAA-MM-JJ), au moins 1 quand la collecte est en retard. */
function joursDeRetard(echeance: string, now: Date): number {
  const jour = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const limite = new Date(`${echeance.slice(0, 10)}T00:00:00`).getTime();
  return Math.max(1, Math.round((jour - limite) / 86400000));
}

function CarteCollecte({ collecte, rang, now, onDelete, mobile = false }: { collecte: Collecte; rang?: number; now: Date; onDelete?: (c: Collecte) => void; mobile?: boolean }) {
  const navigate = useNavigate();
  const { canManageCollaborateurs } = usePermissions();
  const relanceNow = useCollectes((s) => s.relanceNow);
  const [toutVoir, setToutVoir] = useState(false);
  const [relance, setRelance] = useState(false);
  const ouvrir = () => navigate(`/collectes/${collecte.id}`);
  const pastille = PASTILLE[collecte.statut];
  const retard = isOverdueCollection(collecte, now);
  const jours = retard && collecte.echeance ? joursDeRetard(collecte.echeance, now) : 0;
  // Le serveur n'accepte une relance que tant que la collecte attend le client.
  const peutRelancer = retard && canManageCollaborateurs && (collecte.statut === "brouillon" || collecte.statut === "a_corriger");
  const etape = etapeCircuit(collecte.statut);
  const n = collecte.onglets?.length ?? 0;
  const valides = collecte.tableauxValides ?? 0;
  const recus = (collecte.tableauxTransmis ?? 0) + valides;
  const pourcent = avancement(collecte);
  // La liste ne connaît que des totaux : l'état n'est affiché sur chaque tableau que s'il est le même pour tous.
  const etatTableaux = n > 0 && valides >= n ? "valide" : recus === 0 ? "a_remplir" : null;
  const tableaux = (collecte.onglets ?? []).filter((k) => !TAB_BY_KEY[k]?.cabinetSeul).map((k) => TAB_BY_KEY[k]?.label ?? k);
  const visibles = toutVoir ? tableaux : tableaux.slice(0, TABLEAUX_VISIBLES);
  const caches = tableaux.length - TABLEAUX_VISIBLES;
  const libelleAction = action(collecte) === "Ouvrir" ? "Ouvrir la collecte" : action(collecte);

  async function relancer() {
    setRelance(true);
    try {
      await relanceNow(collecte.id);
      toast.success("Relance envoyée au client");
    } catch {
      // le message d'erreur est affiché par le store
    } finally {
      setRelance(false);
    }
  }

  if (mobile) {
    // Petit écran : l'état n'est donné que s'il vaut pour tous les tableaux (la liste ne connaît que des totaux).
    const etatMobile = n > 0 && valides >= n ? "valide" : n > 0 && recus >= n ? "recu" : recus === 0 ? "a_remplir" : null;
    const ETAT_TABLEAU = { valide: "Validé", recu: "Reçu", a_remplir: "À remplir" } as const;
    return (
      <article className={cn("col-cc", retard && "is-retard")} aria-label={`Collecte ${titreCollecte(collecte)}`}>
        <header className="col-cc__tete">
          <div className="min-w-0 flex-1">
            <div className="col-cc__titre-ligne">
              <h3 className="col-cc__titre">
                <button type="button" onClick={ouvrir}>{titreCollecte(collecte)}</button>
              </h3>
              <span className={cn("col-cc__statut", pastille.classe)}>
                <span aria-hidden="true" className={cn("col-cc__point", pastille.point)} />
                {pastille.label}
              </span>
            </div>
            {(retard || rang) && (
              <div className="col-cc__sous">
                {retard && <span className="col-cc__retard">Retard de {jours} j</span>}
                {rang ? <span className="col-cc__rang">collecte {rang}</span> : null}
              </div>
            )}
          </div>
          <span className="col-cc__maj" title={`Dernière activité : ${formatDate(collecte.majLe)}`}>{formatRelative(collecte.majLe)}</span>
          {onDelete && (
            <button type="button" className="col-cc__suppr" aria-label={`Supprimer la collecte ${titreCollecte(collecte)}`} onClick={() => onDelete(collecte)}>
              <Trash2 aria-hidden="true" />
            </button>
          )}
        </header>

        <div className="col-cc__corps">
          <div className="col-cc__circuit">
            <ol aria-label="Circuit de la collecte">
              {ETAPES.map((nom, i) => {
                const fait = i < etape || (i === etape && etape === 2);
                const courant = i === etape && etape < 2;
                return (
                  <li key={nom} aria-current={courant ? "step" : undefined} className={cn(fait ? "is-fait" : courant ? "is-courant" : "")}>
                    {courant && collecte.statut === "a_corriger" && i === 0 ? "À corriger" : nom}
                    {i < ETAPES.length - 1 && <span aria-hidden="true">→</span>}
                  </li>
                );
              })}
            </ol>
            <span className="col-cc__compte">{recus}/{n} tableaux · <b>{pourcent}%</b></span>
          </div>
          <span className="col-cc__barre" role="progressbar" aria-label="Avancement des tableaux" aria-valuenow={pourcent} aria-valuemin={0} aria-valuemax={100}>
            <span className={cn(retard && pourcent < 100 && "is-rouge")} style={{ width: `${retard ? Math.max(pourcent, 6) : pourcent}%` }} />
          </span>
          {visibles.length > 0 && (
            <ul className="col-cc__tableaux" aria-label="Tableaux demandés">
              {visibles.map((nom) => (
                <li key={nom} className={cn(etatMobile && `is-${etatMobile}`)}>
                  <span className="col-cc__case" aria-hidden="true">{(etatMobile === "valide" || etatMobile === "recu") && <Check strokeWidth={3} />}</span>
                  <span className="col-cc__nom-tableau" title={nom}>{nom}</span>
                  {etatMobile && <span className="col-cc__etat-tableau">{ETAT_TABLEAU[etatMobile]}</span>}
                </li>
              ))}
            </ul>
          )}
          {caches > 0 && (
            <button type="button" className="col-cc__plus" onClick={() => setToutVoir((v) => !v)} aria-expanded={toutVoir}>
              {toutVoir ? "Masquer" : `Voir les ${caches} autre${caches > 1 ? "s" : ""} tableau${caches > 1 ? "x" : ""}`}
              <ChevronDown className={cn(toutVoir && "rotate-180")} aria-hidden="true" />
            </button>
          )}
        </div>

      </article>
    );
  }

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-[14px] border border-[#CFD8E3] bg-card shadow-[0_1px_3px_rgba(13,33,66,0.06)]" aria-label={`Collecte ${titreCollecte(collecte)}`}>
      <header className={cn("flex items-center gap-2.5 border-b px-4 py-3", retard ? "border-[#FBD5DC] bg-gradient-to-r from-[#FFF1F3] to-[#FFF7F8]" : "border-border bg-card")}>
        <h3 className="min-w-0 truncate text-[16px] font-bold leading-tight tracking-[-0.01em] text-primary">
          <button type="button" onClick={ouvrir} className="rounded-sm text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {titreCollecte(collecte)}
          </button>
          {rang ? <span className="ml-2 text-[10px] font-bold uppercase tracking-[0.1em] text-faint">collecte {rang}</span> : null}
        </h3>
        <span className={cn("inline-flex h-[22px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border px-2 text-[11.5px] font-semibold", pastille.classe)}>
          <span aria-hidden="true" className={cn("size-1.5 rounded-full", pastille.point)} />
          {pastille.label}
        </span>
        {retard && (
          <span className="inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-md bg-destructive px-2 text-[11.5px] font-bold text-white">
            Retard de {jours} j
          </span>
        )}
        <span className="ml-auto shrink-0 whitespace-nowrap text-[12.5px] text-muted-foreground" title={`Dernière activité : ${formatDate(collecte.majLe)}`}>
          {formatRelative(collecte.majLe)}
        </span>
        {onDelete && (
          <button
            type="button"
            aria-label={`Supprimer la collecte ${titreCollecte(collecte)}`}
            title="Supprimer la collecte"
            onClick={() => onDelete(collecte)}
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-border bg-card text-faint transition-colors hover:border-destructive/25 hover:bg-destructive/5 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        )}
      </header>

      <div className="flex-1 bg-card px-4 pb-4 pt-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <ol className="flex flex-wrap items-center gap-x-2.5 gap-y-1" aria-label="Circuit de la collecte">
            {ETAPES.map((nom, i) => {
              const fait = i < etape || (i === etape && etape === 2);
              const courant = i === etape && etape < 2;
              return (
                <li key={nom} className="flex items-center gap-2.5" aria-current={courant ? "step" : undefined}>
                  <span className={cn("flex items-center gap-2 whitespace-nowrap text-[12.5px] font-semibold", fait ? "text-primary" : courant ? "text-accent-ink" : "font-medium text-faint")}>
                    <span
                      aria-hidden="true"
                      className={cn("rounded-full", fait ? "size-[8px] bg-primary" : courant ? "size-[9px] border-2 border-[#C9932F] bg-card" : "size-[8px] border-[1.5px] border-input bg-card")}
                    />
                    {courant && collecte.statut === "a_corriger" && i === 0 ? "À corriger" : nom}
                  </span>
                  {i < ETAPES.length - 1 && <span aria-hidden="true" className="text-[12px] text-input">→</span>}
                </li>
              );
            })}
          </ol>
          <span className="whitespace-nowrap text-[12.5px] font-bold tabular-nums text-primary">
            {recus}/{n} tableaux <span className="text-faint">·</span> <span className="font-semibold text-accent-ink">{pourcent}%</span>
          </span>
        </div>
        <span
          className="mt-2.5 block h-[5px] overflow-hidden rounded-full bg-secondary"
          role="progressbar"
          aria-label="Avancement des tableaux"
          aria-valuenow={pourcent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {/* En retard, la barre passe au rouge et garde un départ visible même à 0 %. */}
          <span
            className={cn("block h-full rounded-full", retard ? "bg-destructive" : "bg-success")}
            style={{ width: `${retard ? Math.max(pourcent, 6) : pourcent}%` }}
          />
        </span>

        {visibles.length > 0 && (
          <ul className="mt-3.5 grid gap-2 sm:grid-cols-2" aria-label="Tableaux demandés">
            {visibles.map((nom) => (
              <li key={nom} className="flex h-9 min-w-0 items-center gap-2 rounded-lg border border-border bg-muted px-4">
                {etatTableaux === "valide" ? (
                  <span aria-hidden="true" className="grid size-[15px] shrink-0 place-items-center rounded-[4px] bg-success/10 text-success">
                    <Check className="size-2.5" strokeWidth={3} />
                  </span>
                ) : (
                  <span aria-hidden="true" className="size-[15px] shrink-0 rounded-[4px] border-[1.5px] border-input bg-card" />
                )}
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground" title={nom}>{nom}</span>
                {etatTableaux && (
                  <span className={cn("shrink-0 whitespace-nowrap text-[11px] font-semibold", etatTableaux === "valide" ? "text-success" : "text-faint")}>
                    {etatTableaux === "valide" ? "Validé" : "À remplir"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
        {caches > 0 && (
          <button
            type="button"
            onClick={() => setToutVoir((v) => !v)}
            aria-expanded={toutVoir}
            className="mt-3 inline-flex items-center gap-1 rounded-sm text-[12px] font-semibold text-accent-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {toutVoir ? "Masquer" : `Voir les ${caches} autre${caches > 1 ? "s" : ""} tableau${caches > 1 ? "x" : ""}`}
            <ChevronDown className={cn("size-3.5 transition-transform", toutVoir && "rotate-180")} aria-hidden="true" />
          </button>
        )}
      </div>

      <footer className="flex items-center justify-between gap-3 border-t border-border bg-muted px-4 py-3">
        <p className="min-w-0 truncate text-[12.5px] text-muted-foreground">
          Échéance :{" "}
          {!collecte.echeance ? (
            <b className="font-bold text-primary">Aucune</b>
          ) : retard ? (
            <b className="font-bold text-destructive" title={formatDate(collecte.echeance)}>Retard de {jours} j</b>
          ) : (
            <b className="font-bold text-primary">{formatDate(collecte.echeance)}</b>
          )}
        </p>
        <div className="flex shrink-0 items-center gap-2.5">
          {peutRelancer && (
            <button
              type="button"
              disabled={relance}
              onClick={() => void relancer()}
              aria-label={`Relancer le client pour la collecte ${titreCollecte(collecte)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-[13px] font-bold text-primary transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
            >
              <Send className="size-3.5 text-accent-ink" aria-hidden="true" />
              {relance ? "Envoi…" : "Relancer"}
            </button>
          )}
          <button
            type="button"
            onClick={ouvrir}
            aria-label={`${action(collecte)} la collecte ${titreCollecte(collecte)}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-gradient-to-b from-accent to-accent px-4 text-[13px] font-bold text-primary shadow-[0_8px_18px_-10px_hsl(var(--accent)/0.9),inset_0_1px_0_rgba(255,255,255,0.25)] transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            {libelleAction}
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      </footer>
    </article>
  );
}

/** Collectes d'une société (maquette) : une carte par collecte, deux par rangée sur grand écran. */
export function CollectesSocieteVue({ collectes, onDelete, mobile = false }: { collectes: Collecte[]; onDelete?: (collecte: Collecte) => void; /** Petit écran : cartes mobiles (maquette). */ mobile?: boolean }) {
  const now = useMemo(() => new Date(), []);
  const triees = useMemo(() => [...collectes].sort((a, b) => b.majLe.localeCompare(a.majLe)), [collectes]);
  const rangs = useMemo(() => rangsHomonymes(collectes), [collectes]);
  if (mobile) {
    return (
      <div className="col-cc-liste" data-testid="collectes-societe">
        {triees.map((c) => <CarteCollecte key={c.id} collecte={c} rang={rangs.get(c.id)} now={now} onDelete={onDelete} mobile />)}
      </div>
    );
  }
  return (
    <div className="grid gap-4 bg-muted px-5 pb-6 pt-5 xl:grid-cols-2" data-testid="collectes-societe">
      {triees.map((c) => (
        <CarteCollecte key={c.id} collecte={c} rang={rangs.get(c.id)} now={now} onDelete={onDelete} />
      ))}
    </div>
  );
}
