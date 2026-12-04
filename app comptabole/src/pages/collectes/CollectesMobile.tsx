import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Archive, ChevronRight, CircleCheck, Clock3, Phone, Plus, Search, Send, SlidersHorizontal, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { Collecte, Societe } from "@/types";
import { cn, initials } from "@/lib/utils";
import { aExaminer, grouperParSociete } from "./CollectesRegistre";
import { tableauxRecus } from "./CollectesSocietes";
import "./collectes-mobile.css";

const REQUETE_PETIT_ECRAN = "(max-width: 1023px)";

/** Vrai sous 1024 px (même seuil que le reste de l'application). Faux sans `matchMedia` : la page garde alors sa présentation grand écran. */
export function usePetitEcran(): boolean {
  const lire = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(REQUETE_PETIT_ECRAN).matches;
  const [petit, setPetit] = useState(lire);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia(REQUETE_PETIT_ECRAN);
    const suivre = () => setPetit(mql.matches);
    suivre();
    mql.addEventListener("change", suivre);
    return () => mql.removeEventListener("change", suivre);
  }, []);
  return petit;
}

/** Barre de recherche mobile : loupe, champ, puis le bouton unique qui ouvre tous les filtres. */
export function RechercheMobile({ value, onChange, placeholder, label, filtres }: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  filtres: ReactNode;
}) {
  return (
    <div className="col-m-recherche">
      <span className="col-m-recherche__icone" aria-hidden="true"><Search /></span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} enterKeyHint="search" />
      {value && (
        <button type="button" className="col-m-recherche__effacer" onClick={() => onChange("")} aria-label="Effacer la recherche">
          <X aria-hidden="true" />
        </button>
      )}
      <span className="col-m-recherche__sep" aria-hidden="true" />
      {filtres}
    </div>
  );
}

/** Bouton filtre (une seule icône) et panneau du bas qui regroupe tous les filtres ; chaque choix s'applique tout de suite. */
export function FiltresMobile({ titre, actifs, resultat, onReinitialiser, children }: {
  titre: string;
  actifs: number;
  /** « 12 collectes » : ce que la liste affichera en fermant le panneau. */
  resultat: string;
  onReinitialiser: () => void;
  children: ReactNode;
}) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <button
        type="button"
        className={cn("col-m-filtre", actifs > 0 && "is-actif")}
        onClick={() => setOuvert(true)}
        aria-label={actifs > 0 ? `${titre} (${actifs} actif${actifs > 1 ? "s" : ""})` : titre}
      >
        <SlidersHorizontal aria-hidden="true" />
        {actifs > 0 && <b aria-hidden="true">{actifs}</b>}
      </button>
      <Sheet open={ouvert} onOpenChange={setOuvert}>
        <SheetContent side="bottom" className="col-m-panneau">
          <SheetHeader className="col-m-panneau__tete">
            <SheetTitle>{titre}</SheetTitle>
            <SheetDescription>Touchez un choix : la liste se met à jour aussitôt.</SheetDescription>
          </SheetHeader>
          <div className="col-m-panneau__corps">{children}</div>
          <div className="col-m-panneau__pied">
            <button type="button" className="col-m-panneau__reinit" onClick={onReinitialiser} disabled={actifs === 0}>Réinitialiser</button>
            <button type="button" className="col-m-panneau__voir" onClick={() => setOuvert(false)}>Voir {resultat}</button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}

