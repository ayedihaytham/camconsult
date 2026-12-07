import { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import {
  Building2,
  CircleDot,
  Copy,
  Eye,
  KeyRound,
  MonitorSmartphone,
  MoreHorizontal,
  Pencil,
  ShieldCheck,
  ListChecks,
  Trash2,
  User,
  X,
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Download,
  FileSpreadsheet,
  FileText,
  Search,
  UserCheck,
  Users,
} from "lucide-react";
import { useAuth } from "@/store/auth";
import { DataTable } from "@/components/data-table/DataTable";
import { DataTableColumnHeader } from "@/components/data-table/DataTableColumnHeader";
import { useDataTable } from "@/components/data-table/useDataTable";
import { useOperationalPageSize } from "@/components/data-table/useOperationalPageSize";
import { LedgerRowMenu } from "@/components/ledger/LedgerRowMenu";
import { LedgerRowIcons } from "@/components/ledger/LedgerRowIcons";
import { OperationalFab } from "@/components/ledger/OperationalFab";
import { StatutDot } from "@/components/ledger/StatusDot";
import { LedgerSearchFilter } from "@/components/ledger/LedgerSearchFilter";
import {
  LedgerWorkSurface,
  OperationalLedgerPage,
  OperationalLedgerFooter,
  OperationalMobileHeader,
  OperationalMobilePagination,
  OperationalMobileUtility,
} from "@/components/ledger/OperationalLedgerLayout";
import { STATUT_LABELS } from "@/components/common/badges";
import type { RowAction } from "@/components/common/RowActions";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { exportRows, type ExportFormat } from "@/lib/export";
import { printTable } from "@/lib/print";
import { cn, initials } from "@/lib/utils";
import { employeNomComplet } from "@/data/employes";
import { usePermissions } from "@/hooks/usePermissions";
import { logJournal } from "@/store/journal";
import {
  useData,
  useCollaborateurs,
  useSocietes,
  useTaches,
  defaultPermissions,
  PERMISSION_LABELS,
} from "@/store/data";
import type { Employe, EmployeType, PermissionKey, Statut } from "@/types";
import { EmployeFormSheet, type EmployeFormValues } from "./EmployeFormSheet";
import { EmployeAccesSheet } from "./EmployeAccesSheet";
import { LienAccesDialog, type LienAcces } from "@/components/common/LienAccesDialog";
import { AppareilsEmployeDialog } from "@/components/auth/AppareilsConnectes";
import { api, ApiError } from "@/lib/api";
import type { EmailEnvoi } from "@/types";
import { EmployeViewSheet } from "./EmployeViewSheet";
import { EmployeTableauDialog } from "./EmployeTableauDialog";
import "../societes/societes-registre.css";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import {
  allowedPermissionCount,
  assignmentPreview,
  openTasksByCollaborator,
  societyNameMap,
} from "./teamLedger";

const TYPES: EmployeType[] = [
  "Comptable",
  "Assistant",
  "Stagiaire",
  "Gestionnaire de paie",
];
const PERMISSION_TOTAL = Object.keys(PERMISSION_LABELS).length;
const TRIS: [string, string][] = [["nom", "Collaborateur"], ["perimetre", "Périmètre"], ["taches", "Tâches ouvertes"], ["acces", "Accès"], ["statut", "Statut"]];

const TEINTE_TYPE: Record<string, string> = {
  Comptable: "bg-muted text-primary",
  Assistant: "bg-border text-info",
  Stagiaire: "bg-success/10 text-success",
  "Gestionnaire de paie": "bg-warning/10 text-warning",
};
const PASTILLE_STATUT: Record<Statut, string> = {
  actif: "border-success/60 bg-success/10 text-success",
  en_attente: "border-warning/25 bg-ivoire text-warning",
  inactif: "border-border bg-muted text-muted-foreground",
};

/** « Mardi 1 Décembre 2026 » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}

/** Carte d'un collaborateur : identité, statut, rôle, dossiers, tâches ouvertes et sociétés suivies. */
function CarteCollaborateur({ employe: e, societes, taches, choisi, onChoisir, onOuvrir, actions }: {
  employe: Employe;
  societes: string;
  taches: number;
  choisi: boolean;
  onChoisir: () => void;
  onOuvrir: () => void;
  actions: RowAction[];
}) {
  const nb = e.societesAssignees.length;
  return (
    <article className={cn("equipe-carte", choisi && "is-choisi")} aria-label={employeNomComplet(e)} onClick={onOuvrir}>
      <header className="equipe-carte__tete">
        <span className="equipe-carte__mono" aria-hidden="true">{initials(employeNomComplet(e))}</span>
        <div className="min-w-0 flex-1">
          <h3>{employeNomComplet(e)}</h3>
          <p>{e.email}</p>
        </div>
        <span className={cn("equipe-carte__statut", PASTILLE_STATUT[e.statut])}>
          <i aria-hidden="true" />
          {STATUT_LABELS[e.statut]}
        </span>
        <span onClick={(ev) => ev.stopPropagation()} className="equipe-carte__case">
          <Checkbox checked={choisi} onCheckedChange={onChoisir} aria-label={`Sélectionner ${employeNomComplet(e)}`} />
        </span>
      </header>
      <dl className="equipe-carte__infos">
        <div>
          <dt>Rôle</dt>
          <dd><span className={cn("equipe-carte__role", TEINTE_TYPE[e.type] ?? "bg-muted text-primary")} title={e.type}>{e.type}</span></dd>
        </div>
        <div>
          <dt>Dossiers</dt>
          <dd>{nb} société{nb > 1 ? "s" : ""}</dd>
        </div>
        <div>
          <dt>Tâches</dt>
          <dd className={taches > 0 ? "text-destructive" : "text-faint"}>{taches > 0 ? `${taches} ouverte${taches > 1 ? "s" : ""}` : "Aucune"}</dd>
        </div>
      </dl>
      {e.doitChangerMotDePasse && <p className="equipe-carte__alerte">Doit changer son mot de passe</p>}
      <footer className="equipe-carte__pied" onClick={(ev) => ev.stopPropagation()}>
        <span className="min-w-0 flex-1 truncate" title={societes}>{societes || "Aucune société assignée"}</span>
        <LedgerRowMenu actions={actions} />
        <button type="button" className="equipe-carte__ouvrir" onClick={onOuvrir}>
          Ouvrir
          <ArrowUpRight aria-hidden="true" />
        </button>
      </footer>
    </article>
  );
}

function TeamMonogram({
  employe,
  size = "mobile",
}: {
  employe: Employe;
  size?: "mobile" | "ledger";
}) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg border border-primary/12 bg-primary/[0.06] font-bold tracking-wide text-primary",
        size === "ledger" ? "size-8 text-[10px]" : "size-9 text-[11px]",
      )}
      aria-hidden
    >
      {initials(employeNomComplet(employe))}
    </span>
  );
}

