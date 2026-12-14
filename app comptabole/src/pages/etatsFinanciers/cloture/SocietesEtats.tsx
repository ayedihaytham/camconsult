import { useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, FileSpreadsheet, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { filterFinancialSocietes } from "@/lib/etatsFinanciers/societeSearch";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "./pieces";

const STATUTS: [Societe["statut"], string][] = [
  ["actif", "Actives"],
  ["en_attente", "En attente"],
  ["inactif", "Inactives"],
];

/** États financiers, l'entrée : les sociétés du périmètre en chemises, groupées par statut (docs/etats-financiers-cloture.md). */
export function SocietesEtats() {
  const { isAdmin, canSeeSociete } = usePermissions();
  const toutes = useSocietes();
  const chargement = useData((s) => !s.hydrated);
  const [q, setQ] = useState("");
  const [statut, setStatut] = useState<Societe["statut"] | "all">("all");
  const [theme, setTheme] = useState<Societe["theme"] | "all">("all");
  const visibles = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)), [toutes, canSeeSociete]);
  const types = useMemo(() => [...new Set(visibles.map((s) => s.theme).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr-FR")), [visibles]);
  const liste = useMemo(() => filterFinancialSocietes(visibles, { query: q, statut, theme }), [visibles, q, statut, theme]);
  const effacer = () => {
    setQ("");
    setStatut("all");
    setTheme("all");
  };
  // Une société choisie dans la barre du haut s'ouvre directement, comme dans les autres modules par société.
  const societeActive = useSocieteActive();
  if (societeActive) return <Navigate to={`/etats-financiers/${societeActive.id}`} replace />;

  return (
    <div className="tt ef">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="États financiers"
          phrase={chargement ? "Les dossiers arrivent sur la table…" : "Choisissez la société dont vous préparez les états."}
          libelleTotaux="Sociétés par statut, un clic pour filtrer"
          chargement={chargement}
          totaux={STATUTS.map(([k, t]) => ({
                  cle: k,
                  valeur: visibles.filter((s) => s.statut === k).length,
                  libelle: t.toLowerCase(),
                  alerte: k === "en_attente" && visibles.some((s) => s.statut === k),
                  actif: statut === k,
                  onChoisir: () => setStatut(statut === k ? "all" : k),
                }))
          }
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
              </label>
              {types.length > 1 && (
                <MenuEtats
                  classe="em-b"
                  inverse
                  libelle="Type de structure"
                  texte={theme === "all" ? "Toutes les structures" : theme}
                  icone={ChevronDown}
                  choix={[
                    { libelle: "Toutes les structures", icone: Check, onChoisir: () => setTheme("all") },
                    ...types.map((t) => ({ libelle: t, icone: theme === t ? Check : ArrowRight, onChoisir: () => setTheme(t) })),
                  ]}
                />
              )}
            </>
          }
          actions={
            isAdmin && (
              <Link className="em-b" to="/grille-affectat">
                <FileSpreadsheet aria-hidden="true" />
                Grille AFFECTAT
              </Link>
            )
          }
        />

        {!chargement && liste.length === 0 && (
          <div className="ef5-rien">
            <p>{visibles.length ? "Aucune société ne correspond." : "Aucune société dans votre périmètre."}</p>
            {visibles.length > 0 && (
              <button type="button" className="efq-b is-petit" onClick={effacer}>
                Effacer la recherche et les filtres
              </button>
            )}
          </div>
        )}
        {STATUTS.map(([k, t]) => {
          const g = liste.filter((s) => s.statut === k);
          if (!g.length) return null;
          return (
            <section key={k} className="ef5-groupe" aria-labelledby={`ef5-g-${k}`}>
              <h2 id={`ef5-g-${k}`}>
                {t} <small>{g.length}</small>
              </h2>
              <ul className="ef5-chemises" data-tour={k === "actif" ? "page-primary-action" : undefined}>
                {g.map((s) => (
                  <li key={s.id}>
                    <Link className={cn("ef5-chemise", `is-${s.statut}`)} to={`/etats-financiers/${s.id}`}>
                      <span className="ef5-chemise__code">{s.code || "···"}</span>
                      <b>{s.raisonSociale}</b>
                      <small>
                        {s.theme}, {s.rne ? `RNE ${s.rne}` : "RNE non renseigné"}
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
