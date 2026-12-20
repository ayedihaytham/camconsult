import { useMemo } from "react";
import { Link, useLocation } from "react-router-dom";
import { ArrowLeft, ChevronRight, House } from "lucide-react";
import { OutilsCasier } from "@/components/layout/casier/OutilsCasier";
import { NAV_GROUPS } from "@/components/layout/sidebar/navigation";
import { moduleDuChemin } from "@/components/layout/shell/pioche";
import "./tapis.css";

/**
 * Le rail du haut (maquette S, section 19, choisie le 2026-12-19) : une barre de verre de bord à bord. À gauche le retour rond et le
 * fil « Accueil › module » ; à droite les outils du compte (société active, aide, courrier, compte). Le même pour toutes les pages
 * de modules : CoinTable (retour à l'accueil) et CoinEtats (retour à la liste des sociétés).
 */
export function RailCoin({ retour }: { retour: { libelle: string; to: string } | null }) {
  const { pathname } = useLocation();
  const module = useMemo(() => moduleDuChemin(NAV_GROUPS, pathname), [pathname]);
  const versListe = retour && retour.to !== "/";
  return (
    <div className="tt-coin">
      {retour && (
        <Link className="tt-retour" to={retour.to} aria-label={`Retour : ${retour.libelle}`}>
          <ArrowLeft aria-hidden="true" />
          <span className="tt-retour__texte" aria-hidden="true">
            {retour.libelle}
          </span>
        </Link>
      )}
      <nav className="tt-fil" aria-label="Fil d'Ariane">
        <Link to="/">
          <House aria-hidden="true" />
          Accueil
        </Link>
        <ChevronRight className="tt-fil__sep" aria-hidden="true" />
        {versListe ? <Link to={retour.to}>{retour.libelle}</Link> : <b aria-current="page">{module.libelle}</b>}
      </nav>
      <div className="cs-coin">
        <OutilsCasier />
      </div>
    </div>
  );
}

/**
 * Coin des pages posées sur la table de l'accueil : le retour à l'accueil, puis les outils du compte. Ces pages n'ont pas la barre
 * du casier ; Échap ramène aussi à l'accueil.
 */
export function CoinTable({ accueil = true }: { accueil?: boolean }) {
  return <RailCoin retour={accueil ? { libelle: "Accueil", to: "/" } : null} />;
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
