import { useMemo, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { ChevronLeft, Search } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { cheminPourSociete } from "@/lib/societeContext";
import type { CaseClient } from "@/lib/dashboard/tableauDeBord";
import type { ResumeDossier } from "@/lib/dossier/portefeuille";
import { LIBELLE_NIVEAU } from "@/lib/dossier/portefeuille";
import { entreesRepertoire, grouperRepertoire, type TriRepertoire } from "@/lib/dossier/repertoire";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import "./repertoire.css";

/**
 * Le répertoire (docs/dossiers-repertoire.md) : l'index des clients à gauche, le dossier ouvert à droite. Sur /dossiers, la droite invite
 * à choisir un client ; dans un dossier, l'index reste à portée et passer d'un client à l'autre garde la section ouverte. Sous 1024 px,
 * on voit l'un ou l'autre : l'index seul sur /dossiers, le dossier seul (avec « Répertoire » pour revenir) dans un dossier.
 */
export function CadreRepertoire({
  casier,
  dossiers,
  courantId,
  titre,
  ouvert = courantId !== null,
  children,
}: {
  casier: CaseClient[];
  dossiers: ResumeDossier[];
  /** Le dossier ouvert ; null sur /dossiers. */
  courantId: string | null;
  /** Le titre de l'index : h1 sur /dossiers, simple titre dans un dossier (le h1 est alors le nom du client). */
  titre: "h1" | "h2";
  /** Un dossier occupe la droite (même introuvable ou en chargement) : sous 1024 px, l'index s'efface. */
  ouvert?: boolean;
  children: ReactNode;
}) {
  const { pathname } = useLocation();
  const [recherche, setRecherche] = useState("");
  const [tri, setTri] = useState<TriRepertoire>("urgence");
  const entrees = useMemo(() => entreesRepertoire(casier, dossiers), [casier, dossiers]);
  const groupes = useMemo(() => grouperRepertoire(entrees, tri, recherche), [entrees, tri, recherche]);
  const lien = (id: string) => (courantId ? (cheminPourSociete(pathname, id) ?? `/dossiers/${id}`) : `/dossiers/${id}`);
  const Titre = titre;
  const Groupe = titre === "h1" ? "h2" : "h3";

  return (
    <div className={`tt rp${ouvert ? " is-ouvert" : ""}`}>
      <div className="tt__large">
        <CoinTable />
        <div className="rp-cadre">
          <nav className="rp-index" aria-label="Répertoire des clients" data-tour="dossier-liste">
            <Titre className="rp-index__titre">Les dossiers</Titre>
            <label className="tt-recherche rp-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher un client</span>
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom ou code du client" autoComplete="off" />
            </label>
            <div className="rp-tri" role="group" aria-label="Ranger le répertoire">
              <button type="button" aria-pressed={tri === "urgence"} onClick={() => setTri("urgence")}>Par urgence</button>
              <button type="button" aria-pressed={tri === "nom"} onClick={() => setTri("nom")}>De A à Z</button>
            </div>
            {groupes.map((g) => (
              <section key={g.titre} aria-label={g.titre}>
                <Groupe className="rp-index__groupe">{g.titre}</Groupe>
                <ul>
                  {g.entrees.map((e) => (
                    <li key={e.societeId}>
                      <NavLink
                        to={lien(e.societeId)}
                        className={() => `rp-client${e.societeId === courantId ? " is-courant" : ""}`}
                        aria-current={e.societeId === courantId ? "page" : undefined}
                        aria-label={`${e.nom}, ${LIBELLE_NIVEAU[e.niveau]}, ${e.phrase}`}
                      >
                        <span className={`rp-point is-${e.niveau}`} aria-hidden="true" />
                        <span className="rp-client__texte">
                          <b>{e.nom}</b>
                          <small>
                            {tri === "nom" && `${LIBELLE_NIVEAU[e.niveau]} · `}
                            {e.phrase}
                          </small>
                        </span>
                        {e.retard !== null && <em aria-hidden="true">{e.retard} j</em>}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {groupes.length === 0 && <p className="rp-index__vide">{entrees.length ? "Aucun client ne porte ce nom." : "Aucun dossier dans votre périmètre."}</p>}
          </nav>
          <div className="rp-droite">
            {ouvert && (
              <Link to="/dossiers" className="rp-retour">
                <ChevronLeft aria-hidden="true" />
                Répertoire
              </Link>
            )}
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
