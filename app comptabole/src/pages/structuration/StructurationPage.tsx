import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Plus,
  Building2,
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  FolderTree,
  Layers,
  Network,
  Printer,
  Search,
} from "lucide-react";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { LedgerSheet } from "@/components/ledger/LedgerSheet";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { EmptyState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportRows, type ExportFormat } from "@/lib/export";
import { provisionnerArborescenceSociete } from "@/lib/classement";
import { printTable } from "@/lib/print";
import { cn, formatDate } from "@/lib/utils";
import { useData, useNoeuds, useSocietes } from "@/store/data";
import { contenuNoeud } from "@/lib/contenus";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useSocieteActiveStore } from "@/store/societeActive";
import { usePermissions } from "@/hooks/usePermissions";
import { logJournal } from "@/store/journal";
import type { Noeud } from "@/types";
import { ArborescenceFormSheet, type ArboFormValues } from "./ArborescenceFormSheet";
import { FileTree } from "./FileTree";
import { OrganigrammeView } from "./OrganigrammeView";
import { armoiresDe, COMMUN, useGroupeAnnee } from "./useGroupeAnnee";
import "./structuration-armoire.css";
import { FileUploadDialog, type NewFichier, type SuiviEnvoi } from "./FileUploadDialog";
import { MoveNodeDialog } from "./MoveNodeDialog";
import { FilePreviewDialog } from "./FilePreviewDialog";

