import { useMemo, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";
import { Building2, Mail, MapPin, Phone, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { cheminPourSociete } from "@/lib/societeContext";
import { cheminSection, sectionCourante } from "@/lib/dossier/sections";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePortefeuille, useSectionsDossier, type ContexteDossier } from "./useDossier";
import "./dossier.css";

export const POINT_NIVEAU: Record<NiveauDossier, string> = {
  retard: "bg-destructive",
  action: "bg-warning",
  suivi: "bg-info",
  calme: "bg-success",
};

/**
 * Espace d'un dossier client : la liste des dossiers à gauche (≥ 1024 px), l'identité du client, ses sections (les modules « par
 * société » de l'application) et la section ouverte. Les droits restent ceux des modules : une section n'apparaît que si le module est
 * visible pour l'utilisateur, et chaque requête reste contrôlée par le serveur.
 */
export function EspaceDossier() {
  const { societeId = "" } = useParams();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const sections = useSectionsDossier();
  const { dossiers, chargement } = usePortefeuille();
  const resume = dossiers.find((d) => d.societe.id === societeId) ?? null;
  const section = sectionCourante(pathname, societeId, sections);

  if (!chargement && !resume) {
    return (
      <div className="dossier-introuvable" role="alert">
        <Building2 className="size-6 text-muted-foreground" aria-hidden="true" />
        <h1 className="font-display text-xl font-semibold text-foreground">Dossier introuvable</h1>
        <p className="text-sm text-muted-foreground">Ce dossier n'existe pas ou ne fait pas partie de vos sociétés.</p>
        <Link to="/dossiers" className="text-sm font-semibold text-foreground underline underline-offset-4">
          Voir tous les dossiers
        </Link>
      </div>
    );
  }
  // Section inconnue ou non autorisée : retour à la vue d'ensemble du dossier.
  if (!section && pathname !== `/dossiers/${societeId}`) return <Navigate to={`/dossiers/${societeId}`} replace />;

  const changerDossier = (id: string) => navigate(cheminPourSociete(pathname, id) ?? `/dossiers/${id}`);
  const contexte: ContexteDossier | null = resume ? { societe: resume.societe, resume } : null;

  return (
    <div className="dossier">
      <ListeDossiers dossiers={dossiers} courant={societeId} lien={(id) => cheminPourSociete(pathname, id) ?? `/dossiers/${id}`} />
      <section className="dossier__espace" aria-labelledby="dossier-titre">
        <header className="dossier__entete">
          <div className="min-w-0 flex-1" data-tour="dossier-identite">
            <p className="dossier__surtitre">
              Dossier client
              {resume && (
                <span className="dossier__etat">
                  <span className={cn("size-1.5 rounded-full", POINT_NIVEAU[resume.niveau])} aria-hidden="true" />
                  {LIBELLE_NIVEAU[resume.niveau]}
                </span>
              )}
            </p>
            <h1 id="dossier-titre" className="dossier__titre">
              {resume?.societe.raisonSociale ?? "Chargement du dossier…"}
            </h1>
            {resume && <IdentiteDossier resume={resume} />}
          </div>
          {/* Sous 1024 px, la liste des dossiers devient ce sélecteur. */}
          {dossiers.length > 1 && (
            <div className="w-full lg:hidden">
              <Select value={societeId} onValueChange={changerDossier}>
                <SelectTrigger aria-label="Changer de dossier client" className="h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dossiers.map((d) => (
                    <SelectItem key={d.societe.id} value={d.societe.id}>
                      {d.societe.raisonSociale}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </header>

        <nav className="dossier__sections" aria-label="Sections du dossier" data-tour="dossier-sections">
          {sections.map((s) => {
            const Icone = s.icone;
            return (
              <NavLink key={s.cle} to={cheminSection(societeId, s)} end={s.chemin === ""} className={({ isActive }) => cn("dossier__onglet", isActive && "is-actif")}>
                <Icone className="size-4 shrink-0" aria-hidden="true" />
                {s.libelle}
                {s.cle === "collectes" && resume && resume.ouvertes > 0 && (
                  <span className="dossier__compte" aria-label={`${resume.ouvertes} en cours`}>
                    {resume.ouvertes}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="dossier__contenu">{contexte ? <Outlet context={contexte} /> : <div className="dossier__chargement" aria-busy="true" />}</div>
      </section>
    </div>
  );
}

function IdentiteDossier({ resume }: { resume: ResumeDossier }) {
  const s = resume.societe;
  const ville = [s.ville, s.pays].filter(Boolean).join(", ");
  return (
    <dl className="dossier__identite">
      {s.code && (
        <div>
          <dt className="sr-only">Code</dt>
          <dd className="font-mono">{s.code}</dd>
        </div>
      )}
      {s.rne && (
        <div>
          <dt>RNE</dt>
          <dd className="font-mono">{s.rne}</dd>
        </div>
      )}
      {s.tva && (
        <div>
          <dt>TVA</dt>
          <dd className="font-mono">{s.tva}</dd>
        </div>
      )}
      {ville && (
        <div>
          <dt className="sr-only">Ville</dt>
          <dd>
            <MapPin className="size-3.5" aria-hidden="true" />
            {ville}
          </dd>
        </div>
      )}
      {s.telephone && (
        <div>
          <dt className="sr-only">Téléphone</dt>
          <dd>
            <Phone className="size-3.5" aria-hidden="true" />
            <a href={`tel:${s.telephone}`}>{s.telephone}</a>
          </dd>
        </div>
      )}
      {s.email && (
        <div>
          <dt className="sr-only">E-mail</dt>
          <dd className="min-w-0">
            <Mail className="size-3.5 shrink-0" aria-hidden="true" />
            <a href={`mailto:${s.email}`} className="truncate">
              {s.email}
            </a>
          </dd>
        </div>
      )}
    </dl>
  );
}

/** Colonne des dossiers (≥ 1024 px) : recherche, puis chaque client avec son état. */
function ListeDossiers({ dossiers, courant, lien }: { dossiers: ResumeDossier[]; courant: string; lien: (id: string) => string }) {
  const [filtre, setFiltre] = useState("");
  const visibles = useMemo(() => {
    const f = filtre.trim().toLocaleLowerCase("fr");
    return f ? dossiers.filter((d) => `${d.societe.raisonSociale} ${d.societe.code}`.toLocaleLowerCase("fr").includes(f)) : dossiers;
  }, [dossiers, filtre]);

  return (
    <aside className="dossier__liste" aria-label="Dossiers clients" data-tour="dossier-liste">
      <div className="dossier__liste-tete">
        <Link to="/dossiers" className="dossier__liste-titre">
          Dossiers <span>{dossiers.length}</span>
        </Link>
        <label className="dossier__recherche">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="sr-only">Rechercher un dossier</span>
          <input type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Rechercher…" />
        </label>
      </div>
      <ul className="dossier__liste-corps">
        {visibles.map((d) => (
          <li key={d.societe.id}>
            <NavLink
              to={lien(d.societe.id)}
              aria-current={d.societe.id === courant ? "page" : undefined}
              className={cn("dossier__client", d.societe.id === courant && "is-actif")}
            >
              <span className={cn("size-2 shrink-0 rounded-full", POINT_NIVEAU[d.niveau])} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{d.societe.raisonSociale}</span>
                <span className="dossier__client-detail">
                  {LIBELLE_NIVEAU[d.niveau]}
                  {d.ouvertes > 0 && ` · ${d.ouvertes} collecte${d.ouvertes > 1 ? "s" : ""}`}
                </span>
              </span>
            </NavLink>
          </li>
        ))}
        {visibles.length === 0 && <li className="px-3 py-4 text-sm text-muted-foreground">Aucun dossier ne correspond.</li>}
      </ul>
    </aside>
  );
}
