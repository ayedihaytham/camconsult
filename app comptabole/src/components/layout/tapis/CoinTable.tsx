import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { OutilsCasier } from "@/components/layout/casier/OutilsCasier";
import { useAuth } from "@/store/auth";
import "./tapis.css";

/**
 * Coin des pages posées sur la table de l'accueil (tableau de bord, Mes tâches) : le retour à l'accueil à gauche, les outils du compte à
 * droite (le même coin que l'accueil). Ces pages n'ont pas la barre du casier ; Échap ramène aussi à l'accueil. Un compte de société
 * garde la barre (elle porte son Sommaire) : le coin ne s'affiche pas.
 */
export function CoinTable({ accueil = true }: { accueil?: boolean }) {
  const espaceSociete = useAuth((s) => s.session?.poste === "societe_employe");
  if (espaceSociete) return null;
  return (
    <div className="tt-coin">
      {accueil && (
        <Link className="tt-retour" to="/">
          <ArrowLeft aria-hidden="true" />
          Accueil
        </Link>
      )}
      <div className="cs-coin">
        <OutilsCasier />
      </div>
    </div>
  );
}

/** Le petit calendrier du jour, comme sur l'accueil. */
export function JourTable({ date }: { date: Date }) {
  const mois = new Intl.DateTimeFormat("fr-FR", { month: "short" }).format(date);
  const semaine = new Intl.DateTimeFormat("fr-FR", { weekday: "long" }).format(date);
  return (
    <div className="tt-jour" role="img" aria-label={new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(date)}>
      <span className="tt-jour__mois">{mois}</span>
      <b>{date.getDate()}</b>
      <span className="tt-jour__sem">{semaine}</span>
    </div>
  );
}