function BulkActions({
  disabled = false,
  onExport,
  onType,
  onInactive,
}: {
  disabled?: boolean;
  onExport: () => void;
  onType: (type: EmployeType) => void;
  onInactive: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          className="text-primary shadow-none hover:bg-primary/5 hover:text-primary"
        >
          Actions <span aria-hidden>⌄</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onExport}>
          Exporter la sélection
        </DropdownMenuItem>
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>Assigner un type</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            {TYPES.map((type) => (
              <DropdownMenuItem key={type} onClick={() => onType(type)}>
                {type}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem onClick={onInactive}>
          Marquer inactif
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MobileCollaboratorRow({
  employe,
  assignedPreview,
  openTasks,
  selecting,
  selected,
  onSelect,
  onOpen,
  menuActions,
}: {
  employe: Employe;
  assignedPreview: string;
  openTasks: number;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
  onOpen: () => void;
  menuActions: RowAction[];
}) {
  const assigned = employe.societesAssignees.length;
  return (
    <article
      data-state={selected ? "selected" : undefined}
      className="relative min-w-0 border-b border-border/80 px-3 py-3 sm:px-1 data-[state=selected]:bg-ivoire data-[state=selected]:before:absolute data-[state=selected]:before:inset-y-1 data-[state=selected]:before:left-0 data-[state=selected]:before:w-0.5 data-[state=selected]:before:bg-accent"
    >
      <div className="flex min-w-0 items-start gap-2.5">
        {selecting && (
          <Checkbox
            checked={selected}
            onCheckedChange={onSelect}
            aria-label={`Sélectionner ${employeNomComplet(employe)}`}
            className="mt-2 shrink-0"
          />
        )}
        <TeamMonogram employe={employe} />
        <div className="min-w-0 flex-1">
          {selecting ? (
            <p className="break-words text-sm font-semibold text-foreground">
              {employeNomComplet(employe)}
            </p>
          ) : (
            <button
              type="button"
              onClick={onOpen}
              className="block max-w-full break-words text-left text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {employeNomComplet(employe)}
            </button>
          )}
          <p className="text-xs text-muted-foreground">{employe.type}</p>
          <p
            className="truncate text-[11px] text-muted-foreground"
            title={employe.email}
          >
            {employe.email}
          </p>
          {employe.doitChangerMotDePasse && (
            <span className="mt-0.5 inline-block rounded-full bg-warning/12 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
              Doit changer son mot de passe
            </span>
          )}
        </div>
        {!selecting && (
          <div className="shrink-0">
            <LedgerRowMenu actions={menuActions} />
          </div>
        )}
      </div>
      <div
        className={cn(
          "mt-2 min-w-0 text-xs text-muted-foreground",
          selecting ? "pl-[66px]" : "pl-[46px]",
        )}
      >
        <p className="truncate" title={assignedPreview}>
          {assigned} société{assigned === 1 ? "" : "s"} · {openTasks} tâche
          {openTasks === 1 ? "" : "s"} ouverte{openTasks === 1 ? "" : "s"}
        </p>
        <div className="mt-1.5 flex min-w-0 items-center justify-between gap-2">
          <span className="truncate text-[11px]">
            {allowedPermissionCount(employe)}/{PERMISSION_TOTAL} droits actifs
          </span>
          <StatutDot statut={employe.statut} />
        </div>
      </div>
    </article>
  );
}

export function EmployesListPage() {
  const { isAdmin } = usePermissions();
  const rows = useCollaborateurs();
  const cabinetNom = useAuth((st) => st.session?.cabinetNom ?? "");
  const societes = useSocietes();
  const taches = useTaches();
  const isDataLoading = useData((s) => !s.hydrated);
  const addEmploye = useData((s) => s.addEmploye);
  const updateEmploye = useData((s) => s.updateEmploye);
  const duplicateEmploye = useData((s) => s.duplicateEmploye);
  const deleteEmployes = useData((s) => s.deleteEmployes);
  const setEmployeAcces = useData((s) => s.setEmployeAcces);
  const [search, setSearch] = useState("");
  /** Collaborateur ouvert avec « Ouvrir » : tableau de ses actions. */
  const [tableauDe, setTableauDe] = useState<Employe | null>(null);
  const [typeFilter, setTypeFilter] = useState("all");
  const [statutFilter, setStatutFilter] = useState("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mobileSelectionMode, setMobileSelectionMode] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Employe | null>(null);
  const [accesOpen, setAccesOpen] = useState(false);
  const [lienAcces, setLienAcces] = useState<LienAcces | null>(null);
  const [appareilsDe, setAppareilsDe] = useState<{ id: string; nom: string } | null>(null);
  const [accesTarget, setAccesTarget] = useState<Employe | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const [viewing, setViewing] = useState<Employe | null>(null);
  const [toDelete, setToDelete] = useState<Employe | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const societyNames = useMemo(() => societyNameMap(societes), [societes]);
  const openTaskCounts = useMemo(
    () => openTasksByCollaborator(taches),
    [taches],
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return rows.filter(
      (e) =>
        (!query ||
          [e.prenom, e.nom, e.identifiant, e.email, e.type]
            .join(" ")
            .toLocaleLowerCase()
            .includes(query)) &&
        (typeFilter === "all" || e.type === typeFilter) &&
        (statutFilter === "all" || e.statut === statutFilter),
    );
  }, [rows, search, typeFilter, statutFilter]);

  useEffect(() => {
    const valid = new Set(rows.map((e) => e.id));
    setSelectedIds((ids) =>
      ids.every((id) => valid.has(id))
        ? ids
        : ids.filter((id) => valid.has(id)),
    );
  }, [rows]);

  function clearSelection() {
    setSelectedIds([]);
    setMobileSelectionMode(false);
  }
  function toggleSelected(id: string) {
    setSelectedIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );
  }
  function startCreate() {
    setEditing(null);
    setFormOpen(true);
  }
  function openView(e: Employe) {
    setViewing(e);
    setViewOpen(true);
  }
  async function handleSubmit(values: EmployeFormValues) {
    const nom = `${values.prenom} ${values.nom}`;
    if (editing) {
      // Attendu : un échec garde la fenêtre ouverte (la saisie reste) et n'annonce pas de succès.
      await updateEmploye(editing.id, values);
      logJournal("modification", "employe", nom);
      toast.success("Collaborateur modifié", { description: nom });
    } else {
      const cree = await addEmploye({
        ...values,
        role: isAdmin ? values.role : "collaborateur",
        permissions: defaultPermissions(values.type),
      });
      logJournal("creation", "employe", nom);
      toast.success("Collaborateur créé", { description: nom });
      if (cree?.lienAcces) setLienAcces({ nom, lien: cree.lienAcces, emailEnvoi: cree.emailEnvoi, but: "activation" });
    }
    setEditing(null);
  }

  /** Émet un nouveau lien d'accès à usage unique (activation ou nouveau mot de passe). */
  async function emettreLienAcces(e: Employe) {
    try {
      const r = await api.post<{ emailEnvoi: EmailEnvoi; lienAcces: string; but: "activation" | "reset" }>(`/employes/${e.id}/envoyer-acces`);
      setLienAcces({ nom: `${e.prenom} ${e.nom}`, lien: r.lienAcces, emailEnvoi: r.emailEnvoi, but: r.but });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lien d'accès impossible.");
    }
  }
  function duplicate(e: Employe) {
    duplicateEmploye(e.id);
    logJournal("duplication", "employe", employeNomComplet(e));
    toast.success("Collaborateur dupliqué");
  }
  function confirmDelete() {
    if (!toDelete) return;
    deleteEmployes([toDelete.id]);
    logJournal("suppression", "employe", employeNomComplet(toDelete));
    setSelectedIds((ids) => ids.filter((id) => id !== toDelete.id));
    toast.success("Collaborateur supprimé", {
      description: employeNomComplet(toDelete),
    });
    setToDelete(null);
  }
  function confirmBulkDelete() {
    deleteEmployes(selectedIds);
    logJournal(
      "suppression",
      "employe",
      `${selectedIds.length} collaborateurs`,
    );
    toast.success(`${selectedIds.length} collaborateurs supprimés`);
    clearSelection();
  }
  function bulkSetType(type: EmployeType) {
    const ids = selectedIds;
    ids.forEach((id) => updateEmploye(id, { type }));
    logJournal(
      "modification",
      "employe",
      `${ids.length} collaborateurs — type « ${type} »`,
    );
    toast.success(
      `Type « ${type} » appliqué à ${ids.length} collaborateur${ids.length > 1 ? "s" : ""}`,
    );
    clearSelection();
  }
  function bulkSetInactive() {
    const ids = selectedIds;
    ids.forEach((id) => updateEmploye(id, { statut: "inactif" }));
    logJournal(
      "modification",
      "employe",
      `${ids.length} collaborateurs marqués inactifs`,
    );
    toast.success(
      `${ids.length} collaborateur${ids.length > 1 ? "s" : ""} marqué${ids.length > 1 ? "s" : ""} inactif${ids.length > 1 ? "s" : ""}`,
    );
    clearSelection();
  }
  function exportSource() {
    return selectedIds.length
      ? filtered.filter((e) => selectedIds.includes(e.id))
      : filtered;
  }
  function handleExport(format: ExportFormat) {
    exportRows(
      "employes",
      exportSource(),
      [
        { header: "Prénom", value: (e) => e.prenom },
        { header: "Nom", value: (e) => e.nom },
        { header: "Identifiant", value: (e) => e.identifiant },
        { header: "Type", value: (e) => e.type },
        { header: "Email", value: (e) => e.email },
        { header: "Statut", value: (e) => e.statut },
        {
          header: "Sociétés assignées",
          value: (e) =>
            e.societesAssignees
              .map((id) => societyNames.get(id) ?? id)
              .join(" | "),
        },
        {
          header: "Permissions",
          value: (e) =>
            (Object.keys(PERMISSION_LABELS) as PermissionKey[])
              .filter((key) => e.permissions?.[key])
              .map((key) => PERMISSION_LABELS[key])
              .join(" | "),
        },
      ],
      format,
    );
    toast.success(`Export ${format.toUpperCase()} généré`);
  }
  /** La liste affichée en PDF, avec l'en-tête du cabinet. */
  async function telechargerPdf() {
    try {
      const { downloadTablesPdf } = await import("@/lib/pdfTables");
      await downloadTablesPdf({
        title: "Collaborateurs du cabinet",
        sheets: [{
          name: "Équipe",
          headerRow: true,
          rows: [
            ["Prénom", "Nom", "Identifiant", "Type", "Email", "Statut", "Sociétés", "Tâches ouvertes"],
            ...exportSource().map((e) => [e.prenom, e.nom, e.identifiant, e.type, e.email, STATUT_LABELS[e.statut], e.societesAssignees.length, openTaskCounts.get(e.id) ?? 0]),
          ],
        }],
        fileName: "equipe.pdf",
        plain: true,
      });
    } catch {
      toast.error("PDF impossible");
    }
  }

  function handlePrint() {
    printTable({
      title: "Collaborateurs du cabinet",
      subtitle:
        [
          typeFilter !== "all" && `Type : ${typeFilter}`,
          statutFilter !== "all" && `Statut : ${statutFilter}`,
          search && `Recherche : « ${search} »`,
        ]
          .filter(Boolean)
          .join(" — ") || undefined,
      columns: [
        { header: "Prénom", value: (e) => e.prenom },
        { header: "Nom", value: (e) => e.nom },
        { header: "Identifiant", value: (e) => e.identifiant },
        { header: "Type", value: (e) => e.type },
        { header: "Email", value: (e) => e.email },
        { header: "Statut", value: (e) => e.statut },
        {
          header: "Sociétés",
          value: (e) => e.societesAssignees.length,
          align: "right",
        },
        {
          header: "Droits",
          value: (e) => `${allowedPermissionCount(e)}/${PERMISSION_TOTAL}`,
          align: "right",
        },
      ],
      rows: exportSource(),
    });
  }
  function employeMenuActions(e: Employe) {
    return [
      { icon: Eye, label: "Voir la fiche", onClick: () => openView(e) },
      {
        icon: ShieldCheck,
        label: "Accès",
        onClick: () => {
          setAccesTarget(e);
          setAccesOpen(true);
        },
      },
      { icon: KeyRound, label: "Lien d'accès", onClick: () => void emettreLienAcces(e) },
      ...(isAdmin ? [{ icon: MonitorSmartphone, label: "Appareils connectés", onClick: () => setAppareilsDe({ id: e.id, nom: `${e.prenom} ${e.nom}` }) }] : []),
      { icon: Copy, label: "Dupliquer", onClick: () => duplicate(e) },
      {
        icon: Pencil,
        label: "Modifier",
        onClick: () => {
          setEditing(e);
          setFormOpen(true);
        },
      },
      // Suppression réservée à l'admin — irréversible (voir server/routes/
      // employes.js, seule route du routeur qui garde son propre requireAdmin).
      ...(isAdmin
        ? [
            {
              icon: Trash2,
              label: "Supprimer",
              destructive: true,
              onClick: () => setToDelete(e),
            },
          ]
        : []),
    ];
  }

  const columns: ColumnDef<Employe>[] = [
    {
      id: "selection",
      enableHiding: false,
      enableSorting: false,
      header: ({ table }) => {
        const pageIds = table.getRowModel().rows.map((row) => row.original.id);
        const all =
          pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
        const some = pageIds.some((id) => selectedIds.includes(id));
        return (
          <Checkbox
            checked={all ? true : some ? "indeterminate" : false}
            onCheckedChange={() =>
              setSelectedIds(
                all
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
          onCheckedChange={() => toggleSelected(row.original.id)}
          onClick={(event) => event.stopPropagation()}
          aria-label={`Sélectionner ${employeNomComplet(row.original)}`}
        />
      ),
      meta: { headerClassName: "w-10", cellClassName: "w-10" },
    },
    {
      id: "nom",
      accessorFn: (e) => `${e.nom} ${e.prenom}`.toLocaleLowerCase(),
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Collaborateur" />
      ),
      cell: ({ row }) => {
        const e = row.original;
        return (
          <div className="flex min-w-0 items-center gap-2.5">
            <TeamMonogram employe={e} size="ledger" />
            <div className="min-w-0">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  openView(e);
                }}
                className="ledger-soft-name block max-w-full truncate text-left text-[13px] font-semibold leading-4 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {employeNomComplet(e)}
              </button>
              <p
                className="truncate text-[11px] leading-4 text-muted-foreground"
                title={`${e.type} · ${e.email}`}
              >
                {e.email}
              </p>
              {e.doitChangerMotDePasse && (
                <span className="mt-0.5 inline-block rounded-full bg-warning/12 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                  Doit changer son mot de passe
                </span>
              )}
            </div>
          </div>
        );
      },
      meta: { label: "Collaborateur", icon: User },
    },
    {
      id: "role",
      accessorFn: (e) => e.type,
      header: ({ column }) => <DataTableColumnHeader column={column} title="Rôle" />,
      cell: ({ row }) => <span className="reg-texte">{row.original.type}</span>,
      meta: { label: "Rôle", icon: User, headerClassName: "w-[170px]" },
    },
    {
      id: "perimetre",
      accessorFn: (e) => e.societesAssignees.length,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Dossiers" />
      ),
      cell: ({ row }) => {
        const e = row.original;
        const count = e.societesAssignees.length;
        return (
          <div className="min-w-0">
            <p className="text-xs font-semibold leading-4 text-foreground">
              {count} société{count === 1 ? "" : "s"}
            </p>
            <div
              className="flex min-w-0 items-center gap-1 text-[11px] leading-4 text-muted-foreground"
              title={assignmentPreview(e, societyNames)}
            >
              <span className="min-w-0 truncate">
                {e.societesAssignees
                  .slice(0, 2)
                  .map((id) => societyNames.get(id) ?? id)
                  .join(" · ") || "Aucune société assignée"}
              </span>
              {count > 2 && <span className="shrink-0">+{count - 2}</span>}
            </div>
          </div>
        );
      },
      meta: { label: "Dossiers", icon: Building2, headerClassName: "w-[230px]" },
    },
    {
      id: "taches",
      accessorFn: (e) => openTaskCounts.get(e.id) ?? 0,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Tâches ouvertes" />
      ),
      cell: ({ row }) => {
        const count = openTaskCounts.get(row.original.id) ?? 0;
        return (
          <span className={cn("text-[13px] font-bold tabular-nums", count === 0 ? "font-normal text-muted-foreground/50" : "text-primary")}>
            {count}
          </span>
        );
      },
      meta: { label: "Tâches ouvertes", icon: ListChecks, headerClassName: "w-[140px]" },
    },
    {
      id: "acces",
      accessorFn: allowedPermissionCount,
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Accès" />
      ),
      cell: ({ row }) => (
        <span className="text-xs tabular-nums text-foreground">
          {allowedPermissionCount(row.original)}/{PERMISSION_TOTAL} droits
        </span>
      ),
      meta: { label: "Accès", icon: ShieldCheck, headerClassName: "w-[140px]" },
    },
    {
      accessorKey: "statut",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Statut" />
      ),
      cell: ({ row }) => <span className="reg-pastille" data-statut={row.original.statut}>{STATUT_LABELS[row.original.statut]}</span>,
      meta: { label: "Statut", icon: CircleDot, headerClassName: "w-[140px]" },
    },
    {
      id: "actions",
      enableHiding: false,
      enableSorting: false,
      header: () => null,
      cell: ({ row }) => (
        <div
          className="flex justify-end"
          onClick={(event) => event.stopPropagation()}
        >
          <LedgerRowIcons actions={employeMenuActions(row.original)} />
        </div>
      ),
      meta: { headerClassName: "w-[190px]", cellClassName: "w-[190px]" },
    },
  ];
  const pageSize = useOperationalPageSize(8);
  const table = useDataTable({
    columns,
    data: filtered,
    getRowId: (e) => e.id,
    initialSorting: [{ id: "nom", desc: false }],
    pageSize,
    initialColumnVisibility: { acces: false },
    resetKey: `${search}\u0000${typeFilter}\u0000${statutFilter}`,
  });
  const mobileSelecting = mobileSelectionMode || selectedIds.length > 0;
  const activeFilterCount =
    (typeFilter !== "all" ? 1 : 0) + (statutFilter !== "all" ? 1 : 0);
  const emptyMessage =
    rows.length === 0
      ? "Aucun collaborateur enregistré. Ajoutez le premier compte collaborateur du cabinet."
      : "Aucun collaborateur ne correspond à votre recherche ou à vos filtres.";

  const renderSearchFilter = () => (
    <LedgerSearchFilter
      value={search}
      onValueChange={setSearch}
      onClearSearch={() => setSearch("")}
      placeholder="Rechercher un collaborateur, un identifiant…"
      searchLabel="Rechercher un collaborateur"
      filterLabel="Filtrer les collaborateurs"
      filterButtonText="Filtres"
      activeFilterCount={activeFilterCount}
      onReset={() => {
        setTypeFilter("all");
        setStatutFilter("all");
      }}
      className="max-w-none flex-1"
    >
      <div className="grid gap-2">
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Type</p>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger aria-label="Filtrer par type de collaborateur">
              <SelectValue placeholder="Type de collaborateur" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les types</SelectItem>
              {TYPES.map((type) => (
                <SelectItem key={type} value={type}>{type}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-medium text-muted-foreground">Statut</p>
          <Select value={statutFilter} onValueChange={setStatutFilter}>
            <SelectTrigger aria-label="Filtrer par statut">
              <SelectValue placeholder="Statut" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les statuts</SelectItem>
              {(Object.keys(STATUT_LABELS) as Statut[]).map((statut) => (
                <SelectItem key={statut} value={statut}>{STATUT_LABELS[statut]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    </LedgerSearchFilter>
  );



  return (
    <OperationalLedgerPage
      className={cn(
        "employes-ledger-page entete-module min-w-0 flex-1",
        !mobileSelecting && "ledger-fab-clearance",
        mobileSelecting && "ledger-selection-clearance lg:pb-0",
      )}
    >
      <div className="flex flex-col gap-4">
      <PageHeaderBar
        presentation="cartes"
        title="Équipe"
        titleId="team-ledger-title"
        eyebrow={dateDuJour()}
        eyebrowSuite={`${rows.length} collaborateur${rows.length > 1 ? "s" : ""}${cabinetNom ? ` · cabinet ${cabinetNom}` : ""}`}
        description="Collaborateurs du cabinet — vue en cartes avec accès direct à la fiche, droits, lien d'accès et appareils connectés."
        metrics={[
          { label: "Équipe", value: rows.length, icon: Users },
          { label: "Actifs", value: rows.filter((x) => x.statut === "actif").length, icon: UserCheck, tone: "success", onSelect: () => setStatutFilter(statutFilter === "actif" ? "all" : "actif"), active: statutFilter === "actif" },
          { label: "Tâches ouvertes", value: [...openTaskCounts.values()].reduce((t, n) => t + n, 0), icon: Clock, tone: "warning" },
        ]}
        action={{ label: "Collaborateur", onClick: startCreate }}
        exerciceSocieteId={null}
      />

      <LedgerWorkSurface className="employes-ledger-surface ledger-soft-rows">
      {selectedIds.length === 0 && !mobileSelecting && (
        <div className="equipe-barre hidden lg:block" role="search" aria-label="Outils du registre des collaborateurs">
          <div className="equipe-barre__ligne">
            <div className="equipe-recherche">
              <span className="equipe-recherche__icone" aria-hidden="true"><Search /></span>
              <input value={search} onChange={(ev) => setSearch(ev.target.value)} placeholder="Rechercher un collaborateur, un identifiant…" aria-label="Rechercher un collaborateur" />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="equipe-recherche__tri">
                    <ArrowUpDown aria-hidden="true" />
                    Trier : {TRIS.find(([id]) => id === (table.getState().sorting[0]?.id ?? "nom"))?.[1] ?? "Collaborateur"}
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {TRIS.map(([id, label]) => (
                    <DropdownMenuItem key={id} onClick={() => table.setSorting([{ id, desc: false }])}>{label}</DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            {!isDataLoading && <span className="equipe-nb">{filtered.length} collaborateur{filtered.length > 1 ? "s" : ""}</span>}
          </div>
          <div className="equipe-barre__ligne">
            <div role="group" aria-label="Statut" className="equipe-seg">
              {([["all", "Tous"], ["actif", "Actifs"], ["en_attente", "En attente"], ["inactif", "Inactifs"]] as const).map(([valeur, nom]) => (
                <button key={valeur} type="button" aria-pressed={statutFilter === valeur} onClick={() => setStatutFilter(valeur)}>{nom}</button>
              ))}
            </div>
            <div role="group" aria-label="Type de collaborateur" className="equipe-seg">
              <button type="button" aria-pressed={typeFilter === "all"} onClick={() => setTypeFilter("all")}>Tous les types</button>
              {TYPES.map((t) => (
                <button key={t} type="button" aria-pressed={typeFilter === t} onClick={() => setTypeFilter(t)}>{t}</button>
              ))}
            </div>
            <div className="equipe-exports">
              <button type="button" onClick={() => handleExport("csv")}><FileText aria-hidden="true" />CSV</button>
              <button type="button" onClick={() => handleExport("xlsx")}><FileSpreadsheet aria-hidden="true" />Excel</button>
              <button type="button" className="is-plein" onClick={() => void telechargerPdf()}><Download aria-hidden="true" />Télécharger</button>
            </div>
          </div>
        </div>
      )}
      {!mobileSelecting && (
        <OperationalMobileUtility label="Recherche et filtres du registre des collaborateurs">
          {renderSearchFilter()}
        </OperationalMobileUtility>
      )}
      <div className="employes-ledger-register">
      <OperationalMobileHeader>
        <div className="min-w-0 flex-1">
          <h2>
            <DataTableColumnHeader
              column={table.getColumn("nom")!}
              title="Registre équipe"
              className="h-7 text-[11px] font-bold uppercase tracking-[0.12em] text-primary"
            />
          </h2>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {mobileSelecting ? (
            <>
              <span className="max-w-20 truncate text-xs font-semibold text-foreground">
                {selectedIds.length} sélectionné{selectedIds.length === 1 ? "" : "s"}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearSelection}
              >
                Annuler
              </Button>
            </>
          ) : (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setMobileSelectionMode(true)}
            >
              Sélectionner
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Outils"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>Trier par</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {[
                    ["nom", "Collaborateur"],
                    ["perimetre", "Périmètre"],
                    ["taches", "Tâches ouvertes"],
                    ["acces", "Accès"],
                    ["statut", "Statut"],
                  ].map(([id, label]) => (
                    <DropdownMenuItem
                      key={id}
                      onClick={() => table.setSorting([{ id, desc: false }])}
                    >
                      {label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onClick={() => handleExport("csv")}>
                Exporter CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => handleExport("xlsx")}>
                Exporter Excel
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handlePrint}>
                Imprimer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </OperationalMobileHeader>

      {selectedIds.length > 0 && (
        <div className="ledger-selection-strip hidden items-center justify-between gap-3 px-3 py-1.5 lg:flex">
          <span className="text-xs font-semibold">
            {selectedIds.length} collaborateur
            {selectedIds.length > 1 ? "s" : ""} sélectionné
            {selectedIds.length > 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-1">
            <BulkActions
              onExport={() => handleExport("xlsx")}
              onType={bulkSetType}
              onInactive={bulkSetInactive}
            />
            {isAdmin && (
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
      {selectedIds.length === 0 && !isDataLoading && (
        <div className="equipe-grille hidden lg:grid">
          {table.getPrePaginationRowModel().rows.map((r) => r.original).map((e) => (
            <CarteCollaborateur
              key={e.id}
              employe={e}
              societes={assignmentPreview(e, societyNames)}
              taches={openTaskCounts.get(e.id) ?? 0}
              choisi={selectedIds.includes(e.id)}
              onChoisir={() => toggleSelected(e.id)}
              onOuvrir={() => setTableauDe(e)}
              actions={employeMenuActions(e)}
            />
          ))}
          {filtered.length === 0 && <p className="equipe-vide">{emptyMessage}</p>}
        </div>
      )}
      <div className={cn(selectedIds.length === 0 && "lg:hidden")}>
        <DataTable
          className="ledger-work-table bg-transparent [&>div:last-child]:space-y-0"
          desktopDensity="ledger"
          desktopVariant="register"
          showSelectionHeader
          table={table}
          emptyMessage={emptyMessage}
          isLoading={isDataLoading}
          footer={<OperationalLedgerFooter table={table} itemLabel="collaborateurs" />}
          onRowClick={(row) => openView(row.original)}
          getRowClassName={(row) =>
            cn(
              `ledger-row--${row.original.statut}`,
              selectedIds.includes(row.original.id) && "bg-accent/[0.14] hover:bg-accent/[0.18]",
            )
          }
          mobileRow={(row) => {
            const e = row.original;
            return (
              <MobileCollaboratorRow
                employe={e}
                assignedPreview={assignmentPreview(e, societyNames)}
                openTasks={openTaskCounts.get(e.id) ?? 0}
                selecting={mobileSelecting}
                selected={selectedIds.includes(e.id)}
                onSelect={() => toggleSelected(e.id)}
                onOpen={() => openView(e)}
                menuActions={employeMenuActions(e)}
              />
            );
          }}
        />
      </div>
      {!isDataLoading && filtered.length > 0 && (
        <OperationalMobilePagination table={table} itemLabel="collaborateurs" />
      )}
      </div>
      </LedgerWorkSurface>
      </div>

      {!mobileSelecting && (
        <OperationalFab
          label="Ajouter un collaborateur"
          onClick={startCreate}
        />
      )}
      {mobileSelecting && (
        <div className="mobile-selection-bar fixed inset-x-0 bottom-0 z-40 flex min-w-0 items-center justify-between gap-1 bg-primary px-3 py-2 text-primary-foreground shadow-lg lg:hidden">
          <span className="shrink-0 text-xs font-semibold">
            {selectedIds.length} sélectionné{selectedIds.length > 1 ? "s" : ""}
          </span>
          <div className="flex items-center gap-0.5">
            <BulkActions
              disabled={selectedIds.length === 0}
              onExport={() => handleExport("xlsx")}
              onType={bulkSetType}
              onInactive={bulkSetInactive}
            />
            {isAdmin && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={selectedIds.length === 0}
                onClick={() => setBulkDeleteOpen(true)}
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                Supprimer
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={clearSelection}
              aria-label="Annuler la sélection"
              className="text-primary hover:bg-primary/5 hover:text-primary"
            >
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}

      <EmployeFormSheet
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        employe={editing}
        canAssignRole={isAdmin}
        onSubmit={handleSubmit}
      />
      <LienAccesDialog acces={lienAcces} onClose={() => setLienAcces(null)} />
      <AppareilsEmployeDialog employe={appareilsDe} onClose={() => setAppareilsDe(null)} />
      <EmployeAccesSheet
        open={accesOpen}
        onOpenChange={setAccesOpen}
        employe={accesTarget}
        onSave={async (id, societesAssignees, permissions) => {
          // Attendu : en cas d'échec, rien n'est journalisé et le volet reste ouvert.
          await setEmployeAcces(id, societesAssignees, permissions);
          const e = rows.find((entry) => entry.id === id);
          if (e)
            logJournal(
              "acces",
              "employe",
              `Droits mis à jour — ${employeNomComplet(e)}`,
            );
        }}
      />
      <EmployeTableauDialog
        open={Boolean(tableauDe)}
        onOpenChange={(o) => !o && setTableauDe(null)}
        employe={tableauDe ? rows.find((x) => x.id === tableauDe.id) ?? tableauDe : null}
        societes={societes}
        tachesOuvertes={tableauDe ? openTaskCounts.get(tableauDe.id) ?? 0 : 0}
        onSaveAcces={(id, societesAssignees, permissions) => {
          setEmployeAcces(id, societesAssignees, permissions);
          const x = rows.find((entry) => entry.id === id);
          if (x) logJournal("acces", "employe", `Droits mis à jour — ${employeNomComplet(x)}`);
        }}
        demanderLien={async (e) => {
          try {
            const r = await api.post<{ emailEnvoi: EmailEnvoi; lienAcces: string; but: "activation" | "reset" }>(`/employes/${e.id}/envoyer-acces`);
            return { nom: `${e.prenom} ${e.nom}`, lien: r.lienAcces, emailEnvoi: r.emailEnvoi, but: r.but };
          } catch (err) {
            toast.error(err instanceof ApiError ? err.message : "Lien d'accès impossible.");
            return null;
          }
        }}
        onAppareils={isAdmin}
        onDupliquer={duplicate}
        onModifier={(e, values) => {
          const nom = `${values.prenom} ${values.nom}`;
          updateEmploye(e.id, { ...values, role: isAdmin ? values.role : e.role } as Partial<Employe>);
          logJournal("modification", "employe", nom);
          toast.success("Collaborateur modifié", { description: nom });
        }}
        peutChangerRole={isAdmin}
        onSupprimer={isAdmin ? (e) => setToDelete(e) : undefined}
      />
      <EmployeViewSheet
        open={viewOpen}
        onOpenChange={setViewOpen}
        employe={viewing}
        onEdit={(employe) => {
          setViewOpen(false);
          setEditing(employe);
          setFormOpen(true);
        }}
        onAcces={(employe) => {
          setViewOpen(false);
          setAccesTarget(employe);
          setAccesOpen(true);
        }}
      />
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Supprimer ce collaborateur ?"
        description={
          <>
            Le compte de{" "}
            <span className="font-medium text-foreground">
              {toDelete ? employeNomComplet(toDelete) : ""}
            </span>{" "}
            sera définitivement supprimé et perdra tout accès au cabinet.
          </>
        }
        confirmLabel="Supprimer définitivement"
        onConfirm={confirmDelete}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title={`Supprimer ${selectedIds.length} collaborateurs ?`}
        description="Tous les comptes sélectionnés seront définitivement supprimés."
        confirmLabel="Tout supprimer"
        onConfirm={confirmBulkDelete}
      />
    </OperationalLedgerPage>
  );
}