export function StructurationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const societeParam = searchParams.get("societe");
  const vueParam = searchParams.get("vue");
  // Documents (arbre et liste réunis, par défaut) et Organigramme (détail par mois). Les anciennes adresses (?vue=generale, arbre, tableau) mènent à Documents.
  type Onglet = "organigramme" | "documents";
  const initialTab: Onglet = vueParam === "organigramme" ? "organigramme" : "documents";

  const allNodes = useNoeuds();
  const societes = useSocietes();
  const { isAdmin, can, canSeeSociete, poste } = usePermissions();
  // Le responsable de société a une présentation plus simple : une seule société, donc ni filtre société ni filtre date.
  const estClient = poste === "societe_employe";
  const canCreate = isAdmin || can("deposerFichiers");
  // Le responsable (ou délégué) d'une société dépose des documents dans les dossiers de sa société ; il ne crée, ne déplace ni ne supprime de dossier.
  const canAddFile = canCreate || estClient;
  // Un compte qui n'a qu'une société n'a rien à filtrer par société.
  const filtreSocieteUtile = isAdmin || societes.filter((s) => canSeeSociete(s.id)).length > 1;
  const canStructEdit = isAdmin || can("modifierSocietes");
  const canDelete = isAdmin || can("supprimer");

  const nodes = useMemo(
    () => allNodes.filter((n) => canSeeSociete(n.societeId)),
    [allNodes, canSeeSociete],
  );

  const addNoeud = useData((s) => s.addNoeud);
  const refreshNoeuds = useData((s) => s.refreshNoeuds);
  const [creationEnCours, setCreationEnCours] = useState(false);
  const updateNoeud = useData((s) => s.updateNoeud);
  const duplicateArborescence = useData((s) => s.duplicateArborescence);
  const deleteNoeudsCascade = useData((s) => s.deleteNoeudsCascade);
  const getSocieteById = useCallback((id: string | null | undefined) => societes.find((s) => s.id === id) ?? null, [societes]);
  const [tab, setTab] = useState<Onglet>(initialTab);
  // Emplacement, dans la barre de contexte, où les vues placent société et année (leur état reste dans chaque vue).
  const [emplacementSelecteurs, setEmplacementSelecteurs] = useState<HTMLDivElement | null>(null);
  const [search, setSearch] = useState("");
  const [societeFilter, setSocieteFilter] = useState(societeParam ?? "all");

  // Société active (barre du haut) <-> filtre de la page (?societe=). À l'ouverture,
  // une adresse ?societe= valide devient la société active ; ensuite c'est la barre
  // du haut qui commande le filtre.
  const societeActiveId = useSocieteActive()?.id ?? null;
  const definirSocieteActive = useSocieteActiveStore((s) => s.setSocieteId);
  const premierPassage = useRef(true);
  const activePrecedente = useRef<string | null>(null);
  useEffect(() => {
    if (premierPassage.current) {
      premierPassage.current = false;
      if (societeParam && societeParam !== societeActiveId && societes.some((s) => s.id === societeParam)) {
        definirSocieteActive(societeParam);
        return;
      }
    }
    if (societeActiveId) {
      if (societeParam !== societeActiveId) {
        const next = new URLSearchParams(searchParams);
        next.set("societe", societeActiveId);
        setSearchParams(next, { replace: true });
      }
      setSocieteFilter(societeActiveId);
    } else if (activePrecedente.current) {
      const next = new URLSearchParams(searchParams);
      next.delete("societe");
      setSearchParams(next, { replace: true });
      setSocieteFilter("all");
    }
    activePrecedente.current = societeActiveId;
    // Seul un changement de société active relance la synchronisation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [societeActiveId]);
  const [typeFilter, setTypeFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Noeud | null>(null);
  const [toDelete, setToDelete] = useState<Noeud | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [provisionConfirmOpen, setProvisionConfirmOpen] = useState(false);
  const [provisionAnnee, setProvisionAnnee] = useState(
    String(new Date().getFullYear()),
  );
  const [provisioning, setProvisioning] = useState(false);

  // Vue arborescence
  const [currentFolder, setCurrentFolder] = useState<string | null>(null);
  const dossierParam = searchParams.get("dossier");
  const dossierOuvert = useRef<string | null>(null);
  useEffect(() => {
    if (dossierParam && dossierOuvert.current !== dossierParam && nodes.some(n => n.id === dossierParam && n.type === "dossier")) {
      setCurrentFolder(dossierParam);
      setTab("documents");
      dossierOuvert.current = dossierParam;
    }
  }, [dossierParam, nodes]);

  const [subfolderParent, setSubfolderParent] = useState<string | null | undefined>(
    undefined,
  );
  const [subfolderName, setSubfolderName] = useState("");
  const [uploadParent, setUploadParent] = useState<string | null>(null);
  /** Fichiers déposés sur un tiroir de la vue générale : ils arrivent déjà choisis dans la fenêtre d'ajout. */
  const [uploadFiles, setUploadFiles] = useState<File[] | undefined>(undefined);

  // Ctrl+V sur la page : les fichiers collés ouvrent la fenêtre d'ajout vers le dossier ouvert (le texte et les champs de saisie ne sont pas touchés).
  useEffect(() => {
    if (!canAddFile || !currentFolder || uploadParent !== null) return;
    const surColler = (e: ClipboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))) return;
      const colles = Array.from(e.clipboardData?.files ?? []);
      if (colles.length === 0) return;
      e.preventDefault();
      setUploadFiles(colles);
      setUploadParent(currentFolder);
    };
    document.addEventListener("paste", surColler);
    return () => document.removeEventListener("paste", surColler);
  }, [canAddFile, currentFolder, uploadParent]);
  const [presse, setPresse] = useState<string[]>([]);
  const [collageEnCours, setCollageEnCours] = useState(false);
  const [moveNode, setMoveNode] = useState<Noeud | null>(null);
  const [previewNode, setPreviewNode] = useState<Noeud | null>(null);

  const roots = useMemo(() => nodes.filter((n) => n.parentId === null), [nodes]);

  // Société et année communes à l'en-tête, à la vue générale et à l'organigramme.
  const selection = useGroupeAnnee(nodes, roots, getSocieteById);
  const armoiresAnnee = useMemo(() => armoiresDe(selection.groupe, nodes, selection.annee), [selection.groupe, nodes, selection.annee]);
  const nbTiroirs = armoiresAnnee.reduce((t, a) => t + a.tiroirs.length, 0);
  const nbTiroirsRemplis = armoiresAnnee.reduce((t, a) => t + a.tiroirs.filter((x) => x.fichiers.length > 0).length, 0);
  const nbDocuments = armoiresAnnee.reduce((t, a) => t + a.tiroirs.reduce((u, x) => u + x.fichiers.length, 0), 0);
  const societeEntete = selection.groupe && selection.groupe.cle !== COMMUN ? getSocieteById(selection.groupe.cle) : null;

  const societesVisibles = useMemo(() => societes.filter((s) => canSeeSociete(s.id)), [societes, canSeeSociete]);
  const societeDocs = societeFilter !== "all" && societeFilter !== "none" ? getSocieteById(societeFilter) : null;
  const nbFichiers = useMemo(() => nodes.filter((n) => n.type === "fichier").length, [nodes]);

  // Société choisie : l'arbre et la liste ne montrent que ses dossiers.
  const scopedNodes = useMemo(
    () =>
      societeFilter === "all"
        ? nodes
        : nodes.filter((n) => (societeFilter === "none" ? n.societeId === null : n.societeId === societeFilter)),
    [nodes, societeFilter],
  );

  // Ce que la liste affiche : le contenu du dossier ouvert, ou, dès qu'on cherche ou filtre, les résultats dans toute l'arborescence.
  const filtreActif = search.trim() !== "" || typeFilter !== "all" || dateFilter !== "all";
  const listed = useMemo(() => {
    if (!filtreActif) return scopedNodes.filter((n) => n.parentId === currentFolder);
    const q = search.trim().toLowerCase();
    const now = Date.now();
    const spanDays = dateFilter === "7" ? 7 : dateFilter === "30" ? 30 : dateFilter === "365" ? 365 : null;
    return scopedNodes.filter((n) => {
      const matchQ = !q || [n.libelle, n.description].join(" ").toLowerCase().includes(q);
      const matchType = typeFilter === "all" || n.type === typeFilter;
      const matchDate = spanDays === null || now - new Date(n.majLe).getTime() <= spanDays * 86400000;
      return matchQ && matchType && matchDate;
    });
  }, [scopedNodes, filtreActif, currentFolder, search, typeFilter, dateFilter]);

  // Le dossier ouvert disparaît du périmètre quand on change de société : retour à la racine.
  useEffect(() => {
    if (currentFolder && !scopedNodes.some((n) => n.id === currentFolder)) setCurrentFolder(null);
  }, [scopedNodes, currentFolder]);

  function descendantIds(id: string): string[] {
    const direct = nodes.filter((n) => n.parentId === id);
    return direct.flatMap((d) => [d.id, ...descendantIds(d.id)]);
  }

  async function handleFormSubmit(values: ArboFormValues) {
    const societeId = values.societeId === "none" ? null : values.societeId;
    try {
    if (editing) {
      await updateNoeud(editing.id, {
        libelle: values.libelle,
        description: values.description ?? "",
        societeId,
      });
      logJournal(
        "modification",
        editing.type === "fichier" ? "fichier" : "dossier",
        values.libelle,
      );
      toast.success("Arborescence modifiée");
    } else {
      await addNoeud({
        libelle: values.libelle,
        description: values.description ?? "",
        type: "dossier",
        societeId,
        parentId: null,
      });
      logJournal("creation", "dossier", values.libelle);
      toast.success("Arborescence créée", { description: values.libelle });
    }
    setEditing(null);
    } catch {
      // le message d'erreur est déjà affiché par le store ; le formulaire reste ouvert pour réessayer
    }
    void refreshNoeuds();
  }

  async function duplicate(n: Noeud) {
    try {
      await duplicateArborescence(n.id);
    } catch {
      return; // message d'erreur déjà affiché par le store
    }
    logJournal("duplication", "dossier", n.libelle);
    toast.success("Arborescence dupliquée");
  }

  /** Pour chaque société : <société> › Comptabilité générale [année] › ses
   * dossiers standard (achat/vente/banque/caisse/CNSS/Divers/DMI/juridique)
   * — idempotent, donc rejouable plus tard pour une nouvelle société (ou une
   * année différente) sans risque de doublon. */
  async function handleProvisionAll(annee: number) {
    setProvisioning(true);
    let societesTraitees = 0;
    let dossiersCrees = 0;
    try {
      // On relit l'état le plus frais à chaque tour (pas l'instantané
      // `allNodes` du dernier rendu), pour que chaque passage voie les
      // dossiers déjà créés par les précédents.
      for (const societe of societes) {
        const crees = await provisionnerArborescenceSociete({
          noeuds: useData.getState().noeuds,
          addNoeud,
          updateNoeud,
          societeId: societe.id,
          societeLibelle: societe.raisonSociale,
          annee,
        });
        if (crees > 0) {
          societesTraitees++;
          dossiersCrees += crees;
        }
      }
      logJournal(
        "creation",
        "dossier",
        `Arborescence standard ${annee} instanciée pour ${societesTraitees} société(s)`,
      );
      toast.success(
        societesTraitees > 0
          ? `${societesTraitees} société(s) mise(s) à jour — ${dossiersCrees} dossier(s) créé(s)`
          : "Rien à faire — toutes les sociétés ont déjà leur arborescence",
      );
    } catch {
      toast.error("Impossible de terminer l'instanciation pour toutes les sociétés.");
    } finally {
      setProvisioning(false);
      setProvisionConfirmOpen(false);
    }
  }

  function confirmDelete() {
    if (!toDelete) return;
    const ids = [toDelete.id, ...descendantIds(toDelete.id)];
    deleteNoeudsCascade([toDelete.id]);
    logJournal(
      "suppression",
      toDelete.type === "fichier" ? "fichier" : "dossier",
      toDelete.libelle,
    );
    setSelectedIds((s) => s.filter((id) => !ids.includes(id)));
    toast.success("Élément supprimé", { description: toDelete.libelle });
    setToDelete(null);
  }

  function confirmBulkDelete() {
    deleteNoeudsCascade(selectedIds);
    logJournal(
      "suppression",
      "dossier",
      `${selectedIds.length} élément${selectedIds.length > 1 ? "s" : ""}`,
    );
    toast.success(`${selectedIds.length} élément${selectedIds.length > 1 ? "s supprimés" : " supprimé"}`);
    setSelectedIds([]);
  }

  async function createSubfolder() {
    if (!subfolderName.trim() || creationEnCours) return;
    const parent = subfolderParent === undefined ? null : subfolderParent;
    const parentNode = parent ? nodes.find((n) => n.id === parent) : null;
    setCreationEnCours(true);
    try {
      await addNoeud({
        libelle: subfolderName.trim(),
        description: "",
        type: "dossier",
        societeId: parentNode?.societeId ?? null,
        parentId: parent,
      });
    } catch {
      return; // message d'erreur déjà affiché par le store ; la fenêtre reste ouverte pour réessayer
    } finally {
      setCreationEnCours(false);
    }
    logJournal("creation", "dossier", subfolderName.trim());
    toast.success("Dossier créé", { description: subfolderName.trim() });
    setSubfolderName("");
    setSubfolderParent(undefined);
    void refreshNoeuds();
  }

  /** Renvoie true quand au moins un fichier est enregistré : la fenêtre se ferme alors. « Ajouté » n'est annoncé qu'une fois le serveur d'accord. */
  async function handleUpload(fichiers: NewFichier[], suivi?: SuiviEnvoi): Promise<boolean> {
    if (!uploadParent) return false;
    const parentNode = nodes.find((n) => n.id === uploadParent);
    // Les fichiers d'une archive .zip décompressée portent leur chemin : chaque dossier est créé une seule fois, sous la destination, avant les fichiers.
    const dossiersCrees = new Map<string, string>();
    const dossierDe = async (chemin: string[]): Promise<string> => {
      let parentId = uploadParent;
      for (let i = 0; i < chemin.length; i++) {
        const cle = chemin.slice(0, i + 1).join("/");
        let id = dossiersCrees.get(cle);
        if (!id) {
          id = (await addNoeud({ libelle: chemin[i], description: "", type: "dossier", societeId: parentNode?.societeId ?? null, parentId })).id;
          dossiersCrees.set(cle, id);
        }
        parentId = id;
      }
      return parentId;
    };
    const resultats = [];
    for (const [rang, f] of fichiers.entries()) {
      suivi?.(rang, "cours");
      try {
        const parentId = f.dossiers && f.dossiers.length > 0 ? await dossierDe(f.dossiers) : uploadParent;
        await addNoeud({
          libelle: f.libelle,
          description: f.description,
          type: "fichier",
          societeId: parentNode?.societeId ?? null,
          parentId,
          format: f.format || undefined,
          taille: f.taille,
          dataUrl: f.dataUrl,
        });
        resultats.push({ status: "fulfilled" as const });
        suivi?.(rang, "ok");
      } catch {
        resultats.push({ status: "rejected" as const });
        suivi?.(rang, "erreur");
      }
    }
    const ajoutes = resultats.filter((r) => r.status === "fulfilled").length;
    // Le store a déjà affiché l'erreur de chaque fichier refusé ; on relit l'arborescence pour que l'écran reflète exactement le serveur.
    void refreshNoeuds();
    if (ajoutes === 0) return false;
    logJournal(
      "creation",
      "fichier",
      ajoutes > 1
        ? `${ajoutes} fichiers dans « ${parentNode?.libelle ?? ""} »`
        : (fichiers[0]?.libelle ?? "fichier"),
    );
    const racines = [...new Set(fichiers.flatMap((f) => (f.dossiers?.[0] ? [f.dossiers[0]] : [])))];
    toast.success(ajoutes > 1 ? `${ajoutes} fichiers ajoutés` : "Fichier ajouté", { description: racines.length > 0 ? `Dossier « ${racines.join(" », « ")} »` : fichiers[0]?.libelle });
    if (ajoutes < fichiers.length) toast.warning(`${fichiers.length - ajoutes} fichier(s) n'ont pas pu être ajoutés.`);
    return true;
  }

  /** Colle une copie des éléments du presse-papiers (dossiers avec tout leur contenu) dans le dossier ouvert. */
  async function coller() {
    if (!currentFolder || presse.length === 0 || collageEnCours) return;
    const cible = nodes.find((n) => n.id === currentFolder);
    // Instantané pris avant le collage : un dossier collé dans lui-même ne se recopie pas à l'infini.
    const instantane = useData.getState().noeuds;
    const copier = async (n: Noeud, parentId: string): Promise<number> => {
      const dataUrl = n.type === "fichier" ? await contenuNoeud(n).catch(() => undefined) : undefined;
      const copie = await addNoeud({
        libelle: n.libelle,
        description: n.description,
        type: n.type,
        societeId: cible?.societeId ?? null,
        parentId,
        format: n.format,
        taille: n.taille,
        dataUrl,
      });
      let total = 1;
      if (n.type === "dossier") {
        for (const enfant of instantane.filter((x) => x.parentId === n.id)) total += await copier(enfant, copie.id);
      }
      return total;
    };
    setCollageEnCours(true);
    let colles = 0;
    try {
      for (const id of presse) {
        const n = instantane.find((x) => x.id === id);
        if (n) colles += await copier(n, currentFolder);
      }
    } catch {
      // le store a déjà affiché l'erreur
    } finally {
      setCollageEnCours(false);
      void refreshNoeuds();
    }
    if (colles > 0) {
      logJournal("creation", "fichier", `${colles} élément${colles > 1 ? "s" : ""} collé${colles > 1 ? "s" : ""} dans « ${cible?.libelle ?? ""} »`);
      toast.success(`${colles} élément${colles > 1 ? "s collés" : " collé"} dans « ${cible?.libelle ?? ""} »`);
    }
  }

  function choisirSociete(v: string) {
    setSocieteFilter(v);
    const next = new URLSearchParams(searchParams);
    if (v === "all") next.delete("societe");
    else next.set("societe", v);
    setSearchParams(next, { replace: true });
  }

  function handleMove(nodeId: string, targetParentId: string | null) {
    const n = nodes.find((x) => x.id === nodeId);
    const target = targetParentId
      ? nodes.find((x) => x.id === targetParentId)
      : null;
    updateNoeud(nodeId, {
      parentId: targetParentId,
      societeId: target ? target.societeId : (n?.societeId ?? null),
    });
    logJournal(
      "modification",
      n?.type === "fichier" ? "fichier" : "dossier",
      `Déplacement de « ${n?.libelle ?? ""} » vers « ${target?.libelle ?? "Racine"} »`,
    );
    toast.success("Élément déplacé");
    setMoveNode(null);
  }

  function handleExport(format: ExportFormat) {
    const source =
      selectedIds.length > 0
        ? listed.filter((n) => selectedIds.includes(n.id))
        : listed;
    exportRows(
      "structuration",
      source,
      [
        { header: "Libellé", value: (n) => n.libelle },
        { header: "Description", value: (n) => n.description },
        {
          header: "Société",
          value: (n) =>
            getSocieteById(n.societeId)?.raisonSociale ?? "Modèle générique",
        },
        { header: "Type", value: (n) => n.type },
        { header: "Dernière mise à jour", value: (n) => n.majLe },
      ],
      format,
    );
    toast.success(`Export ${format.toUpperCase()} généré`);
  }

  function handlePrint() {
    const source =
      selectedIds.length > 0
        ? listed.filter((n) => selectedIds.includes(n.id))
        : listed;
    printTable({
      title: "Structuration documentaire",
      subtitle: activeSociete
        ? `Société : ${activeSociete.raisonSociale}`
        : undefined,
      columns: [
        { header: "Libellé", value: (n) => n.libelle },
        { header: "Description", value: (n) => n.description },
        {
          header: "Société",
          value: (n) =>
            getSocieteById(n.societeId)?.raisonSociale ?? "Modèle générique",
        },
        {
          header: "Sous-dossiers",
          align: "right",
          value: (n) =>
            descendantIds(n.id).filter(
              (id) => nodes.find((x) => x.id === id)?.type === "dossier",
            ).length,
        },
        {
          header: "Fichiers",
          align: "right",
          value: (n) =>
            descendantIds(n.id).filter(
              (id) => nodes.find((x) => x.id === id)?.type === "fichier",
            ).length,
        },
        { header: "Mise à jour", value: (n) => formatDate(n.majLe) },
      ],
      rows: source,
    });
  }

  function openFolder(n: Noeud) {
    setCurrentFolder(n.id);
    setTab("documents");
  }

  const activeSociete = societeParam ? getSocieteById(societeParam) : null;

  const avecBoutonsStructure = tab !== "documents";
  const avecAjout = canStructEdit && avecBoutonsStructure;
  const avecInstancier = isAdmin && avecBoutonsStructure;
  // Colonne de droite du bandeau : bouton or puis « Instancier pour toutes » en dessous.
  const actionsEntete =
    avecAjout || avecInstancier ? (
      <div className="struct-actions">
        {avecAjout && (
          <button
            data-tour="page-primary-action"
            type="button"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
            className="struct-actions__or"
          >
            <Plus aria-hidden="true" />
            <span>Ajouter une arborescence</span>
          </button>
        )}
        {avecInstancier && (
          <button type="button" disabled={provisioning} onClick={() => setProvisionConfirmOpen(true)} className="struct-instancier" aria-label="Instancier pour toutes les sociétés">
            <Layers aria-hidden="true" />
            <span>{provisioning ? "Instanciation…" : "Instancier pour toutes"}</span>
            <b aria-hidden="true">{societes.length}</b>
          </button>
        )}
      </div>
    ) : undefined;

  return (
    <div className="flex flex-1 flex-col">
      <PageHeaderBar
        presentation="cartes"
        className="struct-entete"
        title="Structuration"
        eyebrow={`Exercice ${selection.annee ?? new Date().getFullYear()}`}
        eyebrowSuite={
          societeEntete ? (
            <>
              {societeEntete.code && <><span className="font-mono">{societeEntete.code}</span><span className="page-head-eyebrow__sep" aria-hidden="true">·</span></>}
              {societeEntete.raisonSociale}
            </>
          ) : (
            selection.groupe?.label
          )
        }
        description={
          estClient
            ? "Dossiers de votre société, classés par armoire et tiroir."
            : "Arborescence documentaire du cabinet, classée par société, armoire et tiroir."
        }
        metrics={[
          { label: "Armoires", value: armoiresAnnee.length, icon: Layers },
          { label: "Tiroirs remplis", value: `${nbTiroirsRemplis}/${nbTiroirs}`, unite: `(${nbTiroirs ? Math.round((nbTiroirsRemplis / nbTiroirs) * 100) : 0}%)`, tone: "warning", icon: FolderOpen },
          { label: "Documents", value: nbDocuments, icon: FileText },
        ]}
        actions={actionsEntete}
        exerciceSocieteId={societeEntete?.id ?? null}
      />

      <Dialog
        open={provisionConfirmOpen}
        onOpenChange={(o) => {
          setProvisionConfirmOpen(o);
          if (o) setProvisionAnnee(String(new Date().getFullYear()));
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Instancier l'arborescence standard</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Crée, dans le dossier de chaque société, un dossier « Comptabilité
            générale {provisionAnnee || "…"} » avec les dossiers standard
            (achat, vente, banque, caisse, CNSS, Divers, DMI, juridique) :
            société › Comptabilité générale {provisionAnnee || "…"} › achat…
            Retrouve un dossier déjà créé à la main plutôt que d'en recréer un
            en double ; rien n'est touché pour les sociétés déjà provisionnées
            cette année-là.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="provision-annee">Année</Label>
            <Input
              id="provision-annee"
              type="number"
              autoFocus
              value={provisionAnnee}
              onChange={(e) => setProvisionAnnee(e.target.value)}
              placeholder={String(new Date().getFullYear())}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setProvisionConfirmOpen(false)}
            >
              Annuler
            </Button>
            <Button
              variant="ledger"
              disabled={!provisionAnnee.trim() || provisioning}
              onClick={() => handleProvisionAll(Number(provisionAnnee))}
            >
              {provisioning ? "Instanciation…" : "Instancier"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div data-tour="structuration-lenses" className={cn("struct-ctx", tab === "documents" && nodes.length > 0 && "struct-ctx--jointe")}>
        <div className="struct-ctx__onglets" role="group" aria-label="Choisir une vue">
          {([
            { value: "documents", label: `Documents (${nbFichiers})`, Icone: FolderOpen },
            { value: "organigramme", label: "Organigramme", Icone: Network },
          ] as const).map((o) => (
            <button
              key={o.value}
              type="button"
              aria-pressed={tab === o.value}
              onClick={() => {
                setTab(o.value);
                const next = new URLSearchParams(searchParams);
                if (o.value === "documents") next.delete("vue");
                else next.set("vue", o.value);
                setSearchParams(next, { replace: true });
              }}
              className="struct-ctx__onglet"
            >
              <o.Icone aria-hidden="true" />
              {o.label}
            </button>
          ))}
        </div>
        <div ref={setEmplacementSelecteurs} className="struct-ctx__champs" />
      </div>

      {tab === "documents" && filtreSocieteUtile && emplacementSelecteurs && createPortal(
        <Select value={societeFilter} onValueChange={choisirSociete}>
          <SelectTrigger className="struct-champ struct-champ--docs" aria-label="Société des documents">
            <span className="struct-champ__mono" aria-hidden="true">
              {societeDocs ? monogramme(societeDocs.raisonSociale) : <Building2 />}
            </span>
            <span className="struct-champ__texte">
              <b><SelectValue placeholder="Toutes les sociétés" /></b>
              <small>
                {societeDocs
                  ? [societeDocs.code, societeDocs.theme].filter(Boolean).join(" · ")
                  : societeFilter === "none"
                    ? "Arborescences sans société"
                    : `${societesVisibles.length} société${societesVisibles.length > 1 ? "s" : ""}`}
              </small>
            </span>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="all">Toutes les sociétés</SelectItem>
            <SelectItem value="none">Modèles génériques</SelectItem>
            {societesVisibles.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.raisonSociale}</SelectItem>
            ))}
          </SelectContent>
        </Select>,
        emplacementSelecteurs,
      )}

      {tab === "documents" && (
        <div data-tour="structuration-content" className="flex flex-1 flex-col">

          {nodes.length === 0 ? (
            <LedgerSheet className="flex-1">
              <EmptyState
                icon={FolderTree}
                title="Aucune arborescence"
                description={
                  isAdmin || canCreate
                    ? "Créez une première arborescence documentaire pour une société."
                    : "Le cabinet n'a pas encore préparé l'arborescence documentaire de votre société. Elle apparaîtra ici dès qu'elle sera créée."
                }
              />
            </LedgerSheet>
          ) : (
            <FileTree
              nodes={scopedNodes}
              items={listed}
              resultats={filtreActif}
              currentId={currentFolder}
              canCreate={canCreate}
              canAddFile={canAddFile}
              canEdit={canStructEdit}
              canDelete={canDelete}
              selectedIds={selectedIds}
              onSelectedIdsChange={setSelectedIds}
              afficherSociete={filtreSocieteUtile}
              barre={
                <div data-tour="structuration-search" className="struct-filtres">
                  <div className="struct-recherche">
                    <span className="struct-recherche__icone" aria-hidden="true"><Search /></span>
                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Rechercher un dossier ou un fichier…"
                      aria-label="Rechercher un dossier ou un fichier"
                    />
                  </div>
                  <div role="group" aria-label="Type d'élément" className="struct-segment">
                    {([
                      ["all", "Tout"],
                      ["dossier", "Dossiers"],
                      ["fichier", "Fichiers"],
                    ] as const).map(([valeur, libelle]) => (
                      <button key={valeur} type="button" aria-pressed={typeFilter === valeur} onClick={() => setTypeFilter(valeur)}>
                        {libelle}
                      </button>
                    ))}
                  </div>
                  {filtreSocieteUtile && (
                    <Select value={societeFilter} onValueChange={choisirSociete}>
                      <SelectTrigger className={cn("struct-filtre struct-filtre--societe", societeFilter !== "all" && "is-actif")} aria-label="Société">
                        <Building2 aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-left"><SelectValue placeholder="Société" /></span>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Toutes les sociétés</SelectItem>
                        <SelectItem value="none">Modèles génériques</SelectItem>
                        {societesVisibles.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.raisonSociale}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {!estClient && (
                    <Select value={dateFilter} onValueChange={setDateFilter}>
                      <SelectTrigger className={cn("struct-filtre", dateFilter !== "all" && "is-actif")} aria-label="Date">
                        <CalendarDays aria-hidden="true" />
                        <SelectValue placeholder="Date" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Toutes dates</SelectItem>
                        <SelectItem value="7">7 derniers jours</SelectItem>
                        <SelectItem value="30">30 derniers jours</SelectItem>
                        <SelectItem value="365">Cette année</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button type="button" className="struct-exporter xl:ml-auto">
                        <FileText aria-hidden="true" />
                        Exporter CSV
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => handleExport("csv")}>
                        <Download className="h-4 w-4" />
                        Exporter en CSV
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleExport("xlsx")}>
                        <FileSpreadsheet className="h-4 w-4" />
                        Exporter en Excel
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handlePrint}>
                        <Printer className="h-4 w-4" />
                        Imprimer
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              }
              onNavigate={(id) => {
                setCurrentFolder(id);
                // Ouvrir un dossier depuis les résultats quitte la recherche, pour en voir le contenu.
                setSearch("");
                setTypeFilter("all");
                setDateFilter("all");
              }}
              onAddFolder={(parentId) => setSubfolderParent(parentId ?? null)}
              onAddFile={(parentId) => setUploadParent(parentId)}
              onDuplicate={duplicate}
              onRename={(n) => {
                setEditing(n);
                setFormOpen(true);
              }}
              onMove={(n) => setMoveNode(n)}
              onPreview={(n) => setPreviewNode(n)}
              onReparent={handleMove}
              onDelete={(n) => setToDelete(n)}
              onDropFiles={(parentId, fichiers) => { setUploadFiles(fichiers); setUploadParent(parentId); }}
              onBulkDelete={() => setBulkDeleteOpen(true)}
              presse={{ nb: presse.length, enCours: collageEnCours, onCopier: setPresse, onColler: () => void coller(), onVider: () => setPresse([]) }}
            />
          )}
        </div>
      )}

      {tab === "organigramme" && (
        <div data-tour="structuration-content" className="mt-3">
          {roots.length === 0 ? (
            <LedgerSheet>
              <EmptyState
                icon={Network}
                title="Aucun organigramme"
                description="Créez une première arborescence documentaire pour voir son organigramme."
              />
            </LedgerSheet>
          ) : (
            <OrganigrammeView
              nodes={nodes}
              roots={roots}
              getSocieteById={getSocieteById}
              onOpenNode={openFolder}
              onDeposer={canAddFile ? (dossier, fichiers) => { setUploadFiles(fichiers ?? []); setUploadParent(dossier.id); } : undefined}
              selection={selection}

              emplacementSelecteurs={emplacementSelecteurs}
            />
          )}
        </div>
      )}

      <ArborescenceFormSheet
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        noeud={editing}
        defaultSocieteId={societeParam}
        onSubmit={handleFormSubmit}
      />

      <FileUploadDialog
        open={uploadParent !== null}
        onOpenChange={(o) => {
          if (!o) {
            setUploadParent(null);
            setUploadFiles(undefined);
          }
        }}
        initialFiles={uploadFiles}
        destinationLabel={
          nodes.find((n) => n.id === uploadParent)?.libelle ?? "Dossier"
        }
        onSubmit={handleUpload}
      />

      <MoveNodeDialog
        open={moveNode !== null}
        onOpenChange={(o) => !o && setMoveNode(null)}
        node={moveNode}
        nodes={nodes}
        onMove={handleMove}
      />

      <FilePreviewDialog
        open={previewNode !== null}
        onOpenChange={(o) => !o && setPreviewNode(null)}
        node={previewNode}
      />

      {/* Dialog nouveau sous-dossier */}
      <Dialog
        open={subfolderParent !== undefined}
        onOpenChange={(o) => {
          if (!o) {
            setSubfolderParent(undefined);
            setSubfolderName("");
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Nouveau dossier</DialogTitle>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="subfolder">Nom du dossier</Label>
            <Input
              id="subfolder"
              autoFocus
              value={subfolderName}
              onChange={(e) => setSubfolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") createSubfolder();
              }}
              placeholder="Ex. Factures 2026"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setSubfolderParent(undefined);
                setSubfolderName("");
              }}
            >
              Annuler
            </Button>
            <Button
              variant="ledger"
              disabled={!subfolderName.trim() || creationEnCours}
              onClick={createSubfolder}
            >
              Créer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer cet élément ?"
        description={
          <>
            <span className="font-medium text-foreground">
              {toDelete?.libelle}
            </span>{" "}
            et tout son contenu seront définitivement supprimés.
          </>
        }
        confirmLabel="Supprimer définitivement"
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Supprimer ${selectedIds.length} élément${selectedIds.length > 1 ? "s" : ""} ?`}
        description="Les éléments sélectionnés et tout leur contenu seront définitivement supprimés."
        confirmLabel="Tout supprimer"
        onConfirm={confirmBulkDelete}
      />
    </div>
  );
}

/** Initiales d'une raison sociale (deux premiers mots), pour la pastille du sélecteur. */
function monogramme(nom: string): string {
  const mots = nom.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  return (mots.length > 1 ? mots[0][0] + mots[1][0] : (mots[0] ?? "").slice(0, 2)).toUpperCase() || "—";
}
