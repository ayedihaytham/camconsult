import { useMemo } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useParams } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { cheminSection, sectionCourante } from "@/lib/dossier/sections";
import { LIBELLE_NIVEAU, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { construireCaseClient } from "@/lib/dossier/caseClient";
import { useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { CadreRepertoire } from "./Repertoire";
import { usePortefeuille, useSectionsDossier, type ContexteDossier } from "./useDossier";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/**
 * Le dossier d'un client dans le répertoire (docs/dossiers-repertoire.md) : une page blanche (identité, état, coordonnées, puis la
 * section ouverte) et, sur son bord, les intercalaires des sections (les modules « par société »). Les droits restent ceux des modules :
 * une section n'apparaît que si le module est visible pour l'utilisateur, et chaque requête reste contrôlée par le serveur.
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

  // Section inconnue ou non autorisée : retour à la vue d'ensemble du dossier.
  if (resume && !section && pathname !== `/dossiers/${societeId}`) return <Navigate to={`/dossiers/${societeId}`} replace />;

  const contexte: ContexteDossier | null = resume ? { societe: resume.societe, resume, vue } : null;
  const retard = vue.courante?.pireRetard ?? null;
  const pli = vue.plis[0];

  return (
    <CadreRepertoire casier={vue.casier} dossiers={dossiers} courantId={resume ? societeId : null} titre="h2" ouvert>
      {!chargement && !resume ? (
        <div className="rp-accueil" role="alert">
          <p className="rp-accueil__titre">Dossier introuvable</p>
          <p>Ce dossier n'existe pas ou ne fait pas partie de vos sociétés.</p>
          <Link to="/dossiers" className="tt-lien">
            Voir tous les dossiers
          </Link>
        </div>
      ) : (
        <div className="rp-classeur">
          <article className="rp-page" aria-labelledby="rp-nom">
            <header className="rp-page__tete" data-tour="dossier-identite">
              {resume?.societe.code && <span className="rp-code">{resume.societe.code}</span>}
              <div>
                <h1 id="rp-nom">{resume?.societe.raisonSociale ?? "Ouverture du dossier…"}</h1>
                {resume && (
                  <p>
                    <span className={`rp-etat is-${resume.niveau}`}>
                      {LIBELLE_NIVEAU[resume.niveau]}
                      {retard !== null && ` · ${pluriel(retard, "jour")}`}
                    </span>
                    {pli ? `${pli.libelle} : ${pli.raison}.` : vue.fiches.length ? `${pluriel(vue.fiches.length, "tâche ouverte", "tâches ouvertes")}.` : "Rien d'attendu."}
                  </p>
                )}
              </div>
            </header>
            {resume && <Fiche resume={resume} />}
            {section && section.chemin !== "" && <h2 className="rp-page__section">{section.libelle}</h2>}
            <div className="rp-page__corps">{contexte ? <Outlet context={contexte} /> : <div className="rp-chargement" aria-busy="true" />}</div>
          </article>

          <nav className="rp-intercalaires" aria-label="Sections du dossier" data-tour="dossier-sections">
            {sections.map((s) => {
              const marque =
                s.cle === "vue" && vue.parapheur.length > 0
                  ? { n: vue.parapheur.length, texte: `${vue.parapheur.length} à traiter`, rouge: true }
                  : s.cle === "collectes" && resume && resume.ouvertes > 0
                    ? { n: resume.ouvertes, texte: pluriel(resume.ouvertes, "ouverte"), rouge: false }
                    : null;
              const Icone = s.icone;
              return (
                <NavLink key={s.cle} to={cheminSection(societeId, s)} end={s.chemin === ""} aria-label={marque ? `${s.libelle}, ${marque.texte}` : undefined}>
                  <Icone aria-hidden="true" />
                  <span>{s.libelle}</span>
                  {marque && (
                    <b className={marque.rouge ? "is-rouge" : undefined} aria-hidden="true">
                      {marque.n}
                    </b>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}
    </CadreRepertoire>
  );
}

/** La fiche du client : coordonnées et identifiants, ce qui existe seulement. */
function Fiche({ resume }: { resume: ResumeDossier }) {
  const s = resume.societe;
  const adresse = s.adresseRue || s.ville ? [s.adresseRue, [s.codePostal, s.ville].filter(Boolean).join(" "), s.pays].filter(Boolean).join(", ") : s.adresse;
  const lignes: Array<{ cle: string; terme: React.ReactNode; valeur: React.ReactNode }> = [];
  if (adresse) lignes.push({ cle: "adresse", terme: <><MapPin aria-hidden="true" /><span className="sr-only">Adresse</span></>, valeur: adresse });
  if (s.telephone) lignes.push({ cle: "tel", terme: <><Phone aria-hidden="true" /><span className="sr-only">Téléphone</span></>, valeur: <a href={`tel:${s.telephone}`}>{s.telephone}</a> });
  if (s.email) lignes.push({ cle: "mail", terme: <><Mail aria-hidden="true" /><span className="sr-only">E-mail</span></>, valeur: <a href={`mailto:${s.email}`}>{s.email}</a> });
  if (s.rne) lignes.push({ cle: "rne", terme: "RNE", valeur: s.rne });
  if (s.tva) lignes.push({ cle: "tva", terme: "TVA", valeur: s.tva });
  if (lignes.length === 0) return null;
  return (
    <dl className="rp-fiche">
      {lignes.map((l) => (
        <div key={l.cle}>
          <dt>{l.terme}</dt>
          <dd>{l.valeur}</dd>
        </div>
      ))}
    </dl>
  );
}
