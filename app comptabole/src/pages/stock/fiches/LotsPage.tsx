import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight, Check, ChevronDown, Plus,
} from "lucide-react";
import { api } from "@/lib/api";
import { classerDansStructuration } from "@/lib/classement";
import { doublonsStock } from "@/lib/facturesDoublons";
import { soldesFactures, type StatutFacture } from "@/lib/fournisseurs";
import { mouvementVide, champsVidesCote, type CoteMouvement } from "@/lib/stockLot";
import { CRITERES_VIDES, filtrerMouvements, valeursTiers, type CriteresStock, type FiltreSituation } from "@/lib/stockFiltres";
import { fmtMontant, trierParNumero } from "@/lib/stockRecap";
import { recapSociete } from "@/lib/stockRecapSociete";
import { appliquerFiltresRecap, FILTRES_RECAP_VIDES, sansFiltresDouane, type FiltresRecap } from "@/lib/filtresRecapSociete";
import { coursCompletes, manquesLot, margeTotale, nomDuLot, piles } from "@/lib/stock/fiches";
import { useCoursChange } from "@/store/coursChange";
import { cn } from "@/lib/utils";
import { useData, useNoeuds, useSocieteById, useSocietes } from "@/store/data";
import { useStock, type StockMouvementInput } from "@/store/stock";
import { usePermissions } from "@/hooks/usePermissions";
import { useIdentiteCabinet } from "@/pages/conversions/useIdentiteCabinet";
import type { EtatFournisseurs, Noeud, StockMouvement } from "@/types";
import { contenuNoeud, noeudADuContenu } from "@/lib/contenus";
import type { DepuisStructuration } from "@/pages/structuration/meuble/TiroirOuvert";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { FicheLot } from "./FicheLot";
import { ImportPieces } from "./ImportPieces";
import { ecartsParLot, grouperLots } from "@/lib/stock/groupes";
import { EditeurLot } from "./saisie";
import { exporterLots, exporterRecap } from "./exports";
import { StockRecapSocieteTable } from "./StockRecapSocieteTable";
import { ChoixColonnesRecap, COLONNES_RECAP_PAR_DEFAUT, colonnesMasquees, ecrireColonnesRecap, lireColonnesRecap, type ColonnesRecap } from "./ChoixColonnesRecap";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/suiviDevise/releve/devise.css";
import "./fiches.css";
import { useEcran } from "@/pages/suiviDevise/releve/ecran";
import { parCodeClient } from "@/lib/societes/ordre";

const SITUATIONS: [FiltreSituation, string][] = [
  ["tous", "Tous"],
  ["ecart", "Avec écart"],
  ["sans-vente", "Pas encore vendus"],
  ["sans-achat", "Vendus sans achat"],
  ["solde", "Soldés"],
];

interface InfoReglements {
  nb: number;
  montant: number;
  devise: string;
}

/**
 * Le stock d'une société, « les fiches de lot » (docs/stock-fiches.md) : un lot = une fiche à trois cases (achat, douane, vente).
 * Les fiches à compléter passent devant ; une fiche s'ouvre sur place.
 */
const CLE_DOUANE = "camconsult:stock:recap-douane";
const CLE_DENSITE = "camconsult:stock:recap-densite";

