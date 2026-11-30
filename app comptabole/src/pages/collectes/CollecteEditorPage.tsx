import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BellRing,
  Building2,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Send,
  CornerUpLeft,
  Download,
  Eye,
  FileText,
  FileUp,
  History,
  Layers,
  Lock,
  MoreHorizontal,
  Paperclip,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { EmptyState } from "@/components/common/EmptyState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocietes } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { useUi } from "@/store/ui";
import { isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { COLLECTE_STATUT_LABELS, TAB_BY_KEY, cellNumber, familleTableau, ordonnerTableaux, sigleTableau, type TabDef } from "@/lib/collecte/tabs";
import { checklistRows } from "@/lib/collecte/checklist";
import { computeManques } from "@/lib/collecte/manques";
import { sectionRecapStatut } from "@/lib/collecte/recap";
import { SECTION_STATUT_LABELS, sectionOuverte, sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import {
  exportCollecteXlsx,
  printCollecteSection,
} from "@/lib/collecte/exportXlsx";
import { ApercuExportDialog, useApercuExport } from "./ApercuExportDialog";
import { downloadDataUrl } from "@/lib/file";
import { PiecesDemandees } from "./PiecesDemandees";
import { cn, formatDate, formatRelative, initials } from "@/lib/utils";
import { SocieteViewSheet } from "@/pages/societes/SocieteViewSheet";
import type { CollecteFull, CollecteJournalEntry, CollecteStatut, SectionStatut } from "@/types";
import { CollecteGrid, type CollecteGridHandle } from "./CollecteGrid";
import { EtatSwiftSociete } from "@/pages/etatSwift/EtatSwiftSocietePage";
import { useEtatSwift } from "@/store/etatSwift";
import { ImportGrandLivreDialog } from "./ImportGrandLivreDialog";
import { CollecteChecklist } from "./CollecteChecklist";
import { CollecteFormDrawer } from "./CollecteFormDrawer";
import { RecapTab } from "./RecapTab";
import { OngletNotes } from "./OngletNotes";
import { SectionCircuit } from "./SectionCircuit";
import { lignesSouchePourEtat } from "@/lib/collecte/souche";
import { AjoutTableauRapide } from "./TableauxNonDemandes";
import { CollecteWorkNavigation } from "./CollecteWorkNavigation";
import {
  FileUploadDialog,
  type NewFichier,
} from "../structuration/FileUploadDialog";
import { DocPreviewDialog } from "../stock/DocPreviewDialog";
import { fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { alleger, estImageDataUrl } from "@/lib/image";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";

/** Libellés des pages d'où l'on peut ouvrir une collecte, pour le bouton « Retour à … ». */
const PAGES_RETOUR: Record<string, string> = {
  "/": "Retour au tableau de bord",
  "/taches": "Retour aux tâches",
  "/societes": "Retour aux sociétés",
  "/messagerie": "Retour à la messagerie",
  "/structuration": "Retour à la structuration",
  "/stock": "Retour au stock",
  "/journal": "Retour au journal",
  "/honoraires": "Retour aux honoraires",
};

/** Page précédente et libellé du bouton retour ; sans page connue, la liste des collectes. */
function pageDeRetour(precedente: string | null, nomSociete: (id: string) => string | undefined): { chemin: string; libelle: string } {
  if (!precedente) return { chemin: "/collectes", libelle: "Retour aux collectes" };
  const [pathname, recherche = ""] = precedente.split("?");
  if (pathname === "/collectes") {
    const societeId = new URLSearchParams(recherche).get("societe");
    const nom = societeId ? nomSociete(societeId) : undefined;
    return { chemin: precedente, libelle: nom ? `Retour à ${nom}` : "Retour aux collectes" };
  }
  if (pathname.startsWith("/collectes/")) return { chemin: precedente, libelle: "Retour à la collecte précédente" };
  return { chemin: precedente, libelle: PAGES_RETOUR[pathname] ?? "Retour à la page précédente" };
}

/** Taille maximale d'un fichier joint à une ligne de tableau (hors images, qui sont allégées). */
const MAX_PIECE_LIGNE = 8 * 1024 * 1024;

export function CollecteEditorPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    isAdmin,
    poste,
    isCollaborateur: isStaff,
    canManageCollaborateurs,
  } = usePermissions();
  // Le Récap (demandes au client) est tenu par l'administrateur et par le responsable des collaborateurs.
  const canRecap = isAdmin || canManageCollaborateurs;
  const societes = useSocietes();

  const collecte = useCollectes((s) => s.current);
  const loading = useCollectes((s) => s.loadingOne);
  const fetchOne = useCollectes((s) => s.fetchOne);
  const clearCurrent = useCollectes((s) => s.clearCurrent);
  const update = useCollectes((s) => s.update);
  const setStatut = useCollectes((s) => s.setStatut);
  const saveLignes = useCollectes((s) => s.saveLignes);
  const reprendreLigne = useCollectes((s) => s.reprendreLigne);
  const demanderPieceLigne = useCollectes((s) => s.demanderPieceLigne);
  const saveComment = useCollectes((s) => s.saveComment);
  const saveSuivi = useCollectes((s) => s.saveSuivi);
  const transmettreSection = useCollectes((s) => s.transmettreSection);
  const validerSection = useCollectes((s) => s.validerSection);
  const renvoyerSection = useCollectes((s) => s.renvoyerSection);
  const archiverSection = useCollectes((s) => s.archiverSection);
  const desarchiverSection = useCollectes((s) => s.desarchiverSection);
  const relanceNow = useCollectes((s) => s.relanceNow);
  const uploadFichier = useCollectes((s) => s.uploadFichier);
  const demanderPiece = useCollectes((s) => s.demanderPiece);
  const supprimerDemandePiece = useCollectes((s) => s.supprimerDemandePiece);
  const fournirPiece = useCollectes((s) => s.fournirPiece);
  const joindreFichier = useCollectes((s) => s.joindreFichier);
  const deleteFichier = useCollectes((s) => s.deleteFichier);
  const fetchJournal = useCollectes((s) => s.fetchJournal);

  const [confirm, setConfirm] = useState<
    null | "valide" | "a_corriger" | "archive" | "reopen"
  >(null);
  const [editOpen, setEditOpen] = useState(false);
  const [livreOpen, setLivreOpen] = useState(false);
  const [tab, setTab] = useState("checklist");
  const [focusTarget, setFocusTarget] = useState<{ table: string; ordre: number | null; col: string | null; revision: number } | undefined>();
  const focusRevision = useRef(0);
  const gridRef = useRef<CollecteGridHandle>(null);
  const [dirtyTableau, setDirtyTableau] = useState(false);
  const [incomplet, setIncomplet] = useState<{ next: string; message: string; manque: boolean; target?: { ordre: number | null; col: string | null } } | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftError, setDraftError] = useState(false);
  const [preview, setPreview] = useState(false); // admin : aperçu de la vue client
  const [fichiersOpen, setFichiersOpen] = useState(false);
  const [fichierToDelete, setFichierToDelete] = useState<string | null>(null);
  const [previewFichier, setPreviewFichier] = useState<{
    title: string;
    dataUrl: string | null;
  } | null>(null);
  const [relancing, setRelancing] = useState(false);
  const [ficheOuverte, setFicheOuverte] = useState(false);
  const [renvoiCollecte, setRenvoiCollecte] = useState(false);
  const pagePrecedente = useUi((s) => s.pagePrecedente);
  const [journal, setJournal] = useState<CollecteJournalEntry[] | null>(null);
  const [journalLoading, setJournalLoading] = useState(false);
  const [journalError, setJournalError] = useState(false);
  const [filtreJournal, setFiltreJournal] = useState<(typeof FILTRES_JOURNAL)[number]["cle"]>("tout");
  const [detailError, setDetailError] = useState(false);

  useEffect(() => {
    // fetchOne() re-lève l'erreur après le toast (voir fail() dans le
    // store) — utile quand l'appelant attend la promesse, mais ici l'échec
    // est déjà géré par l'état "Collecte introuvable" ci-dessous ; sans ce
    // .catch, une collecte manquante remonte comme rejet de promesse non
    // intercepté dans la console.
    setDetailError(false);
    fetchOne(id).catch(() => setDetailError(true));
    return () => clearCurrent();
  }, [id, fetchOne, clearCurrent]);

  useEffect(() => {
    if (tab !== "historique" || !id) return;
    setJournalLoading(true);
    setJournalError(false);
    fetchJournal(id)
      .then(setJournal)
      .catch(() => setJournalError(true))
      .finally(() => setJournalLoading(false));
  }, [tab, id, fetchJournal]);

  const initializedFor = useRef("");
  function focusTableCell(table: string, target: { ordre: number | null; col: string | null }) {
    focusRevision.current += 1;
    setFocusTarget({ table, ...target, revision: focusRevision.current });
  }
  useEffect(() => {
    if (!collecte) return;
    const requested = searchParams.get("tab");
    const client = poste === "societe_employe";
    const ordered = ordonnerTableaux(client ? tableauxVisiblesClient(collecte) : collecte.onglets);
    const context = `${collecte.id}:${canRecap}:${poste}`;
    const retainedDraft = client && dirtyTableau && collecte.onglets.includes(tab) && !TAB_BY_KEY[tab]?.cabinetSeul;
    const accessible = retainedDraft || ordered.includes(tab) || (client
      ? (tab === "documents" && (collecte.demandesPieces ?? []).length > 0) || (tab === "attente" && ordered.length === 0)
      : tab === "recap" ? canRecap : ["checklist", "documents"].includes(tab) || (tab === "historique" && isStaff));
    // Une demande reçue en direct doit ouvrir un tableau même si le client attendait sans tableau.
    if (initializedFor.current === context && accessible) return;
    initializedFor.current = context;
    const validRequested = (requested === "recap" && canRecap) ||
      (!client && ["checklist", "documents"].includes(requested ?? "")) ||
      (client && requested === "documents" && (collecte.demandesPieces ?? []).length > 0) ||
      (requested === "historique" && (isAdmin || isStaff)) ||
      (requested ? ordered.includes(requested) : false);
    const recapTarget = ordered.find((key) => sectionRecapStatut(collecte, key) === "envoye");
    const nextTarget = client
      ? recapTarget ?? ordered.find((key) => sectionOuverte(sectionStatut(collecte, key))) ?? ordered[0]
      : undefined;
    const next = validRequested
      ? requested!
      : client ? nextTarget ?? ((collecte.demandesPieces ?? []).length > 0 ? "documents" : "attente") : "checklist";
    setTab(next);
    if (!validRequested && client && ordered.includes(next)) {
      const manque = computeManques(collecte).find((item) => item.onglet === next);
      if (manque) focusTableCell(next, { ordre: manque.ordre, col: manque.col });
    }
    setSearchParams((params) => {
      const updated = new URLSearchParams(params);
      updated.set("tab", next);
      return updated;
    }, { replace: true });
  }, [collecte, searchParams, setSearchParams, isAdmin, canRecap, isStaff, poste, tab, dirtyTableau]);

  if (!collecte) {
    return (
      <EmptyState
        title={
          loading
            ? "Chargement…"
            : detailError
              ? "Chargement impossible"
              : "Collecte introuvable"
        }
        description={
          loading
            ? ""
            : detailError
              ? "Vérifiez votre connexion ou réessayez."
              : "Cette collecte n'existe pas ou a été supprimée."
        }
        action={
          !loading && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setDetailError(false);
                void fetchOne(id).catch(() => setDetailError(true));
              }}
            >
              Réessayer
            </Button>
          )
        }
      />
    );
  }

  const socNom =
    societes.find((s) => s.id === collecte.societeId)?.raisonSociale ??
    "Société";
  const archivee = collecte.statut === "archive";
  const validee = collecte.statut === "valide";
  const enAttente =
    collecte.statut === "brouillon" || collecte.statut === "a_corriger";
  // Validée : le client de société passe en lecture seule (cabinet toujours modifiable).
  // Archivée : lecture seule pour TOUT LE MONDE, admin compris.
  const isClient = poste === "societe_employe";
  // Chaque tableau a son circuit (à remplir -> transmis -> validé ou renvoyé) : le client modifie ceux qui sont encore ouverts.
  const sectionsOuvertes = collecte.onglets.some((k) => sectionOuverte(sectionStatut(collecte, k)));
  const editable = !archivee && (isAdmin || isStaff || (isClient && sectionsOuvertes));
  /** Tableau modifiable par cette session : jamais un tableau archivé ; le client seulement tant qu'il est ouvert. */
  const editableTab = (key: string) => {
    const st = sectionStatut(collecte, key);
    // La souche est remplie par la société (module « Souche de chèques ») : le cabinet la consulte, il complète « État des chèques émis ».
    if (key === "souche_cheques") return false;
    return !archivee && st !== "archive" && (isAdmin || isStaff || (isClient && sectionOuverte(st) && !TAB_BY_KEY[key]?.cabinetSeul));
  };
  const canManageRecap = canRecap;
  const requestedTables = isClient ? tableauxVisiblesClient(collecte) : collecte.onglets;
  const retainedDraft = isClient && dirtyTableau && collecte.onglets.includes(tab) && !TAB_BY_KEY[tab]?.cabinetSeul && !requestedTables.includes(tab);
  const visibleTables = retainedDraft ? [...requestedTables, tab] : requestedTables;

  // Cases importantes vides détectées EN DIRECT, par onglet.
  const liveManques = computeManques(collecte);
  const flaggedByTab = new Map<string, Set<string>>();
  const wholeTab = new Set<string>();
  const manqueCount = new Map<string, number>();
  for (const m of liveManques) {
    manqueCount.set(m.onglet, (manqueCount.get(m.onglet) ?? 0) + 1);
    if (m.ordre == null || m.col == null) {
      wholeTab.add(m.onglet);
    } else {
      const s = flaggedByTab.get(m.onglet) ?? new Set<string>();
      s.add(`${m.ordre}:${m.col}`);
      flaggedByTab.set(m.onglet, s);
    }
  }
  // Par tableau, pas globalement : sinon dès qu'UN tableau est envoyé, les
  // badges "cases manquantes" s'allument pour TOUS les tableaux côté
  // client, y compris ceux jamais demandés — même bug que celui corrigé
  // dans RecapTab (visibleRows), ici pour le sidenav et le surlignage en
  // lecture seule dans chaque onglet.
  const showFlagsFor = (key: string) =>
    !archivee &&
    (canManageCollaborateurs || sectionRecapStatut(collecte, key) !== "none");
  const rows = checklistRows(collecte);
  const societeCollecte = societes.find((so) => so.id === collecte.societeId);
  const codeSociete = societeCollecte?.code ?? "";
  const retour = pageDeRetour(pagePrecedente, (sid) => societes.find((so) => so.id === sid)?.raisonSociale);

  function requestTab(next: string, forcer = false, target?: { ordre: number | null; col: string | null }) {
    if (next === "recap" && !canRecap) return;
    if (next === tab) return;
    if (savingDraft) return;
    // Un bordereau dont les chèques n'atteignent pas le montant annoncé : on prévient avant de passer à autre chose.
    const grille = gridRef.current;
    // Seul le client est interrompu : le cabinet quitte et enregistre librement, et signale ce qui reste à compléter par le Récap.
    if (!forcer && isClient && grille && !grille.isComplete()) {
      setIncomplet({ next, message: grille.incompleteMessage(), manque: grille.ecart().manque, target });
      return;
    }
    if (gridRef.current?.isDirty()) {
      setDraftError(false);
      void saveDraftAndLeave(next, target);
      return;
    }
    setDirtyTableau(false);
    completeNavigation(next, target);
  }

  function completeNavigation(next: string, target?: { ordre: number | null; col: string | null }) {
    if (next === "__back__") navigate(retour.chemin);
    else if (next === "__liste__") navigate("/collectes");
    else if (next.startsWith("__societe__:")) navigate(`/collectes?societe=${next.slice("__societe__:".length)}`);
    else if (next.startsWith("__dossiers__:")) navigate(`/structuration?societe=${next.slice("__dossiers__:".length)}`);
    else if (next === "__preview__") setPreview((value) => !value);
    else if (next === "__confirm_valide__") setConfirm("valide");
    else if (next === "__confirm_archive__") setConfirm("archive");
    else if (next === "__confirm_a_corriger__") setConfirm("a_corriger");
    else if (next === "__renvoi_collecte__") setRenvoiCollecte(true);
    else if (next === "__confirm_reopen__") setConfirm("reopen");
    else {
      if (target) focusTableCell(next, target);
      setTab(next);
      setSearchParams((params) => {
        const updated = new URLSearchParams(params);
        updated.set("tab", next);
        return updated;
      }, { replace: true });
    }
  }

  /** Avant de transférer un tableau : enregistre ce qui est en cours, puis dit ce qui manque encore (chaîne vide si complet). */
  async function saveActiveTable(key: string) {
    const grille = tab === key ? gridRef.current : null;
    if (grille?.isDirty()) await grille.save();
  }

  async function preparerTransfert(key: string): Promise<string> {
    const grille = tab === key ? gridRef.current : null;
    await saveActiveTable(key);
    const courant = useCollectes.getState().current;
    if (!courant) return "";
    if (TAB_BY_KEY[key]?.module) {
      // État SWIFT : les virements sont ceux du module ; on dit combien restent à justifier.
      const restants = useEtatSwift.getState().virements.filter((v) => v.envoye !== false && v.statut !== "justifie").length;
      return restants > 0 ? `${restants} virement${restants > 1 ? "s" : ""} SWIFT pas encore justifié${restants > 1 ? "s" : ""}` : "";
    }
    const morceaux: string[] = [];
    const manques = computeManques(courant).filter((m) => m.onglet === key);
    if (!courant.lignes.some((l) => l.onglet === key)) morceaux.push("aucune ligne saisie");
    else if (manques.length > 0) morceaux.push(`${manques.length} case${manques.length > 1 ? "s" : ""} importante${manques.length > 1 ? "s" : ""} vide${manques.length > 1 ? "s" : ""}`);
    if (grille && !grille.isComplete()) morceaux.push(grille.incompleteMessage());
    return morceaux.join(" · ");
  }

  async function saveDraftAndLeave(next: string, target?: { ordre: number | null; col: string | null }) {
    setSavingDraft(true);
    setDraftError(false);
    try {
      const grid = gridRef.current;
      if (!grid) throw new Error("Tableau indisponible");
      await grid.save();
      setDirtyTableau(false);
      completeNavigation(next, target);
    } catch {
      setDraftError(true);
      toast.error("Brouillon non enregistré. Restez sur ce tableau et réessayez.");
    } finally {
      setSavingDraft(false);
    }
  }

  async function saveAndOpenRecap() {
    const grille = gridRef.current;
    if (!grille || savingDraft) return;
    setSavingDraft(true);
    setDraftError(false);
    try {
      await grille.save();
      setDirtyTableau(false);
      completeNavigation("recap");
    } catch {
      setDraftError(true);
      toast.error("Enregistrement impossible. Corrigez le problème puis réessayez.");
    } finally {
      setSavingDraft(false);
    }
  }

  async function applyStatut(s: CollecteStatut) {
    await setStatut(id, s);
    setConfirm(null);
    toast.success(
      s === "valide"
        ? confirm === "reopen" ? "Collecte désarchivée" : "Collecte validée"
        : s === "archive" ? "Collecte archivée" : "Collecte rouverte (à corriger)",
    );
  }

  /** Joint un fichier à un tableau (scan, PDF) ; les images sont allégées. */
  async function joindreAuTableau(key: string, file: File) {
    const image = file.type.startsWith("image/");
    if (!image && file.size > MAX_PIECE_LIGNE) {
      toast.error("Fichier trop volumineux (8 Mo maximum).");
      throw new Error("trop volumineux");
    }
    let dataUrl = await readFileAsDataUrl(file);
    if (estImageDataUrl(dataUrl)) dataUrl = await alleger(dataUrl);
    const cree = await joindreFichier(id, {
      onglet: key,
      nom: file.name,
      format: fileExtension(file.name),
      taille: formatFileSize(file.size),
      dataUrl,
    });
    toast.success("Pièce jointe ajoutée");
    return { id: cree.id, nom: cree.nom };
  }

  /** Boutons du circuit d'une section (transmettre, valider, renvoyer, archiver) : au-dessus de la grille, ou de l'écran du module intégré. */
  function circuitDe(key: string, def: { label: string; cabinetSeul?: boolean }) {
    if (preview || retainedDraft || !(isClient || sectionStatut(collecte!, key) !== "a_corriger") || !(!archivee || sectionStatut(collecte!, key) === "archive") || def.cabinetSeul) return null;
    // Collecte archivée : le bandeau « Désarchiver pour modifier » suffit ; un tableau archivé seul garde son « Désarchiver ».
    if (!isClient && (archivee || sectionStatut(collecte!, key) !== "archive")) return null;
    const motifRenvoi = collecte!.sections.find((section) => section.onglet === key)?.motifRenvoi ?? "";
    return (
      <SectionCircuit
              compact
              label={def.label}
              statut={sectionStatut(collecte!, key)}
              motifRenvoi={motifRenvoi}
              isClient={isClient}
              canArchive={canManageCollaborateurs}
              preparerTransfert={() => preparerTransfert(key)}
              onTransmettre={async (incomplet) => {
                await transmettreSection(id, key, incomplet);
                toast.success(`« ${def.label} » transmis au cabinet`);
              }}
              onValider={async () => {
                await saveActiveTable(key);
                await validerSection(id, key);
                toast.success(`« ${def.label} » validé`);
              }}
              onRenvoyer={async (motif) => {
                await saveActiveTable(key);
                await renvoyerSection(id, key, motif);
                toast.success(`« ${def.label} » renvoyé au client`);
              }}
              onArchiver={async () => {
                await saveActiveTable(key);
                await archiverSection(id, key);
                toast.success(`« ${def.label} » archivé`);
              }}
              onDesarchiver={async () => {
                await desarchiverSection(id, key);
                toast.success(`« ${def.label} » désarchivé`);
              }}
            />
    );
  }

  const periode = collecte.periode.trim();
  const titreCollecte = periode ? `${socNom} · ${periode}` : socNom;
  const recusChecklist = rows.filter((row) => row.recu).length;
  const pourcentRecus = rows.length ? Math.round((recusChecklist / rows.length) * 100) : 0;
  const totalSaisi = rows.reduce((somme, row) => somme + (row.recu && row.total != null ? row.total : 0), 0);
  const symboleDevise = collecte.devise === "EUR" ? "€" : collecte.devise === "USD" ? "$" : collecte.devise;
  // Retard : même règle que la liste et le tableau de bord (échéance passée, collecte ni validée ni archivée).
  const maintenant = new Date();
  const enRetardCollecte = isOverdueCollection(collecte, maintenant);
  const joursRetard = enRetardCollecte && collecte.echeance ? Math.max(1, Math.round((new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()).getTime() - new Date(`${collecte.echeance.slice(0, 10)}T00:00:00`).getTime()) / 86400000)) : 0;
  // La relance n'est acceptée par le serveur que tant que la collecte attend le client.
  const peutRelancer = !isClient && canManageCollaborateurs && enAttente;
  const restantes = rows.length - recusChecklist;
  const ETAT_ENTETE: Record<CollecteStatut, { libelle: string; point: string }> = {
    brouillon: { libelle: "Chez le client", point: "bg-[#9fb0c6]" },
    transmis: { libelle: "À examiner", point: "bg-[#38bdf8]" },
    a_corriger: { libelle: "À corriger", point: "bg-warning" },
    valide: { libelle: "Validée", point: "bg-[#4ade9a]" },
    archive: { libelle: "Archivée", point: "bg-[#9fb0c6]" },
  };
  const boutonSombre = "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.06] px-3.5 text-[13.5px] font-bold text-white transition-colors hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-accent";
  const boutonOr = "inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg bg-accent px-4 text-[13.5px] font-bold text-primary shadow-[0_8px_18px_-10px_hsl(var(--accent))] transition-colors hover:bg-accent/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-primary [&_svg]:size-4 [&_svg]:shrink-0";

  return (
    <div className="collectes-page">
      <div className="reg-bloc">
      <PageHeaderBar
        tourTarget="collecte-identity"
        className="collecte-entete"
        presentation="cartes"
        eyebrow={false}
        title={titreCollecte}
        visibleTitle={titreCollecte}
        avatar={initials(socNom)}
        description={
          <span className="collecte-entete__infos">
            <span className="inline-flex items-center gap-2 font-bold text-white">
              <span aria-hidden="true" className={cn("size-2 rounded-full", ETAT_ENTETE[collecte.statut].point)} />
              {ETAT_ENTETE[collecte.statut].libelle}
            </span>
            <span className="collecte-entete__sep" aria-hidden="true">·</span>
            <span className={cn("inline-flex items-center gap-1.5", enRetardCollecte && "font-semibold text-[#f38b7e]")}>
              <CalendarDays className={cn("size-4", enRetardCollecte ? "text-[#f38b7e]" : "text-accent")} aria-hidden="true" />
              {!collecte.echeance ? "Aucune échéance" : enRetardCollecte ? `Échéance dépassée (Retard de ${joursRetard} j)` : `Échéance ${formatDate(collecte.echeance)}`}
            </span>
            <span className="collecte-entete__sep" aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <Clock3 className="size-4 text-[#9fb0c6]" aria-hidden="true" />
              Activité : {formatRelative(collecte.majLe)}
            </span>
            {collecte.envoiParLignes && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-2.5 py-0.5 text-xs font-medium" title="Chaque ligne complète part au cabinet à l'enregistrement">
                <Layers className="size-3.5" aria-hidden="true" /> Envoi par lignes
              </span>
            )}
          </span>
        }
        metrics={isClient ? [] : [
          { label: "Pièces reçues", value: `${recusChecklist}/${rows.length}`, unite: `(${pourcentRecus}%)`, tone: "warning" },
          enRetardCollecte
            ? { label: "En retard", value: String(restantes), unite: `+${joursRetard} j`, tone: "destructive" as const }
            : { label: "À compléter", value: String(restantes) },
          { label: "Total saisi", value: totalSaisi.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }), unite: symboleDevise },
        ]}
        haut={<>
          <button type="button" className="collectes-retour-btn" aria-label={retour.libelle} title={retour.libelle} disabled={savingDraft} onClick={() => requestTab("__back__")}>
            <ArrowLeft className="size-4" aria-hidden="true" /> Retour
          </button>
          <nav aria-label="Fil d'Ariane" className="collectes-fil">
            <button type="button" className="collectes-fil__lien" disabled={savingDraft} onClick={() => requestTab("__liste__")}>Collectes de pièces</button>
            <span className="collectes-fil__sep" aria-hidden="true">·</span>
            {societeCollecte ? (
              <button type="button" className="collectes-fil__lien font-bold text-white" disabled={savingDraft} onClick={() => requestTab(`__societe__:${societeCollecte.id}`)}>{socNom}</button>
            ) : (
              <b>{socNom}</b>
            )}
            {codeSociete && (
              <>
                <span className="collectes-fil__sep" aria-hidden="true">·</span>
                <span className="collectes-eyebrow__code">{codeSociete}</span>
              </>
            )}
          </nav>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {!isClient && canManageCollaborateurs && collecte.statut === "transmis" && (
              <button
                type="button"
                onClick={() => requestTab("__confirm_valide__")}
                className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-[#34D399]/45 bg-[#10B981]/[0.14] px-3.5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#10B981]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#34D399]"
              >
                <CheckCheck className="size-4 text-[#6EE7B7]" aria-hidden="true" /> Valider la collecte
              </button>
            )}
            {peutRelancer && enRetardCollecte && (
              <button
                type="button"
                disabled={relancing}
                onClick={() => {
                  setRelancing(true);
                  void relanceNow(id).then(() => toast.success("Relance envoyée au client")).catch(() => {}).finally(() => setRelancing(false));
                }}
                className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-[#f38b7e]/60 bg-[#f38b7e]/[0.14] px-3.5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#f38b7e]/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f38b7e] disabled:opacity-60"
              >
                <Send className="size-4 text-[#ffb4a9]" aria-hidden="true" />
                {relancing ? "Envoi…" : `Relancer (Retard de ${joursRetard} j)`}
              </button>
            )}
            {!isClient && societeCollecte && (
              <button type="button" className={boutonSombre} onClick={() => setFicheOuverte(true)}>
                <Building2 aria-hidden="true" /> Fiche Société
              </button>
            )}
            {!isClient && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" data-tour="collecte-tools" disabled={savingDraft} className={boutonSombre}>
                    <MoreHorizontal aria-hidden="true" /> Outils <ChevronDown className="!size-3.5 !text-white/70" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => void exportCollecteXlsx(collecte, socNom).catch(() => toast.error("Export impossible"))}>
                    <Download className="size-4" /> Tout en Excel
                  </DropdownMenuItem>
                  {canRecap && !archivee && liveManques.length > 0 && (
                    <DropdownMenuItem onSelect={() => requestTab("__preview__")}>
                      <Eye className="size-4" /> {preview ? "Quitter l'aperçu client" : "Aperçu client"}
                    </DropdownMenuItem>
                  )}
                  {editable && (
                    <DropdownMenuItem onSelect={() => setLivreOpen(true)}>
                      <FileUp className="size-4" /> Importer un grand-livre
                    </DropdownMenuItem>
                  )}
                  {canManageCollaborateurs && !archivee && (
                    <DropdownMenuItem onSelect={() => void update(id, { envoiParLignes: !collecte.envoiParLignes }).then(() => toast.success(collecte.envoiParLignes ? "Envoi par lignes désactivé" : "Envoi par lignes activé : les lignes complétées par la société vous parviennent à chaque enregistrement"))}>
                      <Layers className="size-4" /> {collecte.envoiParLignes ? "Désactiver l'envoi par lignes" : "Activer l'envoi par lignes"}
                    </DropdownMenuItem>
                  )}
                  {canManageCollaborateurs && (
                    <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                      <SlidersHorizontal className="size-4" /> Modifier la collecte
                    </DropdownMenuItem>
                  )}
                  {canManageCollaborateurs && enAttente && (
                    <DropdownMenuItem disabled={relancing} onSelect={() => {
                      setRelancing(true);
                      void relanceNow(id).then(() => toast.success("Relance envoyée au client")).catch(() => {}).finally(() => setRelancing(false));
                    }}>
                      <BellRing className="size-4" /> {relancing ? "Envoi…" : "Relancer maintenant"}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {!isClient && canManageCollaborateurs && collecte.statut === "transmis" && (
              <>
                <button type="button" className={boutonSombre} onClick={() => requestTab("__renvoi_collecte__")}>Renvoyer la collecte</button>
              </>
            )}
            {!isClient && canManageCollaborateurs && validee && (
              <>
                <button type="button" className={boutonSombre} onClick={() => requestTab("__confirm_a_corriger__")}><RotateCcw aria-hidden="true" /> Rouvrir</button>
                <button type="button" className={boutonOr} onClick={() => requestTab("__confirm_archive__")}><Archive aria-hidden="true" /> Archiver</button>
              </>
            )}
            {!isClient && canManageCollaborateurs && archivee && (
              <button type="button" className={boutonOr} onClick={() => requestTab("__confirm_reopen__")}><ArchiveRestore aria-hidden="true" /> Désarchiver</button>
            )}
          </div>
        </>}
        // Pas de rangée en bas du bandeau, et pas de rangée d'exercice globale au-dessus.
        pied={false}
      />
      <RenvoiCollecteDialog
        open={renvoiCollecte}
        onOpenChange={setRenvoiCollecte}
        titre={titreCollecte}
        onRenvoyer={async (motif) => {
          // Chaque tableau reçu (transmis ou validé) est renvoyé avec le motif : le client le lit sur le tableau, qui redevient modifiable.
          const recus = collecte.onglets.filter((k) => !TAB_BY_KEY[k]?.cabinetSeul && ["transmis", "valide"].includes(sectionStatut(collecte, k)));
          if (recus.length === 0) await setStatut(id, "a_corriger");
          for (const k of recus) await renvoyerSection(id, k, motif);
          toast.success("Collecte renvoyée au client");
        }}
      />
      {/* Montée à l'ouverture seulement : la fiche charge les comptes de la société. */}
      {!isClient && ficheOuverte && (
        <SocieteViewSheet
          open={ficheOuverte}
          onOpenChange={setFicheOuverte}
          societe={societeCollecte ?? null}
          onOpenDossiers={(s) => {
            setFicheOuverte(false);
            requestTab(`__dossiers__:${s.id}`);
          }}
        />
      )}
      {(savingDraft || draftError) && (
        <p role={draftError ? "alert" : "status"} aria-live="polite" className={cn("mt-2 rounded-lg border px-3 py-2 text-xs", draftError ? "border-destructive/25 bg-destructive/5 text-destructive" : "border-primary/20 bg-primary/5 text-primary")}>
          {draftError ? "Le brouillon n’a pas été enregistré. Restez sur ce tableau et réessayez." : "Enregistrement en cours…"}
        </p>
      )}
      {preview && (
        <p className="border-x border-b border-border bg-accent/5 px-3 py-2 text-xs text-foreground">
          Aperçu client — seules les cases « ? » demandées sont modifiables.
        </p>
      )}

      <ApercuExportDialog />
      <Tabs value={tab} onValueChange={requestTab}>
        <div className="mt-4 min-w-0 overflow-clip rounded-2xl border border-[#E6EBF1] bg-card shadow-[0_1px_2px_rgba(13,33,66,0.04)]">
          <CollecteWorkNavigation
            collecte={collecte}
            active={tab}
            isClient={isClient}
            canSeeRecap={canRecap}
            canVerify={false}
            canSeeHistory={isAdmin || isStaff}
            missingByTable={manqueCount}
            visibleMissing={showFlagsFor}
            recapCount={collecte.sections.filter((section) => section.recapStatut === "envoye").length}
            historyCount={journal?.length}
            onSelect={requestTab}
            outils={!isClient && tab === "checklist" ? <SectionExport collecte={collecte} section="checklist" societeNom={socNom} nav /> : undefined}
          />
          <main data-tour="collecte-content" className="min-w-0">
            {isClient && collecte.consigne && (
              <div className="px-4 pt-5 lg:px-6">
                <div role="note" aria-label="Consigne du cabinet" className="rounded-xl border border-[#E9C46A] bg-[#FFF8E6] px-4 py-3 text-[13.5px] text-[#5B4210]">
                  <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#B8862F]">Consigne du cabinet</p>
                  <p className="mt-1 whitespace-pre-wrap">{collecte.consigne}</p>
                </div>
              </div>
            )}
            {!isClient && enRetardCollecte && (
              <div className="px-4 pt-5 lg:px-6">
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#FBCFD8] bg-[#FFF1F3] px-4 py-2.5 text-[13px] text-[#9F1239]">
                  <AlertTriangle className="size-4 shrink-0 text-[#E11D48]" aria-hidden="true" />
                  <p className="min-w-0 flex-1">
                    <b className="font-bold">Collecte en retard (Retard de {joursRetard} j)</b>
                    {" — "}
                    {restantes > 0
                      ? `${restantes} tableau${restantes > 1 ? "x" : ""} toujours attendu${restantes > 1 ? "s" : ""} auprès de ${socNom}.`
                      : `échéance dépassée pour ${socNom}.`}
                  </p>
                  {peutRelancer && (
                    <button
                      type="button"
                      disabled={relancing}
                      onClick={() => {
                        setRelancing(true);
                        void relanceNow(id).then(() => toast.success("Relance envoyée au client")).catch(() => {}).finally(() => setRelancing(false));
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FBA4B4] bg-white px-3 text-[12.5px] font-bold text-[#BE123C] transition-colors hover:bg-[#FFF5F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E11D48] disabled:opacity-60"
                    >
                      <Send className="size-3.5" aria-hidden="true" /> {relancing ? "Envoi…" : "Relancer le client"}
                    </button>
                  )}
                </div>
              </div>
            )}
            {canRecap && (
              <TabsContent value="recap" className="m-0">
                <RecapTab
                  collecte={collecte}
                  canManageRecap={canManageRecap}
                  isClient={false}
                  onNavigate={(key, target) => requestTab(key, false, target)}
                  societe={societeCollecte ?? null}
                  onSaveConsigne={async (texte) => {
                    await update(id, { consigne: texte });
                    toast.success(texte ? "Consigne enregistrée : le client la voit sur la collecte" : "Consigne retirée");
                  }}
                  actionEntete={peutRelancer ? (
                    <button
                      type="button"
                      disabled={relancing}
                      onClick={() => {
                        setRelancing(true);
                        void relanceNow(id).then(() => toast.success("Relance envoyée au client")).catch(() => {}).finally(() => setRelancing(false));
                      }}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E9C46A] bg-[#FFF8E6] px-3 text-[12.5px] font-semibold text-[#0D2142] transition-colors hover:bg-[#FFF1D0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 [&_svg]:size-4 [&_svg]:text-[#B8862F]"
                    >
                      <Send aria-hidden="true" /> {relancing ? "Envoi…" : "Relancer le client"}
                    </button>
                  ) : undefined}
                />
              </TabsContent>
            )}
            {isClient && visibleTables.length === 0 && (
              <TabsContent value="attente" className="m-0 p-4 sm:p-6">
                <EmptyState icon={CheckCircle2} title="Aucun tableau à compléter" description="Les tableaux apparaîtront ici dès que le cabinet vous les transmettra." />
              </TabsContent>
            )}

            {/* ── Checklist ─────────────────────────── */}
            {!isClient && <TabsContent value="checklist" className="m-0">
              <h2 className="sr-only">Checklist</h2>
              <CollecteChecklist
                rows={rows}
                devise={collecte.devise}
                editable={editable}
                onSelectTab={requestTab}
                onSaveComment={(key, value) => saveComment(id, key, value)}
                onSaveSuivi={(key, patch) => saveSuivi(id, key, patch)}
                exportMenu={<SectionExport collecte={collecte} section="checklist" societeNom={socNom} menu />}
                onRemove={canManageCollaborateurs && !archivee ? async (key) => {
                  await update(id, { onglets: collecte.onglets.filter((k) => k !== key) });
                  toast.success(`« ${TAB_BY_KEY[key]?.label ?? key} » retiré de la collecte`, { description: "Il est de nouveau dans « Ajouter des tableaux »." });
                } : undefined}
                removable={(key) => !["valide", "archive"].includes(sectionStatut(collecte, key))}
                notice={
                  !editable
                    ? archivee
                      ? "Collecte archivée : les lignes sont en lecture seule jusqu'au désarchivage."
                      : `Collecte ${COLLECTE_STATUT_LABELS[collecte.statut].toLowerCase()} : le cabinet peut la renvoyer pour correction afin de modifier les pièces.`
                    : undefined
                }
                noticeAction={archivee && canManageCollaborateurs ? (
                  <button type="button" onClick={() => requestTab("__confirm_reopen__")} className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E9C46A] bg-white px-3 text-[12.5px] font-bold text-[#8A5A12] transition-colors hover:bg-[#FFF8E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <ArchiveRestore className="size-4" aria-hidden="true" /> Désarchiver pour modifier
                  </button>
                ) : undefined}
                onJoindre={editable ? () => setFichiersOpen(true) : undefined}
                nbDocuments={collecte.fichiers.length}
                ajoutRapide={canManageCollaborateurs && !archivee ? (
                  <AjoutTableauRapide
                    demandes={collecte.onglets}
                    onAjouter={async (keys) => {
                      await update(id, { onglets: ordonnerTableaux([...collecte.onglets, ...keys]) });
                      toast.success(`« ${TAB_BY_KEY[keys[0]]?.label ?? keys[0]} » ajouté à la collecte`);
                    }}
                  />
                ) : undefined}
              />
            </TabsContent>}

            {/* ── Documents (pièces jointes réelles) ─── */}
            <TabsContent value="documents" className="m-0">
              <SectionHeader
                title="Documents"
                description={isClient ? "Pièces que le cabinet vous demande" : "Scans, PDF et justificatifs liés à cette collecte"}
                action={
                  !isClient && editable && (
                    <button
                      type="button"
                      onClick={() => setFichiersOpen(true)}
                      className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 text-[12.5px] font-semibold text-[#0D2142] shadow-[0_1px_2px_rgba(13,33,66,0.05)] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <UploadCloud className="size-3.5 text-[#B8862F]" aria-hidden="true" /> Ajouter des pièces
                    </button>
                  )
                }
              />
              <PiecesDemandees
                collecte={collecte}
                isClient={isClient}
                peutDemander={!isClient && (isAdmin || isStaff)}
                lectureSeule={archivee}
                onDemander={async (demande) => {
                  await demanderPiece(id, demande);
                  toast.success(demande.categorie === "fournisseur" ? "Demande de pièce fournisseur envoyée" : "Demande de pièce client envoyée");
                }}
                onSupprimer={async (demandeId) => {
                  if (await demanderConfirmation({ titre: "Retirer cette demande de pièce ?", message: "La demande sera retirée de la collecte ; le client ne la verra plus." })) await supprimerDemandePiece(id, demandeId);
                }}
                onFournir={async (demandeId, fichiers: NewFichier[]) => {
                  let ajoutes = 0;
                  for (const f of fichiers) {
                    if (!f.dataUrl) continue;
                    await fournirPiece(id, demandeId, { nom: f.libelle, format: f.format, taille: f.taille, dataUrl: f.dataUrl });
                    ajoutes++;
                  }
                  if (fichiers.length > ajoutes) toast.warning(`${fichiers.length - ajoutes} fichier(s) trop volumineux, ignoré(s).`);
                  if (ajoutes > 0) toast.success("Document envoyé au cabinet");
                }}
                onPreview={(f) => setPreviewFichier({ title: f.nom, dataUrl: f.dataUrl ?? null })}
              />
              {isClient ? null : (
                <ListeDocuments
                  fichiers={collecte.fichiers}
                  libelleTableau={(onglet) => TAB_BY_KEY[onglet]?.label ?? onglet}
                  onPreview={(f) => setPreviewFichier({ title: f.nom, dataUrl: f.dataUrl ?? null })}
                  onSupprimer={editable ? (f) => setFichierToDelete(f.id) : undefined}
                  onRemplacer={editable ? async (ancien, file) => {
                    await joindreAuTableau(ancien.onglet, file);
                    await deleteFichier(id, ancien.id);
                  } : undefined}
                />
              )}
            </TabsContent>

            {/* ── Onglets de saisie ─────────────────── */}
            {visibleTables.map((key) => {
              const def = TAB_BY_KEY[key];
              if (!def) return null;
              const motifRenvoi = collecte.sections.find((section) => section.onglet === key)?.motifRenvoi ?? "";
              return (
                <TabsContent key={key} value={key} className="m-0">
                  <div className="space-y-4 px-4 pb-5 pt-5 lg:px-6">
                    {archivee && !isClient && (
                      <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F3D98B] bg-[#FFFBEB] px-4 py-2.5 text-[13px] text-[#7A4A0E]">
                        <Lock className="size-[18px] shrink-0 text-[#D97706]" aria-hidden="true" />
                        <p className="min-w-0 flex-1">Collecte archivée : les lignes sont en lecture seule jusqu'au désarchivage.</p>
                        {canManageCollaborateurs && (
                          <button type="button" onClick={() => requestTab("__confirm_reopen__")} className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E9C46A] bg-white px-3 text-[12.5px] font-bold text-[#8A5A12] transition-colors hover:bg-[#FFF8E6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                            <ArchiveRestore className="size-4" aria-hidden="true" /> Désarchiver pour modifier
                          </button>
                        )}
                      </div>
                    )}
                    <EnteteTableau
                      sigle={sigleTableau(key)}
                      famille={familleTableau(key)}
                      titre={def.label}
                      statut={sectionStatut(collecte, key)}
                      majLe={(() => { const section = collecte.sections.find((x) => x.onglet === key); return section?.valideLe ?? section?.transmisLe ?? collecte.majLe; })()}
                      nbLignes={collecte.lignes.filter((l) => l.onglet === key).length}
                      total={totalEntete(def, collecte.lignes.filter((l) => l.onglet === key), rows.find((row) => row.onglet === key)?.total ?? null)}
                      devise={symboleDevise}
                      retour={isClient ? undefined : { libelle: `Checklist (${rows.length})`, onClick: () => requestTab("checklist") }}
                    />
                    {isClient && def.aide && <p className="text-[12.5px] text-[#64748B]">{def.aide}</p>}

                    {retainedDraft && tab === key && (
                      <p role="status" className="border-b border-warning/25 px-2 py-2 text-sm text-foreground">La demande a changé pendant votre saisie. Vos modifications restent affichées : enregistrez-les avant de quitter.</p>
                    )}
                    {!preview && sectionStatut(collecte, key) === "a_corriger" && (
                      <div role="note" className="rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-foreground">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1 text-xs font-semibold text-destructive">
                            <CornerUpLeft className="size-3.5" aria-hidden="true" /> À corriger
                          </span>
                          <p className="font-semibold">Correction demandée par le cabinet</p>
                        </div>
                        {motifRenvoi && <p className="mt-1 whitespace-pre-wrap break-words">{motifRenvoi}</p>}
                      </div>
                    )}
                    {!preview && !archivee && !isClient && key === "etat_cheques_emis" && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-border bg-muted/20 px-3 py-2">
                        <span className="rounded-full bg-secondary px-2.5 py-1 text-xs font-semibold text-muted-foreground">Repris de la souche</span>
                        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
                          Reprenez la souche de chèques remplie par le client, vérifiez-la et ajoutez le nécessaire, puis transmettez ce tableau au client depuis le Récap pour qu'il le complète.
                        </p>
                        {editableTab(key) && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="min-h-9 gap-1.5"
                            onClick={() => {
                              const nouvelles = lignesSouchePourEtat(collecte);
                              if (nouvelles.length === 0) {
                                toast.info("Rien de nouveau à reprendre de la souche de chèques.");
                                return;
                              }
                              gridRef.current?.ajouterLignes(nouvelles);
                              toast.success(`${nouvelles.length} ligne${nouvelles.length > 1 ? "s" : ""} reprise${nouvelles.length > 1 ? "s" : ""} de la souche — pensez à enregistrer`);
                            }}
                          >
                            <Download className="h-4 w-4" />
                            Reprendre la souche de chèques
                          </Button>
                        )}
                      </div>
                    )}
                    {!preview && !def.module && (collecte.fichiers.some((fichier) => !fichier.onglet || fichier.onglet === key) || editableTab(key)) && (
                      <DocumentsDuTableau
                        fichiers={collecte.fichiers.filter((fichier) => !fichier.onglet || fichier.onglet === key)}
                        onPreview={(fichier) => setPreviewFichier({ title: fichier.nom, dataUrl: fichier.dataUrl ?? null })}
                        onJoindre={editableTab(key) ? (file) => joindreAuTableau(key, file) : undefined}
                        onRemplacer={editableTab(key) ? async (ancien, file) => {
                          await joindreAuTableau(key, file);
                          await deleteFichier(id, ancien.id);
                        } : undefined}
                        remplacable={(fichier) => fichier.onglet === key}
                      />
                    )}
                    {(() => {
                      const hl = flaggedByTab.get(key);
                      const whole = wholeTab.has(key);
                      const hasManque = (hl && hl.size > 0) || whole;
                      // Le client complète CE tableau s'il a été envoyé indépendamment
                      // des autres (voir RecapTab) ET a au moins une case ? (ou tableau vide).
                      // Un tableau ouvert (à remplir / à corriger) reste entièrement modifiable, lignes comprises : le mode
                      // « seulement les cases ? » ne vaut que pour un tableau déjà transmis que le cabinet fait compléter.
                      const clientRecapForTab =
                        poste === "societe_employe" &&
                        sectionRecapStatut(collecte, key) === "envoye" &&
                        !sectionOuverte(sectionStatut(collecte, key));
                      const inRecap = clientRecapForTab && hasManque;
                      // « État SWIFT » : l'écran du module (virements, équivalent en devise, factures jusqu'au montant), pas une grille.
                      if (def.module) {
                        return (
                          <EtatSwiftSociete
                            societeId={collecte.societeId}
                            integre
                            lectureSeule={isClient && !editableTab(key)}
                            circuit={<div className="mb-3 overflow-hidden rounded-lg border border-primary/20 border-l-4 border-l-primary bg-card">{circuitDe(key, def)}</div>}
                          />
                        );
                      }
                      // Aperçu admin : rendu identique à la vue client, en lecture seule.
                      if (preview) {
                        return (
                          <CollecteGrid
                            def={def}
                            lignes={collecte.lignes.filter(
                              (l) => l.onglet === key,
                            )}
                            readOnly
                            parSociete
                            envoiParLignes={Boolean(collecte.envoiParLignes)}
                            recapClient={hasManque}
                            highlight={hl}
                            devise={collecte.devise}
                            onSave={async () => {}}
                          />
                        );
                      }
                      return (
                        <CollecteGrid
                          ref={tab === key ? gridRef : undefined}
                          brouillonCle={`collecte:${id}:${key}`}
                          def={def}
                          lignes={collecte.lignes.filter(
                            (l) => l.onglet === key,
                          )}
                          readOnly={clientRecapForTab ? !inRecap : !editableTab(key)}
                          ligneBordereauFigee={isClient}
                          bordereauSeul={!isClient && key === "bordereaux_remise_cheques"}
                          sansSuppression={isClient}
                          parSociete={isClient}
                          envoiParLignes={Boolean(collecte.envoiParLignes)}
                          onReprendre={(ligneId) => reprendreLigne(id, key, ligneId)}
                          onDemanderPiece={isClient ? undefined : (ligneId) => demanderPieceLigne(id, key, ligneId)}
                          recapClient={inRecap}
                          highlight={hl}
                          wholeEditable={inRecap && whole}
                          focusTarget={focusTarget?.table === key ? focusTarget : undefined}
                          saveAndContinue={canRecap && editableTab(key) ? saveAndOpenRecap : undefined}
                          continueLabel="Enregistrer et voir le récap"
                          workflowActions={circuitDe(key, def)}
                          enregistrementFige={archivee && canRecap}
                          exportActions={isClient ? undefined : <SectionExport collecte={collecte} section={key} societeNom={socNom} menu />}
                          exportButtons={isClient ? undefined : <SectionExport collecte={collecte} section={key} societeNom={socNom} toolbar />}
                          flagged={
                            !inRecap && showFlagsFor(key) ? hl : undefined
                          }
                          devise={collecte.devise}
                          onJoindre={(file) => joindreAuTableau(key, file)}
                          onVoirPiece={(fichierId) => {
                            const f = collecte.fichiers.find((x) => x.id === fichierId);
                            if (f?.dataUrl) setPreviewFichier({ title: f.nom, dataUrl: f.dataUrl });
                            else toast.info("Cette pièce jointe n'est plus disponible.");
                          }}
                          onDirtyChange={setDirtyTableau}
                          onSave={async (lignes) => {
                            await saveLignes(id, key, lignes);
                            toast.success(`« ${def.label} » enregistré`);
                          }}
                        />
                      );
                    })()}
                    <OngletNotes
                      collecteId={id}
                      onglet={key}
                      notes={collecte.notes}
                      canWrite={isAdmin || isStaff || isClient}
                    />
                  </div>
                </TabsContent>
              );
            })}

            {(isAdmin || isStaff) && (
              <TabsContent value="historique" className="m-0">
                <SectionHeader
                  title="Historique"
                  description="Actions enregistrées pour cette collecte"
                  action={journal && journal.length > 0 ? (
                    <div role="group" aria-label="Filtrer l'historique" className="flex flex-wrap items-center gap-2">
                      {FILTRES_JOURNAL.map((filtre) => (
                        <button
                          key={filtre.cle}
                          type="button"
                          aria-pressed={filtreJournal === filtre.cle}
                          onClick={() => setFiltreJournal(filtre.cle)}
                          className={cn(
                            "inline-flex h-8 items-center rounded-lg border px-3 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            filtreJournal === filtre.cle ? "border-[#0D2142] bg-[#0D2142] text-white" : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#CBD5E1]",
                          )}
                        >
                          {filtre.libelle}
                        </button>
                      ))}
                    </div>
                  ) : undefined}
                />
                {journalLoading ? (
                  <p className="px-4 py-4 text-sm text-muted-foreground">
                    Chargement…
                  </p>
                ) : journalError ? (
                  <div className="flex items-center justify-between gap-3 px-4 py-4 text-sm text-destructive">
                    <span>Historique indisponible.</span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setJournalLoading(true);
                        setJournalError(false);
                        fetchJournal(id)
                          .then(setJournal)
                          .catch(() => setJournalError(true))
                          .finally(() => setJournalLoading(false));
                      }}
                    >
                      Réessayer
                    </Button>
                  </div>
                ) : !journal || journal.length === 0 ? (
                  <div className="p-4">
                    <EmptyState
                      icon={History}
                      title="Aucun historique"
                      description="Les actions sur cette collecte apparaîtront ici."
                    />
                  </div>
                ) : (
                  <div className="px-4 pb-5 pt-3 lg:px-6">
                    {groupeParJour(journal.filter((entry) => FILTRES_JOURNAL.find((x) => x.cle === filtreJournal)!.test(entry))).map((jour) => (
                      <section key={jour.cle} aria-label={jour.libelle} className="mb-5 last:mb-0">
                        <h3 className="mb-2.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#94A3B8]">{jour.libelle}</h3>
                        <ol className="space-y-4">
                          {jour.entrees.map((entry) => {
                            const [titre, ...suite] = entry.label.split(" — ");
                            return (
                              <li key={entry.id} className="relative pl-6">
                                <span aria-hidden="true" className={cn("absolute left-0 top-[4px] size-[11px] rounded-full border-2 bg-white", /valid/i.test(entry.label) ? "border-[#10B981]" : tonJournal(entry.label))} />
                                <p className="text-[14px] font-semibold text-[#0D2142]">{titre}</p>
                                {suite.length > 0 && <p className="mt-0.5 text-[13px] text-[#334155]">{suite.join(" — ")}</p>}
                                <p className="mt-0.5 text-[12px] text-[#94A3B8]">
                                  {entry.actor} · le {formatDate(entry.at)} à {new Date(entry.at).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                                </p>
                              </li>
                            );
                          })}
                        </ol>
                      </section>
                    ))}
                    {journal.filter((entry) => FILTRES_JOURNAL.find((x) => x.cle === filtreJournal)!.test(entry)).length === 0 && (
                      <p className="text-[14px] text-[#64748B]">Aucune action de ce type pour cette collecte.</p>
                    )}
                  </div>
                )}
              </TabsContent>
            )}
          </main>
        </div>
      </Tabs>
      </div>

      {!isClient && editable && (
        <ImportGrandLivreDialog open={livreOpen} onOpenChange={setLivreOpen} collecte={collecte} editableTab={editableTab} brouillonOuvert={dirtyTableau} />
      )}

      {canManageCollaborateurs && (
        <CollecteFormDrawer
          open={editOpen}
          onOpenChange={setEditOpen}
          initial={{
            societeId: collecte.societeId,
            periode: collecte.periode,
            devise: collecte.devise,
            onglets: collecte.onglets,
            echeance: collecte.echeance,
            relanceCadenceJours: collecte.relanceCadenceJours,
            envoiParLignes: Boolean(collecte.envoiParLignes),
          }}
          onCreate={async (data) => {
            await update(id, {
              periode: data.periode,
              devise: data.devise,
              onglets: data.onglets,
              echeance: data.echeance,
              relanceCadenceJours: data.relanceCadenceJours,
              envoiParLignes: data.envoiParLignes,
            });
            toast.success("Collecte mise à jour");
          }}
        />
      )}

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(null);
          }
        }}
        destructive={confirm === "a_corriger"}
        title={
          confirm === "reopen"
            ? "Désarchiver la collecte ?"
              : confirm === "valide"
                ? "Valider la collecte ?"
                : confirm === "archive"
                  ? "Archiver la collecte ?"
                  : "Renvoyer la collecte pour correction ?"
        }
        description={
          confirm === "reopen"
            ? "La collecte reviendra à l'état validé."
              : confirm === "valide"
                ? "Le client de la société ne pourra plus la modifier. Vous (cabinet) pourrez encore l'ajuster, puis l'archiver."
                : confirm === "archive"
                  ? "Elle sera rangée dans les archives. Vous pourrez la désarchiver si besoin."
                  : "La collecte redevient modifiable (état « à corriger »)."
        }
        confirmLabel={
          confirm === "reopen"
            ? "Désarchiver"
              : confirm === "valide"
                ? "Valider"
                : confirm === "archive"
                  ? "Archiver"
                  : "Renvoyer"
        }
        onConfirm={() =>
          confirm
            ? applyStatut(confirm === "reopen" ? "valide" : confirm)
            : undefined
        }
      />

      <FileUploadDialog
        open={fichiersOpen}
        onOpenChange={setFichiersOpen}
        destinationLabel={
          collecte.periode.trim() ? `${socNom} — ${collecte.periode}` : socNom
        }
        onSubmit={async (fichiers: NewFichier[]) => {
          const skipped = fichiers.filter((f) => !f.dataUrl).length;
          for (const f of fichiers) {
            if (!f.dataUrl) continue;
            await uploadFichier(id, {
              nom: f.libelle,
              format: f.format,
              taille: f.taille,
              dataUrl: f.dataUrl,
            });
          }
          if (skipped > 0) {
            toast.warning(`${skipped} fichier(s) trop volumineux, ignoré(s).`);
          }
          toast.success("Pièce(s) ajoutée(s)");
        }}
      />

      <ConfirmDialog
        open={Boolean(incomplet)}
        onOpenChange={(o) => !o && setIncomplet(null)}
        destructive={incomplet?.manque ?? true}
        title={incomplet?.manque === false ? "Montants à vérifier" : "Répartition incomplète"}
        description={
          <>
            <span className="block">{incomplet?.message}.</span>
            <span className="mt-2 block">
              {incomplet?.manque === false
                ? "Le total des chèques dépasse le montant du bordereau : une faute de frappe ? Vous pouvez corriger, ou continuer et enregistrer tel quel."
                : "Complétez les lignes jusqu'à atteindre le montant avant de passer à une autre action."}
            </span>
          </>
        }
        confirmLabel="Continuer quand même"
        cancelLabel={incomplet?.manque === false ? "Vérifier" : "Compléter"}
        onConfirm={() => {
          const suite = incomplet?.next;
          const cible = incomplet?.target;
          setIncomplet(null);
          if (suite) requestTab(suite, true, cible);
        }}
      />

      <ConfirmDialog
        open={Boolean(fichierToDelete)}
        onOpenChange={(o) => !o && setFichierToDelete(null)}
        destructive
        title="Supprimer cette pièce ?"
        description="Le fichier sera définitivement supprimé."
        confirmLabel="Supprimer"
        onConfirm={async () => {
          if (fichierToDelete) await deleteFichier(id, fichierToDelete);
          setFichierToDelete(null);
        }}
      />

      <DocPreviewDialog
        open={Boolean(previewFichier)}
        onOpenChange={(o) => !o && setPreviewFichier(null)}
        title={previewFichier?.title ?? ""}
        dataUrl={previewFichier?.dataUrl ?? null}
      />
    </div>
  );
}

