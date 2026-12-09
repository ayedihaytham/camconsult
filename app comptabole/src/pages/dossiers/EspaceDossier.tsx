import { useMemo, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { cn } from "@/lib/utils";
import { cheminPourSociete } from "@/lib/societeContext";
import { cheminSection, sectionCourante } from "@/lib/dossier/sections";
import { LIBELLE_NIVEAU, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { construireCaseClient } from "@/lib/dossier/caseClient";
import type { CaseClient } from "@/lib/dashboard/tableauDeBord";
import { useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { usePortefeuille, useSectionsDossier, type ContexteDossier } from "./useDossier";
import "@/components/layout/casier/casier.css";
import "./espace-dossier.css";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/**
 * Espace d'un dossier client, « la case du client » (docs/espace-dossier.md) : la case du tableau de bord agrandie. Sa plaque porte
 * l'identité du client, la colonne du casier mène aux autres dossiers, et les sections (les modules « par société ») sont des boîtes
 * d'archives : celle qui est sortie s'ouvre dessous. Les droits restent ceux des modules : une section n'apparaît que si le module est
 * visible pour l'utilisateur, et chaque requête reste contrôlée par le serveur.
 */
export function EspaceDossier() {
  const { societeId = "" } = useParams();
  const { pathname } = useLocation();
  const sections = useSectionsDossier();
  const { dossiers, chargement } = usePortefeuille();
  const collectes = useCollectes((s) => s.list);
  const taches = useTaches();
  const now = useMemo(() => new Date(), []);
  const vue = useMemo(() => construireCaseClient({ dossiers, collectes, taches, societeId, now }), [dossiers, collectes, taches, societeId, now]);
  const resume = dossiers.find((d) => d.societe.id === societeId) ?? null;
  const section = sectionCourante(pathname, societeId, sections);

  if (!chargement && !resume) {
    return (
      <div className="cc-introuvable" role="alert">
        <h1>Dossier introuvable</h1>
        <p>Ce dossier n'existe pas ou ne fait pas partie de vos sociétés.</p>
        <Link to="/dossiers">Voir tous les dossiers</Link>
      </div>
    );
  }
  // Section inconnue ou non autorisée : retour à la vue d'ensemble du dossier.
  if (!section && pathname !== `/dossiers/${societeId}`) return <Navigate to={`/dossiers/${societeId}`} replace />;

  const lien = (id: string) => cheminPourSociete(pathname, id) ?? `/dossiers/${id}`;
  const contexte: ContexteDossier | null = resume ? { societe: resume.societe, resume, vue } : null;
  const retard = vue.courante?.pireRetard ?? null;

  return (
    <div className="cc">
      <ColonneCasier casier={vue.casier} lien={lien} />

      <section className="cc-case" aria-labelledby="cc-titre">
        {(vue.precedente || vue.suivante) && (
          <nav className="cc-voisines" aria-label="Dossiers voisins">
            {vue.precedente ? <Link to={lien(vue.precedente.societeId)}>Case précédente</Link> : <span />}
            {vue.suivante ? <Link to={lien(vue.suivante.societeId)}>Case suivante</Link> : <span />}
          </nav>
        )}

        <header className="cc-plaque" data-tour="dossier-identite">
          <div className="cc-plaque__nom">
            <h1 id="cc-titre">{resume?.societe.raisonSociale ?? "Ouverture du dossier…"}</h1>
            {resume && <Coordonnees resume={resume} />}
          </div>
          {resume && (
            <p className={cn("cc-tampon", `is-${resume.niveau}`)}>
              {LIBELLE_NIVEAU[resume.niveau]}
              {retard !== null && <span>, jusqu'à {pluriel(retard, "jour")}</span>}
            </p>
          )}
          {resume && <Identifiants resume={resume} />}
        </header>

        <nav className="cc-boites" aria-label="Sections du dossier" data-tour="dossier-sections">
          {sections.map((s) => {
            const marque =
              s.cle === "vue" && vue.parapheur.length > 0
                ? { texte: `${vue.parapheur.length} à traiter`, rouge: retard !== null }
                : s.cle === "collectes" && resume && resume.ouvertes > 0
                  ? { texte: pluriel(resume.ouvertes, "ouverte"), rouge: false }
                  : null;
            return (
              <NavLink key={s.cle} to={cheminSection(societeId, s)} end={s.chemin === ""} className="cc-boite">
                <b>{s.libelle}</b>
                {marque && <small className={cn(marque.rouge && "is-rouge")}>{marque.texte}</small>}
              </NavLink>
            );
          })}
        </nav>

        <div className="cc-ouverte">{contexte ? <Outlet context={contexte} /> : <div className="cc-chargement" aria-busy="true" />}</div>
      </section>
    </div>
  );
}

function Coordonnees({ resume }: { resume: ResumeDossier }) {
  const s = resume.societe;
  const adresse = s.adresseRue || s.ville ? [s.adresseRue, [s.codePostal, s.ville].filter(Boolean).join(" "), s.pays].filter(Boolean).join(", ") : s.adresse;
  if (!adresse && !s.telephone && !s.email) return null;
  return (
    <p className="cc-coordonnees">
      {adresse && <span>{adresse}</span>}
      {s.telephone && <a href={`tel:${s.telephone}`}>{s.telephone}</a>}
      {s.email && <a href={`mailto:${s.email}`}>{s.email}</a>}
    </p>
  );
}

function Identifiants({ resume }: { resume: ResumeDossier }) {
  const s = resume.societe;
  const lignes = [
    ["Code", s.code],
    ["RNE", s.rne],
    ["TVA", s.tva],
  ].filter(([, v]) => v);
  if (lignes.length === 0) return null;
  return (
    <dl className="cc-identifiants">
      {lignes.map(([t, v]) => (
        <div key={t}>
          <dt>{t}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** La colonne du casier (≥ 1024 px) : une petite case par dossier, la vôtre sortie ; changer de case garde la section ouverte. */
function ColonneCasier({ casier, lien }: { casier: CaseClient[]; lien: (id: string) => string }) {
  const [filtre, setFiltre] = useState("");
  const visibles = useMemo(() => {
    const f = filtre.trim().toLocaleLowerCase("fr").normalize("NFD").replace(/[̀-ͯ]/g, "");
    if (!f) return casier;
    return casier.filter((c) => c.nom.toLocaleLowerCase("fr").normalize("NFD").replace(/[̀-ͯ]/g, "").includes(f));
  }, [casier, filtre]);

  return (
    <nav className="cc-colonne" aria-label="Le casier des dossiers" data-tour="dossier-liste">
      <div className="cc-colonne__tete">
        <Link to="/dossiers">
          Le casier <span>{casier.length}</span>
        </Link>
        <label>
          <span className="sr-only">Chercher un dossier</span>
          <input type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Chercher" autoComplete="off" />
        </label>
      </div>
      <ul>
        {visibles.map((c) => {
          const nom = `${c.nom}, ${LIBELLE_NIVEAU[c.niveau]}, ${pluriel(c.plis.length, "collecte ouverte", "collectes ouvertes")}${c.pireRetard !== null ? `, jusqu'à ${pluriel(c.pireRetard, "jour")} de retard` : ""}`;
          return (
            <li key={c.societeId}>
              <NavLink to={lien(c.societeId)} className={cn("cc-voisine", `is-${c.niveau}`)} aria-label={nom}>
                <b>{c.nom}</b>
                <span aria-hidden="true">
                  {c.plis.slice(0, 4).map((p) => (
                    <i key={p.id} className={`is-${p.etat}`} />
                  ))}
                </span>
                {c.pireRetard !== null && <em aria-hidden="true">{c.pireRetard} j</em>}
              </NavLink>
            </li>
          );
        })}
        {visibles.length === 0 && <li className="cc-colonne__vide">Aucun dossier ne correspond.</li>}
      </ul>
    </nav>
  );
}
