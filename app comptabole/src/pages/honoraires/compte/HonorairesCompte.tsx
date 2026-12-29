import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, Download, Receipt, Search } from "lucide-react";
import { exportToXlsx, type ExportColumn } from "@/lib/export";
import { formatTnd } from "@/lib/facturation";
import { clientsAffiches, compteursHonoraires, ligneOuverte, sansReglementRecent, totauxCompte, type FiltreHonoraires } from "@/lib/honoraires/compte";
import { trierParSolde } from "@/lib/honoraires/recap";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById } from "@/store/data";
import { useHonoraires } from "@/store/honoraires";
import type { HonoraireRecapClient } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Compte } from "./Compte";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./honoraires.css";

/** Montant pour Excel : un nombre arrondi au millime. */
const montantXlsx = (n: number) => Math.round(n * 1000) / 1000;
const COLONNES_RECAP: ExportColumn<HonoraireRecapClient>[] = [
  { header: "Client", value: (r) => r.raisonSociale },
  { header: "Code", value: (r) => r.code },
  { header: "Lignes", value: (r) => r.nbLignes },
  { header: "Déclaré", value: (r) => montantXlsx(r.declare) },
  { header: "Honoraires", value: (r) => montantXlsx(r.honoraires) },
  { header: "Total dû", value: (r) => montantXlsx(r.total) },
  { header: "Règlements", value: (r) => montantXlsx(r.reglements) },
  { header: "Solde", value: (r) => montantXlsx(r.solde) },
  { header: "Dernier règlement", value: (r) => (r.dernierReglement ? formatDate(r.dernierReglement) : "") },
];

/** Noms de clients sans ligne montrés avant « Afficher les autres ». */
const NOMS_VISIBLES = 9;

/** La ligne sous le nom : où en sont les règlements de ce client. */
function etatReglement(r: HonoraireRecapClient, ancien: boolean): string {
  if (r.nbLignes === 0) return "Aucune ligne";
  if (!r.dernierReglement) return "Aucun règlement";
  if (!ancien) return `Dernier règlement le ${formatDate(r.dernierReglement)}`;
  const jours = Math.floor((Date.now() - new Date(`${r.dernierReglement}T00:00:00`).getTime()) / 86400000);
  return `Aucun règlement depuis ${jours} jours`;
}

/** Charge le compte d'une société (une requête) et le vide en partant. */
function useCompteSociete(societeId: string | undefined) {
  const fetchList = useHonoraires((s) => s.fetchList);
  const clear = useHonoraires((s) => s.clear);
  useEffect(() => {
    if (!societeId) return;
    void fetchList(societeId).catch(() => undefined);
    return () => clear();
  }, [societeId, fetchList, clear]);
}

/**
 * Honoraires, « le compte courant » (docs/honoraires-compte.md). Le cabinet voit une ligne par client (déclaré, honoraires, reçu, solde)
 * et le compte d'un client s'ouvre dessous ; le responsable d'une société ne voit que son état, en lecture.
 */
export function HonorairesCompte() {
  const { societeId } = useParams();
  const { isAdmin, isResponsableSociete, societeIds } = usePermissions();
  const propre = societeIds?.[0];
  if (isResponsableSociete) {
    // Un responsable ne consulte que SA société (le serveur refuse aussi le reste).
    if (!societeId) return propre ? <Navigate to={`/honoraires/${propre}`} replace /> : <Navigate to="/" replace />;
    if (!(societeIds ?? []).includes(societeId)) return <Navigate to="/" replace />;
  }
  if (!isAdmin) return societeId ? <EtatSociete societeId={societeId} lecture /> : <Navigate to="/" replace />;
  return <ComptesClients ouvert={societeId ?? null} />;
}

/** L'état d'une seule société : section du dossier client, ou « votre état » pour son responsable. */
function EtatSociete({ societeId, lecture }: { societeId: string; lecture: boolean }) {
  const societe = useSocieteById(societeId);
  const list = useHonoraires((s) => s.list);
  useCompteSociete(societeId);
  const nom = societe?.raisonSociale ?? "la société";
  const lignes = list.filter((l) => l.societeId === societeId);
  const t = totauxCompte(lignes);
  const depuis = ligneOuverte(lignes);
  const phrase = lecture
    ? "Les déclarations que le cabinet a faites pour vous, ses honoraires et vos règlements ; le solde court à droite."
    : "Ce que le cabinet a déclaré pour ce client, ses honoraires et ce qu'il a réglé ; le solde court à droite.";

  const corps = (
    <section className="hb-feuille" aria-label={`État de ${nom}`} data-tour="honoraires-register">
      {lecture && depuis && (
        <p className="hb-note">
          <AlertTriangle aria-hidden="true" />
          Votre solde court depuis « {depuis.libelle} ». Pour toute question, écrivez au cabinet depuis la messagerie.
        </p>
      )}
      <Compte societeId={societeId} societeNom={nom} lecture={lecture} />
    </section>
  );

  const totaux: TotalEntete[] = lignes.length
    ? [
        { cle: "solde", valeur: formatTnd(Math.abs(t.solde)), libelle: t.solde < -0.0005 ? "TND d'avance chez le cabinet" : "TND à régler au cabinet", alerte: t.solde > 0.0005 },
        { cle: "dernier", valeur: t.dernierReglement ? formatDate(t.dernierReglement) : "–", libelle: "votre dernier règlement" },
      ]
    : [];
  return (
    <div className="tt ef bq hb">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule dataTour="page-identity" surtitre={nom} titre="Votre état" phrase={phrase} libelleTotaux="Votre compte" totaux={totaux} fixe />
        {corps}
      </div>
    </div>
  );
}

