import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import type { PliDossier } from "@/lib/dossier/caseClient";
import { useDossierCourant, useSectionsDossier } from "./useDossier";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const majuscule = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Ce que le bouton du parapheur fait d'une collecte, selon ce qu'elle attend. */
const GESTE: Record<Exclude<PliDossier["etat"], "client">, string> = { retard: "Relancer", valider: "Examiner", corriger: "Suivre" };

/**
 * Vue d'ensemble d'un dossier, dans la case du client (docs/espace-dossier.md) : les plis (collectes ouvertes), le parapheur (ce que le
 * cabinet doit traiter) et les fiches (tâches ouvertes). Tout vient du modèle calculé par l'espace du dossier.
 */
export function VueDossier() {
  const { societe, vue } = useDossierCourant();
  const { poste } = usePermissions();
  const voitCollectes = useSectionsDossier().some((s) => s.cle === "collectes");

  return (
    <div className="cc-vue">
      <div className="cc-vue__gauche">
        <section aria-labelledby="cc-plis">
          <h2 id="cc-plis" className="cc-titre">
            Les plis du dossier <small>{pluriel(vue.plis.length, "collecte ouverte", "collectes ouvertes")}</small>
          </h2>
          {vue.plis.length === 0 ? (
            <p className="cc-vide">Aucune collecte ouverte : rien n'attend le client ni le cabinet.</p>
          ) : (
            <ul className="cc-plis">
              {vue.plis.map((p) => (
                <li key={p.id}>
                  <Link to={p.chemin} className={cn("cc-pli", `is-${p.etat}`)}>
                    <b>{p.libelle}</b>
                    <span>{majuscule(p.raison)}</span>
                    {p.avancement === null ? (
                      <small>Aucun tableau demandé</small>
                    ) : (
                      <span className="cc-pli__avancement" role="progressbar" aria-valuenow={p.avancement} aria-valuemin={0} aria-valuemax={100} aria-label={`Tableaux reçus : ${p.avancement} %`}>
                        <i style={{ width: `${p.avancement}%` }} />
                      </span>
                    )}
                    {p.etat === "retard" && p.jours !== null && (
                      <em className="cc-pli__cachet" aria-hidden="true">
                        {p.jours} j
                      </em>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {voitCollectes && (
            <Link to={`/dossiers/${societe.id}/collectes`} className="cc-lien">
              Toutes les collectes du dossier
            </Link>
          )}
        </section>

        <section className="cc-fiches" aria-labelledby="cc-fiches">
          <h2 id="cc-fiches" className="cc-titre">
            Les fiches du dossier <small>{pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")}</small>
          </h2>
          {vue.fiches.length === 0 ? (
            <p className="cc-fiche cc-fiche--vide">Aucune tâche ouverte pour ce client.</p>
          ) : (
            <ol>
              {vue.fiches.map((f) => (
                <li key={f.id} className={cn("cc-fiche", f.statut === "en_cours" && "is-cours")}>
                  <b>{f.titre}</b>
                  <small>{f.detail}</small>
                </li>
              ))}
            </ol>
          )}
          {poste !== "societe_employe" && (
            <Link to="/taches" className="cc-fiches__toutes">
              Toutes les tâches
            </Link>
          )}
        </section>
      </div>

      <section className="cc-parapheur" aria-labelledby="cc-parapheur">
        <h2 id="cc-parapheur" className="cc-titre">
          Le parapheur du dossier <small>{vue.parapheur.length ? pluriel(vue.parapheur.length, "pièce", "pièces") : "vide"}</small>
        </h2>
        {vue.parapheur.length === 0 ? (
          <p className="cc-feuillet cc-feuillet--vide">Rien à traiter : aucune collecte en retard, à valider ou à corriger.</p>
        ) : (
          <ul className="cc-feuillet">
            {vue.parapheur.map((p) => {
              const geste = GESTE[p.etat as keyof typeof GESTE];
              return (
                <li key={p.id} className={`is-${p.etat}`}>
                  <div>
                    <b>{p.libelle}</b>
                    <span>{majuscule(p.raison)}</span>
                  </div>
                  <Link to={p.chemin} aria-label={`${geste} : collecte ${p.libelle}`}>
                    {geste}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