/** Couleur du point d'une action de l'historique : or pour une transmission, terracotta pour un renvoi, marine sinon. */
/** Filtres de l'historique : d'après le libellé enregistré par le journal. */
const FILTRES_JOURNAL = [
  { cle: "tout", libelle: "Tout", test: () => true },
  { cle: "transmissions", libelle: "Transmissions", test: (e: CollecteJournalEntry) => /transmis/i.test(e.label) },
  { cle: "relances", libelle: "Relances", test: (e: CollecteJournalEntry) => /relanc/i.test(e.label) },
  { cle: "validations", libelle: "Validations", test: (e: CollecteJournalEntry) => /valid/i.test(e.label) },
] as const;

function tonJournal(label: string): string {
  if (/renvoy/i.test(label)) return "border-[#A8402B]";
  if (/transmis/i.test(label)) return "border-accent";
  return "border-primary";
}

/** Regroupe les actions par jour (« Aujourd'hui », « Hier », sinon la date), les plus récentes d'abord. */
function groupeParJour<T extends { at: string }>(entrees: T[]): Array<{ cle: string; libelle: string; entrees: T[] }> {
  const cle = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const aujourdhui = new Date();
  const hier = new Date();
  hier.setDate(hier.getDate() - 1);
  const groupes = new Map<string, { cle: string; libelle: string; entrees: T[] }>();
  for (const e of [...entrees].sort((a, b) => b.at.localeCompare(a.at))) {
    const date = new Date(e.at);
    const k = cle(date);
    const libelle = k === cle(aujourdhui) ? "Aujourd'hui" : k === cle(hier) ? "Hier" : date.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
    const g = groupes.get(k) ?? { cle: k, libelle, entrees: [] };
    g.entrees.push(e);
    groupes.set(k, g);
  }
  return [...groupes.values()];
}

