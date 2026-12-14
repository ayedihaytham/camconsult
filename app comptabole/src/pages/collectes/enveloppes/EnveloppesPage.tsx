import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Bell, Plus, Search } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { GrandeCarte, RangTable } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { dateCourte, FILTRES_COLLECTES_VIDES, filtrerCollectes, nombreFiltresCollectes, pluriel, rangerEnveloppes, type Enveloppe, type FiltresCollectes, type TonEnveloppe } from "@/lib/collecte/enveloppes";
import { useCollectes } from "@/store/collectes";
import { useEmployes, useSocietes } from "@/store/data";
import { useSocieteActiveStore } from "@/store/societeActive";
import { BandeMois, BoutonFiltres, PanneauFiltres } from "./BandeMois";
import { EnveloppeOuverte } from "./EnveloppeOuverte";
import { NouvelleEnveloppe } from "./NouvelleEnveloppe";
import { PiecesClient } from "./PiecesClient";
import "./enveloppes.css";

/** Teinte du rabat : qui doit agir (catégorie), jamais une décoration. */
export const TEINTE_ENVELOPPE: Record<TonEnveloppe, string> = {
  preparer: "var(--tt-doux)",
  examiner: "var(--tt-vif)",
  client: "var(--cs-kraft)",
  retard: "var(--tt-rouge)",
  validee: "hsl(var(--success))",
  archivee: "var(--tt-trait)",
};

/**
 * Collectes de pièces : « les enveloppes » (docs/collectes-enveloppes.md). Une carte par collecte, rangée selon qui doit agir ;
 * elle s'ouvre en grand sur ses tableaux. Le client de société voit à la place ses pièces à fournir au cabinet.
 */
export function EnveloppesPage() {
  const { poste } = usePermissions();
  return poste === "societe_employe" ? <PiecesClient /> : <Enveloppes />;
}

