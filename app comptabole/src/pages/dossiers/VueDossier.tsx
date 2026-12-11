import { Link } from "react-router-dom";
import { BellRing, ChevronRight, Eye } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import type { PliDossier } from "@/lib/dossier/caseClient";
import { useDossierCourant, useSectionsDossier } from "./useDossier";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Ce que le cabinet fait d'une collecte, selon ce qu'elle attend. */
const GESTE: Record<Exclude<PliDossier["etat"], "client">, string> = { retard: "Relancer", valider: "Examiner", corriger: "Suivre" };
const ETAT_PLI: Record<PliDossier["etat"], string> = { retard: "En retard", valider: "À valider", corriger: "À corriger", client: "Chez le client" };

/**
 * Vue d'ensemble d'un dossier dans le répertoire (docs/dossiers-repertoire.md) : ce que le cabinet doit faire, les collectes ouvertes et
 * les tâches ouvertes du client. Tout vient du modèle calculé par l'espace du dossier (`construireCaseClient`).
 */
export function VueDossier() {
  const { societe, vue } = useDossierCourant();
  const { poste } = usePermissions();
  const voitCollectes = useSectionsDossier().some((s) => s.cle === "collectes");

  return (
    <div className="rp-vue">
      <section aria-labelledby="rp-afaire">
        <h2 id="rp-afaire" className="rp-titre">
          À faire par le cabinet <small>{vue.parapheur.length ? pluriel(vue.parapheur.length, "collecte") : "rien"}</small>
        </h2>
        {vue.parapheur.length === 0 ? (
          <p className="rp-vide">Rien à traiter : aucune collecte en retard, à valider ou à corriger.</p>
        ) : (
          <ul className="rp-afaire">
            {vue.parapheur.map((p) => {
              const geste = GESTE[p.etat as keyof typeof GESTE];
              return (
                <li key={p.id}>
                  <span>
                    <b>{geste}</b>
                    <small>
                      {p.libelle} : {p.raison}
                    </small>
                  </span>
                  <Link to={p.chemin} className={`tt-b is-petit ${p.etat === "retard" ? "rp-b-alerte" : "is-plein"}`} aria-label={`${geste} : collecte ${p.libelle}`}>
                    {p.etat === "retard" ? <BellRing aria-hidden="true" /> : <Eye aria-hidden="true" />}
                    {geste}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="rp-plis">
        <h2 id="rp-plis" className="rp-titre">
          Collectes ouvertes <small>{vue.plis.length || "aucune"}</small>
        </h2>
        {vue.plis.length === 0 ? (
          <p className="rp-vide">Aucune collecte ouverte : rien n'attend le client ni le cabinet.</p>
        ) : (
          <ul className="rp-plis">
            {vue.plis.map((p) => (
              <li key={p.id}>
                <Link to={p.chemin} className={`rp-pli is-${p.etat}`}>
                  <span className="rp-pli__tete">
                    <b>{p.libelle}</b>
                    <span className="rp-pastille">{ETAT_PLI[p.etat]}</span>
                  </span>
                  {p.avancement === null ? (
                    <small>Aucun tableau demandé</small>
                  ) : (
                    <span className="rp-jauge" role="progressbar" aria-valuenow={p.avancement} aria-valuemin={0} aria-valuemax={100} aria-label={`Tableaux reçus : ${p.avancement} %`}>
                      <i style={{ width: `${p.avancement}%` }} />
                    </span>
                  )}
                  <small>{majuscule(p.raison)}</small>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {voitCollectes && (
          <Link to={`/dossiers/${societe.id}/collectes`} className="tt-lien rp-suite">
            L'année des collectes
            <ChevronRight aria-hidden="true" />
          </Link>
        )}
      </section>

      <section aria-labelledby="rp-taches">
        <h2 id="rp-taches" className="rp-titre">
          Tâches ouvertes <small>{vue.fiches.length || "aucune"}</small>
        </h2>
        {vue.fiches.length === 0 ? (
          <p className="rp-vide">Aucune tâche ouverte pour ce client.</p>
        ) : (
          <ul className="rp-taches">
            {vue.fiches.map((f) => (
              <li key={f.id} className={f.statut === "en_cours" ? "is-cours" : undefined}>
                <b>{f.titre}</b>
                <small>{f.detail}</small>
              </li>
            ))}
          </ul>
        )}
        {poste !== "societe_employe" && (
          <Link to="/taches" className="tt-lien rp-suite">
            Toutes les tâches
            <ChevronRight aria-hidden="true" />
          </Link>
        )}
      </section>
    </div>
  );
}