function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start gap-3 bg-card px-4 pb-1 pt-5 lg:px-6">
      <div className="min-w-0 flex-1">
        <h2 className="text-[19px] font-bold leading-tight tracking-[-0.02em] text-[#0D2142]">{title}</h2>
        {description && (
          <p className="mt-0.5 max-w-3xl text-[13px] leading-snug text-[#64748B]">{description}</p>
        )}
      </div>
      {action}
    </div>
  );
}

/** Total affiché en tête d'un tableau : le TTC quand le tableau en calcule un (achats, ventes), sinon le total de la checklist. */
function totalEntete(def: TabDef, lignes: CollecteFull["lignes"], total: number | null): number | null {
  if (!def.columns.some((c) => c.key === "montant_ttc") || lignes.length === 0) return total;
  const derivees = def.derive ? def.derive(lignes.map((l) => l.data)) : lignes.map((l) => l.data);
  return derivees.reduce((somme, r) => somme + cellNumber(r.montant_ttc), 0);
}

const PASTILLE_TABLEAU: Record<SectionStatut, { classe: string; point: string }> = {
  brouillon: { classe: "border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]", point: "bg-[#94A3B8]" },
  transmis: { classe: "border-[#BAE6FD] bg-[#F0F9FF] text-[#0369A1]", point: "bg-[#0EA5E9]" },
  a_corriger: { classe: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]", point: "bg-[#F59E0B]" },
  valide: { classe: "border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]", point: "bg-[#10B981]" },
  archive: { classe: "border-[#E2E8F0] bg-[#F1F5F9] text-[#64748B]", point: "bg-[#94A3B8]" },
};

/** En-tête d'un tableau (maquette) : sigle, retour à la checklist et famille, titre avec son état et sa mise à jour ; lignes et total à droite. */
function EnteteTableau({ sigle, famille, titre, statut, majLe, nbLignes, total, devise, retour }: {
  sigle: string;
  famille: string;
  titre: string;
  statut: SectionStatut;
  majLe: string;
  nbLignes: number;
  total: number | null;
  devise: string;
  retour?: { libelle: string; onClick: () => void };
}) {
  const pastille = PASTILLE_TABLEAU[statut];
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-[#E6EBF1] bg-card px-5 py-4 shadow-[0_1px_2px_rgba(13,33,66,0.04)]">
      <span aria-hidden="true" className="grid size-[52px] shrink-0 place-items-center rounded-xl bg-[#0D2142] text-[13px] font-bold tracking-wide text-accent">
        {sigle}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          {retour && (
            <>
              <button
                type="button"
                onClick={retour.onClick}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[13px] font-semibold text-[#0D2142] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" /> {retour.libelle}
              </button>
              <span className="text-[#CBD5E1]" aria-hidden="true">/</span>
            </>
          )}
          <span className="font-bold uppercase tracking-[0.1em] text-[#94A3B8]">{famille}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h2 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#0D2142]">{titre}</h2>
          <span className={cn("inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 text-[13px] font-semibold", pastille.classe)}>
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", pastille.point)} />
            {SECTION_STATUT_LABELS[statut]}
          </span>
          <span className="text-[13px] text-[#94A3B8]">· Màj {formatDate(majLe)}</span>
        </div>
      </div>
      <dl className="ml-auto flex shrink-0 divide-x divide-[#EEF2F6] rounded-xl border border-[#E6EBF1] bg-white">
        <div className="px-5 py-2.5 text-center">
          <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Lignes</dt>
          <dd className="mt-1 text-[18px] font-bold tabular-nums text-[#0D2142]">{nbLignes}</dd>
        </div>
        <div className="px-5 py-2.5 text-right">
          <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Total tableau</dt>
          <dd className="mt-1 whitespace-nowrap text-[18px] font-bold tabular-nums text-[#0D2142]">
            {total == null ? "—" : total.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
            <span className="ml-1 text-[11px] font-bold uppercase text-[#64748B]">{devise}</span>
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Pièces justificatives liées au tableau (maquette) : une ligne par pièce avec Aperçu, Télécharger et Remplacer ; sinon, de quoi en joindre une. */
function DocumentsDuTableau({
  fichiers,
  onPreview,
  onJoindre,
  onRemplacer,
  remplacable,
}: {
  fichiers: CollecteFull["fichiers"];
  onPreview: (fichier: CollecteFull["fichiers"][number]) => void;
  onJoindre?: (file: File) => Promise<unknown>;
  onRemplacer?: (ancien: CollecteFull["fichiers"][number], file: File) => Promise<void>;
  remplacable: (fichier: CollecteFull["fichiers"][number]) => boolean;
}) {
  const champ = useRef<HTMLInputElement>(null);
  const [cible, setCible] = useState<CollecteFull["fichiers"][number] | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const bouton = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-transparent px-3 text-[13.5px] font-semibold text-[#334155] transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 [&_svg]:size-4 [&_svg]:text-[#64748B]";
  const choisir = (fichier: CollecteFull["fichiers"][number] | null) => {
    setCible(fichier);
    champ.current?.click();
  };
  return (
    <section aria-label="Pièces liées au tableau" className="divide-y divide-[#EEF2F6] rounded-2xl border border-[#E6EBF1] bg-card">
      <input
        ref={champ}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setEnvoi(true);
          const action = cible && onRemplacer ? onRemplacer(cible, file) : onJoindre?.(file);
          void Promise.resolve(action).catch(() => {}).finally(() => setEnvoi(false));
        }}
      />
      {fichiers.length === 0 ? (
        <div className="flex flex-wrap items-center gap-3 px-5 py-3.5">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B]">
            <FileText className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Pièce justificative liée</p>
            <p className="text-[14px] text-[#64748B]">Aucune pièce jointe à ce tableau.</p>
          </div>
          {onJoindre && (
            <button type="button" className={cn(bouton, "h-9 border-[#E2E8F0] bg-white")} disabled={envoi} onClick={() => choisir(null)}>
              <Paperclip aria-hidden="true" /> {envoi ? "Envoi…" : "Joindre un fichier"}
            </button>
          )}
        </div>
      ) : (
        fichiers.map((fichier) => (
          <div key={fichier.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B]">
              <FileText className="size-[18px]" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-[#10B981]" />
                {fichier.onglet ? "Pièce justificative liée" : "Pièce de la collecte"}
                {fichier.format && <span className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-px font-mono text-[10.5px] tracking-normal text-[#475569]">{fichier.format.toUpperCase()}</span>}
              </p>
              <p className="truncate text-[15px] font-semibold text-[#0D2142]" title={fichier.nom}>{fichier.nom}</p>
            </div>
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] p-1">
              {fichier.dataUrl && (
                <>
                  <button type="button" className={cn(bouton, "border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(13,33,66,0.06)] [&_svg]:text-[#B8862F]")} onClick={() => onPreview(fichier)}>
                    <Eye aria-hidden="true" /> Aperçu
                  </button>
                  <button type="button" className={bouton} onClick={() => downloadDataUrl(fichier.dataUrl!, fichier.nom)}>
                    <Download aria-hidden="true" /> Télécharger
                  </button>
                </>
              )}
              {onRemplacer && remplacable(fichier) && (
                <button type="button" className={bouton} disabled={envoi} onClick={() => choisir(fichier)} aria-label={`Remplacer ${fichier.nom}`}>
                  <Paperclip aria-hidden="true" /> {envoi && cible?.id === fichier.id ? "Envoi…" : "Remplacer"}
                </button>
              )}
            </div>
          </div>
        ))
      )}
    </section>
  );
}

/** Documents de la collecte (maquette) : une carte, une ligne par pièce avec son tableau lié et sa date ; Aperçu, Télécharger, Remplacer et Supprimer. */
function ListeDocuments({
  fichiers,
  libelleTableau,
  onPreview,
  onSupprimer,
  onRemplacer,
}: {
  fichiers: CollecteFull["fichiers"];
  libelleTableau: (onglet: string) => string;
  onPreview: (fichier: CollecteFull["fichiers"][number]) => void;
  onSupprimer?: (fichier: CollecteFull["fichiers"][number]) => void;
  onRemplacer?: (ancien: CollecteFull["fichiers"][number], file: File) => Promise<void>;
}) {
  const champ = useRef<HTMLInputElement>(null);
  const [cible, setCible] = useState<CollecteFull["fichiers"][number] | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const icone = "grid size-8 shrink-0 place-items-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#F1F5F9] hover:text-[#0D2142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (fichiers.length === 0) {
    return (
      <div className="mx-4 mt-3 flex items-start gap-3 rounded-2xl border border-[#E6EBF1] bg-white px-4 py-3 lg:mx-6">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-[#F3E3BF] bg-[#FFF8E6] text-[#B8862F]"><Paperclip className="size-[18px]" aria-hidden="true" /></span>
        <div>
          <p className="text-[15px] font-semibold text-[#0D2142]">Aucun document déposé</p>
          <p className="mt-0.5 text-[13.5px] text-[#64748B]">Ajoutez un scan ou un PDF en complément des tableaux chiffrés.</p>
        </div>
      </div>
    );
  }
  return (
    <div className="px-4 pb-5 pt-3 lg:px-6">
      <input
        ref={champ}
        type="file"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file || !cible || !onRemplacer) return;
          setEnvoi(true);
          void onRemplacer(cible, file).catch(() => {}).finally(() => setEnvoi(false));
        }}
      />
      <ul className="divide-y divide-[#EEF2F6] overflow-hidden rounded-2xl border border-[#E6EBF1] bg-white">
        {fichiers.map((f) => (
          <li key={f.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#F3E3BF] bg-[#FFF8E6] text-[#B8862F]">
              <FileText className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13.5px] font-semibold text-[#0D2142]" title={f.nom}>{f.nom}</p>
              <p className="truncate text-[12px] text-[#64748B]" title={`${f.taille || "—"} · déposé par ${f.deposePar || "?"}`}>
                {f.onglet ? `Lié au tableau « ${libelleTableau(f.onglet)} »` : "Pièce générale de la collecte"} · {formatDate(f.creeLe)}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {f.dataUrl && (
                <>
                  <button type="button" onClick={() => onPreview(f)} className={icone} aria-label={`Aperçu de ${f.nom}`}>
                    <Eye className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => downloadDataUrl(f.dataUrl!, f.nom)} className={icone} aria-label={`Télécharger ${f.nom}`}>
                    <Download className="size-4" aria-hidden="true" />
                  </button>
                </>
              )}
              {onRemplacer && (
                <button
                  type="button"
                  disabled={envoi}
                  onClick={() => {
                    setCible(f);
                    champ.current?.click();
                  }}
                  aria-label={`Remplacer ${f.nom}`}
                  className="mx-1 inline-flex h-8 items-center rounded-lg border border-[#E2E8F0] bg-white px-3 text-[12.5px] font-semibold text-[#0D2142] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                >
                  {envoi && cible?.id === f.id ? "Envoi…" : "Remplacer"}
                </button>
              )}
              {onSupprimer && (
                <button type="button" onClick={() => onSupprimer(f)} className={cn(icone, "hover:text-destructive")} aria-label={`Supprimer ${f.nom}`}>
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Renvoi de la collecte au client (même fenêtre que « Renvoyer au client » d'un tableau) : le motif dit ce qu'il doit corriger ou compléter. */
function RenvoiCollecteDialog({ open, onOpenChange, titre, onRenvoyer }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  titre: string;
  onRenvoyer: (motif: string) => Promise<void>;
}) {
  const [motif, setMotif] = useState("");
  const [occupe, setOccupe] = useState(false);
  const fermer = (o: boolean) => {
    if (occupe) return;
    onOpenChange(o);
    if (!o) setMotif("");
  };
  return (
    <Dialog open={open} onOpenChange={fermer}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-lg p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle>Renvoyer « {titre} » au client</DialogTitle>
          <DialogDescription>Dites au client ce qu'il doit corriger ou compléter. Les tableaux reçus redeviennent modifiables pour lui.</DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          rows={4}
          placeholder="Ex. : il manque les chèques du 15 au 20 janvier ; le montant du bordereau 255558 est à vérifier."
          aria-label="Motif du renvoi"
        />
        <DialogFooter className="flex-col gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" disabled={occupe} onClick={() => fermer(false)}>
            Annuler
          </Button>
          <Button
            type="button"
            variant="ledger"
            disabled={occupe || !motif.trim()}
            onClick={() => {
              setOccupe(true);
              void onRenvoyer(motif.trim())
                .then(() => {
                  setMotif("");
                  onOpenChange(false);
                })
                .catch(() => {})
                .finally(() => setOccupe(false));
            }}
          >
            Renvoyer au client
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Excel / PDF de CETTE section seulement, indépendamment des autres. */
function SectionExport({
  collecte,
  section,
  societeNom,
  menu = false,
  toolbar = false,
  nav = false,
}: {
  collecte: Parameters<typeof printCollecteSection>[0];
  section: string;
  societeNom: string;
  menu?: boolean;
  toolbar?: boolean;
  /** Boutons encadrés de la barre des sections (maquette). */
  nav?: boolean;
}) {
  // Excel et PDF s'ouvrent d'abord en aperçu ; le téléchargement se fait depuis la fenêtre d'aperçu.
  const exportExcel = () => useApercuExport.getState().ouvrir({ format: "excel", collecte, section, societeNom });
  const exportPdf = () => useApercuExport.getState().ouvrir({ format: "pdf", collecte, section, societeNom });
  const print = () => printCollecteSection(collecte, section, societeNom);

  if (menu) return (
    <>
      <DropdownMenuItem onSelect={exportExcel}><Download className="size-4" aria-hidden="true" /> Excel</DropdownMenuItem>
      <DropdownMenuItem onSelect={exportPdf}><FileText className="size-4" aria-hidden="true" /> PDF</DropdownMenuItem>
      <DropdownMenuItem onSelect={print}><Printer className="size-4" aria-hidden="true" /> Imprimer</DropdownMenuItem>
    </>
  );

  if (nav || toolbar) {
    // Barre d'un tableau : boutons texte sans cadre (maquette) ; barre des sections : boutons encadrés.
    const bouton = toolbar
      ? "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium text-[#475569] transition-colors hover:bg-[#F1F5F9] hover:text-[#0D2142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-[#64748B]"
      : "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-card px-3 text-[12.5px] font-semibold text-[#0D2142] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-[#B8862F]";
    return (
      <>
        <button type="button" className={bouton} onClick={exportExcel}><Download aria-hidden="true" /> Excel</button>
        <button type="button" className={bouton} onClick={exportPdf}><FileText aria-hidden="true" /> PDF</button>
        <button type="button" className={bouton} onClick={print}><Printer aria-hidden="true" /> Imprimer</button>
      </>
    );
  }

  const buttons = (
    <>
      <Button type="button" variant={toolbar ? "outline" : "ghost"} size="sm" onClick={exportExcel} className={toolbar ? "h-9 px-2" : "min-h-9 gap-1 px-2"}>
        <Download className="size-4" aria-hidden="true" /> Excel
      </Button>
      <Button type="button" variant={toolbar ? "outline" : "ghost"} size="sm" onClick={exportPdf} className={toolbar ? "h-9 px-2" : "min-h-9 gap-1 px-2"}>
        <FileText className="size-4" aria-hidden="true" /> PDF
      </Button>
      <Button type="button" variant={toolbar ? "outline" : "ghost"} size="sm" onClick={print} className={toolbar ? "h-9 px-2" : "min-h-9 gap-1 px-2"}>
        <Printer className="size-4" aria-hidden="true" /> Imprimer
      </Button>
    </>
  );

  return toolbar ? buttons : (
    <div className="flex flex-wrap items-center justify-end gap-0.5" aria-label="Exporter ce tableau">
      {buttons}
    </div>
  );
}
