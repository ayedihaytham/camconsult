import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  ClipboardList,
  Copy,
  Download,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Printer,
  Settings2,
  Trash2,
  Eye,
  Building2,
  Check,
  ListChecks,
  Send,
  User,
  CircleCheck,
  Filter,
  Search,
  ChevronRight,
  Plus,
  TriangleAlert,
} from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ColumnDef, Table as TanstackTable } from "@tanstack/react-table";
import { LedgerRowMenu } from "@/components/ledger/LedgerRowMenu";
import {
  LedgerWorkSurface,
  OperationalLedgerPage,
  OperationalLedgerFooter,
  OperationalLedgerToolbar,
  OperationalMobileHeader,
  OperationalMobilePagination,
} from "@/components/ledger/OperationalLedgerLayout";
import { DataTable } from "@/components/data-table/DataTable";
import { DataTableColumnHeader } from "@/components/data-table/DataTableColumnHeader";
import { useDataTable } from "@/components/data-table/useDataTable";
import { useOperationalPageSize } from "@/components/data-table/useOperationalPageSize";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { STATUT_LABELS } from "@/components/common/badges";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportRows, type ExportFormat } from "@/lib/export";
import { printTable } from "@/lib/print";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { THEME_OPTIONS } from "@/lib/societeTheme";
import { provisionnerArborescenceSociete } from "@/lib/classement";
import {
  useData,
  useNoeuds,
  useSocietes,
  useTaches,
  nextSocieteCode,
} from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { COLLECTE_STATUT_LABELS } from "@/lib/collecte/tabs";
import { periodeMois } from "@/lib/collecte/periodes";
import { usePermissions } from "@/hooks/usePermissions";
import { logJournal } from "@/store/journal";
import type { Collecte, Societe, SocieteTheme, Statut } from "@/types";
import { SocieteFormSheet, type SocieteFormValues } from "./SocieteFormSheet";
import { SocieteViewSheet } from "./SocieteViewSheet";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import "./societes-registre.css";

