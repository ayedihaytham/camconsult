import { ChevronLeft, ChevronRight, SlidersHorizontal, X } from "lucide-react";
import { cleMois, MOIS_COURTS, MOIS_LONGS, resumeMois, syntheseParMois } from "@/lib/collecte/moisExercice";
import { TAB_BY_KEY } from "@/lib/collecte/tabs";
import type { FiltreEcheanceCollecte, FiltresCollectes, FiltreStatutCollecte } from "@/lib/collecte/enveloppes";
import type { Collecte } from "@/types";

const NOM = (i: number) => MOIS_LONGS[i].charAt(0).toUpperCase() + MOIS_LONGS[i].slice(1);

/** La bande des mois de l'exercice (app comptabole) : un clic sur un mois ne montre que ses collectes ; le point dit où il en est. */
export function BandeMois({
  collectes,
  annee,
  onAnnee,
  mois,
  onMois,
  maintenant,
}: {
  collectes: Collecte[];
  annee: number;
  onAnnee: (a: number) => void;
  mois: string | null;
  onMois: (m: string | null) => void;
  maintenant: Date;
}) {
  const synthese = syntheseParMois(collectes, annee, maintenant);
  const courant = maintenant.getFullYear() === annee ? maintenant.getMonth() : -1;
  return (
    <div className="ev-mois" role="group" aria-label={`Exercice ${annee}`}>
      <span className="ev-mois__annee">
        <button type="button" aria-label="Année précédente" onClick={() => onAnnee(annee - 1)}><ChevronLeft aria-hidden="true" /></button>
        <b>{annee}</b>
        <button type="button" aria-label="Année suivante" onClick={() => onAnnee(annee + 1)}><ChevronRight aria-hidden="true" /></button>
      </span>
      <button type="button" className="ev-mois__tous" aria-pressed={!mois} onClick={() => onMois(null)}>Tous les mois</button>
      <ol>
        {MOIS_COURTS.map((m, i) => {
          const cle = cleMois(annee, i);
          const s = synthese[i];
          return (
            <li key={cle}>
              <button
                type="button"
                aria-pressed={mois === cle}
                aria-current={i === courant ? "date" : undefined}
                aria-label={`${NOM(i)} ${annee} : ${resumeMois(s)}`}
                title={`${NOM(i)} ${annee} · ${resumeMois(s)}`}
                onClick={() => onMois(mois === cle ? null : cle)}
              >
                {m}
                {s.etat !== "vide" && <i className={`ev-mois__point is-${s.etat}`} aria-hidden="true" />}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const STATUTS: { v: FiltreStatutCollecte; lib: string }[] = [
  { v: "tous", lib: "Tous" },
  { v: "brouillon", lib: "Chez le client" },
  { v: "transmis", lib: "À examiner" },
  { v: "a_corriger", lib: "À corriger" },
  { v: "valide", lib: "Validées" },
  { v: "archive", lib: "Archivées" },
];
const ECHEANCES: { v: FiltreEcheanceCollecte; lib: string }[] = [
  { v: "toutes", lib: "Toutes" },
  { v: "retard", lib: "En retard" },
  { v: "aujourdhui", lib: "Aujourd'hui" },
  { v: "avenir", lib: "À venir" },
  { v: "sans", lib: "Sans échéance" },
];

/** Le bouton qui ouvre les filtres, avec le nombre de filtres actifs. */
export function BoutonFiltres({ ouvert, actifs, onClick }: { ouvert: boolean; actifs: number; onClick: () => void }) {
  return (
    <button type="button" className="tt-filtre ev-filtrer" aria-expanded={ouvert} aria-controls="ev-filtres" onClick={onClick}>
      <SlidersHorizontal aria-hidden="true" />
      Filtres
      {actifs > 0 && <span className="ev-filtrer__nb">{actifs}</span>}
    </button>
  );
}

/** Statut, échéance et type de tableau : les filtres de la liste d'app comptabole. */
export function PanneauFiltres({
  filtres,
  onFiltres,
  collectes,
  resultat,
  onEffacer,
}: {
  filtres: FiltresCollectes;
  onFiltres: (f: FiltresCollectes) => void;
  collectes: Collecte[];
  resultat: number;
  onEffacer: () => void;
}) {
  const tableaux = [...new Set(collectes.flatMap((c) => c.onglets ?? []))]
    .filter((k) => !TAB_BY_KEY[k]?.cabinetSeul)
    .map((k) => ({ k, lib: TAB_BY_KEY[k]?.label ?? k }))
    .sort((a, b) => a.lib.localeCompare(b.lib, "fr"));
  return (
    <section id="ev-filtres" className="ev-filtres" aria-label="Filtres des collectes">
      <div className="ev-filtres__ligne">
        <span className="ev-filtres__titre">Statut</span>
        <div className="ev-choix" role="group" aria-label="Statut">
          {STATUTS.map((s) => (
            <button key={s.v} type="button" aria-pressed={filtres.statut === s.v} onClick={() => onFiltres({ ...filtres, statut: s.v })}>{s.lib}</button>
          ))}
        </div>
      </div>
      <div className="ev-filtres__ligne">
        <span className="ev-filtres__titre">Échéance</span>
        <div className="ev-choix" role="group" aria-label="Échéance">
          {ECHEANCES.map((s) => (
            <button key={s.v} type="button" aria-pressed={filtres.echeance === s.v} onClick={() => onFiltres({ ...filtres, echeance: s.v })}>{s.lib}</button>
          ))}
        </div>
      </div>
      <div className="ev-filtres__ligne">
        <label className="ev-filtres__titre" htmlFor="ev-filtre-tableau">Tableau</label>
        <select id="ev-filtre-tableau" className="ev-select" value={filtres.tableau ?? ""} onChange={(e) => onFiltres({ ...filtres, tableau: e.target.value || null })}>
          <option value="">Tous les tableaux</option>
          {tableaux.map((t) => <option key={t.k} value={t.k}>{t.lib}</option>)}
        </select>
      </div>
      <p className="ev-filtres__pied">
        <span><b>{resultat}</b> collecte{resultat > 1 ? "s" : ""} correspondante{resultat > 1 ? "s" : ""}</span>
        <button type="button" className="tt-lien" onClick={onEffacer}><X aria-hidden="true" />Effacer les filtres</button>
      </p>
    </section>
  );
}