/** Groupe de choix en pastilles dans le panneau des filtres (un toucher = un choix). */
export function PucesFiltre<T extends string>({ titre, options, value, onChange }: {
  titre: string;
  options: { value: T; label: string; count?: number; point?: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <section className="col-m-groupe" aria-label={titre}>
      <h3>{titre}</h3>
      <div role="group" aria-label={titre} className="col-m-puces">
        {options.map((o) => (
          <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
            {o.point && <span aria-hidden="true" className={cn("col-m-puces__point", o.point)} />}
            {o.label}
            {o.count !== undefined && <b>{o.count}</b>}
          </button>
        ))}
      </div>
    </section>
  );
}

export interface TuileMobile {
  label: string;
  value: number | string;
  icone: LucideIcon;
  ton: "bleu" | "rouge";
  actif?: boolean;
  onClick: () => void;
}

/** Tuiles de chiffres avec icône ; un toucher filtre la liste, un second toucher retire le filtre. */
export function TuilesMobile({ tuiles }: { tuiles: TuileMobile[] }) {
  return (
    <div className="col-m-tuiles">
      {tuiles.map((t) => (
        <button key={t.label} type="button" className={cn("col-m-tuile", `is-${t.ton}`)} aria-pressed={Boolean(t.actif)} onClick={t.onClick}>
          <span className="col-m-tuile__icone" aria-hidden="true"><t.icone /></span>
          <span className="col-m-tuile__label">{t.label}</span>
          <b>{t.value}</b>
        </button>
      ))}
    </div>
  );
}

/** Ligne sous les tuiles : nombre de résultats à gauche, vue en cours à droite. */
export function CompteMobile({ children, vue }: { children: ReactNode; vue: string }) {
  return (
    <div className="col-m-compte" aria-live="polite">
      <span>{children}</span>
      <em>{vue}</em>
    </div>
  );
}

/** Filtre actif rappelé sous les tuiles, retiré d'un toucher. */
export function PuceActive({ label, onRetirer }: { label: string; onRetirer: () => void }) {
  return (
    <button type="button" className="col-m-active" onClick={onRetirer} aria-label={`Retirer le filtre ${label}`}>
      {label}
      <X aria-hidden="true" />
    </button>
  );
}

/** Bouton flottant « Nouvelle collecte ». */
export function BoutonNouvelleCollecte({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" data-tour="page-primary-action" className="col-m-fab" onClick={onClick}>
      <Plus aria-hidden="true" />
      Nouvelle collecte
    </button>
  );
}

const ETAT_COLLECTE: Record<Collecte["statut"], { label: string; icone: LucideIcon; classe: string }> = {
  brouillon: { label: "Chez le client", icone: Send, classe: "is-gris" },
  transmis: { label: "Transmise", icone: Clock3, classe: "is-bleu" },
  a_corriger: { label: "À corriger", icone: TriangleAlert, classe: "is-ambre" },
  valide: { label: "Validée", icone: CircleCheck, classe: "is-vert" },
  archive: { label: "Archivée", icone: Archive, classe: "is-gris" },
};

/** « 2026-12-05 » → « 05 Déc 2026 ». */
function dateCourte(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  const mois = d.toLocaleDateString("fr-FR", { month: "short" }).replace(".", "");
  return `${String(d.getDate()).padStart(2, "0")} ${mois.charAt(0).toUpperCase()}${mois.slice(1)} ${d.getFullYear()}`;
}

/** Une carte par société : code, état de la collecte à traiter, contact, chiffres clés, puis « Ouvrir » en un toucher. */
export function CollectesSocietesMobile({ collectes, socNom, societes, isCabinet, onOuvrirSociete }: {
  collectes: Collecte[];
  socNom: (societeId: string) => string;
  societes: Map<string, Societe>;
  isCabinet: boolean;
  onOuvrirSociete: (societeId: string) => void;
}) {
  const now = useMemo(() => new Date(), []);
  const groupes = useMemo(() => grouperParSociete(collectes, socNom, now), [collectes, socNom, now]);
  return (
    <ul className="col-m-liste" aria-label="Sociétés">
      {groupes.map((g) => {
        const societe = societes.get(g.societeId);
        const { recus, total, pourcent } = tableauxRecus(g.collectes);
        const aVerifier = g.collectes.find((c) => aExaminer(c) > 0);
        // Collecte mise en avant : celle à vérifier, sinon la première en retard, sinon la plus récente.
        const principale = aVerifier ?? g.collectes.find((c) => isOverdueCollection(c, now)) ?? g.collectes[0];
        const etat = ETAT_COLLECTE[principale.statut];
        const libelleEtat = principale.statut === "transmis" && isCabinet ? "À examiner" : etat.label;
        const enRetard = isOverdueCollection(principale, now);
        return (
          <li key={g.societeId}>
            <article className="col-carte" aria-label={g.nom}>
              <div className="col-carte__haut">
                {societe?.code ? <span className="col-carte__code">{societe.code}</span> : <span />}
                <span className={cn("col-carte__etat", etat.classe)}>
                  <etat.icone aria-hidden="true" />
                  {libelleEtat}
                </span>
                {g.enRetard > 0 && <span className="col-carte__retard">En retard</span>}
              </div>
              <div className="col-carte__id">
                <span className="col-carte__avatar" aria-hidden="true">{initials(g.nom)}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="col-carte__nom">{g.nom}</h3>
                  {societe?.email && <p className="col-carte__email">{societe.email}</p>}
                </div>
              </div>
              <dl className="col-carte__chiffres">
                <div><dt>Collectes</dt><dd>{g.collectes.length} dossier{g.collectes.length > 1 ? "s" : ""}</dd></div>
                <div><dt>Tableaux reçus</dt><dd>{recus}/{total} <small>({pourcent}%)</small></dd></div>
                <div>
                  <dt>Échéance</dt>
                  <dd className={cn(enRetard && "is-rouge")}>{principale.echeance ? dateCourte(principale.echeance) : "Aucune"}</dd>
                </div>
              </dl>
              <div className="col-carte__pied">
                {societe?.telephone ? (
                  <a className="col-carte__tel" href={`tel:${societe.telephone.replace(/\s+/g, "")}`}>
                    <Phone aria-hidden="true" />
                    {societe.telephone}
                  </a>
                ) : <span />}
                <span className="col-carte__actions">
                  <button type="button" className="col-carte__ouvrir" onClick={() => onOuvrirSociete(g.societeId)} aria-label={`Ouvrir les collectes de ${g.nom}`}>
                    Ouvrir
                    <ChevronRight aria-hidden="true" />
                  </button>
                </span>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