function BulkActionsMenu({
  onExport,
  onSetTheme,
  onSetInactive,
}: {
  onExport?: () => void;
  onSetTheme: (theme: SocieteTheme) => void;
  onSetInactive: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shadow-none"
        >
          Actions
          <ChevronDown className="size-3.5 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {onExport && (
          <DropdownMenuItem onClick={onExport}>
            Exporter la sélection
          </DropdownMenuItem>
        )}
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            Modifier le type de structure
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {THEME_OPTIONS.map((theme) => (
              <DropdownMenuItem key={theme} onClick={() => onSetTheme(theme)}>
                {theme}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onClick={onSetInactive}>
          Marquer inactif
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}


/** Panneau de filtres : Tous / Structures / Statuts, recherche, une case par valeur avec son nombre de sociétés, puis « Appliquer ». */
function SocietesFiltrePanel({ rows, affichees, themeFilter, statutFilter, onSetTheme, onSetStatut }: {
  rows: Societe[];
  affichees: number;
  themeFilter: string;
  statutFilter: string;
  onSetTheme: (theme: string) => void;
  onSetStatut: (statut: string) => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [onglet, setOnglet] = useState<"tous" | "structures" | "statuts">("tous");
  const [recherche, setRecherche] = useState("");
  const q = recherche.trim().toLowerCase();
  const themes = THEME_OPTIONS.map((t) => ({ valeur: t as string, nom: t as string, n: rows.filter((r) => r.theme === t).length })).filter((t) => t.n > 0 || t.valeur === themeFilter);
  const statuts = (Object.keys(STATUT_LABELS) as Statut[]).map((st) => ({ valeur: st as string, nom: STATUT_LABELS[st], n: rows.filter((r) => r.statut === st).length })).filter((t) => t.n > 0 || t.valeur === statutFilter);
  const actifs = (themeFilter !== "all" ? 1 : 0) + (statutFilter !== "all" ? 1 : 0);
  const section = (titre: string, valeurs: { valeur: string; nom: string; n: number }[], choisi: string, choisir: (v: string) => void) => {
    const visibles = valeurs.filter((v) => !q || v.nom.toLowerCase().includes(q));
    return (
      <section aria-label={titre} className="fp-section">
        <h3>{titre}<span>{valeurs.length}</span></h3>
        {visibles.length === 0 && <p className="fp-vide">Aucun résultat.</p>}
        <ul>
          {visibles.map((v) => (
            <li key={v.valeur}>
              <button type="button" aria-pressed={choisi === v.valeur} onClick={() => choisir(choisi === v.valeur ? "all" : v.valeur)} className="fp-item">
                <span className={cn("fp-case", choisi === v.valeur && "is-coche")} aria-hidden="true">{choisi === v.valeur && <Check />}</span>
                <span className="fp-nom">{v.nom}</span>
                <span className="fp-nb">{v.n}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  };
  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Filtres${actifs > 0 ? ` (${actifs} actif${actifs > 1 ? "s" : ""})` : ""}`} className={cn("fp-declencheur", (actifs > 0 || ouvert) && "is-actif")}>
          <Filter aria-hidden="true" />
          Filtres
          {actifs > 0 && <b>{actifs}</b>}
          <ChevronDown className={cn("fp-chevron", ouvert && "rotate-180")} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="fp w-[min(31rem,calc(100vw-1.5rem))] p-0">
        <header className="fp-tete">
          <h2>Filtrer les sociétés</h2>
          <span>{rows.length} société{rows.length > 1 ? "s" : ""}</span>
        </header>
        <div className="fp-outils">
          <div role="group" aria-label="Type de filtre" className="fp-onglets">
            {([["tous", "Tous"], ["structures", `Structures (${themes.length})`], ["statuts", `Statuts (${statuts.length})`]] as const).map(([valeur, nom]) => (
              <button key={valeur} type="button" aria-pressed={onglet === valeur} onClick={() => setOnglet(valeur)}>{nom}</button>
            ))}
          </div>
          <label className="fp-recherche">
            <Search aria-hidden="true" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un type ou statut…" aria-label="Rechercher un type ou un statut" />
          </label>
        </div>
        <div className="fp-listes">
          {onglet !== "statuts" && section("Type de structure", themes, themeFilter, onSetTheme)}
          {onglet !== "structures" && section("Statut", statuts, statutFilter, onSetStatut)}
        </div>
        <footer className="fp-pied">
          <span><b>{affichees}</b> société{affichees > 1 ? "s" : ""} affichée{affichees > 1 ? "s" : ""}</span>
          <span className="flex items-center gap-2">
            {actifs > 0 && <button type="button" className="fp-reinit" onClick={() => { onSetTheme("all"); onSetStatut("all"); }}>Réinitialiser</button>}
            <button type="button" className="fp-appliquer" onClick={() => setOuvert(false)}>Appliquer</button>
          </span>
        </footer>
      </PopoverContent>
    </Popover>
  );
}

/** « Lundi 30 Novembre 2026 » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}

type Densite = "compact" | "aere";

function SocietesUtilityMenu({
  table,
  onExport,
  onPrint,
  densite,
  onDensite,
}: {
  table: TanstackTable<Societe>;
  onExport: (format: ExportFormat) => void;
  onPrint: () => void;
  densite: Densite;
  onDensite: (densite: Densite) => void;
}) {
  const hideableColumns = table
    .getAllColumns()
    .filter((column) => column.getCanHide() && column.accessorFn);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="shadow-none">
          <Settings2 className="hidden size-3.5 sm:block" />
          <span className="hidden sm:inline">Outils</span>
          <MoreHorizontal className="size-4 sm:hidden" />
          <ChevronDown className="hidden size-3.5 opacity-70 sm:block" />
          <span className="sr-only sm:hidden">Outils de la liste</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Download className="size-4" />
            Exporter
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem onClick={() => onExport("csv")}>
              CSV (.csv)
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onExport("xlsx")}>
              Excel (.xlsx)
            </DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onPrint}>
          <Printer className="size-4" />
          Imprimer
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Settings2 className="size-4" />
            Colonnes
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {hideableColumns.map((column) => (
              <DropdownMenuCheckboxItem
                key={column.id}
                checked={column.getIsVisible()}
                onCheckedChange={(visible) => column.toggleVisibility(visible)}
              >
                {column.columnDef.meta?.label ?? column.id}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <Settings2 className="size-4" />
            Densité des lignes
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {([["compact", "Compacte"], ["aere", "Confortable"]] as const).map(([valeur, libelle]) => (
              <DropdownMenuCheckboxItem key={valeur} checked={densite === valeur} onCheckedChange={() => onDensite(valeur)}>
                {libelle}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Statut d'une société : une pastille ; pour qui peut modifier, un clic ouvre le choix du statut (sans passer par la fiche). */
/** Ligne de total du registre : toutes les sociétés du filtre en cours, pas seulement la page affichée. */
function TotalRegistre({ total, dossiers, retards, className }: { total: number; dossiers: number; retards: number; className?: string }) {
  return (
    <div className={cn("reg-total", className)} aria-label="Total du registre">
      <span className="reg-total__libelle">Total — {total} société{total > 1 ? "s" : ""}</span>
      <span className="reg-total__chiffre"><b>{dossiers}</b> dossier{dossiers > 1 ? "s" : ""}</span>
      <span className={cn("reg-total__chiffre", retards > 0 && "reg-total__chiffre--retard")}><b>{retards}</b> en retard</span>
    </div>
  );
}

function StatutRapide({ societe, modifiable, onChange }: { societe: Societe; modifiable: boolean; onChange: (statut: Statut) => void }) {
  const pastille = <span className="reg-pastille" data-statut={societe.statut}>{STATUT_LABELS[societe.statut]}</span>;
  if (!modifiable) return pastille;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Statut de ${societe.raisonSociale} : ${STATUT_LABELS[societe.statut]}. Modifier`}
          className="reg-pastille-btn"
          onClick={(e) => e.stopPropagation()}
        >
          {pastille}
          <ChevronDown className="size-3 opacity-0 transition-opacity group-hover/ligne:opacity-60" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" onClick={(e) => e.stopPropagation()}>
        {(Object.keys(STATUT_LABELS) as Statut[]).map((statut) => (
          <DropdownMenuItem key={statut} onClick={() => statut !== societe.statut && onChange(statut)}>
            <span className="reg-pastille" data-statut={statut}>{STATUT_LABELS[statut]}</span>
            {statut === societe.statut && <Check className="ml-auto size-4" aria-hidden="true" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SocietesListPage() {
  const navigate = useNavigate();
  const allRows = useSocietes();
  const { isAdmin, isCollaborateur, can, canSeeSociete } = usePermissions();
  const rows = useMemo(
    () => allRows.filter((s) => canSeeSociete(s.id)),
    [allRows, canSeeSociete],
  );
  const canEdit = isAdmin || can("modifierSocietes");
  // Créer ou dupliquer une société : administrateur seulement (le serveur le refuse aux autres).
  const canCreate = isAdmin;
  const canDelete = isAdmin || can("supprimer");

  const addSociete = useData((s) => s.addSociete);
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const updateSociete = useData((s) => s.updateSociete);
  const duplicateSociete = useData((s) => s.duplicateSociete);
  const deleteSocietes = useData((s) => s.deleteSocietes);
  const employes = useData((s) => s.employes);
  const taches = useTaches();
  const isDataLoading = useData((s) => !s.hydrated);
  const voitTaches = isAdmin || isCollaborateur;
  const noeuds = useNoeuds();
  const collectes = useCollectes((state) => state.list);
  const fetchCollectes = useCollectes((state) => state.fetchList);
  // Une seule lecture de la liste des collectes (toutes sociétés) pour les chiffres et la fiche : pas de requête par société.
  useEffect(() => {
    if (voitTaches) void fetchCollectes().catch(() => undefined);
  }, [voitTaches, fetchCollectes]);
  const openTaskCount = useMemo(() => {
    const counts = new Map<string, number>();
    if (!voitTaches) return counts;
    for (const task of taches) {
      if (task.statut !== "termine") {
        counts.set(task.societeId, (counts.get(task.societeId) ?? 0) + 1);
      }
    }
    return counts;
  }, [voitTaches, taches]);
  // « Dossiers en cours » du registre : collectes non terminées, dont celles en retard d'échéance.
  const collectesEnCours = useMemo(() => {
    const map = new Map<string, { enCours: number; enRetard: number }>();
    const aujourdhui = new Date().toISOString().slice(0, 10);
    for (const c of collectes) {
      if (c.statut === "valide" || c.statut === "archive") continue;
      const cur = map.get(c.societeId) ?? { enCours: 0, enRetard: 0 };
      cur.enCours += 1;
      if (c.echeance && c.echeance.slice(0, 10) < aujourdhui) cur.enRetard += 1;
      map.set(c.societeId, cur);
    }
    return map;
  }, [collectes]);
  const dossiersParSociete = useMemo(() => {
    const map = new Map<string, number>();
    for (const noeud of noeuds) {
      if (noeud.type === "dossier" && noeud.societeId) map.set(noeud.societeId, (map.get(noeud.societeId) ?? 0) + 1);
    }
    return map;
  }, [noeuds]);
  // Contact affiché : le responsable de la société (sinon un délégué), avec le nombre de délégués.
  const contactPrincipal = useMemo(() => {
    const map = new Map<string, { nom: string; role: "Responsable" | "Délégué"; delegues: number }>();
    for (const e of employes) {
      if (e.role !== "societe_employe" || !e.societeId) continue;
      const actuel = map.get(e.societeId);
      if (!e.delegue) {
        map.set(e.societeId, { nom: `${e.prenom} ${e.nom}`, role: "Responsable", delegues: actuel?.delegues ?? 0 });
      } else if (!actuel) {
        map.set(e.societeId, { nom: `${e.prenom} ${e.nom}`, role: "Délégué", delegues: 0 });
      } else {
        actuel.delegues += 1;
      }
    }
    return map;
  }, [employes]);
  // Collecte du mois en cours, par société (statuts réels : brouillon, transmise, à corriger, validée).
  const moisCourant = periodeMois(new Date());
  const collecteDuMois = useMemo(() => {
    const map = new Map<string, Collecte>();
    for (const collecte of collectes) {
      if (collecte.statut === "archive" || collecte.periode.trim().toLowerCase() !== moisCourant.toLowerCase()) continue;
      if (!map.has(collecte.societeId)) map.set(collecte.societeId, collecte);
    }
    return map;
  }, [collectes, moisCourant]);
  const moisNom = moisCourant.split(" ")[0].toLowerCase();
  const libelleCollecte = `Collecte ${/^[aeiouhéèêàâîôû]/i.test(moisNom) ? "d'" : "de "}${moisNom}`;
  const [search, setSearch] = useState("");
  const [themeFilter, setThemeFilter] = useState("all");
  const [statutFilter, setStatutFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mobileSelectionMode, setMobileSelectionMode] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Societe | null>(null);
  const [viewing, setViewing] = useState<Societe | null>(null);
  const [viewOpen, setViewOpen] = useState(false);

  const [toDelete, setToDelete] = useState<Societe | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  /** Ce que la suppression définitive effacerait en plus du dossier (factures, honoraires, banque…), lu au serveur à l'ouverture de la confirmation. */
  const [impact, setImpact] = useState<{ id: string; raisonSociale: string; elements: string }[]>([]);
  useEffect(() => {
    const ids = toDelete ? [toDelete.id] : bulkDeleteOpen ? selectedIds : [];
    if (ids.length === 0) {
      setImpact([]);
      return;
    }
    let actuel = true;
    api.post<{ id: string; raisonSociale: string; elements: string }[]>("/societes/impact", { ids }).then(
      (r) => actuel && setImpact(r),
      () => actuel && setImpact([]),
    );
    return () => {
      actuel = false;
    };
  }, [toDelete, bulkDeleteOpen, selectedIds]);
  const detailImpact = impact.length > 0 && (
    <span className="mt-3 block rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-[13px] text-foreground">
      <span className="block font-semibold text-destructive">Seront aussi supprimés, sans retour possible :</span>
      {impact.map((i) => (
        <span key={i.id} className="mt-1 block">
          {impact.length > 1 && <b>{i.raisonSociale} : </b>}
          {i.elements}
        </span>
      ))}
      <span className="mt-1.5 block text-xs text-muted-foreground">Les factures supprimées laissent un trou dans la numérotation.</span>
    </span>
  );

  function startCreate() {
    setEditing(null);
    setFormOpen(true);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((s) => {
      const matchQ =
        !q ||
        [s.raisonSociale, s.rne, s.tva, s.code, s.email]
          .join(" ")
          .toLowerCase()
          .includes(q);
      const matchTheme = themeFilter === "all" || s.theme === themeFilter;
      const matchStatut = statutFilter === "all" || s.statut === statutFilter;
      return matchQ && matchTheme && matchStatut;
    });
  }, [rows, search, themeFilter, statutFilter]);

  const nextCode = useMemo(() => nextSocieteCode(allRows), [allRows]);

  useEffect(() => {
    const accessibleIds = new Set(rows.map((societe) => societe.id));
    setSelectedIds((current) => {
      const next = current.filter((id) => accessibleIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [rows]);

  function clearSelection() {
    setSelectedIds([]);
    setMobileSelectionMode(false);
  }

  async function handleSubmit(values: SocieteFormValues) {
    if (editing) {
      await updateSociete(editing.id, values);
      logJournal("modification", "societe", values.raisonSociale);
      toast.success("Société modifiée", { description: values.raisonSociale });
    } else {
      const creee = await addSociete(values);
      logJournal("creation", "societe", values.raisonSociale);
      toast.success("Société créée", { description: values.raisonSociale });
      // Son arborescence documentaire standard se prépare en arrière-plan : la création de la société n'attend pas, et un compte
      // qui ne peut pas déposer de fichiers ne reçoit aucune erreur.
      if (isAdmin || can("deposerFichiers")) {
        void provisionnerArborescenceSociete({
          noeuds: useData.getState().noeuds,
          addNoeud,
          updateNoeud,
          societeId: creee.id,
          societeLibelle: creee.raisonSociale,
        }).catch(() => undefined);
      }
    }
  }

  function duplicate(s: Societe) {
    duplicateSociete(s.id, nextCode);
    logJournal("duplication", "societe", s.raisonSociale);
    toast.success("Société dupliquée", { description: s.raisonSociale });
  }

  async function confirmDelete() {
    if (!toDelete) return;
    await deleteSocietes([toDelete.id], true);
    logJournal("suppression", "societe", toDelete.raisonSociale);
    setSelectedIds((ids) => ids.filter((id) => id !== toDelete.id));
    toast.success("Société supprimée", { description: toDelete.raisonSociale });
    setToDelete(null);
  }

  async function confirmBulkDelete() {
    const count = selectedIds.length;
    const noms = rows
      .filter((s) => selectedIds.includes(s.id))
      .map((s) => s.raisonSociale);
    await deleteSocietes(selectedIds, true);
    logJournal(
      "suppression",
      "societe",
      `${selectedIds.length} sociétés : ${noms.join(", ")}`,
    );
    toast.success(`${count} sociétés supprimées`);
    clearSelection();
  }

  async function bulkSetTheme(theme: SocieteTheme) {
    const ids = selectedIds;
    await Promise.all(ids.map((id) => updateSociete(id, { theme })));
    logJournal(
      "modification",
      "societe",
      `${ids.length} sociétés — type de structure « ${theme} »`,
    );
    toast.success(
      `Type de structure « ${theme} » appliqué à ${ids.length} société${ids.length > 1 ? "s" : ""}`,
    );
    clearSelection();
  }

  async function bulkSetInactive() {
    const ids = selectedIds;
    await Promise.all(
      ids.map((id) => updateSociete(id, { statut: "inactif" })),
    );
    logJournal(
      "modification",
      "societe",
      `${ids.length} sociétés marquées inactives`,
    );
    toast.success(
      `${ids.length} société${ids.length > 1 ? "s" : ""} marquée${ids.length > 1 ? "s" : ""} inactive${ids.length > 1 ? "s" : ""}`,
    );
    clearSelection();
  }

  function handleExport(format: ExportFormat) {
    const source =
      selectedIds.length > 0
        ? filtered.filter((s) => selectedIds.includes(s.id))
        : filtered;
    exportRows(
      "societes",
      source,
      [
        { header: "Raison sociale", value: (s) => s.raisonSociale },
        { header: "RNE", value: (s) => s.rne },
        { header: "TVA", value: (s) => s.tva },
        { header: "Type de structure", value: (s) => s.theme },
        { header: "Code", value: (s) => s.code },
        { header: "Statut", value: (s) => s.statut },
        { header: "Téléphone", value: (s) => s.telephone },
        { header: "Email", value: (s) => s.email },
        { header: "Adresse", value: (s) => s.adresse },
      ],
      format,
    );
    toast.success(`Export ${format.toUpperCase()} généré`);
  }

  function handlePrint() {
    const source =
      selectedIds.length > 0
        ? filtered.filter((s) => selectedIds.includes(s.id))
        : filtered;
    printTable({
      title: "Liste des sociétés",
      subtitle:
        [
          themeFilter !== "all" && `Type de structure : ${themeFilter}`,
          statutFilter !== "all" && `Statut : ${statutFilter}`,
          search && `Recherche : « ${search} »`,
        ]
          .filter(Boolean)
          .join(" — ") || undefined,
      columns: [
        { header: "Raison sociale", value: (s) => s.raisonSociale },
        { header: "RNE", value: (s) => s.rne },
        { header: "TVA", value: (s) => s.tva },
        { header: "Type de structure", value: (s) => s.theme },
        { header: "Code", value: (s) => s.code },
        { header: "Statut", value: (s) => s.statut },
        { header: "Téléphone", value: (s) => s.telephone },
        { header: "Email", value: (s) => s.email },
      ],
      rows: source,
    });
  }

  function openView(s: Societe) {
    setViewing(s);
    setViewOpen(true);
  }

  function societeMenuActions(s: Societe) {
    return [
      {
        icon: Eye,
        label: "Voir la fiche",
        onClick: () => openView(s),
      },
      {
        icon: FolderOpen,
        label: "Mes dossiers",
        onClick: () => navigate(`/structuration?societe=${s.id}`),
      },
      ...(canCreate ? [{ icon: Copy, label: "Dupliquer", onClick: () => duplicate(s) }] : []),
      ...(canEdit
        ? [
            {
              icon: Pencil,
              label: "Modifier",
              onClick: () => {
                setEditing(s);
                setFormOpen(true);
              },
            },
          ]
        : []),
      ...(canDelete
        ? [
            {
              icon: Trash2,
              label: "Supprimer",
              destructive: true,
              onClick: () => setToDelete(s),
            },
          ]
        : []),
    ];
  }

  // Dossiers en cours et retards d'une société (mêmes sources que l'ancienne colonne « Dossiers en cours »).
  const dossiersDe = (s: Societe) => (voitTaches ? collectesEnCours.get(s.id)?.enCours ?? 0 : dossiersParSociete.get(s.id) ?? 0);
  const retardDe = (s: Societe) => (voitTaches ? collectesEnCours.get(s.id)?.enRetard ?? 0 : 0);
  const totalDossiers = filtered.reduce((n, s) => n + dossiersDe(s), 0);
  const totalRetards = filtered.reduce((n, s) => n + retardDe(s), 0);

  const columns: ColumnDef<Societe>[] = [
    {
      id: "selection",
      enableHiding: false,
      enableSorting: false,
      header: ({ table }) => {
        const pageIds = table.getRowModel().rows.map((row) => row.original.id);
        const allSelected =
          pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
        const someSelected = pageIds.some((id) => selectedIds.includes(id));
        return (
          <Checkbox
            checked={
              allSelected ? true : someSelected ? "indeterminate" : false
            }
            onCheckedChange={() =>
              setSelectedIds(
                allSelected
                  ? selectedIds.filter((id) => !pageIds.includes(id))
                  : [...new Set([...selectedIds, ...pageIds])],
              )
            }
            aria-label="Sélectionner la page"
          />
        );
      },
      cell: ({ row }) => (
        <Checkbox
          checked={selectedIds.includes(row.original.id)}
          onCheckedChange={() =>
            setSelectedIds((ids) =>
              ids.includes(row.original.id)
                ? ids.filter((id) => id !== row.original.id)
                : [...ids, row.original.id],
            )
          }
          onClick={(event) => event.stopPropagation()}
          aria-label={`Sélectionner ${row.original.raisonSociale}`}
        />
      ),
      meta: {
        headerClassName: "w-10",
        cellClassName: "w-10",
      },
    },
    {
      id: "raisonSociale",
      accessorFn: (societe) => societe.raisonSociale.toLowerCase(),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Société" />
      ),
      cell: ({ row }) => (
        <span className="reg-nom">{row.original.raisonSociale}</span>
      ),
      meta: { label: "Société", icon: Building2, headerClassName: "w-[26%]" },
    },
    {
      id: "code",
      accessorFn: (societe) => societe.code,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Code" />,
      cell: ({ row }) => <span className="reg-code">{row.original.code}</span>,
      meta: { label: "Code", icon: CircleDot, headerClassName: "w-[90px]" },
    },
    {
      id: "rne",
      accessorFn: (societe) => societe.rne,
      header: ({ column }) => <DataTableColumnHeader column={column} title="RNE" />,
      cell: ({ row }) => <span className="reg-code">{row.original.rne || "—"}</span>,
      meta: { label: "RNE", icon: CircleDot, headerClassName: "w-[125px]" },
    },
    {
      id: "type",
      accessorFn: (societe) => societe.theme,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Type" />,
      cell: ({ row }) => <span className="reg-texte">{row.original.theme}</span>,
      meta: { label: "Type", icon: Building2, headerClassName: "w-[145px]" },
    },
    {
      id: "tva",
      accessorFn: (societe) => societe.tva,
      header: ({ column }) => <DataTableColumnHeader column={column} title="TVA" />,
      cell: ({ row }) => <span className="reg-texte">{row.original.tva || "—"}</span>,
      meta: { label: "TVA", icon: CircleDot, headerClassName: "w-[90px]" },
    },
    {
      id: "contactCle",
      accessorFn: (societe) => contactPrincipal.get(societe.id)?.nom.toLowerCase() ?? "",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Contact" />
      ),
      cell: ({ row }) => {
        const contact = contactPrincipal.get(row.original.id);
        if (!contact) {
          return <span className="text-xs text-muted-foreground">Aucun contact</span>;
        }
        return (
          <div className="min-w-0">
            <p className="societes-ledger-contact truncate text-[13px] font-medium text-foreground">{contact.nom}</p>
            <p className="societes-ledger-meta truncate whitespace-nowrap text-[11px] text-muted-foreground">
              {contact.role}
              {contact.delegues > 0 && ` · ${contact.delegues} délégué${contact.delegues > 1 ? "s" : ""}`}
            </p>
          </div>
        );
      },
      meta: { label: "Contact", icon: User, headerClassName: "w-[190px]" },
    },
    {
      id: "collecteMois",
      accessorFn: (societe) => collecteDuMois.get(societe.id)?.statut ?? "",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title={libelleCollecte} />
      ),
      cell: ({ row }) => {
        if (!voitTaches) return <span className="text-xs text-muted-foreground">—</span>;
        const collecte = collecteDuMois.get(row.original.id);
        if (!collecte) return <span className="whitespace-nowrap text-xs text-muted-foreground">Aucune collecte</span>;
        const style: Record<string, string> = {
          brouillon: "border border-border bg-muted/60 text-muted-foreground",
          transmis: "bg-primary/10 text-primary",
          a_corriger: "bg-destructive/10 text-destructive",
          valide: "bg-success/10 text-success",
        };
        const libelle: Record<string, string> = { transmis: "Transmise", valide: "Validée" };
        const icone = { brouillon: Pencil, transmis: Send, a_corriger: AlertCircle, valide: CheckCircle2 }[collecte.statut as "brouillon" | "transmis" | "a_corriger" | "valide"] ?? Pencil;
        const Icone = icone;
        return (
          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded px-2 py-0.5 text-xs font-bold", style[collecte.statut])}>
            <Icone className="size-3.5 shrink-0" aria-hidden="true" />
            {libelle[collecte.statut] ?? COLLECTE_STATUT_LABELS[collecte.statut]}
          </span>
        );
      },
      meta: { label: libelleCollecte, icon: ClipboardList, headerClassName: "w-[270px]" },
    },
    {
      id: "tachesOuvertes",
      accessorFn: (societe) => openTaskCount.get(societe.id) ?? 0,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Tâches" />
      ),
      cell: ({ row }) => {
        if (!voitTaches) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }
        const count = openTaskCount.get(row.original.id) ?? 0;
        return (
          <span className={cn("text-[13px] font-bold tabular-nums", count === 0 ? "font-normal text-muted-foreground/50" : "text-primary")}>
            {count}
          </span>
        );
      },
      meta: { label: "Tâches", icon: ListChecks, headerClassName: "w-[90px] text-right", cellClassName: "text-right" },
    },
    {
      id: "dossiers",
      accessorFn: (societe) => dossiersDe(societe),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Dossiers" />
      ),
      cell: ({ row }) => {
        const n = dossiersDe(row.original);
        return <span className={cn("reg-num", n === 0 && "reg-num--zero")}>{n}</span>;
      },
      meta: { label: "Dossiers", icon: FolderOpen, headerClassName: "w-[90px] text-right reg-col-num", cellClassName: "text-right reg-col-num" },
    },
    {
      id: "enRetard",
      accessorFn: (societe) => retardDe(societe),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="En retard" />
      ),
      cell: ({ row }) => {
        const n = retardDe(row.original);
        return n > 0 ? <span className="reg-num reg-num--retard">{n}</span> : <span className="reg-num reg-num--zero">—</span>;
      },
      meta: { label: "En retard", icon: AlertCircle, headerClassName: "w-[90px] text-right reg-col-num", cellClassName: "text-right reg-col-num" },
    },
    {
      accessorKey: "statut",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Statut" />
      ),
      cell: ({ row }) => (
        <StatutRapide
          societe={row.original}
          modifiable={canEdit}
          onChange={(statut) => {
            void updateSociete(row.original.id, { statut }).then(() => toast.success(`Statut : ${STATUT_LABELS[statut]}`, { description: row.original.raisonSociale }));
          }}
        />
      ),
      meta: { label: "Statut", icon: CircleDot, headerClassName: "w-[110px]" },
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => null,
      cell: ({ row }) => {
        const s = row.original;
        return (
          <div
            className="flex items-center justify-end gap-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <button type="button" className="reg-ouvrir" onClick={() => openView(s)} aria-label={`Ouvrir la fiche de ${s.raisonSociale}`}>
              Ouvrir
            </button>
            <LedgerRowMenu actions={societeMenuActions(s)} />
          </div>
        );
      },
      meta: {
        headerClassName: "w-[120px]",
        cellClassName: "w-[120px]",
      },
    },
  ];

  const pageSize = useOperationalPageSize(10);
  const table = useDataTable({
    columns,
    data: filtered,
    getRowId: (societe) => societe.id,
    initialSorting: [{ id: "raisonSociale", desc: false }],
    pageSize,
    initialColumnVisibility: { contactCle: false, collecteMois: false, tachesOuvertes: false },
    resetKey: `${search}\u0000${themeFilter}\u0000${statutFilter}`,
  });
  const emptyMessage =
    rows.length === 0
      ? canEdit
        ? "Aucune société enregistrée."
        : "Aucune société accessible."
      : "Aucune société ne correspond à votre recherche ou à vos filtres.";

  const isMobileSelectionActive = mobileSelectionMode || selectedIds.length > 0;

  const [densite, setDensite] = useState<Densite>(() => {
    try {
      return window.localStorage.getItem("societes:densite") === "aere" ? "aere" : "compact";
    } catch {
      return "compact";
    }
  });
  const changerDensite = (valeur: Densite) => {
    setDensite(valeur);
    try {
      window.localStorage.setItem("societes:densite", valeur);
    } catch {
      /* stockage bloqué : le choix n'est pas gardé */
    }
  };
  // Onglets de statut, au même niveau que la recherche (une seule barre d'outils au lieu de deux rangées).
  const onglets = (
    <div className="reg-seg" role="tablist" aria-label="Statut des sociétés">
      {([["all", "Toutes", rows.length], ["actif", "Actives", rows.filter((x) => x.statut === "actif").length], ["en_attente", "En attente", rows.filter((x) => x.statut === "en_attente").length]] as const).map(([valeur, libelle, n]) => (
        <button key={valeur} type="button" role="tab" aria-selected={statutFilter === valeur} onClick={() => setStatutFilter(valeur)}>
          {libelle} <span>{n}</span>
        </button>
      ))}
    </div>
  );


  return (
    <OperationalLedgerPage
      className={cn(
        "societes-ledger-page entete-module flex-1",
        densite === "compact" ? "societes-dense" : "societes-aere",
        canEdit && !isMobileSelectionActive && "ledger-fab-clearance lg:pb-0",
        selectedIds.length > 0 && "ledger-selection-clearance lg:pb-0",
      )}
    >
      {/* Bandeau et tableau forment UN bloc : même cadre, même ombre, aucun espace entre eux. */}
      <div className="flex flex-col gap-4">
      <PageHeaderBar
        presentation="cartes"
        className="max-lg:hidden"
        title="Sociétés"
        eyebrow={dateDuJour()}
        eyebrowSuite={`${rows.length} dossier${rows.length > 1 ? "s" : ""} client${rows.length > 1 ? "s" : ""} · ${isAdmin ? "registre du cabinet" : "sociétés auxquelles vous avez accès"}`}
        description="Répertoire central des entreprises suivies — statut juridique, RNE, dossiers en cours et accès direct au suivi des déclarations."
        metrics={[
          { label: "Sociétés", value: rows.length, icon: Building2, onSelect: () => setStatutFilter("all"), active: statutFilter === "all" },
          { label: "Actives", value: rows.filter((x) => x.statut === "actif").length, icon: CircleCheck, tone: "success", onSelect: () => setStatutFilter(statutFilter === "actif" ? "all" : "actif"), active: statutFilter === "actif" },
          { label: "En retard", value: rows.filter((x) => retardDe(x) > 0).length, icon: AlertCircle, tone: "warning" },
        ]}
        action={canCreate ? { label: "Nouvelle société", onClick: startCreate } : undefined}
        exerciceSocieteId={null}
      />

      <LedgerWorkSurface className="societes-ledger-surface">
      {selectedIds.length === 0 && (
        <OperationalLedgerToolbar
          label="Outils du registre des sociétés"
          search={
            <div className="flex min-w-0 items-center gap-3">
              {onglets}
              <div className="fp-barre-recherche">
                <span className="fp-barre-recherche__icone" aria-hidden="true"><Search /></span>
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une société, un code ou un RNE…" aria-label="Rechercher une société" />
                <SocietesFiltrePanel rows={rows} affichees={filtered.length} themeFilter={themeFilter} statutFilter={statutFilter} onSetTheme={setThemeFilter} onSetStatut={setStatutFilter} />
              </div>
            </div>
          }
          resultCount={!isDataLoading ? `${filtered.length} société${filtered.length > 1 ? "s" : ""}` : undefined}
          tools={<>
            <SocietesUtilityMenu
              table={table}
              onExport={handleExport}
              onPrint={handlePrint}
              densite={densite}
              onDensite={changerDensite}
            />
          </>}
        />
      )}

      {!isMobileSelectionActive && (
        <div className="soc-m lg:hidden" role="toolbar" aria-label="Recherche et filtres du registre des sociétés" data-tour="page-search-mobile">
          <div className="soc-m-recherche">
            <span className="soc-m-recherche__icone" aria-hidden="true"><Search /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher une société…" aria-label="Rechercher une société" />
            <span className="soc-m-recherche__sep" aria-hidden="true" />
            <SocietesFiltrePanel rows={rows} affichees={filtered.length} themeFilter={themeFilter} statutFilter={statutFilter} onSetTheme={setThemeFilter} onSetStatut={setStatutFilter} />
          </div>
          <div className="soc-m-tuiles">
            <button type="button" className="soc-m-tuile" aria-pressed={statutFilter === "all"} onClick={() => setStatutFilter("all")}>
              <b>{rows.length}</b>
              <span>Dossiers</span>
            </button>
            <button type="button" className="soc-m-tuile is-vert" aria-pressed={statutFilter === "actif"} onClick={() => setStatutFilter(statutFilter === "actif" ? "all" : "actif")}>
              <b>{rows.filter((x) => x.statut === "actif").length}</b>
              <span>Actives</span>
            </button>
            <div className="soc-m-tuile is-rouge">
              <b>{rows.filter((x) => retardDe(x) > 0).length}</b>
              <span>En retard</span>
            </div>
          </div>
          <div className="soc-m-compte">
            <span>{isDataLoading ? "Chargement…" : `${filtered.length} société${filtered.length > 1 ? "s" : ""}`}</span>
            <button type="button" className="soc-m-lien" onClick={() => setMobileSelectionMode(true)}>Sélectionner</button>
            <button type="button" className="soc-m-export" onClick={() => handleExport("csv")} disabled={filtered.length === 0}>
              <Download aria-hidden="true" />
              Exporter CSV
            </button>
          </div>
        </div>
      )}

      <div className="societes-ledger-register">

      {isMobileSelectionActive && <OperationalMobileHeader>
        <div className="min-w-0 flex-1">
          <h2>
            <DataTableColumnHeader
              column={table.getColumn("raisonSociale")!}
              title="Registre client"
              className="h-7 text-[11px] font-bold uppercase tracking-[0.12em] text-primary"
            />
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {isMobileSelectionActive ? (
            <>
              <span className="max-w-24 truncate text-xs font-semibold text-foreground">
                {selectedIds.length} sélectionnée{selectedIds.length === 1 ? "" : "s"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shadow-none"
                onClick={clearSelection}
              >
                Annuler
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shadow-none"
                onClick={() => setMobileSelectionMode(true)}
              >
                Sélectionner
              </Button>
              <SocietesUtilityMenu
                table={table}
                onExport={handleExport}
                onPrint={handlePrint}
                densite={densite}
                onDensite={changerDensite}
              />
            </>
          )}
        </div>
      </OperationalMobileHeader>}

      {selectedIds.length > 0 && (
        <div className="ledger-selection-strip hidden items-center justify-between gap-4 px-3 py-1.5 lg:flex">
          <span className="text-sm font-semibold">
            {selectedIds.length} société{selectedIds.length > 1 ? "s" : ""}{" "}
            sélectionnée{selectedIds.length > 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-primary hover:bg-primary/5 hover:text-primary"
              onClick={() => handleExport("xlsx")}
            >
              Exporter
            </Button>
            {canEdit && (
              <BulkActionsMenu
                onSetTheme={(theme) => void bulkSetTheme(theme)}
                onSetInactive={() => void bulkSetInactive()}
              />
            )}
            {canDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setBulkDeleteOpen(true)}
              >
                Supprimer
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-primary hover:bg-primary/5 hover:text-primary"
              onClick={clearSelection}
            >
              Annuler
            </Button>
          </div>
        </div>
      )}

      <div>
        <DataTable
          className="ledger-work-table societes-ledger-table bg-transparent [&>div:last-child]:space-y-0"
          desktopDensity="ledger"
          desktopVariant="register"
          showSelectionHeader
          table={table}
          emptyMessage={emptyMessage}
          isLoading={isDataLoading}
          footer={<><TotalRegistre className="hidden lg:flex" total={filtered.length} dossiers={totalDossiers} retards={totalRetards} /><OperationalLedgerFooter table={table} itemLabel="sociétés" /></>}
          getRowClassName={(row) =>
            cn(
              `ledger-row--${row.original.statut} group/ligne`,
              selectedIds.includes(row.original.id) && "bg-accent/[0.14] hover:bg-accent/[0.18]",
            )
          }
          onRowClick={(row) => openView(row.original)}
          mobileRow={(row) => {
            const s = row.original;
            const selected = selectedIds.includes(s.id);
            const dossiers = dossiersDe(s);
            const retards = retardDe(s);
            return (
              <article
                data-state={selected ? "selected" : undefined}
                className="soc-carte"
              >
                <div className="soc-carte__tete">
                  {isMobileSelectionActive && (
                    <Checkbox
                      checked={selected}
                      onCheckedChange={() =>
                        setSelectedIds((ids) => (selected ? ids.filter((id) => id !== s.id) : [...ids, s.id]))
                      }
                      aria-label={`Sélectionner ${s.raisonSociale}`}
                      className="mt-1 shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="soc-carte__nom">{s.raisonSociale}</h3>
                    <p className="soc-carte__type">{s.theme}</p>
                  </div>
                  <span className={cn("soc-carte__statut", `is-${s.statut}`)}>
                    {s.statut === "actif" ? <CircleCheck aria-hidden="true" /> : <CircleDot aria-hidden="true" />}
                    {STATUT_LABELS[s.statut]}
                  </span>
                  {!isMobileSelectionActive && <LedgerRowMenu actions={societeMenuActions(s)} />}
                </div>
                <dl className="soc-carte__infos">
                  <div><dt>Code client</dt><dd className="font-mono">{s.code || "—"}</dd></div>
                  <div><dt>Matricule RNE</dt><dd className="font-mono">{s.rne || "—"}</dd></div>
                  <div><dt>Code TVA</dt><dd className="font-mono">{s.tva || "—"}</dd></div>
                  {voitTaches && (
                    <div>
                      <dt>Déclaration</dt>
                      {(() => {
                        const collecte = collecteDuMois.get(s.id);
                        if (!collecte) return <dd className="text-muted-foreground">Aucune collecte</dd>;
                        const libelle: Record<string, string> = { transmis: "Transmise", valide: "Validée" };
                        return <dd className={cn("soc-carte__decl", `is-${collecte.statut}`)}>{libelle[collecte.statut] ?? COLLECTE_STATUT_LABELS[collecte.statut as keyof typeof COLLECTE_STATUT_LABELS] ?? collecte.statut}</dd>;
                      })()}
                    </div>
                  )}
                </dl>
                <div className="soc-carte__pied">
                  <span className="soc-carte__dossiers">Dossiers : <b>{dossiers}</b></span>
                  {retards > 0 && (
                    <span className="soc-carte__retard"><TriangleAlert aria-hidden="true" />{retards} en retard</span>
                  )}
                  {!isMobileSelectionActive && (
                    <button type="button" className="soc-carte__ouvrir" onClick={() => openView(s)} aria-label={`Ouvrir ${s.raisonSociale}`}>
                      Ouvrir
                      <ChevronRight aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          }}
        />
      </div>
      {!isDataLoading && filtered.length > 0 && (
        <OperationalMobilePagination table={table} itemLabel="sociétés" />
      )}
      </div>
      </LedgerWorkSurface>
      </div>

      {canCreate && !isMobileSelectionActive && (
        <button type="button" data-tour="page-primary-action" className="soc-fab lg:hidden" onClick={startCreate}>
          <Plus aria-hidden="true" />
          Nouvelle société
        </button>
      )}

      {isMobileSelectionActive && selectedIds.length > 0 && (
        <div className="mobile-selection-bar fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-2 border-t border-primary/20 bg-card px-3 py-2 shadow-pop lg:hidden">
          <span className="min-w-0 truncate text-xs font-semibold text-foreground">
            {selectedIds.length} sélectionnée{selectedIds.length > 1 ? "s" : ""}
          </span>
          <div className="flex shrink-0 items-center gap-1">
            {canEdit && (
              <BulkActionsMenu
                onExport={() => handleExport("xlsx")}
                onSetTheme={(theme) => void bulkSetTheme(theme)}
                onSetInactive={() => void bulkSetInactive()}
              />
            )}
            {canDelete && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-destructive shadow-none hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setBulkDeleteOpen(true)}
              >
                Supprimer
              </Button>
            )}
          </div>
        </div>
      )}

      <SocieteFormSheet
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        societe={editing}
        nextCode={nextCode}
        onSubmit={handleSubmit}
      />

      <SocieteViewSheet
        open={viewOpen}
        onOpenChange={setViewOpen}
        societe={viewing}
        onEdit={(societe) => {
          setViewOpen(false);
          setEditing(societe);
          setFormOpen(true);
        }}
        onOpenDossiers={(societe) => {
          setViewOpen(false);
          navigate(`/structuration?societe=${societe.id}`);
        }}
        onCreerCollecte={(societe) => {
          setViewOpen(false);
          navigate(`/collectes?nouvelle=${societe.id}`);
        }}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer cette société ?"
        description={
          <>
            La société{" "}
            <span className="font-medium text-foreground">
              {toDelete?.raisonSociale}
            </span>{" "}
            et ses accès seront définitivement supprimés. Cette action est
            irréversible.
            {detailImpact}
          </>
        }
        confirmPhrase={toDelete?.code}
        confirmLabel="Supprimer définitivement"
        onConfirm={confirmDelete}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Supprimer ${selectedIds.length} sociétés ?`}
        description={<>Toutes les sociétés sélectionnées et leurs accès seront définitivement supprimés.{detailImpact}</>}
        confirmPhrase={`SUPPRIMER ${selectedIds.length}`}
        confirmLabel="Supprimer définitivement"
        onConfirm={confirmBulkDelete}
      />
    </OperationalLedgerPage>
  );
}
