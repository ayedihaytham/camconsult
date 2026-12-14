import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { parSociete, type LigneSocieteSouche } from "@/lib/soucheCarnets";
import { fmtMontant, SEUIL_ATTENTE_JOURS } from "@/lib/soucheCheques/model";
import { useData, useSocietes } from "@/store/data";
import { useSoucheCheques } from "@/store/soucheCheques";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./carnets.css";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Souche de chèques, l'entrée : pour chaque société, ce que la banque n'a pas encore débité ; lu en une seule synthèse (docs/souche-carnets.md). */
export function SoucheSocietes() {
  const { canSeeSociete } = usePermissions();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const synthese = useSoucheCheques((s) => s.synthese);
  const chargee = useSoucheCheques((s) => s.syntheseChargee);
  const fetchSynthese = useSoucheCheques((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const lignes = useMemo(() => parSociete(synthese), [synthese]);
  const visibles = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr")), [toutes, canSeeSociete]);
  const cherchees = useMemo(() => {
    const t = sansAccents(q.trim());
    return t ? visibles.filter((s) => sansAccents(`${s.raisonSociale} ${s.code ?? ""} ${s.rne ?? ""}`).includes(t)) : visibles;
  }, [visibles, q]);
  const aDebiter = cherchees.filter((s) => (lignes[s.id]?.aDebiter ?? 0) > 0).sort((a, b) => (lignes[b.id]?.attente ?? 0) - (lignes[a.id]?.attente ?? 0));
  const aJour = cherchees.filter((s) => lignes[s.id] && lignes[s.id].aDebiter === 0);
  const sans = cherchees.filter((s) => !lignes[s.id]);
  const total = visibles.reduce((t, s) => ({ aDebiter: t.aDebiter + (lignes[s.id]?.aDebiter ?? 0), attente: t.attente + (lignes[s.id]?.attente ?? 0) }), { aDebiter: 0, attente: 0 });
  const chargement = !hydrate || !chargee;

  const ligne = (s: Societe) => {
    const l: LigneSocieteSouche | undefined = lignes[s.id];
    return (
      <li key={s.id}>
        <Link to={`/souche-cheques/${s.id}`}>
          <span className="sc-societes__nom">
            <b>{s.raisonSociale}</b>
            <small>{l ? `${l.nb} chèque${l.nb > 1 ? "s" : ""} dans la souche` : "Aucun chèque saisi"}</small>
          </span>
          <span className="sc-societes__reste">
            {l?.restes.length ? (
              l.restes.map((r) => (
                <span key={r.devise}>
                  {fmtMontant(r.reste)} <small>{r.devise}</small>
                </span>
              ))
            ) : (
              <span className="is-doux">{l ? "Tout est débité" : "–"}</span>
            )}
          </span>
          <span className="sc-societes__etat">
            {l && l.attente > 0 ? (
              <span className="efq-ton is-rouge">{l.attente} en attente</span>
            ) : l && l.aDebiter > 0 ? (
              <span className="efq-ton is-ambre">{l.aDebiter} à débiter</span>
            ) : l ? (
              <span className="efq-ton is-vert">À jour</span>
            ) : null}
          </span>
        </Link>
      </li>
    );
  };

  const groupe = (id: string, titre: string, g: Societe[]) =>
    g.length > 0 && (
      <section className="ef5-groupe" aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <ul className="sc-societes">{g.map(ligne)}</ul>
      </section>
    );

  return (
    <div className="tt ef bq sc">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, chèques émis par les clients"
          titre="Souches de chèques"
          phrase={chargement ? "Les souches arrivent sur la table…" : "Pour chaque société, ce que la banque n'a pas encore débité. Une société s'ouvre sur sa souche."}
          libelleTotaux="Les souches du cabinet"
          chargement={chargement}
          totaux={[
            { cle: "adebiter", valeur: total.aDebiter, libelle: total.aDebiter > 1 ? "chèques à débiter" : "chèque à débiter", ...(aDebiter.length ? { vers: "sc-g-debiter" } : {}) },
            { cle: "attente", valeur: total.attente, libelle: `en attente depuis plus de ${SEUIL_ATTENTE_JOURS} jours`, alerte: total.attente > 0 },
          ]}
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
              </label>
              <div className="ef2-choix is-sombre" role="group" aria-label="Sociétés affichées">
                <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
                  Avec des chèques
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        <div data-tour="cheques-societes">
          {!chargement && aDebiter.length + aJour.length + (toutesAffichees ? sans.length : 0) === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? "Aucune société dans votre périmètre." : q ? "Aucune société ne correspond." : "Aucune société n'a encore de chèque dans sa souche. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {groupe("sc-g-debiter", "À débiter", aDebiter)}
          {groupe("sc-g-jour", "À jour", aJour)}
          {toutesAffichees && groupe("sc-g-sans", "Sans chèque", sans)}
        </div>
      </div>
    </div>
  );
}
