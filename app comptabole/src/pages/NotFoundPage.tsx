import { Link, useLocation } from "react-router-dom";
import { House } from "lucide-react";
import "@/components/layout/tapis/tapis.css";
import "./introuvable.css";

/** Adresse inconnue : sur la table, la place vide d'une carte, l'adresse demandée et le chemin du retour. La barre du casier (accueil,
 * outils du compte) reste en haut : la coque ne distingue pas une adresse inconnue d'un module, la page ne double donc pas son coin. */
export function NotFoundPage() {
  const { pathname } = useLocation();
  return (
    <div className="tt">
      <div className="tt__large">
        <section className="nf" aria-labelledby="nf-titre">
          <span className="nf-place" aria-hidden="true" />
          <h1 id="nf-titre">Page introuvable</h1>
          <p>
            Rien à l'adresse <code>{pathname}</code>. La page a pu être déplacée, ou le lien est incomplet.
          </p>
          <Link className="nf-b" to="/">
            <House aria-hidden="true" />
            Retour à l'accueil
          </Link>
        </section>
      </div>
    </div>
  );
}
