import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { AlertTriangle, ChevronDown, Download, Receipt, Search } from "lucide-react";
import { exportToCsv, type ExportColumn } from "@/lib/export";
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

/** Montant pour le CSV : virgule décimale, 3 décimales, sans séparateur de milliers (lu comme un nombre par Excel en français). */
const montantCsv = (n: number) => n.toFixed(3).replace(".", ",");
const COLONNES_CSV: ExportColumn<HonoraireRecapClient>[] = [
  { header: "Client", value: (r) => r.raisonSociale },
  { header: "Code", value: (r) => r.code },
  { header: "Lignes", value: (r) => r.nbLignes },
  { header: "Déclaré", value: (r) => montantCsv(r.declare) },
  { header: "Honoraires", value: (r) => montantCsv(r.honoraires) },
  { header: "Total dû", value: (r) => montantCsv(r.total) },
  { header: "Règlements", value: (r) => montantCsv(r.reglements) },
  { header: "Solde", value: (r) => montantCsv(r.solde) },
  { header: "Dernier règlement", value: (r) => (r.dernierReglement ? formatDate(r.dernierReglement) : "") },
];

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
 * et le compte d'un client s'ouvre dessous ; le responsable d'une société ne voit que son état, en lecture. `integre` : la section
 * Honoraires du dossier client.
 */
export function HonorairesCompte({ integre = false }: { integre?: boolean }) {
  const { societeId } = useParams();
  const { isAdmin, isResponsableSociete, societeIds } = usePermissions();
  const propre = societeIds?.[0];
  if (isResponsableSociete) {
    // Un responsable ne consulte que SA société (le serveur refuse aussi le reste).
    if (!societeId) return propre ? <Navigate to={`/honoraires/${propre}`} replace /> : <Navigate to="/" replace />;
    if (!(societeIds ?? []).includes(societeId)) return <Navigate to="/" replace />;
  }
  if (integre || !isAdmin) return societeId ? <EtatSociete societeId={societeId} integre={integre} lecture={!isAdmin} /> : <Navigate to="/" replace />;
  return <ComptesClients ouvert={societeId ?? null} />;
}

/** L'état d'une seule société : section du dossier client, ou « votre état » pour son responsable. */
function EtatSociete({ societeId, integre, lecture }: { societeId: string; integre: boolean; lecture: boolean }) {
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
    <section className={cn("hb-feuille", integre && "is-integre")} aria-label={`État de ${nom}`} data-tour="honoraires-register">
      {lecture && depuis && (
        <p className="hb-note">
          <AlertTriangle aria-hidden="true" />
          Votre solde court depuis « {depuis.libelle} ». Pour toute question, écrivez au cabinet depuis la messagerie.
        </p>
      )}
      <Compte societeId={societeId} societeNom={nom} lecture={lecture} />
    </section>
  );

  if (integre)
    return (
      <div className="ef bq hb is-integre">
        <header className="efu-tete is-integre" data-tour="page-identity">
          <div>
            <h3 className="ef-titre-integre">Honoraires</h3>
            <p>{phrase}</p>
          </div>
          {lignes.length > 0 && (
            <dl className="hb-resume">
              <div className={cn(t.solde > 0.0005 && "is-du")}>
                <dt>{t.solde < -0.0005 ? "En avance" : "Solde dû"}</dt>
                <dd>{formatTnd(Math.abs(t.solde))} TND</dd>
              </div>
              <div>
                <dt>Dernier règlement</dt>
                <dd>{t.dernierReglement ? formatDate(t.dernierReglement) : "Aucun"}</dd>
              </div>
            </dl>
          )}
        </header>
        {corps}
      </div>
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

  // Une fois le récapitulatif arrivé, on mène au client ouvert par l'adresse.
  useEffect(() => {
    if (aCharge && ouvert) requestAnimationFrame(() => document.getElementById(`hb-${ouvert}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aCharge]);

  const tries = useMemo(() => trierParSolde(recap), [recap]);
  const c = useMemo(() => compteursHonoraires(recap), [recap]);
  const affiches = useMemo(() => {
    const l = clientsAffiches(tries, filtre, q);
    // Le client ouvert reste visible même hors du filtre.
    const o = ouvert ? tries.find((r) => r.societeId === ouvert) : undefined;
    return o && !l.includes(o) ? [o, ...l] : l;
  }, [tries, filtre, q, ouvert]);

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
          phrase="Une ligne par client : ce que le cabinet a déclaré pour lui, ses honoraires, ce qu'il a réglé. Cliquez-le : son compte s'ouvre dessous."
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
              onClick={() => exportToCsv(`honoraires-recapitulatif-${new Date().toISOString().slice(0, 10)}.csv`, affiches, COLONNES_CSV)}
            >
              <Download aria-hidden="true" />
              Récapitulatif CSV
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
              <ol className="hb-clients">
                {affiches.map((r) => {
                  const o = ouvert === r.societeId;
                  const ancien = sansReglementRecent(r);
                  return (
                    <li key={r.societeId} id={`hb-${r.societeId}`} className={cn("hb-client", o && "is-ouvert")}>
                      <div className="hb-client__ligne">
                        <span className="hb-code" aria-hidden="true">
                          {r.code || "–"}
                        </span>
                        <h2>
                          <button type="button" aria-expanded={o} aria-controls={`hb-compte-${r.societeId}`} onClick={() => ouvrir(o ? null : r.societeId)}>
                            {r.raisonSociale}
                          </button>
                        </h2>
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
                            <dt>{r.solde < -0.0005 ? "En avance" : "Solde dû"}</dt>
                            <dd>{formatTnd(Math.abs(r.solde))}</dd>
                          </div>
                        </dl>
                        <small className={cn("hb-dernier", ancien && "is-ancien")}>
                          {r.nbLignes === 0 ? "Aucune ligne" : r.dernierReglement ? `Dernier règlement le ${formatDate(r.dernierReglement)}` : "Aucun règlement"}
                        </small>
                        <ChevronDown className="hb-fleche" aria-hidden="true" />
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
            )}
            <footer className="bq-pied hb-pied">
              <span>À recevoir des clients</span>
              <b>{formatTnd(c.aRecevoir)} TND</b>
            </footer>
          </section>
        )}
      </div>
    </div>
  );
}
