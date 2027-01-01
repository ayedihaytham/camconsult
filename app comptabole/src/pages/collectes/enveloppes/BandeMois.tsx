import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Lock, SlidersHorizontal, X } from "lucide-react";
import { cleMois, moisAVenir, MOIS_LONGS, resumeMois, syntheseParMois } from "@/lib/collecte/moisExercice";
import { TAB_BY_KEY } from "@/lib/collecte/tabs";
import type { FiltreEcheanceCollecte, FiltresCollectes, FiltreStatutCollecte } from "@/lib/collecte/enveloppes";
import type { Collecte } from "@/types";

const NOM = (i: number) => MOIS_LONGS[i].charAt(0).toUpperCase() + MOIS_LONGS[i].slice(1);

/** Le choix du mois : un bouton qui ouvre la liste des douze mois de l'année. Un mois pas encore arrivé est verrouillé. */
export function ChoixMois({
  libelle,
  collectes,
  annee,
  onAnnee,
  mois,
  onMois,
  maintenant,
}: {
  libelle: string;
  collectes: Collecte[];
  annee: number;
  onAnnee: (a: number) => void;
  mois: string | null;
  onMois: (m: string) => void;
  maintenant: Date;
}) {
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      setOuvert(false);
      racine.current?.querySelector("button")?.focus();
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap, true);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap, true);
    };
  }, [ouvert]);
  const synthese = syntheseParMois(collectes, annee, maintenant);
  const choisir = (m: string) => {
    onMois(m);
    setOuvert(false);
  };
  return (
    <div className="ev-mc" ref={racine}>
      <button type="button" className="cv-filtre" aria-expanded={ouvert} aria-controls="ev-mc-liste" onClick={() => setOuvert((v) => !v)}>
        {libelle}
        <ChevronDown aria-hidden="true" />
      </button>
      {ouvert && (
        <div id="ev-mc-liste" className="ev-mc__carte" role="group" aria-label={`Mois de ${annee}`}>
          <div className="ev-mc__annee">
            <button type="button" aria-label="Année précédente" onClick={() => onAnnee(annee - 1)}><ChevronLeft aria-hidden="true" /></button>
            <b>{annee}</b>
            <button type="button" aria-label="Année suivante" disabled={annee >= maintenant.getFullYear()} onClick={() => onAnnee(annee + 1)}><ChevronRight aria-hidden="true" /></button>
          </div>
          <ul>
            {synthese.map((s, i) => {
              const cle = cleMois(annee, i);
              const verrouille = moisAVenir(cle, maintenant);
              return (
                <li key={cle}>
                  <button type="button" disabled={verrouille} aria-pressed={mois === cle} onClick={() => choisir(cle)}>
                    <span>{NOM(i)}</span>
                    {verrouille ? (
                      <small><Lock aria-hidden="true" />Pas encore arrivé</small>
                    ) : (
                      <small className={`is-${s.etat}`}>{resumeMois(s)}</small>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
          <button type="button" className="ev-mc__tout" aria-pressed={mois === String(annee)} onClick={() => choisir(String(annee))}>Toute l'année {annee}</button>
        </div>
      )}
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
