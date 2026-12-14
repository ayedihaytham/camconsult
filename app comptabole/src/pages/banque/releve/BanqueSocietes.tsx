import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { aFaire, etatSociete, listerSocietes, totauxCabinet } from "@/lib/banqueSocietes";
import { montant } from "@/lib/etatsFinanciers/cloture";
import { cn } from "@/lib/utils";
import { useBanque } from "@/store/banque";
import { useData, useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./releve.css";

const COURT = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const ETAT = { ok: "tombe juste", ecart: "en écart", saisir: "solde réel à saisir" } as const;

/** Banque, l'entrée : une chemise par société, avec ses comptes et les douze mois de l'année ; celles qui ont du travail d'abord (docs/banque-releve.md). */
export function BanqueSocietes() {
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const synthese = useBanque((s) => s.synthese);
  const chargee = useBanque((s) => s.syntheseChargee);
  const fetchSynthese = useBanque((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const visibles = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)), [toutes, canSeeSociete]);
  const liste = useMemo(() => listerSocietes(visibles, synthese, { recherche: q, filtre: "toutes" }), [visibles, synthese, q]);
  const aTraiter = liste.filter((s) => etatSociete(synthese[s.id]) === "traiter");
  const aJour = liste.filter((s) => etatSociete(synthese[s.id]) === "jour");
  const sans = liste.filter((s) => etatSociete(synthese[s.id]) === "sans");
  const cabinet = useMemo(() => totauxCabinet(visibles, synthese), [visibles, synthese]);
  const chargement = !hydrate || !chargee;

  // Une société est déjà choisie : sa banque s'ouvre directement.
  if (societeActive) return <Navigate to={`/banque/${societeActive.id}`} replace />;

  const chemise = (s: Societe) => {
    const l = synthese[s.id];
    const taches = aFaire(l);
    const avecCompte = Boolean(l && l.comptes.length > 0);
    return (
      <li key={s.id}>
        <Link className={cn("ef5-chemise bq-chemise", !avecCompte && "is-vide")} to={`/banque/${s.id}`}>
          <span className="ef5-chemise__code">{s.code || "···"}</span>
          <b>{s.raisonSociale}</b>
          <small>{avecCompte ? l!.comptes.map((c) => `${c.banque} ${c.devise} ${montant(c.solde)}`).join(", ") : "Aucun compte bancaire"}</small>
          {avecCompte && l!.annee && (
            <>
              <span className="bq-annee" aria-hidden="true">
                {l!.mois.map((e, i) => (
                  <span key={i} className={cn(e && `is-${e}`)}>
                    {COURT[i]}
                  </span>
                ))}
              </span>
              <span className="sr-only">
                {l!.annee} :{" "}
                {l!.mois
                  .map((e, i) => (e ? `${MOIS[i]} ${ETAT[e]}` : null))
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </>
          )}
          {taches.length > 0 ? (
            <span className="bq-chemise__taches">
              {taches.slice(0, 3).map((t) => (
                <span key={t} className="efq-ton is-ambre">
                  {t}
                </span>
              ))}
            </span>
          ) : avecCompte ? (
            <span className="bq-chemise__taches">
              <span className="efq-ton is-vert">À jour</span>
            </span>
          ) : null}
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
        <ul className="ef5-chemises bq-chemises">{g.map(chemise)}</ul>
      </section>
    );

  return (
    <div className="tt ef bq">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Banque"
          phrase={chargement ? "Les relevés arrivent sur la table…" : "Choisissez la société dont vous rapprochez les comptes ; celles qui ont du travail passent devant."}
          libelleTotaux="La banque du cabinet"
          chargement={chargement}
          totaux={[
                  { cle: "paiements", valeur: cabinet.paiements, libelle: cabinet.paiements > 1 ? "paiements à rapprocher" : "paiement à rapprocher", alerte: cabinet.paiements > 0 },
                  { cle: "ecarts", valeur: cabinet.moisEnEcart, libelle: "mois en écart", alerte: cabinet.moisEnEcart > 0 },
                  ...(aTraiter.length ? [{ cle: "traiter", valeur: aTraiter.length, libelle: aTraiter.length > 1 ? "sociétés à traiter" : "société à traiter", vers: "bq-g-traiter" }] : []),
                ]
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
                  Avec un compte
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        <div data-tour="banque-societes">
          {!chargement && aTraiter.length + aJour.length + (toutesAffichees ? sans.length : 0) === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? "Aucune société dans votre périmètre." : q ? "Aucune société ne correspond." : "Aucune société n'a encore de compte bancaire. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {groupe("bq-g-traiter", "À traiter", aTraiter)}
          {groupe("bq-g-jour", "À jour", aJour)}
          {toutesAffichees && groupe("bq-g-sans", "Sans compte", sans)}
        </div>
      </div>
    </div>
  );
}
