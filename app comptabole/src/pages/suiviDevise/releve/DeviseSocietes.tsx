import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { aFaireDevise, etatSocieteDevise, montantDevise } from "@/lib/suiviDeviseReleve";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import { useSuiviDevise } from "@/store/suiviDevise";
import type { Societe, SyntheseDevise } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./devise.css";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Suivi client devise, l'entrée : une chemise par société, ce que ses clients doivent encore devise par devise ; celles qui ont du travail
 * d'abord (docs/suivi-devise-releve.md). Une seule lecture pour toutes les sociétés. */
export function DeviseSocietes() {
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const synthese = useSuiviDevise((s) => s.synthese);
  const fetchSynthese = useSuiviDevise((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);

  useEffect(() => {
    void fetchSynthese().catch(() => undefined);
  }, [fetchSynthese]);

  const par = useMemo(() => new Map((synthese ?? []).map((l) => [l.societeId, l])), [synthese]);
  const visibles = useMemo(() => {
    const t = sansAccents(q.trim());
    return toutes
      .filter((s) => canSeeSociete(s.id))
      .filter((s) => !t || sansAccents(`${s.raisonSociale} ${s.code ?? ""} ${s.rne ?? ""}`).includes(t))
      .sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr"));
  }, [toutes, canSeeSociete, q]);
  const groupe = (e: string) => visibles.filter((s) => etatSocieteDevise(par.get(s.id)) === e);
  const aTraiter = groupe("traiter");
  const aJour = groupe("jour");
  const sans = groupe("sans");
  const chargement = !hydrate || synthese === null;

  const cabinet = useMemo(() => {
    const dus = new Map<string, number>();
    let reprises = 0;
    for (const s of visibles) {
      const l = par.get(s.id);
      if (!l) continue;
      reprises += l.aReprendre + l.sansFiche;
      for (const d of l.dus) dus.set(d.devise, Math.round(((dus.get(d.devise) ?? 0) + d.montant) * 100) / 100);
    }
    return { dus: [...dus.entries()].sort((a, b) => b[1] - a[1]), reprises };
  }, [visibles, par]);

  // Une société est déjà choisie : ses fiches s'ouvrent directement.
  if (societeActive) return <Navigate to={`/suivi-devise/${societeActive.id}`} replace />;

  const chemise = (s: Societe) => {
    const l: SyntheseDevise | undefined = par.get(s.id);
    const taches = aFaireDevise(l);
    const avec = Boolean(l && l.fiches > 0);
    return (
      <li key={s.id}>
        <Link className={cn("ef5-chemise bq-chemise", !avec && "is-vide")} to={`/suivi-devise/${s.id}`}>
          <span className="ef5-chemise__code">{s.code || "···"}</span>
          <b>{s.raisonSociale}</b>
          <small>{avec ? `${l!.fiches} fiche${l!.fiches > 1 ? "s" : ""} client${l!.soldees ? `, ${l!.soldees} soldée${l!.soldees > 1 ? "s" : ""}` : ""}` : "Aucune fiche client en devise"}</small>
          {l && l.dus.length > 0 && (
            <ul className="sd-chemise__dus" aria-label="Restant dû par devise">
              {l.dus.map((d) => (
                <li key={d.devise}>
                  <b>{montantDevise(d.montant, d.devise)}</b> {d.devise}
                </li>
              ))}
            </ul>
          )}
          {taches.length > 0 ? (
            <span className="bq-chemise__taches">
              {taches.map((t) => (
                <span key={t} className="efq-ton is-ambre">
                  {t}
                </span>
              ))}
            </span>
          ) : avec ? (
            <span className="bq-chemise__taches">
              <span className="efq-ton is-vert">{l!.dus.length ? "À jour" : "Tout est réglé"}</span>
            </span>
          ) : null}
        </Link>
      </li>
    );
  };

  const rang = (id: string, titre: string, g: Societe[]) =>
    g.length > 0 && (
      <section className="ef5-groupe" aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <ul className="ef5-chemises bq-chemises">{g.map(chemise)}</ul>
      </section>
    );

  return (
    <div className="tt ef bq sd">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          className="sd-entete"
          dataTour="page-identity"
          titre="Suivi client devise"
          phrase={chargement ? "Les fiches clients arrivent sur la table…" : "Pour chaque société exportatrice, ce que ses clients étrangers doivent encore, devise par devise. Celles qui ont des soldes ou des ventes à reprendre passent devant."}
          libelleTotaux="Ce que les clients du cabinet doivent"
          chargement={chargement}
          totaux={[
            ...(cabinet.dus.length ? cabinet.dus.slice(0, 3).map(([devise, m]) => ({ cle: `du-${devise}`, valeur: montantDevise(m, devise), libelle: `${devise} restant dus` })) : [{ cle: "du", valeur: 0, libelle: "solde dû" }]),
            { cle: "reprises", valeur: cabinet.reprises, libelle: cabinet.reprises > 1 ? "ventes du stock à reprendre" : "vente du stock à reprendre", alerte: cabinet.reprises > 0 },
            ...(aTraiter.length ? [{ cle: "traiter", valeur: aTraiter.length, libelle: aTraiter.length > 1 ? "sociétés à suivre" : "société à suivre", vers: "sd-g-traiter" }] : []),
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
                  Avec des fiches
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        <div data-tour="devise-societes">
          {!chargement && aTraiter.length + aJour.length + (toutesAffichees ? sans.length : 0) === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? (q ? "Aucune société ne correspond." : "Aucune société dans votre périmètre.") : "Aucune société n'a encore de fiche client en devise. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {rang("sd-g-traiter", "À suivre", aTraiter)}
          {rang("sd-g-jour", "À jour", aJour)}
          {toutesAffichees && rang("sd-g-sans", "Sans fiche", sans)}
        </div>
      </div>
    </div>
  );
}