/** Le cabinet : une ligne par client, la plus grosse dette d'abord ; le client choisi s'ouvre sur place sur son compte. */
function ComptesClients({ ouvert }: { ouvert: string | null }) {
  const navigate = useNavigate();
  const recap = useHonoraires((s) => s.recap);
  const loading = useHonoraires((s) => s.loadingRecap);
  const fetchRecap = useHonoraires((s) => s.fetchRecap);
  const [aCharge, setACharge] = useState(false);
  const [filtre, setFiltre] = useState<FiltreHonoraires | null>(null);
  const [q, setQ] = useState("");
  const [deplie, setDeplie] = useState(false);
  useCompteSociete(ouvert ?? undefined);

  useEffect(() => {
    let courant = true;
    void fetchRecap()
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
    };
  }, [fetchRecap]);

  // On mène au client ouvert : par l'adresse à l'arrivée, ou depuis son nom parmi les clients sans ligne.
  useEffect(() => {
    if (aCharge && ouvert) requestAnimationFrame(() => document.getElementById(`hb-${ouvert}`)?.scrollIntoView?.({ block: "nearest", behavior: "smooth" }));
  }, [aCharge, ouvert]);

  const tries = useMemo(() => trierParSolde(recap), [recap]);
  const c = useMemo(() => compteursHonoraires(recap), [recap]);
  const affiches = useMemo(() => {
    const l = clientsAffiches(tries, filtre, q);
    // Le client ouvert reste visible même hors du filtre.
    const o = ouvert ? tries.find((r) => r.societeId === ouvert) : undefined;
    return o && !l.includes(o) ? [o, ...l] : l;
  }, [tries, filtre, q, ouvert]);

  // Les clients qui ont des lignes d'abord (et celui qui est ouvert) ; les autres se réduisent à leur nom.
  const aSuivre = affiches.filter((r) => r.nbLignes > 0 || r.societeId === ouvert);
  const sansLigne = affiches.filter((r) => r.nbLignes === 0 && r.societeId !== ouvert);
  const toutVoir = deplie || Boolean(q.trim());
  const ouvrir = (id: string | null) => navigate(id ? `/honoraires/${id}` : "/honoraires", { replace: true });
  const basculer = (f: FiltreHonoraires) => setFiltre(filtre === f ? null : f);
  const totaux: TotalEntete[] = [
        { cle: "doivent", valeur: c.debiteurs, libelle: c.debiteurs > 1 ? "clients doivent au cabinet" : "client doit au cabinet", actif: filtre === "doivent", onChoisir: () => basculer("doivent") },
        { cle: "anciens", valeur: c.anciens, libelle: "sans règlement depuis 60 jours", alerte: c.anciens > 0, actif: filtre === "anciens", onChoisir: () => basculer("anciens") },
        { cle: "recevoir", valeur: formatTnd(c.aRecevoir), libelle: "TND à recevoir" },
      ];

  return (
    <div className="tt ef bq hb">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, état des clients"
          titre="Honoraires"
          phrase="Les clients qui ont des lignes d'abord, le plus gros solde en tête. Cliquez un client : son compte s'ouvre dessous."
          libelleTotaux="Ce que doivent les clients"
          chargement={!aCharge}
          totaux={totaux}
          tours={{ outils: "page-recherche", actions: "honoraires-actions" }}
          outils={
            <>
              <label className="tt-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher un client</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Client ou code" />
              </label>
              {(filtre || q.trim()) && (
                <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre(null), setQ(""))}>
                  Tout afficher
                </button>
              )}
            </>
          }
          actions={
            <button
              type="button"
              className="em-b"
              disabled={!affiches.length}
              onClick={() => void exportToXlsx(`honoraires-recapitulatif-${new Date().toISOString().slice(0, 10)}`, affiches, COLONNES_RECAP, "Récapitulatif")}
            >
              <Download aria-hidden="true" />
              Récapitulatif Excel
            </button>
          }
        />

        {!aCharge && loading ? (
          <p className="bq-attente is-sombre">Les comptes des clients arrivent sur la table…</p>
        ) : recap.length === 0 ? (
          <div className="bq-vide">
            <Receipt aria-hidden="true" />
            <h2>Aucun client</h2>
            <p>Les comptes d'honoraires se tiennent par société : ajoutez d'abord les sociétés clientes du cabinet.</p>
          </div>
        ) : (
          <section className="hb-feuille-clients" aria-label="Comptes des clients" data-tour="honoraires-summary">
            {affiches.length === 0 ? (
              <p className="efq-doux bq-feuille__vide">Aucun client ne répond au filtre.</p>
            ) : (
              <>
                {aSuivre.length > 0 && (
                  <>
                    <div className="hb-groupe">
                      <h3>À suivre</h3>
                      <span>
                        {aSuivre.length} client{aSuivre.length > 1 ? "s" : ""}
                        <span className="hb-large">, le plus gros solde d'abord</span>
                      </span>
                    </div>
                    <ol className="hb-clients">
                      {aSuivre.map((r) => {
                        const o = ouvert === r.societeId;
                        const ancien = sansReglementRecent(r);
                        return (
                          <li key={r.societeId} id={`hb-${r.societeId}`} className={cn("hb-client", o && "is-ouvert")}>
                            <div className="hb-client__ligne">
                              <span className="hb-code" aria-hidden="true">
                                {r.code || "–"}
                              </span>
                              <div className="hb-nom">
                                <h2>
                                  <button type="button" aria-expanded={o} aria-controls={`hb-compte-${r.societeId}`} onClick={() => ouvrir(o ? null : r.societeId)}>
                                    {r.raisonSociale}
                                  </button>
                                </h2>
                                <small className={cn("hb-dernier", ancien && "is-ancien")}>{etatReglement(r, ancien)}</small>
                              </div>
                              <dl>
                                <div>
                                  <dt>Déclaré</dt>
                                  <dd>{formatTnd(r.declare)}</dd>
                                </div>
                                <div>
                                  <dt>Honoraires</dt>
                                  <dd>{formatTnd(r.honoraires)}</dd>
                                </div>
                                <div>
                                  <dt>Reçu</dt>
                                  <dd>{formatTnd(r.reglements)}</dd>
                                </div>
                                <div className={cn("is-fort", r.solde > 0.0005 && "is-du")}>
                                  <dt>{r.solde > 0.0005 ? "Solde dû" : r.solde < -0.0005 ? "En avance" : "À jour"}</dt>
                                  <dd>{formatTnd(Math.abs(r.solde))}</dd>
                                </div>
                              </dl>
                              <span className="hb-ouvrir" aria-hidden="true">
                                {o ? "Fermer" : "Ouvrir"}
                              </span>
                            </div>
                            {o && (
                              <div id={`hb-compte-${r.societeId}`} className="hb-corps">
                                <Compte societeId={r.societeId} societeNom={r.raisonSociale} lecture={false} onChange={() => void fetchRecap().catch(() => undefined)} />
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ol>
                  </>
                )}
                {sansLigne.length > 0 && (
                  <section className={cn("hb-sans", toutVoir && "is-deplie")} aria-label="Clients sans aucune ligne">
                    <div className="hb-groupe">
                      <h3>Sans aucune ligne</h3>
                      <span>
                        {sansLigne.length} client{sansLigne.length > 1 ? "s" : ""}
                        <span className="hb-large">, cliquez un nom pour ouvrir son compte</span>
                      </span>
                      {!q.trim() && (
                        <button type="button" className="hb-deplier" aria-expanded={toutVoir} onClick={() => setDeplie(!deplie)}>
                          {toutVoir ? "Masquer" : "Afficher"}
                        </button>
                      )}
                    </div>
                    <ul className="hb-noms">
                      {sansLigne.map((r, i) => (
                        <li key={r.societeId} className={cn(!toutVoir && i >= NOMS_VISIBLES && "is-replie")}>
                          <button type="button" onClick={() => ouvrir(r.societeId)}>
                            {r.raisonSociale}
                          </button>
                        </li>
                      ))}
                      {sansLigne.length > NOMS_VISIBLES && !q.trim() && (
                        <li className="hb-large">
                          <button type="button" className="hb-autres" onClick={() => setDeplie(!deplie)}>
                            {deplie ? "Réduire la liste" : `Afficher les ${sansLigne.length - NOMS_VISIBLES} autres`}
                          </button>
                        </li>
                      )}
                    </ul>
                  </section>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
