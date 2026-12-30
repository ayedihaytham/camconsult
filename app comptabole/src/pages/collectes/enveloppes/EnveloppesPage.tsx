import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Bell, ChevronDown, ChevronRight, Plus, Search } from "lucide-react";
import { PagesRegistre } from "@/components/layout/tapis/RegistreSocietes";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { GrandeCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { dateCourte, FILTRES_COLLECTES_VIDES, filtrerCollectes, nombreFiltresCollectes, pluriel, rangerEnveloppes, type Enveloppe, type FiltresCollectes, type TonEnveloppe } from "@/lib/collecte/enveloppes";
import { useCollectes } from "@/store/collectes";
import { useSocietes } from "@/store/data";
import { useSocieteActiveStore } from "@/store/societeActive";
import { MOIS_LONGS } from "@/lib/collecte/moisExercice";
import { BandeMois, BoutonFiltres, PanneauFiltres } from "./BandeMois";
import { NouvelleEnveloppe } from "./NouvelleEnveloppe";
import { PiecesClient } from "./PiecesClient";
import "./enveloppes.css";
import "../collectes-v2.css";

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
 * Collectes de pièces (docs/collectes-enveloppes.md). Une ligne par collecte, filtrée selon qui doit agir, cinq par page. Le client de société voit à la place ses pièces à fournir au cabinet.
 */
/** Collectes par page : la liste tient à l'écran sans défiler. */
const PAR_PAGE = 5;
type Vue = "examiner" | "retard" | "client" | "preparer" | "validees";
const TITRES: Record<Vue, string> = { examiner: "À examiner", retard: "En retard chez le client", client: "Chez le client", preparer: "À préparer", validees: "Validées" };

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
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [recherche, setRecherche] = useState("");
  const [nouvelle, setNouvelle] = useState<{ societe?: string } | null>(null);
  // La rangée affichée : choisie par les compteurs ; à défaut, la première qui attend quelque chose.
  const [choix, setChoix] = useState<Vue | null>(null);
  const [relance, setRelance] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [voirMois, setVoirMois] = useState(false);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);
  // Liens venus d'ailleurs : ?collecte=<id> ouvre l'éditeur complet de la collecte, ?nouvelle=<société> ouvre la création pour ce client, ?societe=<id> filtre.
  useEffect(() => {
    const id = params.get("collecte");
    const pour = params.get("nouvelle");
    if (!id && !pour) return;
    if (id) return navigate(`/collectes/${id}`, { replace: true });
    if (pour && isCollaborateur) setNouvelle({ societe: pour });
    const reste = new URLSearchParams(params);
    reste.delete("collecte");
    reste.delete("nouvelle");
    setParams(reste, { replace: true });
  }, [params, setParams, isCollaborateur, navigate]);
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

  useEffect(() => setPage(0), [recherche, societeFiltre, filtres.mois, filtres.statut, filtres.echeance, filtres.tableau]);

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

  const tout = Boolean(recherche) || nbFiltres > 0;
  const retardataires = client.filter((e) => e.retard > 0);
  const groupes: Record<Vue, Enveloppe[]> = { examiner, retard: retardataires, client, preparer, validees };
  const vue: Vue = choix ?? (examiner.length ? "examiner" : client.length ? "client" : preparer.length ? "preparer" : "examiner");
  // Pendant une recherche ou un filtre, toutes les collectes qui répondent se montrent, quel que soit leur état.
  const liste = tout ? [...examiner, ...client, ...preparer, ...validees] : groupes[vue];
  const pageVue = Math.min(page, Math.max(0, Math.ceil(liste.length / PAR_PAGE) - 1));
  const libelleMois = moisParam ? `${MOIS_LONGS[Number(moisParam.slice(5)) - 1]} ${moisParam.slice(0, 4)}` : "Tous les mois";

  const ligne = (e: Enveloppe) => {
    const c = e.collecte;
    const { transmis, reste } = e.feuillets;
    const pieces = c.piecesDemandees ?? 0;
    const aujourdhui = c.derniereRelanceLe?.slice(0, 10) === new Date().toISOString().slice(0, 10);
    const nom = e.societe?.raisonSociale ?? "la société";
    // Une collecte s'ouvre toujours dans l'éditeur complet (décision du 18/12/2026 : plus de carte intermédiaire).
    const ouvrir = () => navigate(`/collectes/${c.id}`);
    const [ton, phrase] =
      e.phase === "examiner" ? ["bleu", `${pluriel(transmis, "tableau")} à examiner`]
      : e.phase === "preparer" ? ["violet", "À préparer, puis à envoyer"]
      : e.phase === "validee" ? ["vert", c.statut === "archive" ? "Archivée" : "Tout est validé"]
      : ["ambre", reste > 0 ? `${pluriel(reste, "tableau")} chez le client` : pluriel(pieces, "pièce attendue", "pièces attendues")];
    return (
      <li key={c.id} className="cv-rang">
        <button type="button" className="cv-rang__ouvrir" onClick={ouvrir} aria-label={`${e.phase === "preparer" ? "Préparer" : "Ouvrir"} la collecte ${c.periode} de ${nom}`} />
        <span className="cv-rang__client">
          <b>{e.societe?.raisonSociale ?? "Société inconnue"}</b>
          <small>{c.periode}</small>
        </span>
        <span className={`cv-phrase is-${ton}`}>{phrase}</span>
        <span className={`cv-rang__echeance${e.retard > 0 ? " is-rouge" : ""}`}>
          {e.retard > 0 ? `En retard de ${pluriel(e.retard, "jour")}` : e.phase === "validee" ? "" : c.echeance ? `Avant le ${dateCourte(c.echeance)}` : "Sans échéance"}
        </span>
        <span className="cv-rang__action">
          {e.phase === "client" && gere && c.statut !== "archive" ? (
            <button type="button" className="cv-action-ligne is-neutre" onClick={() => void relancer(e)} disabled={relance === c.id || aujourdhui}>
              <Bell aria-hidden="true" />
              {aujourdhui ? "Relancé" : "Relancer"}
            </button>
          ) : (
            <button type="button" className={`cv-action-ligne is-${e.phase === "examiner" ? "plein" : e.phase === "preparer" ? "trait" : "neutre"}`} onClick={ouvrir}>
              {e.phase === "preparer" ? "Préparer" : e.phase === "examiner" ? "Examiner" : "Ouvrir"}
              <ChevronRight aria-hidden="true" />
            </button>
          )}
        </span>
      </li>
    );
  };

  const vide = !chargement && collectes.length === 0;
  const compteurs: { vue: Vue; nb: number; lib: string }[] = [
    { vue: "examiner", nb: examiner.length, lib: "À examiner" },
    { vue: "retard", nb: retardataires.length, lib: "En retard" },
    { vue: "client", nb: client.length, lib: "Chez le client" },
    { vue: "preparer", nb: preparer.length, lib: "À préparer" },
    { vue: "validees", nb: validees.length, lib: "Validées" },
  ];
  return (
    <div className="tt ev cv">
      <div className="tt__large">
        <CoinTable />
        {/* Titre, recherche et filtres dans la même carte : le haut de la page va avec la liste. */}
        <div className="cv-entete cv-entete--liste">
        <header className="cv-tete" data-tour="page-identity">
          <h1>Collectes de pièces</h1>
          <label className="cv-recherche" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une collecte</span>
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, une période" />
          </label>
          {isCollaborateur && (
            <button type="button" data-tour="page-nouveau" className="cv-b is-bleu is-grand" onClick={() => setNouvelle({ societe: societeFiltre ?? undefined })}>
              <Plus aria-hidden="true" />
              Nouvelle collecte
            </button>
          )}
        </header>
        {filtreNom && (
          <p className="ev-filtre-client">
            <span>Seulement {filtreNom}</span>
            <button
              type="button"
              className="cv-b"
              onClick={() => {
                setParams({}, { replace: true });
                choisirSociete(null);
              }}
            >
              Voir tous les clients
            </button>
          </p>
        )}
        <div className="cv-filtres">
          <div className="cv-filtres__vues" role="group" aria-label="Les collectes, par état">
            {compteurs.map((k) => (
              <button key={k.vue} type="button" className="cv-filtre" aria-pressed={!tout && vue === k.vue} onClick={() => (setChoix(k.vue), setPage(0))}>
                {k.lib} {chargement && collectes.length === 0 ? "–" : k.nb}
              </button>
            ))}
          </div>
          <button type="button" className="cv-filtre" aria-expanded={voirMois} onClick={() => setVoirMois((v) => !v)}>{libelleMois}<ChevronDown aria-hidden="true" /></button>
          <BoutonFiltres ouvert={voirFiltres} actifs={nbFiltres} onClick={() => setVoirFiltres((v) => !v)} />
        </div>
        {voirMois && (
          <div className="cv-mois">
            <BandeMois collectes={duClient} annee={annee} onAnnee={setAnnee} mois={moisParam} onMois={choisirMois} maintenant={maintenant} />
            <p className="ev-legende" aria-label="Signification des points de la bande des mois">
              <span><i className="is-retard" aria-hidden="true" />en retard</span>
              <span><i className="is-en_cours" aria-hidden="true" />en cours</span>
              <span><i className="is-validees" aria-hidden="true" />tout validé</span>
            </p>
          </div>
        )}
        {voirFiltres && <PanneauFiltres filtres={filtres} onFiltres={changerFiltres} collectes={duClient} resultat={nbAffichees} onEffacer={effacerFiltres} />}
        {nbFiltres > 0 && !voirFiltres && (
          <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres ({nbAffichees} affichée{nbAffichees > 1 ? "s" : ""})</button>
        )}

        </div>

        <section className="cv-liste" data-tour="page-primary-action" aria-label={tout ? "Résultats" : TITRES[vue]}>
          {liste.length > 0 ? (
            <ul>{liste.slice(pageVue * PAR_PAGE, (pageVue + 1) * PAR_PAGE).map(ligne)}</ul>
          ) : vide ? (
            <p className="cv-vide">Aucune collecte pour l'instant. {isCollaborateur ? "La première se crée avec « Nouvelle collecte »." : ""}</p>
          ) : recherche ? (
            <p className="cv-vide">Aucune collecte ne répond à « {recherche} ».</p>
          ) : nbFiltres > 0 ? (
            <p className="cv-vide">Aucune collecte ne répond à ces filtres. <button type="button" className="tt-lien" onClick={effacerFiltres}>Effacer les filtres</button></p>
          ) : (
            <p className="cv-vide">{vue === "examiner" ? "Rien à examiner." : vue === "retard" ? "Aucun client en retard." : vue === "client" ? "Personne ne vous doit de pièces." : vue === "preparer" ? "Aucune collecte à préparer." : "Aucune collecte validée."}</p>
          )}
          <PagesRegistre page={pageVue} total={liste.length} parPage={PAR_PAGE} unite="collectes" onPage={setPage} />
        </section>
      </div>

      <GrandeCarte ouverte={Boolean(nouvelle)} onFermer={() => setNouvelle(null)} titre="Nouvelle collecte" teinte="var(--cs-kraft)" className="ev-grande is-large nv-carte">
        {nouvelle && (
          <NouvelleEnveloppe
            societeInitiale={nouvelle.societe}
            onCree={(id, { envoyee, importer }) => {
              setNouvelle(null);
              // L'éditeur complet s'ouvre : pour suivre la collecte envoyée, ou pour remplir les tableaux avant de les envoyer au client.
              navigate(`/collectes/${id}${importer && !envoyee ? "?import=1" : ""}`);
            }}
          />
        )}
      </GrandeCarte>
    </div>
  );
}
