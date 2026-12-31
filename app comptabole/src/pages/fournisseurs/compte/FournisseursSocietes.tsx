import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { etatSociete, listerSocietes, totauxCabinet } from "@/lib/fournisseursSocietes";
import { fmtMontant } from "@/lib/stockRecap";
import { useFournisseurs } from "@/store/fournisseurs";
import { useData, useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { initialesSociete, teinte } from "@/components/layout/tapis/RegistreSocietes";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./fournisseurs.css";

/** Fournisseurs, l'entrée : une chemise par société, ses principaux fournisseurs et leur solde dû ; celles qui ont du travail d'abord (docs/fournisseurs-compte.md). */
export function FournisseursSocietes() {
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteAOuvrir();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const synthese = useFournisseurs((s) => s.synthese);
  const chargee = useFournisseurs((s) => s.syntheseChargee);
  const fetchSynthese = useFournisseurs((s) => s.fetchSynthese);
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

  // Une société est déjà choisie : ses fournisseurs s'ouvrent directement.
  if (societeActive) return <Navigate to={`/fournisseurs/${societeActive.id}`} replace />;

  const ligne = (s: Societe) => {
    const l = synthese[s.id];
    const avec = Boolean(l && l.factures > 0);
    const quoi = !avec
      ? "Aucune facture d'achat"
      : [
          l!.fournisseurs === 1 && l!.principaux[0] ? l!.principaux[0].nom : `${l!.fournisseurs} fournisseurs`,
          l!.impayees > 0 ? `${l!.impayees} à régler` : "à jour",
        ].join(" · ");
    const paiements = l?.paiementsARapprocher ?? 0;
    return (
      <li key={s.id}>
        <Link className="fo-soc" to={`/fournisseurs/${s.id}`}>
          <span className="fo-soc__ini" style={{ "--rg-teinte": teinte(s.raisonSociale) } as CSSProperties} aria-hidden="true">
            {initialesSociete(s.raisonSociale)}
          </span>
          <span className="fo-soc__nom">
            <b>{s.raisonSociale}</b>
            <small>
              {s.code ? `${s.code} · ` : ""}
              {quoi}
            </small>
            {paiements > 0 && (
              <small className="fo-soc__banque">
                {paiements} paiement{paiements > 1 ? "s" : ""} à rapprocher
              </small>
            )}
          </span>
          <span className="fo-soc__mt">
            {avec &&
              (l!.soldes.length ? (
                l!.soldes.map((d) => (
                  <span key={d.devise}>
                    <b>{fmtMontant(d.montant)}</b> <small>{d.devise} dus</small>
                  </span>
                ))
              ) : (
                <small>Soldé</small>
              ))}
          </span>
          <span className="fo-soc__ouvrir">Ouvrir</span>
        </Link>
      </li>
    );
  };

  const groupes = [
    { id: "fo-g-traiter", titre: "À traiter", liste: aTraiter },
    { id: "fo-g-jour", titre: "À jour", liste: aJour },
    { id: "fo-g-sans", titre: "Sans achat", liste: toutesAffichees ? sans : [] },
  ].filter((g) => g.liste.length > 0);

  return (
    <div className="tt ef bq fo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          leger
          titre="Fournisseurs"
          surtitre={chargement ? undefined : `${aTraiter.length + aJour.length} société${aTraiter.length + aJour.length > 1 ? "s" : ""}`}
          phrase={chargement ? "Les comptes fournisseurs arrivent sur la table…" : "Choisissez la société dont vous suivez les achats ; celles qui ont des factures à régler passent devant."}
          libelleTotaux="Les fournisseurs du cabinet"
          chargement={chargement}
          totaux={[
                  { cle: "impayees", valeur: cabinet.impayees, libelle: cabinet.impayees > 1 ? "factures à régler" : "facture à régler", alerte: cabinet.impayees > 0 },
                  { cle: "paiements", valeur: cabinet.paiements, libelle: cabinet.paiements > 1 ? "paiements en banque à rapprocher" : "paiement en banque à rapprocher", alerte: cabinet.paiements > 0 },
                  ...(aTraiter.length ? [{ cle: "traiter", valeur: aTraiter.length, libelle: aTraiter.length > 1 ? "sociétés à traiter" : "société à traiter", vers: "fo-g-traiter" }] : []),
                ].filter((t) => t.valeur !== 0)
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
                  Avec des achats
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        <div data-tour="fournisseurs-societes">
          {!chargement && aTraiter.length + aJour.length + (toutesAffichees ? sans.length : 0) === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? "Aucune société dans votre périmètre." : q ? "Aucune société ne correspond." : "Aucune société n'a encore de facture d'achat dans le stock. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {groupes.map((g) => (
            <section key={g.id} id={g.id} className="fo-socs" aria-label={`${g.titre}, ${g.liste.length}`}>
              {groupes.length > 1 && <h2>{g.titre}</h2>}
              <ul>{g.liste.map(ligne)}</ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
