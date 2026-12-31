import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { aFaireDevise, etatSocieteDevise, montantDevise } from "@/lib/suiviDeviseReleve";
import { cn } from "@/lib/utils";
import { useData, useSocietes } from "@/store/data";
import { useSuiviDevise } from "@/store/suiviDevise";
import type { Societe, SyntheseDevise } from "@/types";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./devise.css";
import { parCodeClient } from "@/lib/societes/ordre";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Suivi client devise, l'entrée : une ligne par société, ce que ses clients doivent encore devise par devise ; celles qui ont du travail
 * d'abord (docs/suivi-devise-releve.md). Une seule lecture pour toutes les sociétés. */
export function DeviseSocietes() {
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteAOuvrir();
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
      .sort((a, b) => parCodeClient(a, b));
  }, [toutes, canSeeSociete, q]);
  const groupe = (e: string) => visibles.filter((s) => etatSocieteDevise(par.get(s.id)) === e);
  const aTraiter = groupe("traiter");
  const aJour = groupe("jour");
  const sans = groupe("sans");
  const affichees = [...aTraiter, ...aJour, ...(toutesAffichees ? sans : [])];
  const chargement = !hydrate || synthese === null;

  // Une société est déjà choisie : ses fiches s'ouvrent directement.
  if (societeActive) return <Navigate to={`/suivi-devise/${societeActive.id}`} replace />;

  const ligne = (s: Societe) => {
    const l: SyntheseDevise | undefined = par.get(s.id);
    const taches = aFaireDevise(l);
    const avec = Boolean(l && l.fiches > 0);
    const du = Boolean(l && l.dus.length > 0);
    const etat = du ? "À encaisser" : avec ? "Tout est réglé" : "Aucune fiche";
    return (
      <li key={s.id}>
        <Link className="sd-li is-societe" to={`/suivi-devise/${s.id}`} state={{ sd: true }}>
          <span className="sd-li__qui">
            <b>{s.raisonSociale}</b>
            <small>{s.code}</small>
          </span>
          <span className="sd-li__sous">
            {avec ? `${l!.fiches} fiche${l!.fiches > 1 ? "s" : ""}${l!.soldees ? ` · ${l!.soldees} soldée${l!.soldees > 1 ? "s" : ""}` : ""}` : "Aucune fiche client en devise"}
            {taches.map((t) => (
              <span key={t} className="efq-ton is-ambre">
                {t}
              </span>
            ))}
          </span>
          <span className="sd-li__mt">
            {du && (
              <span className="sd-li__dus" role="list" aria-label="Restant dû par devise">
                {l!.dus.map((d) => (
                  <span key={d.devise} role="listitem">
                    {montantDevise(d.montant, d.devise)} <small>{d.devise}</small>
                  </span>
                ))}
              </span>
            )}
          </span>
          <span className={cn("sd-etat", du ? "is-du" : avec ? "is-solde" : "is-vide")}>{etat}</span>
          <span className="sd-b sd-li__ouvrir" aria-hidden="true">
            Ouvrir
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="tt ef bq sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="sd-haut" data-tour="page-identity">
          <div className="sd-haut__titre">
            <h1>Suivi devise</h1>
            <p>Ventes en devises des clients</p>
          </div>
          <label className="sd-chercher" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
          </label>
        </header>

        <div className="sd-carte" data-tour="devise-societes">
          <div className="sd-barre">
            <div className="ef2-choix" role="group" aria-label="Sociétés affichées">
              <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
                Avec des fiches
              </button>
              <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                Toutes
              </button>
            </div>
          </div>
          {chargement ? (
            <p className="sd-vide">Les fiches clients arrivent…</p>
          ) : affichees.length === 0 ? (
            <div className="sd-vide">
              <p>{visibles.length === 0 ? (q ? "Aucune société ne correspond." : "Aucune société dans votre périmètre.") : "Aucune société n'a encore de fiche client en devise."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          ) : (
            <ul className="sd-liste" aria-label="Sociétés">
              {affichees.map(ligne)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
