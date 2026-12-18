import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Bell, Plus, Search } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { GrandeCarte, RangTable } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { dateCourte, FILTRES_COLLECTES_VIDES, filtrerCollectes, nombreFiltresCollectes, pluriel, rangerEnveloppes, type Enveloppe, type FiltresCollectes, type TonEnveloppe } from "@/lib/collecte/enveloppes";
import { useCollectes } from "@/store/collectes";
import { useEmployes, useSocietes } from "@/store/data";
import { useSocieteActiveStore } from "@/store/societeActive";
import { formatRelative } from "@/lib/utils";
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
  // Rangées longues : les cinq premières collectes, puis « Voir les autres » (comme la pile des validées).
  const [deplies, setDeplies] = useState<Record<string, boolean>>({});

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

  const LIMITE = 5;
  const tout = Boolean(recherche) || nbFiltres > 0;
  const ligne = (e: Enveloppe, k: number) => {
    const c = e.collecte;
    const suivi = suiviPar(c.societeId);
    const { valides, transmis, reste } = e.feuillets;
    const total = valides + transmis + reste;
    const pieces = c.piecesDemandees ?? 0;
    const aujourdhui = c.derniereRelanceLe?.slice(0, 10) === new Date().toISOString().slice(0, 10);
    const nom = e.societe?.raisonSociale ?? "la société";
    const ouvrir = () => (e.phase === "preparer" ? navigate(`/collectes/${c.id}`) : setOuverte(c.id));
    const avance =
      e.phase === "examiner" ? (
        <>
          {pluriel(valides, "validé", "validés")} · <b>{transmis} à examiner</b> · sur {total}
        </>
      ) : e.phase === "client" ? (
        c.derniereRelanceLe ? `Relancé ${formatRelative(c.derniereRelanceLe)}` : "Jamais relancé"
      ) : e.phase === "preparer" ? (
        "À remplir, puis à envoyer au client."
      ) : (
        e.phrase
      );
    const recevoir =
      e.phase === "examiner"
        ? [reste > 0 && pluriel(reste, "tableau"), pieces > 0 && pluriel(pieces, "pièce", "pièces")].filter(Boolean).join(", ") || "Rien d'autre"
        : e.phase === "client"
          ? e.phrase.replace(/^En retard de [^.]*\. /, "").replace(/^Chez le client : /, "")
          : "";
    return (
      <li key={c.id} className={`ev-ligne is-${e.ton}`} style={{ "--k": k, "--ev-teinte": TEINTE_ENVELOPPE[e.ton] } as CSSProperties}>
        <button type="button" className="ev-ligne__ouvrir" onClick={ouvrir} aria-label={`${e.phase === "preparer" ? "Préparer" : "Ouvrir"} la collecte ${c.periode} de ${nom}`} />
        <span className="ev-ligne__client">
          <b>{e.societe?.code || "—"}</b>
          <span>{e.societe?.raisonSociale ?? "Société inconnue"}</span>
        </span>
        <span className="ev-ligne__periode">{c.periode || "—"}</span>
        <span className="ev-ligne__avance">
          {total > 0 && e.phase !== "preparer" && (
            <span className="ev-barre" role="img" aria-label={`${pluriel(valides, "tableau validé", "tableaux validés")}, ${transmis} à examiner, ${reste} chez le client`}>
              {valides > 0 && <i className="is-valide" style={{ flexGrow: valides }} />}
              {transmis > 0 && <i className="is-transmis" style={{ flexGrow: transmis }} />}
              {reste > 0 && <i style={{ flexGrow: reste }} />}
            </span>
          )}
          <small>{avance}</small>
        </span>
        <span className="ev-ligne__reste">{recevoir}</span>
        <span className="ev-ligne__echeance">
          {e.retard > 0 ? (
            <span className="ev-puce is-rouge">En retard de {pluriel(e.retard, "jour")}</span>
          ) : e.phase === "validee" ? (
            pluriel(c.onglets.length, "tableau")
          ) : c.echeance ? (
            `Avant le ${dateCourte(c.echeance)}`
          ) : (
            "Sans échéance"
          )}
        </span>
        <span className="ev-ligne__suivi">
          {suivi && <span className="ct-ini" title={`Suivie par ${suivi.prenom} ${suivi.nom}`}>{`${suivi.prenom[0] ?? ""}${suivi.nom[0] ?? ""}`}</span>}
        </span>
        <span className="ev-ligne__action">
          {e.phase === "client" && gere && c.statut !== "archive" ? (
            <button type="button" className="tt-b is-petit" onClick={() => void relancer(e)} disabled={relance === c.id || aujourdhui}>
              <Bell aria-hidden="true" />
              {aujourdhui ? "Relancé" : "Relancer"}
            </button>
          ) : (
            <button type="button" className={`tt-b is-petit${e.phase === "examiner" ? " is-vif" : ""}`} onClick={ouvrir}>
              <ArrowRight aria-hidden="true" />
              {e.phase === "preparer" ? "Préparer" : e.phase === "examiner" ? "Examiner" : "Ouvrir"}
            </button>
          )}
        </span>
      </li>
    );
  };
  const lignes = (cle: string, liste: Enveloppe[], quoi: string) => {
    const visibles = tout || deplies[cle] ? liste : liste.slice(0, LIMITE);
    const caches = liste.length - visibles.length;
    return (
      <div className="ev-lignes">
        <div className="ev-lignes__tete" aria-hidden="true">
          <span>Client</span>
          <span>Période</span>
          <span>Avancement des tableaux</span>
          <span>Reste à recevoir</span>
          <span>Échéance</span>
          <span>Suivi</span>
          <span />
        </div>
        <ul>{visibles.map(ligne)}</ul>
        {caches > 0 && (
          <button type="button" className="ev-lignes__plus" onClick={() => setDeplies((d) => ({ ...d, [cle]: true }))}>
            {caches > 1 ? `Voir les ${caches} autres collectes ${quoi}` : `Voir l'autre collecte ${quoi}`}
          </button>
        )}
      </div>
    );
  };
  const nb = (n: number) => <b className="ev-nb">{n}</b>;

  const vide = !chargement && collectes.length === 0;
  return (
    <div className="tt ev">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          className="ev-entete"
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
              "Rangées selon qui doit agir : ce qui vous attend est en haut."
            )
          }
          libelleTotaux="Les collectes, par rangée"
          chargement={chargement && collectes.length === 0}
          totaux={[
            { cle: "examiner", valeur: examiner.length, libelle: "à examiner", vers: examiner.length ? "ev-examiner" : undefined },
            ...(enRetard ? [{ cle: "retard", valeur: enRetard, libelle: "en retard chez le client", alerte: true, vers: "ev-client" }] : []),
            { cle: "client", valeur: client.length, libelle: "chez les clients", vers: "ev-client" },
            ...(preparer.length ? [{ cle: "preparer", valeur: preparer.length, libelle: "à préparer", vers: "ev-preparer" }] : []),
            ...(validees.length ? [{ cle: "validees", valeur: validees.length, libelle: "validées", vers: "ev-validees" }] : []),
          ]}
          outils={
            <label className="tt-recherche ev-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher une collecte</span>
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, une période" />
            </label>
          }
          actions={
            isCollaborateur && (
              <button type="button" data-tour="page-nouveau" className="em-b is-plein" onClick={() => setNouvelle({ societe: societeFiltre ?? undefined })}>
                <Plus aria-hidden="true" />
                Nouvelle collecte
              </button>
            )
          }
        />
        <BandeMois collectes={duClient} annee={annee} onAnnee={setAnnee} mois={moisParam} onMois={choisirMois} maintenant={maintenant} />
        <p className="ev-legende" aria-label="Signification des points de la bande des mois">
          <span><i className="is-retard" aria-hidden="true" />en retard</span>
          <span><i className="is-en_cours" aria-hidden="true" />en cours</span>
          <span><i className="is-validees" aria-hidden="true" />tout validé</span>
        </p>
        <div className="ev-filtres-barre">
          <BoutonFiltres ouvert={voirFiltres} actifs={nbFiltres} onClick={() => setVoirFiltres((v) => !v)} />
          {nbFiltres > 0 && !voirFiltres && (
            <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres ({nbAffichees} affichée{nbAffichees > 1 ? "s" : ""})</button>
          )}
        </div>
        {voirFiltres && <PanneauFiltres filtres={filtres} onFiltres={changerFiltres} collectes={duClient} resultat={nbAffichees} onEffacer={effacerFiltres} />}

        <div data-tour="page-primary-action">
          {examiner.length > 0 && (
            <RangTable id="ev-examiner" titre="À examiner" aide={<>{nb(examiner.length)} Le client a transmis : c'est à vous.</>}>
              {lignes("examiner", examiner, "à examiner")}
            </RangTable>
          )}
          <RangTable id="ev-client" titre="Chez le client" aide={client.length ? <>{nb(client.length)} Les plus en retard d'abord.</> : "Personne ne vous doit de pièces."}>
            {client.length > 0 && lignes("client", client, "chez le client")}
            {vide && <p className="ev-doux">Aucune collecte pour l'instant. {isCollaborateur ? "La première se crée avec « Nouvelle collecte »." : ""}</p>}
            {recherche && nbAffichees === 0 && <p className="ev-doux">Aucune collecte ne répond à « {recherche} ».</p>}
            {!recherche && !vide && nbFiltres > 0 && nbAffichees === 0 && (
              <p className="ev-doux">Aucune collecte ne répond à ces filtres. <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres</button></p>
            )}
          </RangTable>
          {preparer.length > 0 && (
            <RangTable id="ev-preparer" titre="À préparer" aide={<>{nb(preparer.length)} Remplissez les tableaux, puis envoyez-les au client.</>}>
              {lignes("preparer", preparer, "à préparer")}
            </RangTable>
          )}
          {validees.length > 0 && (
            <RangTable id="ev-validees" titre="Validées" aide={<>{nb(validees.length)} {pluriel(validees.length, "collecte terminée", "collectes terminées")}, en lecture seule.</>}>
              {pile || tout ? (
                lignes("validees", validees, "validées")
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
      </div>

      <GrandeCarte ouverte={Boolean(ouverte)} onFermer={() => setOuverte(null)} titre="Collecte" className="ev-grande is-large">
        {ouverte && <EnveloppeOuverte id={ouverte} onFermer={() => setOuverte(null)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={Boolean(nouvelle)} onFermer={() => setNouvelle(null)} titre="Nouvelle collecte" teinte="var(--cs-kraft)" className="ev-grande is-large nv-carte">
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
