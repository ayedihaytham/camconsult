import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { BellRing, Eye, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { GrandeCarte } from "@/components/layout/tapis/Cartes";
import { anneesCollectes, calendrierAnnee, type CelluleCollecte } from "@/lib/dossier/calendrier";
import { usePermissions } from "@/hooks/usePermissions";
import { useCollectes } from "@/store/collectes";
import { NouvelleEnveloppe } from "../collectes/enveloppes/NouvelleEnveloppe";
import "../collectes/enveloppes/enveloppes.css";
import { useDossierCourant } from "./useDossier";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/** Une collecte, dans la case de son mois ou dans « Autres périodes » : un clic l'ouvre en détail sous le calendrier. */
function Pli({ c, ouverte, onChoisir }: { c: CelluleCollecte; ouverte: boolean; onChoisir: () => void }) {
  const resume = [c.etape, c.tableaux, c.echeance].filter(Boolean).join(". ");
  return (
    <button type="button" className={cn("rp-mpli", `is-${c.collecte.statut}`, c.enRetard && "is-retard")} aria-expanded={ouverte} aria-controls="rc-detail" aria-label={`${c.libelle} : ${resume}`} onClick={onChoisir}>
      <b>{c.libelle}</b>
      <span className="rp-mpli__etape">{c.enRetard ? "En retard" : c.etape}</span>
      {c.avancement !== null && (
        <span className="rp-jauge" aria-hidden="true">
          <i style={{ width: `${c.avancement}%` }} />
        </span>
      )}
      {c.tableaux && <small>{c.tableaux}</small>}
      {c.echeance && c.collecte.statut !== "valide" && c.collecte.statut !== "archive" && <small>{c.echeance}</small>}
    </button>
  );
}

/**
 * Section « Collectes » d'un dossier dans le répertoire (docs/dossiers-repertoire.md) : l'année du client en douze cases, une collecte par
 * période mensuelle, les autres périodes en dessous. La collecte choisie s'ouvre sous le calendrier avec son geste : examiner ce qui est
 * transmis, relancer ce qui traîne chez le client (administrateur et responsable des collaborateurs, comme le serveur), sinon ouvrir.
 */
export function SectionCollectes() {
  const { societe } = useDossierCourant();
  const navigate = useNavigate();
  const { isCollaborateur: peutCreer, canManageCollaborateurs } = usePermissions();
  const collectes = useCollectes((s) => s.list);
  const relanceNow = useCollectes((s) => s.relanceNow);
  const [creation, setCreation] = useState(false);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [relance, setRelance] = useState<string | null>(null);
  const now = useMemo(() => new Date(), []);

  const annees = useMemo(() => anneesCollectes(societe.id, collectes), [societe.id, collectes]);
  const [anneeChoisie, setAnneeChoisie] = useState<number | null>(null);
  const annee = anneeChoisie !== null && annees.includes(anneeChoisie) ? anneeChoisie : (annees[0] ?? now.getFullYear());
  const cal = useMemo(
    () => calendrierAnnee({ collectes, societeId: societe.id, annee, now, peutRelancer: canManageCollaborateurs }),
    [collectes, societe.id, annee, now, canManageCollaborateurs],
  );
  const cellules = [...cal.mois.flatMap((m) => m.collectes), ...cal.autres];
  const detail = cellules.find((c) => c.collecte.id === choisie) ?? null;
  const chemin = (c: CelluleCollecte) => `/dossiers/${societe.id}/collectes/${c.collecte.id}`;
  const choisir = (id: string) => setChoisie((x) => (x === id ? null : id));

  async function relancer(c: CelluleCollecte) {
    setRelance(c.collecte.id);
    try {
      await relanceNow(c.collecte.id);
      toast.success("Relance envoyée au client", { description: `${societe.raisonSociale}, ${c.libelle}` });
    } catch {
      // Le magasin affiche l'erreur du serveur.
    } finally {
      setRelance(null);
    }
  }

  return (
    <div className="rp-collectes">
      <div className="rp-collectes__tete">
        <p>Les pièces et tableaux demandés à {societe.raisonSociale}, mois par mois.</p>
        {peutCreer && (
          <button type="button" className="tt-b is-petit is-plein" onClick={() => setCreation(true)}>
            <Plus aria-hidden="true" />
            Nouvelle collecte
          </button>
        )}
      </div>

      {annees.length === 0 ? (
        <div className="rp-vide">
          <b>Aucune collecte pour ce dossier.</b>
          {peutCreer && <p>Créez la première pour demander les pièces du mois au client.</p>}
        </div>
      ) : (
        <>
          <div className="rp-annees">
            <div role="group" aria-label="Année">
              {annees.map((a) => (
                <button key={a} type="button" aria-pressed={a === annee} onClick={() => (setAnneeChoisie(a), setChoisie(null))}>
                  {a}
                </button>
              ))}
            </div>
            <span>
              {pluriel(cal.total, "collecte")} en {annee} : {pluriel(cal.validees, "close", "closes")}, {pluriel(cal.ouvertes, "ouverte")}
            </span>
          </div>

          <ol className="rp-mois" aria-label={`Les douze mois de ${annee}`}>
            {cal.mois.map((m) => (
              <li key={m.mois} className={cn(m.maintenant && "is-maintenant", m.futur && "is-futur", m.collectes.length === 0 && "is-vide")}>
                <h3>
                  {m.nom}
                  {m.maintenant && <span className="sr-only"> (ce mois)</span>}
                </h3>
                {m.collectes.length === 0 ? (
                  <p>{m.futur ? "Pas encore demandée" : "Pas de collecte"}</p>
                ) : (
                  m.collectes.map((c) => <Pli key={c.collecte.id} c={c} ouverte={choisie === c.collecte.id} onChoisir={() => choisir(c.collecte.id)} />)
                )}
              </li>
            ))}
          </ol>

          {cal.autres.length > 0 && (
            <section className="rp-autres" aria-labelledby="rc-autres">
              <h3 id="rc-autres">Autres périodes</h3>
              <ul>
                {cal.autres.map((c) => (
                  <li key={c.collecte.id}>
                    <Pli c={c} ouverte={choisie === c.collecte.id} onChoisir={() => choisir(c.collecte.id)} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <div id="rc-detail" aria-live="polite">
            {detail && (
              <section className="rp-detail" aria-labelledby="rc-detail-titre">
                <h3 id="rc-detail-titre">{detail.libelle}</h3>
                <p>
                  {[
                    detail.etape,
                    detail.collecte.tableauxDemandes
                      ? `${pluriel(detail.collecte.tableauxDemandes, "tableau demandé", "tableaux demandés")}, ${detail.collecte.tableauxTransmis ?? 0} transmis, ${detail.collecte.tableauxValides ?? 0} validés`
                      : "Aucun tableau demandé",
                    detail.echeance,
                    detail.relance,
                  ]
                    .filter(Boolean)
                    .join(". ")}
                  .
                </p>
                <div className="rp-gestes">
                  <Link to={chemin(detail)} className="tt-b is-petit is-plein">
                    <Eye aria-hidden="true" />
                    {detail.geste === "examiner" ? "Examiner les tableaux" : "Ouvrir la collecte"}
                  </Link>
                  {detail.geste === "relancer" && (
                    <button type="button" className="tt-b is-petit rp-b-alerte" disabled={relance === detail.collecte.id} onClick={() => void relancer(detail)}>
                      <BellRing aria-hidden="true" />
                      {relance === detail.collecte.id ? "Envoi…" : "Relancer le client"}
                    </button>
                  )}
                </div>
              </section>
            )}
          </div>
        </>
      )}

      {peutCreer && (
        <GrandeCarte ouverte={creation} onFermer={() => setCreation(false)} titre="Nouvelle collecte" teinte="var(--cs-kraft)" className="ev-grande">
          {creation && (
            <NouvelleEnveloppe
              societeInitiale={societe.id}
              onCree={(id) => {
                setCreation(false);
                navigate(`/dossiers/${societe.id}/collectes/${id}`);
              }}
            />
          )}
        </GrandeCarte>
      )}
    </div>
  );
}
