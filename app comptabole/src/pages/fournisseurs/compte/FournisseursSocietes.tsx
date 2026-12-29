import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { aFaire, etatSociete, listerSocietes, totauxCabinet } from "@/lib/fournisseursSocietes";
import { fmtMontant } from "@/lib/stockRecap";
import { useFournisseurs } from "@/store/fournisseurs";
import { useData, useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RangSociete, RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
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

  const chemise = (s: Societe) => {
    const l = synthese[s.id];
    const taches = aFaire(l);
    const avec = Boolean(l && l.factures > 0);
    const reglees = avec ? l!.factures - l!.impayees : 0;
    return (
      <RangSociete
        key={s.id}
        to={`/fournisseurs/${s.id}`}
        nom={s.raisonSociale}
        code={s.code}
        vide={!avec}
        detail={
          avec
            ? `${l!.fournisseurs} fournisseur${l!.fournisseurs > 1 ? "s" : ""}, ${l!.factures} facture${l!.factures > 1 ? "s" : ""}`
            : l && l.paiementsARapprocher > 0
              ? "Aucune facture d'achat dans le stock"
              : "Aucune facture d'achat"
        }
        barre={avec ? [{ n: l!.impayees, ton: "rouge" }, { n: reglees, ton: "vert" }] : undefined}
        barreTexte={avec ? `${l!.impayees} à régler, ${reglees} réglée${reglees > 1 ? "s" : ""}` : undefined}
        sous={
          avec && l!.principaux.length > 0 ? (
            <ul className="fo-principaux" aria-label="Plus gros soldes dus">
              {l!.principaux.map((p) => (
                <li key={p.nom}>
                  <span>{p.nom}</span>
                  <b>{p.soldes.map((d) => `${fmtMontant(d.montant)} ${d.devise}`).join(", ") || "Soldé"}</b>
                </li>
              ))}
            </ul>
          ) : undefined
        }
        montant={
          avec &&
          (l!.soldes.length ? (
            l!.soldes.map((d) => (
              <span key={d.devise}>
                {fmtMontant(d.montant)} <small>{d.devise}</small>
              </span>
            ))
          ) : (
            <span className="is-doux">Soldé</span>
          ))
        }
        puces={
          taches.length > 0 ? (
            taches.slice(0, 3).map((t) => (
              <span key={t} className="efq-ton is-ambre">
                {t}
              </span>
            ))
          ) : avec ? (
            <span className="efq-ton is-vert">À jour</span>
          ) : null
        }
      />
    );
  };

  const groupe = (id: string, titre: string, g: Societe[]) =>
    g.length > 0 && (
      <section className="ef5-groupe" aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <RegistreSocietes>{g.map(chemise)}</RegistreSocietes>
      </section>
    );

  return (
    <div className="tt ef bq fo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Fournisseurs"
          phrase={chargement ? "Les comptes fournisseurs arrivent sur la table…" : "Choisissez la société dont vous suivez les achats ; celles qui ont des factures à régler passent devant."}
          libelleTotaux="Les fournisseurs du cabinet"
          chargement={chargement}
          totaux={[
                  { cle: "impayees", valeur: cabinet.impayees, libelle: cabinet.impayees > 1 ? "factures à régler" : "facture à régler", alerte: cabinet.impayees > 0 },
                  { cle: "paiements", valeur: cabinet.paiements, libelle: cabinet.paiements > 1 ? "paiements en banque à rapprocher" : "paiement en banque à rapprocher", alerte: cabinet.paiements > 0 },
                  ...(aTraiter.length ? [{ cle: "traiter", valeur: aTraiter.length, libelle: aTraiter.length > 1 ? "sociétés à traiter" : "société à traiter", vers: "fo-g-traiter" }] : []),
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
          {groupe("fo-g-traiter", "À traiter", aTraiter)}
          {groupe("fo-g-jour", "À jour", aJour)}
          {toutesAffichees && groupe("fo-g-sans", "Sans achat", sans)}
        </div>
      </div>
    </div>
  );
}
