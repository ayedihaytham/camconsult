import { Fragment, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, ChevronRight, House } from "lucide-react";
import { OutilsCasier } from "@/components/layout/casier/OutilsCasier";
import { NAV_GROUPS } from "@/components/layout/sidebar/navigation";
import { moduleDuChemin } from "@/components/layout/shell/pioche";
import { getAppBreadcrumbs, labelDeChemin } from "@/components/layout/breadcrumbs";
import { useSocietes } from "@/store/data";
import { useUi } from "@/store/ui";
import "./tapis.css";

/**
 * Le rail du haut (maquette S, section 19, choisie le 2026-12-19) : une barre de verre de bord à bord. À gauche le retour rond à la
 * page précédente (22/12/2026 : il remplace le « module précédent » des outils ; l'accueil reste dans le fil « Accueil › module ») ;
 * à droite les outils du compte (société active, courrier, compte). Sans page précédente dans l'onglet, il mène à `retour`.
 */
export function RailCoin({ retour, precedent }: { retour: { libelle: string; to: string } | null; precedent?: string }) {
  const { pathname } = useLocation();
  const module = useMemo(() => moduleDuChemin(NAV_GROUPS, pathname), [pathname]);
  const navigate = useNavigate();
  const precedente = useUi((s) => s.pagePrecedente);
  // Paie : le chemin entier (société, puis écran) se lit dans la barre, pas dessous.
  const societes = useSocietes();
  const chemin = pathname.startsWith("/paie/") ? getAppBreadcrumbs(pathname, { societes: societes ?? [], collectes: [], balances: [], suiviDevise: [] }) : null;
  // `precedent` : la page d'avant est une étape de la même page (un élément ouvert), à nommer comme telle.
  const versListe = retour && retour.to !== "/";
  // React Router numérote l'historique de l'onglet : idx > 0, il y a une page à laquelle revenir.
  const historique = ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;
  const libelle = precedent ?? (historique && precedente ? labelDeChemin(precedente) : retour?.libelle ?? "Accueil");
  return (
    <div className="tt-coin">
      <button
        type="button"
        className="tt-retour"
        aria-label={`Page précédente : ${libelle}`}
        title={`Revenir à ${libelle}`}
        onClick={() => (historique ? navigate(-1) : navigate(retour?.to ?? "/"))}
      >
        <ArrowLeft aria-hidden="true" />
        <span className="tt-retour__texte" aria-hidden="true">
          {libelle}
        </span>
      </button>
      <nav className="tt-fil" aria-label="Fil d'Ariane">
        <Link to="/">
          <House aria-hidden="true" />
          Accueil
        </Link>
        <ChevronRight className="tt-fil__sep" aria-hidden="true" />
        {chemin ? (
          chemin.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 && <ChevronRight className="tt-fil__sep" aria-hidden="true" />}
              {i < chemin.length - 1 && c.to ? <Link to={c.to}>{c.label}</Link> : <b aria-current="page">{c.label}</b>}
            </Fragment>
          ))
        ) : versListe ? (
          <Link to={retour.to}>{retour.libelle}</Link>
        ) : (
          <b aria-current="page">{module.libelle}</b>
        )}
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
