import { useId, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { LIBELLE_NIVEAU, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { usePortefeuille } from "@/hooks/usePortefeuille";
import { lienSociete } from "@/lib/societeContext";

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Ce qui attend le dossier, en une ligne : le plus urgent seulement. */
export function motifDossier(d: ResumeDossier): string {
  if (d.enRetard > 0) return `${pluriel(d.enRetard, "collecte")} en retard`;
  if (d.aValider > 0) return `${d.aValider} à valider`;
  if (d.aCorriger > 0) return `${d.aCorriger} à corriger`;
  if (d.chezClient > 0) return `${d.chezClient} chez le client`;
  if (d.tachesOuvertes > 0) return d.tachesOuvertes > 1 ? `${d.tachesOuvertes} tâches ouvertes` : "1 tâche ouverte";
  return "Rien en attente";
}

const EN_TETE = 8;
const AUTRES = 12;

/**
 * Registre des dossiers clients, côté gauche du Sommaire : on y entre par le client, pas par le module. Les dossiers qui demandent
 * une action sont surlignés comme sur un relevé ; les autres sont rangés en dessous. La recherche filtre tout le portefeuille ;
 * Entrée ouvre le premier dossier trouvé.
 */
export function RegistreClients({ onChoisir }: { onChoisir: () => void }) {
  const navigate = useNavigate();
  const { dossiers, chargement } = usePortefeuille({ siVide: true });
  const [q, setQ] = useState("");
  const idTitre = useId();

  const trouves = useMemo(() => {
    const f = q.trim().toLocaleLowerCase("fr");
    return f ? dossiers.filter((d) => `${d.societe.raisonSociale} ${d.societe.code ?? ""}`.toLocaleLowerCase("fr").includes(f)) : null;
  }, [dossiers, q]);
  const urgents = dossiers.filter((d) => d.niveau === "retard" || d.niveau === "action");
  const autres = dossiers.filter((d) => d.niveau !== "retard" && d.niveau !== "action");

  const ouvrir = (d: ResumeDossier) => {
    onChoisir();
    navigate(lienSociete(d.societe.id));
  };

  return (
    <section className="registre" aria-labelledby={idTitre}>
      <div className="registre__tete">
        <h2 id={idTitre} className="sommaire__rubrique">
          Clients
        </h2>
        <Link to="/societes" onClick={onChoisir} className="registre__tous">
          Les {dossiers.length} sociétés
        </Link>
      </div>

      <label className="registre__recherche">
        <Search className="size-4 shrink-0" aria-hidden="true" />
        <span className="sr-only">Rechercher un client</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && trouves?.[0]) {
              e.preventDefault();
              ouvrir(trouves[0]);
            }
          }}
          placeholder="Ouvrir le dossier d'un client…"
          autoComplete="off"
        />
      </label>

      {chargement && dossiers.length === 0 ? (
        <p className="registre__vide">Lecture des dossiers…</p>
      ) : trouves ? (
        trouves.length === 0 ? (
          <p className="registre__vide" role="status">
            Aucun client ne correspond à « {q.trim()} ».
          </p>
        ) : (
          <ul className="registre__lignes" aria-label="Résultats">
            {trouves.slice(0, 10).map((d) => (
              <Ligne key={d.societe.id} d={d} onChoisir={onChoisir} />
            ))}
          </ul>
        )
      ) : (
        <>
          {urgents.length === 0 ? (
            <p className="registre__vide">Aucun dossier n'attend d'action du cabinet.</p>
          ) : (
            <ul className="registre__lignes" aria-label="Demandent une action">
              {urgents.slice(0, EN_TETE).map((d, i) => (
                <Ligne key={d.societe.id} d={d} rang={i} onChoisir={onChoisir} />
              ))}
            </ul>
          )}
          {urgents.length > EN_TETE && (
            <Link to="/societes" onClick={onChoisir} className="registre__suite">
              Et {urgents.length - EN_TETE} autres sociétés à traiter
            </Link>
          )}
          {autres.length > 0 && (
            <ul className="registre__autres" aria-label="Autres sociétés">
              {autres.slice(0, AUTRES).map((d) => (
                <li key={d.societe.id}>
                  <Link to={lienSociete(d.societe.id)} onClick={onChoisir}>
                    {d.societe.raisonSociale}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

function Ligne({ d, rang = 0, onChoisir }: { d: ResumeDossier; rang?: number; onChoisir: () => void }) {
  return (
    <li>
      <Link to={lienSociete(d.societe.id)} onClick={onChoisir} className={cn("registre__ligne", `is-${d.niveau}`)} style={{ "--rang": rang } as React.CSSProperties}>
        <span className="registre__nom">
          <span>{d.societe.raisonSociale}</span>
        </span>
        <span className="registre__motif">{motifDossier(d)}</span>
        <span className="registre__etat">{LIBELLE_NIVEAU[d.niveau]}</span>
      </Link>
    </li>
  );
}
