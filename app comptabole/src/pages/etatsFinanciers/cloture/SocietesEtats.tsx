import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, ChevronDown, FileSpreadsheet, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { pluriel } from "@/lib/etatsFinanciers/cloture";
import { filterFinancialSocietes } from "@/lib/etatsFinanciers/societeSearch";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import type { Societe } from "@/types";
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

  return (
    <div className="tt ef">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="efu-tete" data-tour="page-identity">
          <div>
            <h1>États financiers</h1>
            <p>
              {chargement
                ? "Les dossiers arrivent sur la table…"
                : `${pluriel(visibles.length, "société")}. Choisissez celle dont vous préparez les états.`}
            </p>
          </div>
          {isAdmin && (
            <span className="efu-tete__actions">
              <Link className="efq-b is-petit is-clair" to="/grille-affectat">
                <FileSpreadsheet aria-hidden="true" />
                Grille AFFECTAT
              </Link>
            </span>
          )}
        </header>

        <div className="ef5-filtres" data-tour="page-recherche">
          <label className="ef5-cherche-sombre">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
          </label>
          <div className="ef2-choix is-sombre" role="group" aria-label="Statut">
            {[["all", "Toutes"] as const, ...STATUTS].map(([k, t]) => (
              <button key={k} type="button" aria-pressed={statut === k} onClick={() => setStatut(k)}>
                {t}
              </button>
            ))}
          </div>
          {types.length > 1 && (
            <MenuEtats
              sombre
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
        </div>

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