function Enveloppes() {
  const { isAdmin, isCollaborateur, canManageCollaborateurs } = usePermissions();
  const gere = isAdmin || canManageCollaborateurs;
  const collectes = useCollectes((s) => s.list);
  const chargement = useCollectes((s) => s.loadingList);
  const fetchList = useCollectes((s) => s.fetchList);
  const relanceNow = useCollectes((s) => s.relanceNow);
  const societes = useSocietes();
  const employes = useEmployes();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState<{ societe?: string } | null>(null);
  const [pile, setPile] = useState(false);
  const [relance, setRelance] = useState<string | null>(null);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);
  // Liens venus d'ailleurs : ?collecte=<id> ouvre l'enveloppe, ?nouvelle=<société> ouvre la création pour ce client, ?societe=<id> filtre.
  useEffect(() => {
    const id = params.get("collecte");
    const pour = params.get("nouvelle");
    if (!id && !pour) return;
    if (id) setOuverte(id);
    if (pour && isCollaborateur) setNouvelle({ societe: pour });
    const reste = new URLSearchParams(params);
    reste.delete("collecte");
    reste.delete("nouvelle");
    setParams(reste, { replace: true });
  }, [params, setParams, isCollaborateur]);
  // Le client vient du lien (?societe=) ou, à défaut, de la société choisie dans la barre du haut.
  const societeActive = useSocieteActive();
  const choisirSociete = useSocieteActiveStore((s) => s.setSocieteId);
  const societeFiltre = params.get("societe") ?? societeActive?.id ?? null;
  const filtreNom = societeFiltre ? societes.find((s) => s.id === societeFiltre)?.raisonSociale : null;

  const maintenant = useMemo(() => new Date(), []);
  // Bande des mois (?mois=AAAA-MM, comme app comptabole) et filtres de statut, d'échéance et de tableau.
  const moisParam = /^(20\d{2})-(0[1-9]|1[0-2])$/.test(params.get("mois") ?? "") ? params.get("mois") : null;
  const [annee, setAnnee] = useState(() => (moisParam ? Number(moisParam.slice(0, 4)) : new Date().getFullYear()));
  useEffect(() => {
    if (moisParam) setAnnee(Number(moisParam.slice(0, 4)));
  }, [moisParam]);
  const [autresFiltres, setAutresFiltres] = useState<Omit<FiltresCollectes, "mois">>(FILTRES_COLLECTES_VIDES);
  const [voirFiltres, setVoirFiltres] = useState(false);
  const filtres: FiltresCollectes = { ...autresFiltres, mois: moisParam };
  const nbFiltres = nombreFiltresCollectes(filtres);
  const choisirMois = (m: string | null) => {
    const q = new URLSearchParams(params);
    if (m) q.set("mois", m);
    else q.delete("mois");
    setParams(q, { replace: true });
  };
  const changerFiltres = (f: FiltresCollectes) => {
    const { mois, ...reste } = f;
    setAutresFiltres(reste);
    if (mois !== moisParam) choisirMois(mois);
  };
  const effacerFiltres = () => {
    setAutresFiltres(FILTRES_COLLECTES_VIDES);
    choisirMois(null);
  };
  const duClient = useMemo(() => (societeFiltre ? collectes.filter((c) => c.societeId === societeFiltre) : collectes), [collectes, societeFiltre]);
  const filtrees = useMemo(() => filtrerCollectes(duClient, filtres, maintenant), [duClient, filtres.mois, filtres.statut, filtres.echeance, filtres.tableau, maintenant]); // eslint-disable-line react-hooks/exhaustive-deps
  const { preparer, examiner, client, validees } = useMemo(
    () => rangerEnveloppes({ collectes: filtrees, societes, recherche, maintenant }),
    [filtrees, societes, recherche, maintenant],
  );
  const nbAffichees = preparer.length + examiner.length + client.length + validees.length;
  const enRetard = client.filter((e) => e.retard > 0).length;
  const suiviPar = (societeId: string) => employes.find((e) => e.role !== "societe_employe" && e.statut !== "inactif" && e.societesAssignees.includes(societeId));

  async function relancer(e: Enveloppe) {
    if (relance) return;
    setRelance(e.collecte.id);
    try {
      await relanceNow(e.collecte.id);
      toast.success(`Relance envoyée à ${e.societe?.raisonSociale ?? "au client"}`);
      void fetchList();
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setRelance(null);
    }
  }

  const carte = (e: Enveloppe, k: number) => {
    const c = e.collecte;
    const suivi = suiviPar(c.societeId);
    const total = e.feuillets.valides + e.feuillets.transmis + e.feuillets.reste;
    const aujourdhui = c.derniereRelanceLe?.slice(0, 10) === new Date().toISOString().slice(0, 10);
    return (
      <li key={c.id} style={{ "--k": k, "--ev-teinte": TEINTE_ENVELOPPE[e.ton] } as CSSProperties}>
        <article className={`ev-env is-${e.ton}`}>
          {e.phase === "preparer" ? (
            // À préparer : on va droit au classeur pour remplir les tableaux, puis les envoyer au client depuis la page de garde.
            <button type="button" className="ev-env__ouvrir" onClick={() => navigate(`/collectes/${c.id}`)} aria-label={`Préparer la collecte ${c.periode} de ${e.societe?.raisonSociale ?? "la société"}`} />
          ) : (
            <button type="button" className="ev-env__ouvrir" onClick={() => setOuverte(c.id)} aria-label={`Ouvrir la collecte ${c.periode} de ${e.societe?.raisonSociale ?? "la société"}`} />
          )}
          <header>
            <b>{e.societe?.code || "—"}</b>
            <span>{c.periode}</span>
          </header>
          <p className="ev-env__nom">{e.societe?.raisonSociale ?? "Société inconnue"}</p>
          {total > 0 && (
            <span className="ev-feuillets" role="img" aria-label={`${pluriel(e.feuillets.valides, "tableau validé", "tableaux validés")}, ${e.feuillets.transmis} à examiner, ${e.feuillets.reste} chez le client`}>
              {Array.from({ length: Math.min(total, 14) }, (_, i) => (
                <i key={i} className={i < e.feuillets.valides ? "is-valide" : i < e.feuillets.valides + e.feuillets.transmis ? "is-transmis" : ""} />
              ))}
            </span>
          )}
          <p className="ev-env__phrase">{e.phase === "preparer" ? "À remplir, puis à envoyer au client." : e.phrase}</p>
          <footer>
            <span className={e.ton === "retard" ? "is-rouge" : ""}>
              {e.phase === "validee" ? pluriel(c.onglets.length, "tableau") : c.echeance ? `Avant le ${dateCourte(c.echeance)}` : "Sans échéance"}
            </span>
            {e.phase === "client" && gere && c.statut !== "archive" && (
              <button type="button" className="ev-env__relance" onClick={() => void relancer(e)} disabled={relance === c.id || aujourdhui}>
                <Bell aria-hidden="true" />
                {aujourdhui ? "Relancé" : "Relancer"}
              </button>
            )}
            {suivi && <span className="ct-ini ev-env__suivi" title={`Suivie par ${suivi.prenom} ${suivi.nom}`}>{`${suivi.prenom[0] ?? ""}${suivi.nom[0] ?? ""}`}</span>}
          </footer>
        </article>
      </li>
    );
  };

  const vide = !chargement && collectes.length === 0;
  return (
    <div className="tt ev">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre="Les collectes de pièces"
          phrase={
            chargement && collectes.length === 0 ? (
              "Ouverture du courrier des collectes…"
            ) : filtreNom ? (
              <>
                Seulement {filtreNom}.{" "}
                <button type="button" className="tt-lien" onClick={() => {
                    setParams({}, { replace: true });
                    choisirSociete(null);
                  }}
                >
                  Voir tous les clients
                </button>
              </>
            ) : (
              "Une enveloppe par collecte ; un clic sur un total mène à sa rangée."
            )
          }
          libelleTotaux="Les collectes, par rangée"
          chargement={chargement && collectes.length === 0}
          totaux={[
                  ...(preparer.length ? [{ cle: "preparer", valeur: preparer.length, libelle: "à préparer", vers: "ev-preparer" }] : []),
                  { cle: "examiner", valeur: examiner.length, libelle: "à examiner", vers: examiner.length ? "ev-examiner" : undefined },
                  { cle: "client", valeur: client.length, libelle: "chez les clients", vers: "ev-client" },
                  ...(enRetard ? [{ cle: "retard", valeur: enRetard, libelle: "en retard", alerte: true, vers: "ev-client" }] : []),
                ]
          }
          outils={
            <label className="tt-recherche ev-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher une collecte</span>
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, une période" />
            </label>
          }
        />
        <BandeMois collectes={duClient} annee={annee} onAnnee={setAnnee} mois={moisParam} onMois={choisirMois} maintenant={maintenant} />
        <div className="ev-filtres-barre">
          <BoutonFiltres ouvert={voirFiltres} actifs={nbFiltres} onClick={() => setVoirFiltres((v) => !v)} />
          {nbFiltres > 0 && !voirFiltres && (
            <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres ({nbAffichees} affichée{nbAffichees > 1 ? "s" : ""})</button>
          )}
        </div>
        {voirFiltres && <PanneauFiltres filtres={filtres} onFiltres={changerFiltres} collectes={duClient} resultat={nbAffichees} onEffacer={effacerFiltres} />}

        {(preparer.length > 0 || (isCollaborateur && !recherche && nbFiltres === 0)) && (
          <RangTable id="ev-preparer" titre="À préparer" aide="Créez la collecte, remplissez ses tableaux, puis envoyez-les au client.">
            <ul className="ev-envs" data-tour="page-primary-action">
            {isCollaborateur && !recherche && nbFiltres === 0 && (
              <li>
                <button type="button" data-tour="page-nouveau" className="ev-env is-vierge" onClick={() => setNouvelle({ societe: societeFiltre ?? undefined })}>
                  <Plus aria-hidden="true" />
                  <b>Nouvelle collecte</b>
                  <small>Un client, une période, les tableaux à remplir</small>
                </button>
              </li>
            )}
              {preparer.map(carte)}
            </ul>
          </RangTable>
        )}
        {examiner.length > 0 && (
          <RangTable id="ev-examiner" titre="À examiner" aide="Le client a transmis ; c'est à vous.">
            <ul className="ev-envs">{examiner.map(carte)}</ul>
          </RangTable>
        )}
        <RangTable id="ev-client" titre="Chez le client" aide={client.length ? "Les plus en retard d'abord." : "Personne ne vous doit de pièces."}>
          <ul className="ev-envs">
            {client.map(carte)}
          </ul>
          {vide && <p className="ev-doux">Aucune collecte pour l'instant. La première se crée ici.</p>}
          {recherche && nbAffichees === 0 && <p className="ev-doux">Aucune collecte ne répond à « {recherche} ».</p>}
          {!recherche && !vide && nbFiltres > 0 && nbAffichees === 0 && (
            <p className="ev-doux">Aucune collecte ne répond à ces filtres. <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres</button></p>
          )}
        </RangTable>
        {validees.length > 0 && (
          <RangTable id="ev-validees" titre="Validées" aide={pluriel(validees.length, "collecte terminée", "collectes terminées")}>
            {pile || recherche || nbFiltres > 0 ? (
              <ul className="ev-envs">{validees.map(carte)}</ul>
            ) : (
              <button type="button" className="ev-pile" onClick={() => setPile(true)}>
                {[0, 1, 2].map((i) => <span key={i} style={{ "--i": i } as CSSProperties} aria-hidden="true" />)}
                <b>{pluriel(validees.length, "enveloppe classée", "enveloppes classées")}</b>
                <small>Étaler la pile</small>
              </button>
            )}
          </RangTable>
        )}
      </div>

      <GrandeCarte ouverte={Boolean(ouverte)} onFermer={() => setOuverte(null)} titre="Collecte" className="ev-grande">
        {ouverte && <EnveloppeOuverte id={ouverte} onFermer={() => setOuverte(null)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={Boolean(nouvelle)} onFermer={() => setNouvelle(null)} titre="Nouvelle collecte" teinte="var(--cs-kraft)" className="ev-grande">
        {nouvelle && (
          <NouvelleEnveloppe
            societeInitiale={nouvelle.societe}
            onCree={(id, { envoyee, importer }) => {
              setNouvelle(null);
              // Envoyée aussitôt : l'enveloppe s'ouvre ; sinon le classeur, pour remplir les tableaux avant de les envoyer au client.
              if (envoyee) setOuverte(id);
              else navigate(`/collectes/${id}${importer ? "?import=1" : ""}`);
            }}
          />
        )}
      </GrandeCarte>
    </div>
  );
}
