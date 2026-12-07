import { useId } from "react";
import { cn } from "@/lib/utils";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";
import "./accueil.css";

const ORDRE: NiveauDossier[] = ["retard", "action", "suivi", "calme"];

const AIDE: Record<NiveauDossier, string> = {
  retard: "une échéance dépassée",
  action: "à valider ou à corriger",
  suivi: "collectes chez le client",
  calme: "rien en attente",
};

/**
 * Répartition du portefeuille : une seule barre, coupée par état de dossier, dont chaque légende filtre le portefeuille en dessous.
 * Remplace la grille de chiffres : on voit d'un coup la part du portefeuille qui demande le cabinet.
 */
export function RepartitionDossiers({
  dossiers,
  niveau,
  onChoisir,
  resume,
}: {
  dossiers: ResumeDossier[];
  niveau: NiveauDossier | "tous";
  onChoisir: (n: NiveauDossier | "tous") => void;
  resume: { aValider: number; aCorriger: number; chezClient: number };
}) {
  const idTitre = useId();
  const total = dossiers.length;
  const parNiveau = Object.fromEntries(ORDRE.map((n) => [n, dossiers.filter((d) => d.niveau === n).length])) as Record<NiveauDossier, number>;

  return (
    <section className="repartition" aria-labelledby={idTitre} data-tour="accueil-chiffres">
      <div className="repartition__tete">
        <h2 id={idTitre} className="repartition__titre">
          Où en sont vos {total} dossiers
        </h2>
        <p className="repartition__detail">
          {resume.aValider} collecte{resume.aValider > 1 ? "s" : ""} à valider, {resume.aCorriger} à corriger, {resume.chezClient} chez les clients
        </p>
      </div>

      <div className="repartition__barre" aria-hidden="true">
        {ORDRE.filter((n) => parNiveau[n] > 0).map((n) => (
          <span key={n} className={cn("repartition__part", `is-${n}`, niveau !== "tous" && niveau !== n && "is-estompee")} style={{ flexGrow: parNiveau[n] }} />
        ))}
      </div>

      <div role="group" aria-label="Filtrer le portefeuille par état" className="repartition__legende">
        {ORDRE.map((n) => (
          <button key={n} type="button" aria-pressed={niveau === n} onClick={() => onChoisir(niveau === n ? "tous" : n)} className={cn("repartition__choix", `is-${n}`)}>
            <span className="repartition__nombre">{parNiveau[n]}</span>
            <span className="repartition__libelle">
              <span className="repartition__point" aria-hidden="true" />
              {LIBELLE_NIVEAU[n]}
            </span>
            <span className="repartition__aide">{AIDE[n]}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
