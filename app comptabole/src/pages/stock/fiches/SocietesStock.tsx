import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Plus, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { aVerifier, listerSocietes, resteTexte } from "@/lib/stock/societes";
import { cn, formatDate } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import { useStock } from "@/store/stock";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/suiviDevise/releve/devise.css";
import "./fiches.css";
import { parCodeClient } from "@/lib/societes/ordre";

const TON: Record<ReturnType<typeof aVerifier>["ton"], string> = { warn: "is-ambre", info: "is-gris", ok: "sk-ton-vert", vide: "is-gris" };

/** Stock, l'entrée : une boîte de fiches par société, celles qui ont quelque chose à vérifier en premier (docs/stock-fiches.md). */
export function SocietesStock() {
  const navigate = useNavigate();
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteAOuvrir();
  const toutes = useSocietes();
  const chargement = useData((s) => !s.hydrated);
  const synthese = useStock((s) => s.synthese);
  const fetchSynthese = useStock((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);
  // Une seule section à la fois, choisie par onglet.
  const [vue, setVue] = useState<"regarder" | "ordre">("regarder");

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const visibles = useMemo(
    () => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)),
    [toutes, canSeeSociete],
  );
  const liste = useMemo(() => listerSocietes(visibles, synthese, { recherche: q, filtre: toutesAffichees ? "toutes" : "avec", tri: "societe", sens: 1 }), [visibles, synthese, q, toutesAffichees]);
  const aRegarder = liste.filter((s) => ["warn", "info"].includes(aVerifier(synthese[s.id]).ton));
  const enOrdre = liste.filter((s) => !aRegarder.includes(s));

  // Une société est déjà choisie : son stock s'ouvre directement.
  if (societeActive) return <Navigate to={`/stock/${societeActive.id}`} replace />;

  const lots = visibles.reduce((n, s) => n + (synthese[s.id]?.mouvements ?? 0), 0);
  const deux = aRegarder.length > 0 && enOrdre.length > 0;
  const coursManquants = visibles.reduce((n, s) => n + (synthese[s.id]?.coursManquants ?? 0), 0);

  const titres = (
    <div className="sk-soc-titres" aria-hidden="true">
      {["Société", "Lots", "Dernier lot", "Reste en stock", "À vérifier", ""].map((t, i) => <span key={i}>{t}</span>)}
    </div>
  );
  /** Une case d'une ligne ; son libellé ne se voit que sur téléphone (sur ordinateur, le titre de colonne le porte). */
  const cas = (libelle: string, valeur: React.ReactNode) => (
    <span>
      <small className="sk-soc__libelle">{libelle} </small>
      {valeur}
    </span>
  );
  const groupe = (id: string, titre: string, g: typeof liste) =>
    g.length > 0 && (
      <section className={cn("sk-groupe-soc", id === "sk-g-regarder" ? "is-regarder" : "is-ordre")} aria-labelledby={id}>
        <h2 id={id}>{titre}</h2>
        {titres}
        <ul className="sk-soc-liste">
          {g.map((s) => {
            const l = synthese[s.id];
            const v = aVerifier(l);
            return (
              <li key={s.id}>
                <Link className="sk-soc" to={`/stock/${s.id}`}>
                  <span className="sk-soc__nom">
                    <b>{s.raisonSociale}</b>
                    <small>{s.code}</small>
                  </span>
                  {cas("Lots", <b>{l?.mouvements ?? 0}</b>)}
                  {cas("Dernier lot", l?.dernierLe ? formatDate(l.dernierLe) : "–")}
                  {cas("Reste", <b>{l?.mouvements ? resteTexte(l) : "–"}</b>)}
                  {cas("À vérifier", <span className={cn("efq-ton", TON[v.ton])}>{v.texte}</span>)}
                  <span className="sk-soc__ouvrir">Ouvrir</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    );

  return (
    <div className="tt ef sk sk-entree sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="sd-haut" data-tour="page-identity">
          <div className="sd-haut__titre">
            <h1>Stock</h1>
            <p>{chargement ? "Les dossiers arrivent…" : lots ? "Les lots de marchandise de chaque société" : "Aucun lot pour l'instant. Choisissez une société pour saisir son premier lot."}</p>
          </div>
          <label className="sd-chercher" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
          </label>
          <div className="sd-haut__gestes" data-tour="stock-actions">
            <Link className="sd-b sk-lien-cours" to="/cours-change">
              {coursManquants > 0 ? `Cours de change, ${coursManquants} à saisir` : "Cours de change"}
            </Link>
            {visibles.length > 0 && (
              <MenuEtats
                classe="efq-b is-plein"
                libelle="Nouveau lot : choisir la société"
                texte="Nouveau lot"
                icone={Plus}
                choix={visibles.map((s) => ({ libelle: s.raisonSociale, icone: ArrowRight, onChoisir: () => navigate(`/stock/${s.id}`, { state: { nouveauLot: true } }) }))}
              />
            )}
          </div>
        </header>

        <div className="sd-carte" data-tour="stock-register">
          <div className="sk-barre">
            {deux && (
              <div className="sk-seg" role="group" aria-label="Sociétés à regarder ou en ordre">
                {([["regarder", "À regarder", aRegarder.length], ["ordre", "En ordre", enOrdre.length]] as const).map(([cle, libelle, nombre]) => (
                  <button key={cle} type="button" aria-pressed={vue === cle} onClick={() => setVue(cle)}>
                    {libelle} <b>{nombre}</b>
                  </button>
                ))}
              </div>
            )}
            <div className="sk-barre__sorties">
              <div className="sk-seg" role="group" aria-label="Sociétés affichées">
                <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>Avec des lots</button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>Toutes</button>
              </div>
            </div>
          </div>
          {!chargement && liste.length === 0 && (
            <div className="sd-vide">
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
          <div className={cn(deux && "sk-vues-soc")} data-vue={vue}>
            {groupe("sk-g-regarder", "À regarder", aRegarder)}
            {groupe("sk-g-ordre", aRegarder.length ? "En ordre" : "Sociétés", enOrdre)}
          </div>
        </div>
      </div>
    </div>
  );
}