export function LotsPage() {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { canSeeSociete, lectureSeule, poste } = usePermissions();
  // Société hors du périmètre du compte (adresse tapée à la main) : retour à la liste, sans rien demander au serveur.
  const interdit = !canSeeSociete(societeId);
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);

  const liste = useStock((s) => s.list);
  const lots = useMemo(() => trierParNumero(liste), [liste]);
  const loading = useStock((s) => s.loading);
  const fetchList = useStock((s) => s.fetchList);
  const clear = useStock((s) => s.clear);
  const create = useStock((s) => s.create);
  const update = useStock((s) => s.update);
  const remove = useStock((s) => s.remove);
  const fetchCounts = useStock((s) => s.fetchCounts);
  const synthese = useStock((s) => s.synthese);
  const fetchSynthese = useStock((s) => s.fetchSynthese);
  const noeuds = useNoeuds();
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const { logo, cabinet } = useIdentiteCabinet();

  const [criteres, setCriteres] = useState<CriteresStock>(CRITERES_VIDES);
  const [base, setBase] = useState<"TND" | "USD">("TND");
  // Le lot ouvert est une étape de l'historique : la flèche du haut (et le retour du navigateur) revient à la liste.
  const etatLot = location.state as { lot?: string; empile?: boolean } | null;
  const ouvert = etatLot?.lot ?? null;
  const setOuvert = (id: string | null) => {
    const adresse = location.pathname + location.search;
    if (id === ouvert) return;
    if (id) navigate(adresse, { replace: ouvert !== null, state: { lot: id, empile: ouvert ? etatLot?.empile : true } });
    else if (etatLot?.empile) navigate(-1);
    else navigate(adresse, { replace: true, state: null });
  };
  // Lot ouvert depuis le récapitulatif : en le quittant, on revient au récapitulatif.
  const depuisRecap = useRef(false);
  // « Nouveau lot » et « Depuis des pièces » sont des écrans à part, tenus dans l'adresse : la flèche du haut en revient.
  const { params, aller, fermer } = useEcran();
  const saisie = params.get("saisie");
  const nouveau = saisie === "nouveau";
  const import_ = saisie === "pieces";
  const quitterSaisie = () => fermer({ saisie: null });
  // Sur téléphone, les filtres s'ouvrent à la demande.
  const [plusFiltres, setPlusFiltres] = useState(false);
  // « À compléter » ou « Complets » : un groupe à la fois.
  const [pileChoisie, setPile] = useState<"completer" | "complets" | null>(null);
  // Pièces envoyées par la Structuration : lues d'office, puis retour au dossier d'origine une fois les lots créés.
  const [depuis, setDepuis] = useState<{ fichiers: File[]; retour: string } | null>(null);
  const [recent, setRecent] = useState<string | null>(null);
  const [classing, setClassing] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<StockMouvement | null>(null);
  const [aRetirer, setARetirer] = useState<{ m: StockMouvement; cote: CoteMouvement } | null>(null);
  const [reglements, setReglements] = useState<ReadonlyMap<string, StatutFacture>>(new Map());
  const [reglesInfo, setReglesInfo] = useState<ReadonlyMap<string, InfoReglements>>(new Map());
  const [resteAPayer, setResteAPayer] = useState<{ devise: string; montant: number }[] | null>(null);
  // Vue « Récapitulatif » d'app comptabole : le tableau du cabinet (ventes, écart, achats, douane en option), filtrable colonne par colonne.
  const [vue, setVue] = useState<"fiches" | "recap">("fiches");
  const [filtresRecap, setFiltresRecap] = useState<FiltresRecap>(FILTRES_RECAP_VIDES);
  const [douane, setDouane] = useState(() => {
    try {
      // Masquée tant qu'on ne la demande pas.
      return localStorage.getItem(CLE_DOUANE) === "oui";
    } catch {
      return false;
    }
  });
  // Densité du tableau (app comptabole : « Compact » ou « Aéré »), gardée dans ce navigateur.
  const [densite, setDensite] = useState<"compact" | "aere">(() => {
    try {
      return localStorage.getItem(CLE_DENSITE) === "aere" ? "aere" : "compact";
    } catch {
      return "compact";
    }
  });
  const changerDensite = (d: "compact" | "aere") => {
    setDensite(d);
    try {
      localStorage.setItem(CLE_DENSITE, d);
    } catch {
      // Préférence non gardée : sans effet sur l'affichage.
    }
  };
  // Colonnes masquées du Récapitulatif (menu « Colonnes ») : cours, montants en devise, montants en dinars.
  const [colonnesRecap, setColonnesRecap] = useState<ColonnesRecap>(lireColonnesRecap);
  const changerColonnesRecap = (c: ColonnesRecap) => {
    setColonnesRecap(c);
    ecrireColonnesRecap(c);
  };
  const masquees = useMemo(() => colonnesMasquees(colonnesRecap), [colonnesRecap]);
  const retablirAffichage = () => {
    changerColonnesRecap(COLONNES_RECAP_PAR_DEFAUT);
    if (douane) basculerDouane();
    changerDensite("compact");
  };
  const basculerDouane = () => {
    const v = !douane;
    setDouane(v);
    if (!v) setFiltresRecap(sansFiltresDouane);
    try {
      localStorage.setItem(CLE_DOUANE, v ? "oui" : "non");
    } catch {
      // Préférence non gardée : sans effet sur l'affichage.
    }
  };

  useEffect(() => {
    if (interdit) return;
    void fetchList(societeId).catch(() => undefined);
    setCriteres(CRITERES_VIDES);
    setFiltresRecap(FILTRES_RECAP_VIDES);
    return () => clear();
  }, [societeId, interdit, fetchList, clear]);
  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese, liste]);

  // « Nouveau lot » demandé depuis la liste des sociétés : la fiche vide s'ouvre une fois, puis l'adresse est nettoyée.
  useEffect(() => {
    if ((location.state as { nouveauLot?: boolean } | null)?.nouveauLot) {
      navigate(`${location.pathname}?saisie=nouveau`, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  // « Extraire vers le stock » depuis la Structuration : contenus chargés, lots de la société lus (contrôle des doublons), puis lecture.
  useEffect(() => {
    const envoi = (location.state as { depuisStructuration?: DepuisStructuration } | null)?.depuisStructuration;
    if (!envoi) return;
    navigate(location.pathname, { replace: true, state: null });
    const parId = new Map(useData.getState().noeuds.map((n) => [n.id, n]));
    const noeuds = envoi.fichiers.map((id) => parId.get(id)).filter((n): n is Noeud => Boolean(n));
    const attente = toast.loading(`Ouverture de ${noeuds.length} pièce${noeuds.length > 1 ? "s" : ""} de la Structuration…`);
    void (async () => {
      const fichiers: File[] = [];
      let sansContenu = 0;
      for (const n of noeuds) {
        try {
          const dataUrl = noeudADuContenu(n) ? await contenuNoeud(n) : undefined;
          if (!dataUrl) throw new Error("vide");
          const blob = await (await fetch(dataUrl)).blob();
          fichiers.push(new File([blob], n.libelle, { type: blob.type }));
        } catch {
          sansContenu++;
        }
      }
      if (useStock.getState().loading) {
        await new Promise<void>((fin) => {
          const stop = useStock.subscribe((s) => !s.loading && (stop(), fin()));
        });
      }
      toast.dismiss(attente);
      if (sansContenu) toast.warning(`${sansContenu} pièce${sansContenu > 1 ? "s" : ""} sans contenu lisible, laissée${sansContenu > 1 ? "s" : ""} de côté.`);
      if (fichiers.length === 0) {
        toast.error("Aucune pièce à lire : retour à la Structuration.");
        navigate(envoi.retour);
        return;
      }
      setDepuis({ fichiers, retour: envoi.retour });
      navigate(`${location.pathname}?saisie=pieces`, { replace: true, state: null });
    })();
  }, [location.state, location.pathname, navigate]);

  // « Ouvrir le lot » depuis le suivi client devise (vente sans n° de facture) : la fiche s'ouvre une fois les lots lus, puis l'adresse est nettoyée.
  useEffect(() => {
    const id = (location.state as { ouvrirLot?: string } | null)?.ouvrirLot;
    if (!id || !liste.some((m) => m.id === id)) return;
    setVue("fiches");
    setCriteres(CRITERES_VIDES);
    setRecent(id);
    // Sans étape en plus : la flèche du haut ramène au suivi d'où l'on vient.
    navigate(location.pathname, { replace: true, state: { lot: id } });
  }, [location.state, location.pathname, navigate, liste]);

  // Règlements des factures d'achat (Suivi fournisseur), en une lecture : statut par lot, reste à payer, et avertissement avant suppression.
  useEffect(() => {
    if (interdit) return;
    let actif = true;
    api
      .get<EtatFournisseurs>(`/fournisseurs?societeId=${societeId}`)
      .then((etat) => {
        if (!actif) return;
        const soldes = soldesFactures(etat.factures, etat.reglements);
        setReglements(new Map([...soldes].map(([id, s]) => [id, s.statut])));
        const parDevise = new Map<string, number>();
        for (const f of etat.factures) {
          const s = soldes.get(f.id);
          if (s && s.solde > 0.0005) parDevise.set(f.devise || "TND", (parDevise.get(f.devise || "TND") ?? 0) + s.solde);
        }
        setResteAPayer([...parDevise].map(([devise, montant]) => ({ devise, montant })));
        const info = new Map<string, InfoReglements>();
        for (const r of etat.reglements) {
          for (const a of r.affectations) {
            const f = etat.factures.find((x) => x.id === a.mouvementId);
            const c = info.get(a.mouvementId) ?? { nb: 0, montant: 0, devise: f?.devise ?? r.devise };
            info.set(a.mouvementId, { ...c, nb: c.nb + 1, montant: Math.round((c.montant + a.montant) * 1000) / 1000 });
          }
        }
        setReglesInfo(info);
      })
      .catch(() => actif && setResteAPayer(null)); // sans droit sur le suivi fournisseur : pas de reste à payer
    return () => {
      actif = false;
    };
  }, [societeId, interdit, liste]);

  const doublons = useMemo(() => {
    const d = doublonsStock(lots);
    return { achat: new Set(d.achat.keys()), vente: new Set(d.vente.keys()) };
  }, [lots]);
  // Un lot et ses factures d'achat rattachées n'en font qu'un à l'écran.
  const groupes = useMemo(() => grouperLots(lots), [lots]);
  // Un lot répond à la recherche par lui-même ou par l'une de ses factures d'achat.
  const affiches = useMemo(
    () => groupes.filter((g) => filtrerMouvements([g, ...(g.achats ?? []).map((a) => ({ ...g, fournisseur: a.fournisseur, achatNumFacture: a.achatNumFacture }))], criteres).length > 0),
    [groupes, criteres],
  );
  // Récapitulatif et exports : une ligne par facture, les achats rattachés sous leur lot.
  const lignesRecap = useMemo(() => ecartsParLot(affiches.flatMap((g) => (g.achats ? [g.brut!, ...g.achats.filter((a) => a.id !== g.id)] : [g]))), [affiches]);
  const { aCompleter, complets } = useMemo(() => piles(affiches, doublons, base), [affiches, doublons, base]);
  const recapBase = useMemo(() => recapSociete(lignesRecap, base), [lignesRecap, base]);
  const recapAffiche = useMemo(() => appliquerFiltresRecap(recapBase, filtresRecap), [recapBase, filtresRecap]);
  const marge = useMemo(() => margeTotale(groupes, base), [groupes, base]);
  const clients = useMemo(() => valeursTiers(lots, "client"), [lots]);
  const fournisseurs = useMemo(() => valeursTiers(lots, "fournisseur"), [lots]);
  // En USD, le compte vient des lots eux-mêmes (cours en dollars manquants) ; en TND, de la synthèse du serveur.
  const coursManquants = useMemo(
    () => (base === "USD" ? lots.filter((l) => manquesLot(l, doublons, "USD").some((x) => x.cle.startsWith("cours-"))).length : synthese[societeId]?.coursManquants ?? 0),
    [base, lots, doublons, synthese, societeId],
  );
  // Cours de repli (douane, puis cours moyen du mois) : les lots enregistrés sans cours peuvent les recevoir d'un coup.
  const fetchCours = useCoursChange((s) => s.fetch);
  const tablesCours = useCoursChange((s) => s.cours);
  const devisesCours = useCoursChange((s) => s.devises);
  const coursUsd = useCoursChange((s) => s.coursUsd);
  const coursCharges = useCoursChange((s) => s.charge);
  // Toujours relus à l'ouverture : un cours saisi ailleurs (autre onglet, autre poste) doit être pris tout de suite.
  useEffect(() => {
    void fetchCours(true);
  }, [fetchCours]);
  const completables = useMemo(
    () => lots.flatMap((m) => {
      const saisie = coursCompletes(m, { cours: tablesCours, devises: devisesCours, coursUsd });
      return saisie ? [{ m, saisie }] : [];
    }),
    [lots, tablesCours, devisesCours, coursUsd],
  );
  const [confirmerCours, setACompleterCours] = useState(false);
  // Synchronisation : dès que la page s'ouvre (ou qu'un cours arrive), les lots sans cours reçoivent le cours de repli,
  // sans attendre un clic. Chaque version d'un lot n'est tentée qu'une fois (pas de boucle si le serveur refuse).
  const coursTentes = useRef(new Set<string>());
  useEffect(() => {
    if (lectureSeule || loading || !coursCharges) return;
    const aFaire = completables.filter(({ m }) => !coursTentes.current.has(`${m.id}@${m.majLe}`));
    if (aFaire.length === 0) return;
    for (const { m } of aFaire) coursTentes.current.add(`${m.id}@${m.majLe}`);
    void (async () => {
      let n = 0;
      for (const { m, saisie } of aFaire) {
        try {
          await update(m.id, { ...saisie, apurementRevision: m.apurementRevision });
          n += 1;
        } catch {
          /* le lot garde son cours manquant, signalé sur sa fiche */
        }
      }
      if (n > 0) {
        toast.success(`Cours de change synchronisés sur ${n} lot${n > 1 ? "s" : ""}`);
        void fetchCounts();
      }
    })();
  }, [completables, coursCharges, fetchCounts, lectureSeule, loading, update]);
  const filtre = criteres.situation !== "tous" || criteres.clients.size > 0 || criteres.fournisseurs.size > 0 || criteres.recherche.trim() !== "";

  useEffect(() => {
    if (!recent) return;
    const t = window.setTimeout(() => setRecent(null), 4000);
    return () => window.clearTimeout(t);
  }, [recent]);

  async function enregistrer(m: StockMouvement, saisie: StockMouvementInput) {
    await update(m.id, { ...saisie, apurementRevision: m.apurementRevision });
    toast.success("Lot enregistré");
    void fetchCounts();
  }

  /** Le n° de facture de vente saisi sur la ligne du lot : la vente rejoint seule la fiche du client (suivi devise). */
  async function numeroVente(m: StockMouvement, numero: string) {
    await update(m.id, { venteNumFacture: numero, apurementRevision: m.apurementRevision });
    toast.success(m.client ? `Facture ${numero} enregistrée : la vente rejoint la fiche de ${m.client}` : `Facture ${numero} enregistrée`);
    void fetchCounts();
  }

  async function creer(saisie: StockMouvementInput) {
    const m = await create(saisie);
    toast.success("Lot créé");
    setCriteres(CRITERES_VIDES);
    setVue("fiches");
    // Le lot créé prend la place de l'écran de saisie : la flèche du haut revient à la liste.
    navigate(location.pathname, { replace: true, state: { lot: m.id, empile: true } });
    setRecent(m.id);
    void fetchCounts();
  }

  async function ajouterAchat(saisie: StockMouvementInput) {
    await create(saisie);
    toast.success("Facture d'achat ajoutée au lot");
    void fetchCounts();
  }

  async function classer(m: StockMouvement, cote: CoteMouvement) {
    const dataUrl = cote === "achat" ? m.achatDocDataUrl : cote === "vente" ? m.venteDocDataUrl : m.douaneDocDataUrl;
    if (!dataUrl) return;
    setClassing(`${m.id}-${cote}`);
    try {
      const { dejaClasse } = await classerDansStructuration({
        noeuds,
        addNoeud,
        updateNoeud,
        societeId,
        societeLibelle: societe?.raisonSociale ?? "Société",
        categorie: cote,
        date: (cote === "achat" ? m.achatDate : cote === "vente" ? m.venteDate : m.douaneDate) ?? null,
        nomBase: (cote === "achat" ? m.achatNumFacture : cote === "vente" ? m.venteNumFacture : m.douaneNumDeclaration) || m.natureMarchandise || "Document",
        dataUrl,
      });
      toast.success(dejaClasse ? "Déjà classée dans Structuration" : "Pièce classée dans Structuration");
    } catch {
      // addNoeud affiche déjà son erreur.
    } finally {
      setClassing(null);
    }
  }

  /** Retirer la seule pièce d'un lot revient à supprimer le lot. */
  function demanderRetrait(m: StockMouvement, cote: CoteMouvement) {
    const restantes = (["achat", "vente", "douane"] as const).filter((c) => c !== cote && (c === "douane" ? m.douaneNumDeclaration || m.douaneDocDataUrl : c === "achat" ? m.fournisseur || m.achatLignes.length : m.client || m.venteLignes.length));
    if (restantes.length === 0) setASupprimer(m);
    else setARetirer({ m, cote });
  }

  function apurement(m: StockMouvement) {
    const d = m.achatDate;
    const periode = d ? `&annee=${d.slice(0, 4)}&trimestre=T${Math.ceil(Number(d.slice(5, 7)) / 3)}` : "";
    navigate(`/apurement/${societeId}?stockId=${m.id}${periode}`);
  }

  const exporter = (format: "xlsx" | "recap-xlsx" | "recap-pdf") => {
    const nom = societe?.raisonSociale ?? "Société";
    const code = societe?.code || "societe";
    const tache = format === "xlsx" ? exporterLots(lots, nom) : exporterRecap(lignesRecap, lots.length, { nom, code, logo, cabinet }, format === "recap-xlsx" ? "xlsx" : "pdf", vue === "recap" ? { recap: recapAffiche, douane } : { recap: recapBase, douane: true });
    void tache.catch(() => toast.error("Export impossible"));
  };

  const fiche = (m: StockMouvement) => (
    <FicheLot
      key={m.id}
      m={m}
      societeId={societeId}
      ouverte={ouvert === m.id}
      onOuvrir={(o) => setOuvert(o ? m.id : null)}
      base={base}
      doublons={doublons}
      reglement={reglements.get(m.id)}
      reglements={reglements}
      onAjouterAchat={ajouterAchat}
      nouveau={recent === m.id}
      onNumeroVente={lectureSeule ? undefined : numeroVente}
      classing={classing}
      onEnregistrer={enregistrer}
      onSupprimer={setASupprimer}
      onRetirerCote={demanderRetrait}
      onClasser={(x, c) => void classer(x, c)}
      onApurement={apurement}
    />
  );

  const avertissement = (id: string | undefined) => {
    const info = id ? reglesInfo.get(id) : undefined;
    return info ? (
      <span className="sk-avertissement">
        Cette facture d'achat a {info.nb} règlement{info.nb > 1 ? "s" : ""} dans Suivi fournisseur, pour {fmtMontant(info.montant)} {info.devise}. Sa part est retirée de chaque règlement ; un règlement qui ne couvre plus aucune facture est supprimé. L'action est tracée au journal.
      </span>
    ) : null;
  };

  const seul = vue === "fiches" && ouvert !== null && affiches.some((x) => x.id === ouvert);
  useEffect(() => {
    if (ouvert === null && depuisRecap.current) {
      depuisRecap.current = false;
      setVue("recap");
    }
  }, [ouvert]);
  /** Un filtre nommé : son titre au-dessus, la valeur choisie dans le bouton. */
  const champ = (titre: string, menu: React.ReactNode) => (
    <div className="sk-champ">
      <span aria-hidden="true">{titre}</span>
      {menu}
    </div>
  );
  const entete = (
    <header className="sd-haut" data-tour="page-identity">
      <div className="sd-haut__titre">
        <h1>{societe?.raisonSociale ?? "Stock"}</h1>
        <p>{societe?.code ? `${societe.code} · ` : ""}stock</p>
      </div>
      <div className="sd-haut__gestes" data-tour="stock-actions">
        {autres.length > 1 && (
          <MenuEtats
            classe="efq-b"
            libelle="Changer de société"
            texte="Changer de société"
            icone={ChevronDown}
            inverse
            choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/stock/${s.id}`) }))}
          />
        )}
        <button type="button" className="efq-b sk-depuis" onClick={() => aller({ saisie: "pieces" })}>
          Depuis des pièces
        </button>
        <button type="button" data-tour="page-primary-action" className="efq-b is-plein" onClick={() => aller({ saisie: "nouveau" })}>
          <Plus aria-hidden="true" />
          Nouveau lot
        </button>
      </div>
    </header>
  );
  const pile = pileChoisie ?? (aCompleter.length === 0 && complets.length > 0 ? "complets" : "completer");
  /* Une seule barre : à gauche la vue affichée, à droite le groupe de lots ou ce qu'on peut sortir du récapitulatif. */
  const vues = (
    <div className="sk-barre">
      <div className="sk-seg" role="group" aria-label="Présentation des lots">
        <button type="button" aria-pressed={vue === "fiches"} onClick={() => setVue("fiches")}>Liste des lots</button>
        <button type="button" aria-pressed={vue === "recap"} onClick={() => setVue("recap")}>Tableau récapitulatif</button>
      </div>
      <div className="sk-barre__sorties">
        {vue === "fiches" && lots.length > 0 && (
          <div className="sk-seg" role="group" aria-label="Lots à compléter ou complets">
            <button type="button" aria-pressed={pile === "completer"} onClick={() => setPile("completer")}>À compléter <b>{aCompleter.length}</b></button>
            <button type="button" aria-pressed={pile === "complets"} onClick={() => setPile("complets")}>Complets <b>{complets.length}</b></button>
          </div>
        )}
        {vue === "recap" && (
          <>
            <ChoixColonnesRecap
              colonnes={colonnesRecap}
              onColonnes={changerColonnesRecap}
              douane={douane}
              onDouane={(v) => v !== douane && basculerDouane()}
              densite={densite}
              onDensite={changerDensite}
              onRetablir={retablirAffichage}
            />
            <button type="button" className="efq-b" aria-pressed={douane} onClick={basculerDouane}>
              {douane ? "Masquer la douane" : "Afficher la douane"}
            </button>
            <button type="button" className="efq-b" onClick={() => exporter("recap-xlsx")}>Récapitulatif en Excel</button>
            <button type="button" className="efq-b" onClick={() => exporter("recap-pdf")}>Récapitulatif en PDF</button>
          </>
        )}
      </div>
    </div>
  );
  const filtres = (
    <div className={cn("sk-filtres", plusFiltres && "is-ouvert")} role="search" data-tour="page-recherche">
      <label className="sk-champ sk-champ--cherche">
        <span>Chercher un lot</span>
        <input type="search" value={criteres.recherche} onChange={(e) => setCriteres((c) => ({ ...c, recherche: e.target.value }))} placeholder="Facture, tiers, marchandise" />
      </label>
      <button type="button" className="efq-b sk-plus" aria-expanded={plusFiltres} onClick={() => setPlusFiltres((x) => !x)}>
        Filtrer
      </button>
      {champ("Lots affichés", <MenuEtats
        classe="efq-b"
        inverse
        libelle="Situation des lots"
        texte={SITUATIONS.find(([k]) => k === criteres.situation)?.[1] ?? "Tous"}
        icone={ChevronDown}
        choix={SITUATIONS.map(([k, t]) => ({ libelle: t, icone: criteres.situation === k ? Check : ArrowRight, onChoisir: () => setCriteres((c) => ({ ...c, situation: k })) }))}
      />)}
      {clients.length > 1 && champ("Client", <MenuEtats
        classe="efq-b"
        inverse
        libelle="Client"
        texte={criteres.clients.size ? clients.find((x) => criteres.clients.has(x.cle))?.nom ?? "Client" : "Tous"}
        icone={ChevronDown}
        choix={[
          { libelle: "Tous les clients", icone: criteres.clients.size ? ArrowRight : Check, onChoisir: () => setCriteres((c) => ({ ...c, clients: new Set() })) },
          ...clients.map((x) => ({ libelle: x.nom, icone: criteres.clients.has(x.cle) ? Check : ArrowRight, onChoisir: () => setCriteres((c) => ({ ...c, clients: new Set([x.cle]) })) })),
        ]}
      />)}
      {fournisseurs.length > 1 && champ("Fournisseur", <MenuEtats
        classe="efq-b"
        inverse
        libelle="Fournisseur"
        texte={criteres.fournisseurs.size ? fournisseurs.find((x) => criteres.fournisseurs.has(x.cle))?.nom ?? "Fournisseur" : "Tous"}
        icone={ChevronDown}
        choix={[
          { libelle: "Tous les fournisseurs", icone: criteres.fournisseurs.size ? ArrowRight : Check, onChoisir: () => setCriteres((c) => ({ ...c, fournisseurs: new Set() })) },
          ...fournisseurs.map((x) => ({ libelle: x.nom, icone: criteres.fournisseurs.has(x.cle) ? Check : ArrowRight, onChoisir: () => setCriteres((c) => ({ ...c, fournisseurs: new Set([x.cle]) })) })),
        ]}
      />)}
      {champ("Montants en", <MenuEtats
        classe="efq-b"
        inverse
        libelle="Monnaie des montants"
        texte={base}
        icone={ChevronDown}
        choix={(["TND", "USD"] as const).map((m) => ({ libelle: `En ${m}`, icone: base === m ? Check : ArrowRight, onChoisir: () => setBase(m) }))}
      />)}
      {filtre && (
        <button type="button" className="efq-lien" onClick={() => setCriteres(CRITERES_VIDES)}>
          Tout afficher
        </button>
      )}
    </div>
  );
  /** Les titres des colonnes, au-dessus de chaque pile (les cellules portent aussi leur libellé pour les lecteurs d'écran et le téléphone). */
  const colonnesListe = (
    <div className="sk-colonnes-titres" aria-hidden="true">
      {["Facture", "Marchandise", "Achetée", "Vendue", "Reste", "À faire", ""].map((t) => <span key={t}>{t}</span>)}
    </div>
  );

  if (interdit) return <Navigate to="/stock" replace />;

  // L'écran affiché : la liste, un lot seul, ou l'une des deux saisies.
  const enListe = !seul && !nouveau && !import_;
  const pileDe = (id: string, cle: "completer" | "complets", titre: string, g: typeof aCompleter) =>
    (!seul || g.some((x) => x.id === ouvert)) && (
      <section className={cn("sk-pile", `is-${cle}`)} aria-labelledby={id}>
        <h2 id={id}>{titre} <small>{g.length}</small></h2>
        {!seul && g.length > 0 && colonnesListe}
        {!seul && g.length === 0 && <p className="sk-pile__vide">{cle === "completer" ? "Aucun lot à compléter." : "Aucun lot complet."}</p>}
        <ul className="sk-fiches">{g.filter((x) => !seul || x.id === ouvert).map(fiche)}</ul>
      </section>
    );

  return (
    <div className={cn("tt ef sk sd sd-sombre", seul && "is-seul")}>
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Stock", to: "/stock" }} precedent={(seul && etatLot?.empile) || nouveau || import_ ? "la liste des lots" : undefined} />
        {/* Un lot ouvert occupe seul l'écran : la flèche du haut ramène à la liste. */}
        {enListe && entete}
        {enListe && (
          <dl className="sk-dus" data-tour="stock-summary">
            <Du libelle="Reste à payer aux fournisseurs">
              {resteAPayer === null ? <span className="sk-doux">Suivi fournisseur indisponible</span> : resteAPayer.length === 0 ? "Rien" : resteAPayer.map((r) => <span key={r.devise}>{fmtMontant(r.montant)} <small>{r.devise}</small></span>)}
            </Du>
            <Du libelle="Marge des lots vendus">
              <span>{marge.marge > 0 ? "+" : ""}{fmtMontant(marge.marge)} <small>{base}</small></span>
              {marge.inconnus > 0 && <small className="sk-dus__note">{marge.inconnus} lot{marge.inconnus > 1 ? "s" : ""} sans cours, non compté{marge.inconnus > 1 ? "s" : ""}</small>}
            </Du>
            <Du libelle="Cours de change" alerte={coursManquants > 0}>
              {coursManquants > 0 ? <span>{coursManquants} <small>à saisir</small></span> : <span>À jour</span>}
              <span className="sk-du__gestes">
                {completables.length > 0 && (
                  <button type="button" className="efq-b is-petit" onClick={() => setACompleterCours(true)}>
                    Appliquer à {completables.length} lot{completables.length > 1 ? "s" : ""}
                  </button>
                )}
                {/* La page des cours est réservée à l'équipe du cabinet. */}
                {poste !== "societe_employe" && <Link className="efq-lien" to="/cours-change">Ouvrir les cours</Link>}
              </span>
            </Du>
          </dl>
        )}

        {nouveau && (
          <div className="sk-nouveau">
            <EditeurLot
              depart={mouvementVide(societeId)}
              portee="tout"
              societeId={societeId}
              titre="Nouveau lot"
              onAnnuler={quitterSaisie}
              onEnregistrer={creer}
            />
          </div>
        )}

        {import_ && (
          <ImportPieces
            societeId={societeId}
            initiaux={depuis?.fichiers}
            onFermer={() => {
              setDepuis(null);
              // Venu de la Structuration : fermer y ramène aussi.
              if (depuis) navigate(depuis.retour);
              else quitterSaisie();
            }}
            onCrees={(faits) => {
              const dernier = faits[faits.length - 1];
              if (dernier) setRecent(dernier.id);
              void fetchCounts();
              // Venu de la Structuration : retour direct au dossier des pièces.
              if (depuis) {
                setDepuis(null);
                navigate(depuis.retour);
              }
            }}
          />
        )}

        {!nouveau && !import_ && (
          <div className={seul ? undefined : "sd-carte"} data-tour="stock-register">
            {!seul && vues}
            {!seul && filtres}
            {loading && lots.length === 0 ? (
              <p className="sk-vide-filtre">Les lots arrivent…</p>
            ) : lots.length === 0 ? (
              <div className="sk-vide">
                <h2>Aucun lot pour cette société</h2>
                <p>Un lot réunit les pièces d'une même marchandise : la facture d'achat, la déclaration douanière et la facture de vente.</p>
              </div>
            ) : affiches.length === 0 ? (
              <p className="sk-vide-filtre">Aucun lot ne répond à ces critères.</p>
            ) : vue === "recap" ? (
              <section className={cn("sk-recap", plusFiltres && "is-filtres")} data-densite={densite} aria-label="Récapitulatif des lots">
                <StockRecapSocieteTable
                  douane={douane}
                  masquees={masquees}
                  base={recapBase}
                  recap={recapAffiche}
                  filtres={filtresRecap}
                  onFiltres={setFiltresRecap}
                  onOuvrir={(id) => {
                    const lot = lots.find((x) => x.id === id)?.lotId || id;
                    depuisRecap.current = true;
                    setVue("fiches");
                    setOuvert(lot);
                    setRecent(lot);
                  }}
                />
              </section>
            ) : (
              <div className={cn("sk-vues-lots", seul && "is-seul")} data-vue={pile}>
                {pileDe("sk-a-completer", "completer", "À compléter", aCompleter)}
                {pileDe("sk-complets", "complets", "Complets", complets)}
              </div>
            )}
          </div>
        )}
      </div>

      {confirmerCours && (
        <Confirmer
          className="sd-sombre sd-fen"
          titre={`Appliquer les cours de change à ${completables.length} lot${completables.length > 1 ? "s" : ""} ?`}
          texte="Dans l'ordre : le cours de la facture, sinon le taux de la douane, sinon le cours moyen du mois (page Cours de change). Un cours saisi à la main n'est jamais remplacé."
          action="Appliquer les cours"
          onFermer={() => setACompleterCours(false)}
          onOui={async () => {
            let n = 0;
            for (const { m, saisie } of completables) {
              await update(m.id, { ...saisie, apurementRevision: m.apurementRevision });
              n += 1;
            }
            toast.success(`Cours appliqués à ${n} lot${n > 1 ? "s" : ""}`);
            void fetchCounts();
          }}
        />
      )}
      {aSupprimer && (
        <Confirmer
          className="sd-sombre sd-fen"
          titre={aSupprimer.lotId ? `Retirer la facture d'achat ${aSupprimer.achatNumFacture || aSupprimer.fournisseur || "sans numéro"} du lot ?` : `Supprimer le lot « ${nomDuLot(aSupprimer) || "sans marchandise"} » ?`}
          action={reglesInfo.has(aSupprimer.id) ? "Supprimer avec les règlements" : aSupprimer.lotId ? "Supprimer la facture" : "Supprimer le lot"}
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id, { supprimerReglements: reglesInfo.has(aSupprimer.id) });
            if (ouvert === aSupprimer.id) setOuvert(null);
            toast.success(aSupprimer.lotId ? "Facture d'achat retirée" : "Lot supprimé");
            // Ses factures d'achat rattachées redeviennent des lots à part : la liste est relue.
            if (lots.some((x) => x.lotId === aSupprimer.id)) await fetchList(societeId);
            void fetchCounts();
          }}
          texte={
            <>
              {lots.some((x) => x.lotId === aSupprimer.id) && <span className="sk-avertissement">Ses autres factures d'achat restent dans le stock, chacune sur son propre lot. </span>}
              {aSupprimer.lotId ? "Cette facture d'achat et sa pièce jointe sont supprimées définitivement." : "L'achat, la vente, la déclaration et leurs pièces jointes sont supprimés définitivement."}
              {avertissement(aSupprimer.id)}
            </>
          }
        />
      )}
      {aRetirer && (
        <Confirmer
          className="sd-sombre sd-fen"
          titre={`Supprimer ${aRetirer.cote === "douane" ? "la déclaration" : aRetirer.cote === "achat" ? "l'achat" : "la vente"} du lot ?`}
          action={aRetirer.cote === "achat" && reglesInfo.has(aRetirer.m.id) ? "Supprimer avec les règlements" : "Supprimer"}
          onFermer={() => setARetirer(null)}
          onOui={async () => {
            const avec = aRetirer.cote === "achat" && reglesInfo.has(aRetirer.m.id);
            await update(aRetirer.m.id, { ...champsVidesCote(aRetirer.cote), apurementRevision: aRetirer.m.apurementRevision, ...(avec ? { supprimerReglements: true } : {}) });
            toast.success("Pièce retirée du lot");
          }}
          texte={
            <>
              Le lot garde ses autres pièces. Les informations de celle-ci, ses produits et son document joint sont effacés.
              {aRetirer.cote === "achat" && avertissement(aRetirer.m.id)}
            </>
          }
        />
      )}
    </div>
  );
}

function Du({ libelle, alerte, children }: { libelle: string; alerte?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("sk-du", alerte && "is-alerte")}>
      <dt>{libelle}</dt>
      <dd>{children}</dd>
    </div>
  );
}
