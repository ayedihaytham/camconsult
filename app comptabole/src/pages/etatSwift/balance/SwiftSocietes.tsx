import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { api } from "@/lib/api";
import { etatSocieteSwift, tnd, type EtatSocieteSwift } from "@/lib/etatSwiftBalance";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useData, useSocietes } from "@/store/data";
import type { Societe, SwiftResumeSociete } from "@/types";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/suiviDevise/releve/devise.css";
import "./swift.css";
import { parCodeClient } from "@/lib/societes/ordre";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** État SWIFT, l'entrée : une ligne par société, ce qui attend ses factures ; les plus urgentes d'abord (docs/etat-swift-balance.md).
 * Une seule lecture (/etat-swift/resume) pour toutes les sociétés. Un compte de société va droit à la sienne. */
export function SwiftSocietes() {
  const { isResponsableSociete, societeIds, canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const [resume, setResume] = useState<SwiftResumeSociete[] | null>(null);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);
  const versSociete = isResponsableSociete ? societeIds?.[0] : societeActive?.id;

  useEffect(() => {
    if (versSociete) return;
    let vivant = true;
    api.get<SwiftResumeSociete[]>("/etat-swift/resume").then(
      (r) => vivant && setResume(r),
      () => vivant && setResume([]),
    );
    return () => {
      vivant = false;
    };
  }, [versSociete]);

  const par = useMemo(() => new Map((resume ?? []).map((r) => [r.societeId, r])), [resume]);
  const visibles = useMemo(() => {
    const t = sansAccents(q.trim());
    return toutes
      .filter((s) => canSeeSociete(s.id))
      .filter((s) => !t || sansAccents(`${s.raisonSociale} ${s.code ?? ""} ${s.rne ?? ""}`).includes(t))
      .sort((a, b) => parCodeClient(a, b));
  }, [toutes, canSeeSociete, q]);
  const groupe = (e: EtatSocieteSwift) => visibles.filter((s) => etatSocieteSwift(par.get(s.id)) === e);
  const aJustifier = groupe("a_justifier");
  const enCours = groupe("en_cours");
  const justifiees = groupe("justifie");
  const sans = groupe("aucun");
  const chargement = !hydrate || resume === null;
  // Les plus urgentes d'abord.
  const affichees = [...aJustifier, ...enCours, ...justifiees, ...(toutesAffichees ? sans : [])];

  // Société du compte, ou société choisie dans la barre du haut : ses virements s'ouvrent directement.
  if (versSociete) return <Navigate to={`/etat-swift/${versSociete}`} replace />;

  const ligne = (s: Societe) => {
    const r = par.get(s.id);
    const avec = Boolean(r && r.virements > 0);
    const etat = !avec
      ? { classe: "is-vide", texte: "Aucun virement" }
      : r!.aJustifier > 0
        ? { classe: "is-du", texte: `${r!.aJustifier} à justifier` }
        : r!.enCours > 0
          ? { classe: "is-du", texte: `${r!.enCours} en cours` }
          : { classe: "is-solde", texte: "Tout justifié" };
    return (
      <li key={s.id}>
        <Link className="sd-li is-societe" to={`/etat-swift/${s.id}`} state={{ sd: true }}>
          <span className="sd-li__qui">
            <b>{s.raisonSociale}</b>
            <small>{s.code}</small>
          </span>
          <span className="sd-li__sous">
            {avec ? `${r!.virements} virement${r!.virements > 1 ? "s" : ""}${r!.dernierVirement ? ` · dernier le ${formatDate(r!.dernierVirement)}` : ""}` : "Aucun virement SWIFT"}
          </span>
          <span className="sd-li__mt">
            {avec && (
              <>
                {tnd(r!.montant)} <small>TND</small>
              </>
            )}
          </span>
          <span className={cn("sd-etat", etat.classe)}>{etat.texte}</span>
          <span className="sd-b sd-li__ouvrir" aria-hidden="true">
            Ouvrir
          </span>
        </Link>
      </li>
    );
  };

  return (
    <div className="tt ef bq sw sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="sd-haut" data-tour="page-identity">
          <div className="sd-haut__titre">
            <h1>État SWIFT</h1>
            <p>Virements à justifier par des factures d'achat</p>
          </div>
          <label className="sd-chercher" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
          </label>
        </header>

        <div className="sd-carte" data-tour="swift-societes">
          <div className="sd-barre">
            <div className="ef2-choix" role="group" aria-label="Sociétés affichées">
              <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
                Avec des virements
              </button>
              <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                Toutes
              </button>
            </div>
          </div>
          {chargement ? (
            <p className="sd-vide">Les virements arrivent…</p>
          ) : affichees.length === 0 ? (
            <div className="sd-vide">
              <p>{visibles.length === 0 ? (q ? "Aucune société ne correspond." : "Aucune société dans votre périmètre.") : "Aucune société n'a encore de virement SWIFT."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          ) : (
            <ul className="sd-liste" aria-label="Sociétés">
              {affichees.map(ligne)}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
