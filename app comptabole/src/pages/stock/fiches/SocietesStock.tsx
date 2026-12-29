import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Coins, Plus, Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { aVerifier, ilYA, listerSocietes, resteTexte } from "@/lib/stock/societes";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import { useStock } from "@/store/stock";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RangSociete, RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/components/layout/tapis/cartes.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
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

  const groupe = (id: string, titre: string, g: typeof liste) =>
    g.length > 0 && (
      <section className={cn("ef5-groupe", id === "sk-g-regarder" ? "is-regarder" : "is-ordre")} aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <RegistreSocietes>
          {g.map((s) => {
            const l = synthese[s.id];
            const v = aVerifier(l);
            return (
              <RangSociete
                key={s.id}
                to={`/stock/${s.id}`}
                nom={s.raisonSociale}
                code={s.code}
                vide={v.ton === "vide"}
                detail={
                  <>
                    {l?.mouvements ? `${l.mouvements} lot${l.mouvements > 1 ? "s" : ""}` : "Aucun lot"}
                    {l?.dernierLe && `, dernier lot ${ilYA(l.dernierLe)}`}
                  </>
                }
                montant={
                  l?.reste !== undefined && l.mouvements > 0 ? (
                    <span>
                      <small>reste</small> {resteTexte(l)}
                    </span>
                  ) : undefined
                }
                puces={<span className={cn("efq-ton", TON[v.ton])}>{v.texte}</span>}
              />
            );
          })}
        </RegistreSocietes>
      </section>
    );

  return (
    <div className="tt ef sk sk-entree">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Stock"
          phrase={
            chargement
              ? "Les dossiers arrivent sur la table…"
              : lots
                ? "Choisissez la société dont vous suivez les lots."
                : "Aucun lot pour l'instant. Choisissez une société pour saisir son premier lot."
          }
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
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
            </>
          }
          tours={{ actions: "stock-actions" }}
          actions={
            <>
              <Link className="em-b" to="/cours-change">
                <Coins aria-hidden="true" />
                {coursManquants > 0 ? `Cours de change, ${coursManquants} à saisir` : "Cours de change"}
              </Link>
              {visibles.length > 0 && (
                <MenuEtats
                  classe="em-b is-plein"
                  libelle="Nouveau lot : choisir la société"
                  texte="Nouveau lot"
                  icone={Plus}
                  choix={visibles.map((s) => ({ libelle: s.raisonSociale, icone: ArrowRight, onChoisir: () => navigate(`/stock/${s.id}`, { state: { nouveauLot: true } }) }))}
                />
              )}
            </>
          }
        />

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
          {deux && (
            <div className="ct-onglets" role="group" aria-label="Sociétés à regarder ou en ordre">
              {([["regarder", "À regarder", aRegarder.length], ["ordre", "En ordre", enOrdre.length]] as const).map(([cle, libelle, nombre]) => (
                <button key={cle} type="button" className={cn("ct-onglet", vue === cle && "is-actif")} aria-pressed={vue === cle} onClick={() => setVue(cle)}>
                  {libelle} <b>{nombre}</b>
                </button>
              ))}
            </div>
          )}
          <div className={cn("sk-colonnes", deux && "is-deux")} data-vue={vue}>
            {groupe("sk-g-regarder", "À regarder", aRegarder)}
            {groupe("sk-g-ordre", aRegarder.length ? "En ordre" : "Sociétés", enOrdre)}
          </div>
        </div>
      </div>
    </div>
  );
}
