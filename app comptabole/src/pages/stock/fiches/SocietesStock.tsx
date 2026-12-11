import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Coins, Plus, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { aVerifier, ilYA, listerSocietes, resteTexte } from "@/lib/stock/societes";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import { useStock } from "@/store/stock";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./fiches.css";

const TON: Record<ReturnType<typeof aVerifier>["ton"], string> = { warn: "is-ambre", info: "is-gris", ok: "sk-ton-vert", vide: "is-gris" };

/** Stock, l'entrée : une boîte de fiches par société, celles qui ont quelque chose à vérifier en premier (docs/stock-fiches.md). */
export function SocietesStock() {
  const navigate = useNavigate();
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const toutes = useSocietes();
  const chargement = useData((s) => !s.hydrated);
  const synthese = useStock((s) => s.synthese);
  const fetchSynthese = useStock((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const visibles = useMemo(
    () => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr", { numeric: true })),
    [toutes, canSeeSociete],
  );
  const liste = useMemo(() => listerSocietes(visibles, synthese, { recherche: q, filtre: toutesAffichees ? "toutes" : "avec", tri: "societe", sens: 1 }), [visibles, synthese, q, toutesAffichees]);
  const aRegarder = liste.filter((s) => ["warn", "info"].includes(aVerifier(synthese[s.id]).ton));
  const enOrdre = liste.filter((s) => !aRegarder.includes(s));

  // Une société est déjà choisie : son stock s'ouvre directement.
  if (societeActive) return <Navigate to={`/stock/${societeActive.id}`} replace />;

  const lots = visibles.reduce((n, s) => n + (synthese[s.id]?.mouvements ?? 0), 0);
  const avec = visibles.filter((s) => (synthese[s.id]?.mouvements ?? 0) > 0).length;
  const coursManquants = visibles.reduce((n, s) => n + (synthese[s.id]?.coursManquants ?? 0), 0);

  const groupe = (id: string, titre: string, g: typeof liste) =>
    g.length > 0 && (
      <section className="ef5-groupe" aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <ul className="ef5-chemises sk-boites">
          {g.map((s) => {
            const l = synthese[s.id];
            const v = aVerifier(l);
            return (
              <li key={s.id}>
                <Link className={cn("ef5-chemise sk-boite", v.ton === "vide" && "is-vide")} to={`/stock/${s.id}`}>
                  <span className="ef5-chemise__code">{s.code || "···"}</span>
                  <b>{s.raisonSociale}</b>
                  <span className="sk-boite__lots">
                    {l?.mouvements ? `${l.mouvements} lot${l.mouvements > 1 ? "s" : ""}` : "Aucun lot"}
                    {l?.reste !== undefined && l.mouvements > 0 && <small>reste {resteTexte(l)}</small>}
                  </span>
                  <span className="sk-boite__pied">
                    <span className={cn("efq-ton", TON[v.ton])}>{v.texte}</span>
                    {l?.dernierLe && <small>dernier lot {ilYA(l.dernierLe)}</small>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <div className="tt ef sk">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="efu-tete" data-tour="page-identity">
          <div>
            <h1>Stock</h1>
            <p>
              {chargement
                ? "Les dossiers arrivent sur la table…"
                : lots
                  ? `${lots} lot${lots > 1 ? "s" : ""} dans ${avec} société${avec > 1 ? "s" : ""}. Choisissez celle dont vous suivez les lots.`
                  : "Aucun lot pour l'instant. Choisissez une société pour saisir son premier lot."}
            </p>
          </div>
          <span className="efu-tete__actions" data-tour="stock-actions">
            {visibles.length > 0 && (
              <MenuEtats
                sombre
                libelle="Nouveau lot : choisir la société"
                texte="Nouveau lot"
                icone={Plus}
                choix={visibles.map((s) => ({ libelle: s.raisonSociale, icone: ArrowRight, onChoisir: () => navigate(`/stock/${s.id}`, { state: { nouveauLot: true } }) }))}
              />
            )}
            <Link className="efq-b is-petit is-clair" to="/cours-change">
              <Coins aria-hidden="true" />
              {coursManquants > 0 ? `Cours de change, ${coursManquants} à saisir` : "Cours de change"}
            </Link>
          </span>
        </header>

        <div className="ef5-filtres" data-tour="page-recherche">
          <label className="ef5-cherche-sombre">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
          </label>
          <div className="ef2-choix is-sombre" role="group" aria-label="Sociétés affichées">
            <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
              Avec des lots
            </button>
            <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
              Toutes
            </button>
          </div>
        </div>

        <div data-tour="stock-register">
          {!chargement && liste.length === 0 && (
            <div className="ef5-rien">
              <p>
                {visibles.length === 0
                  ? "Aucune société dans votre périmètre."
                  : q
                    ? "Aucune société ne correspond."
                    : "Aucune société n'a encore de lot. Affichez-les toutes pour en choisir une."}
              </p>
              {visibles.length > 0 && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {groupe("sk-g-regarder", "À regarder", aRegarder)}
          {groupe("sk-g-ordre", aRegarder.length ? "En ordre" : "Sociétés", enOrdre)}
        </div>
      </div>
    </div>
  );
}
