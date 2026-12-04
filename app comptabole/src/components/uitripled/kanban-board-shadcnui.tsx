"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import type {
  DragCancelEvent,
  DragEndEvent,
  DragOverEvent,
  DragStartEvent,
  DropAnimation,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowUpDown, Building2, Check, FileSpreadsheet, FileText, GripVertical, LayoutGrid, Lock, Search, X } from "lucide-react";
import { useDataTable } from "@/components/data-table/useDataTable";
import { useOperationalPageSize } from "@/components/data-table/useOperationalPageSize";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import {
  OperationalContentHeader,
  OperationalLedgerPage,
} from "@/components/ledger/OperationalLedgerLayout";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TaskSocieteGroupsView, TRIS_TACHES, nomSociete, type TriTaches } from "@/components/tasks/TaskSocieteGroupsView";
import { exportRows, type ExportFormat } from "@/lib/export";
import { TaskActionsMenu } from "@/components/tasks/TaskActionsMenu";
import { TaskAssignee } from "@/components/tasks/TaskAssignee";
import { TaskActivity } from "@/components/tasks/TaskActivity";
import { TaskTableView } from "@/components/tasks/TaskTableView";
import { TaskGanttView } from "@/components/tasks/TaskGanttView";
import { TaskListView } from "@/components/tasks/TaskListView";
import { TaskNextAction } from "@/components/tasks/TaskNextAction";
import { createTaskTableColumns } from "@/components/tasks/taskTableColumns";
import { getTaskPlanning, presentTasks, societeInitiales } from "@/components/tasks/taskTypes";
import type { PresentedTask } from "@/components/tasks/taskTypes";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import "@/components/tasks/tasks-views.css";
import "@/components/tasks/taches-page.css";
import { TACHE_MODULE_LABELS, TACHE_STATUT_LABELS } from "@/types";
import type { Employe, Societe, Tache, TacheStatut } from "@/types";

type Column = {
  id: TacheStatut;
  title: string;
};

const COLUMNS: Column[] = [
  { id: "a_faire", title: "À faire" },
  { id: "en_cours", title: "En cours" },
  { id: "termine", title: "Terminées" },
];

interface TasksKanbanProps {
  tasks: Tache[];
  hasAnyTasks: boolean;
  activeFilterCount: number;
  societes: Societe[];
  collaborateurs: Employe[];
  collaboratorPresence: ReadonlyMap<string, boolean>;
  description: string;
  summary: { open: number; todo: number; doing: number; done: number };
  canManage: boolean;
  canEditTask: (task: Tache) => boolean;
  canChangeStatus: (task: Tache, status: TacheStatut) => boolean;
  onStatusChange: (task: Tache, status: TacheStatut) => Promise<void>;
  onCreate: () => void;
  onEdit: (task: Tache) => void;
  onDelete: (task: Tache) => void;
  filterControls: ReactNode;
  filterKey: string;
  onResetFilters: () => void;
  /** « Ajouter pour cette société » (vue par société). */
  onCreateFor?: (societeId: string) => void;
  /** Bande d'exercice du bandeau : société active, ou toutes (null). */
  exerciceSocieteId?: string | null;
}

type Perimetre = "tout" | "cabinet" | "societe" | "sans_echeance";
const PERIMETRES: { id: Perimetre; label: string }[] = [
  { id: "tout", label: "Tout le périmètre" },
  { id: "cabinet", label: "Confiées (cabinet)" },
  { id: "societe", label: "Internes (lecture seule)" },
  { id: "sans_echeance", label: "Sans échéance" },
];

/** « Jeudi 3 décembre » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  const t = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
  return t.charAt(0).toUpperCase() + t.slice(1);
}

type VueTaches = "societes" | "kanban" | "list" | "gantt" | "table";
type Appareil = "mobile" | "bureau";
const VUES_PAR_APPAREIL: Record<Appareil, VueTaches[]> = { bureau: ["societes", "kanban"], mobile: ["list"] };
const VUE_PAR_DEFAUT: Record<Appareil, VueTaches> = { bureau: "societes", mobile: "list" };
const cleVue = (appareil: Appareil) => `taches-vue-${appareil}`;

/** Vue choisie sur cet appareil (mémoire du navigateur), ou rien. */
function lireVue(appareil: Appareil): VueTaches | undefined {
  try {
    const v = window.localStorage.getItem(cleVue(appareil));
    return v && (VUES_PAR_APPAREIL[appareil] as string[]).includes(v) ? (v as VueTaches) : undefined;
  } catch {
    return undefined;
  }
}
function ecrireVue(appareil: Appareil, vue: VueTaches) {
  try {
    window.localStorage.setItem(cleVue(appareil), vue);
  } catch {
    /* stockage bloqué : le choix n'est pas gardé */
  }
}

/** Téléphone ou tablette étroite (moins de 1024 px) ou ordinateur ; connu dès le premier affichage (pas de saut de vue). */
function useAppareilTaches(): Appareil {
  const lire = (): Appareil => (typeof window !== "undefined" && (window.matchMedia?.("(max-width: 1023px)").matches ?? window.innerWidth < 1024) ? "mobile" : "bureau");
  const [appareil, setAppareil] = useState<Appareil>(lire);
  useEffect(() => {
    const mql = window.matchMedia?.("(max-width: 1023px)");
    const suivre = () => setAppareil(lire());
    mql?.addEventListener("change", suivre);
    window.addEventListener("resize", suivre);
    return () => {
      mql?.removeEventListener("change", suivre);
      window.removeEventListener("resize", suivre);
    };
  }, []);
  return appareil;
}

export function TasksKanban({
  tasks,
  hasAnyTasks,
  societes,
  collaborateurs,
  collaboratorPresence,
  description,
  summary,
  canManage,
  canEditTask,
  canChangeStatus,
  onStatusChange,
  onCreate,
  onEdit,
  onDelete,
  filterKey,
  onCreateFor,
  exerciceSocieteId = null,
}: TasksKanbanProps) {
  const [activeTask, setActiveTask] = useState<PresentedTask | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statut, setStatut] = useState<TacheStatut | "all">("all");
  const [perimetre, setPerimetre] = useState<Perimetre>("tout");
  const [tri, setTri] = useState<TriTaches>("statut");
  const appareil = useAppareilTaches();
  const [choixVues, setChoixVues] = useState<Partial<Record<Appareil, VueTaches>>>(() => ({ mobile: lireVue("mobile"), bureau: lireVue("bureau") }));
  // Ordinateur : Kanban seul. Mobile : Liste groupée seule. Les autres vues (Tableau, Chronologie) gardent leur logique mais ne sont plus proposées.
  const vuesPermises = VUES_PAR_APPAREIL[appareil];
  const choisie = choixVues[appareil];
  const view: VueTaches = choisie && vuesPermises.includes(choisie) ? choisie : VUE_PAR_DEFAUT[appareil];
  const setView = (vue: VueTaches) => {
    setChoixVues((c) => ({ ...c, [appareil]: vue }));
    ecrireVue(appareil, vue);
  };
  const [mobileStatus, setMobileStatus] = useState<TacheStatut>("a_faire");
  const [statusOverrides, setStatusOverrides] = useState<
    Record<string, TacheStatut>
  >({});
  const [pendingTaskIds, setPendingTaskIds] = useState<Set<string>>(
    () => new Set(),
  );
  const pendingRef = useRef(new Set<string>());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  useEffect(() => {
    setStatusOverrides((current) => {
      let changed = false;
      const next = { ...current };

      Object.entries(current).forEach(([taskId, status]) => {
        const task = tasks.find((candidate) => candidate.id === taskId);
        if (!task || task.statut === status) {
          delete next[taskId];
          changed = true;
        }
      });

      return changed ? next : current;
    });
  }, [tasks]);

  const presentedTasks = useMemo(() => {
    const societesById = new Map(
      societes.map((societe) => [societe.id, societe.raisonSociale]),
    );
    return presentTasks({
      tasks,
      societesById,
      collaborateurs,
      collaboratorPresence,
      statusOverrides,
    });
  }, [
    collaboratorPresence,
    collaborateurs,
    societes,
    statusOverrides,
    tasks,
  ]);

  // Recherche et périmètre (origine, échéance) ; le statut est appliqué ensuite pour garder les compteurs des onglets.
  const searchedTasks = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("fr");
    return presentedTasks.filter(({ task, societeName, assigneeName }) => {
      if (perimetre === "cabinet" && task.origine !== "cabinet") return false;
      if (perimetre === "societe" && task.origine !== "societe") return false;
      if (perimetre === "sans_echeance" && task.finPrevue) return false;
      if (!query) return true;
      return [task.titre, task.description, societeName, assigneeName].some((value) =>
        value.toLocaleLowerCase("fr").includes(query),
      );
    });
  }, [presentedTasks, searchQuery, perimetre]);
  const compteurs = useMemo(() => {
    const c: Record<TacheStatut, number> = { a_faire: 0, en_cours: 0, termine: 0 };
    for (const t of searchedTasks) c[t.columnId] += 1;
    return c;
  }, [searchedTasks]);
  const filteredTasks = useMemo(
    () => (statut === "all" ? searchedTasks : searchedTasks.filter((t) => t.columnId === statut)),
    [searchedTasks, statut],
  );

  function exporter(format: ExportFormat) {
    exportRows(
      "mes-taches",
      filteredTasks,
      [
        { header: "Société", value: (t) => nomSociete(t) },
        { header: "Titre", value: (t) => t.task.titre },
        { header: "Description", value: (t) => t.task.description },
        { header: "Module", value: (t) => (t.task.module ? TACHE_MODULE_LABELS[t.task.module] : "") },
        { header: "Assignée à", value: (t) => t.assigneeName },
        { header: "Statut", value: (t) => TACHE_STATUT_LABELS[t.columnId] },
        { header: "Début prévu", value: (t) => t.task.debutPrevu ?? "" },
        { header: "Fin prévue", value: (t) => t.task.finPrevue ?? "" },
        { header: "Mise à jour", value: (t) => t.task.majLe.slice(0, 10) },
      ],
      format,
    );
  }
  const mobileColumn = filteredTasks.some((item) => item.columnId === mobileStatus) ? mobileStatus : filteredTasks[0]?.columnId ?? mobileStatus;

  function clearStatusOverride(taskId: string) {
    setStatusOverrides((current) => {
      if (!(taskId in current)) return current;
      const next = { ...current };
      delete next[taskId];
      return next;
    });
  }

  function statusFromOver(event: Pick<DragOverEvent, "over">) {
    const over = event.over;
    if (!over) return null;
    if (over.data.current?.type === "Column") {
      return over.id as TacheStatut;
    }
    if (over.data.current?.type === "Task") {
      return (over.data.current.task as PresentedTask).columnId;
    }
    return null;
  }

  function onDragStart(event: DragStartEvent) {
    if (event.active.data.current?.type !== "Task") return;
    setActiveTask(event.active.data.current.task as PresentedTask);
  }

  function onDragOver(event: DragOverEvent) {
    if (event.active.data.current?.type !== "Task") return;
    if (event.over?.id === event.active.id) return;

    const presented = event.active.data.current.task as PresentedTask;
    const destination = statusFromOver(event);
    if (!destination) return;

    if (destination === presented.task.statut) {
      clearStatusOverride(presented.task.id);
      return;
    }

    if (!canChangeStatus(presented.task, destination)) {
      clearStatusOverride(presented.task.id);
      return;
    }

    setStatusOverrides((current) => ({
      ...current,
      [presented.task.id]: destination,
    }));
  }

  async function changeTaskStatus(task: Tache, status: TacheStatut) {
    if (
      pendingRef.current.has(task.id) ||
      status === task.statut ||
      !canChangeStatus(task, status)
    ) {
      clearStatusOverride(task.id);
      return;
    }

    setStatusOverrides((current) => ({ ...current, [task.id]: status }));
    pendingRef.current.add(task.id);
    setPendingTaskIds((current) => new Set(current).add(task.id));

    try {
      await onStatusChange(task, status);
    } catch {
      clearStatusOverride(task.id);
    } finally {
      pendingRef.current.delete(task.id);
      setPendingTaskIds((current) => {
        const next = new Set(current);
        next.delete(task.id);
        return next;
      });
    }
  }

  function onDragEnd(event: DragEndEvent) {
    const presented =
      event.active.data.current?.type === "Task"
        ? (event.active.data.current.task as PresentedTask)
        : null;
    const destination = presented
      ? (statusOverrides[presented.task.id] ?? statusFromOver(event))
      : null;

    setActiveTask(null);

    if (!presented || !destination) {
      if (presented) clearStatusOverride(presented.task.id);
      return;
    }

    void changeTaskStatus(presented.task, destination);
  }

  function onDragCancel(_event: DragCancelEvent) {
    if (activeTask) clearStatusOverride(activeTask.task.id);
    setActiveTask(null);
  }

  const dropAnimation: DropAnimation = {
    sideEffects: defaultDropAnimationSideEffects({
      styles: {
        active: {
          opacity: "0.5",
        },
      },
    }),
  };
  const emptyMessage = hasAnyTasks
    ? "Aucune tâche ne correspond à vos filtres."
    : "Aucune tâche pour le moment.";
  const taskActions = {
    canManage,
    canEditTask,
    canChangeStatus,
    pendingTaskIds,
    onStatusChange: changeTaskStatus,
    onEdit,
    onDelete,
  };
  const taskPageSize = useOperationalPageSize(10);
  const taskTable = useDataTable({
    columns: createTaskTableColumns(taskActions),
    data: filteredTasks,
    getRowId: (task) => task.task.id,
    pageSize: taskPageSize,
    resetKey: `${filterKey}\u0000${searchQuery}\u0000${statut}\u0000${perimetre}`,
  });

  const kanbanBoard = (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
      accessibility={{ screenReaderInstructions: { draggable: "Appuyez sur Espace pour déplacer la tâche, puis utilisez les flèches. Espace confirme, Échap annule." }, announcements: {
        onDragStart: ({ active }) => `Déplacement de ${(active.data.current?.task as PresentedTask | undefined)?.task.titre ?? "la tâche"}.`,
        onDragOver: (event) => { const destination = statusFromOver(event); return destination ? `Colonne ${COLUMNS.find((column) => column.id === destination)?.title}.` : undefined; },
        onDragEnd: () => "Déplacement terminé.",
        onDragCancel: () => "Déplacement annulé.",
      } }}
    >
      <OperationalContentHeader>
        <h2 className="text-sm font-semibold text-foreground">Tableau Kanban</h2>
        <p className="hidden text-xs text-muted-foreground lg:block">Déplacez une tâche par sa poignée ou utilisez ses actions.</p>
      </OperationalContentHeader>
      <div className="task-kanban-mobile-status" role="group" aria-label="Colonne du Kanban">{COLUMNS.map((column) => { const count = filteredTasks.filter((task) => task.columnId === column.id).length; return <Button key={column.id} type="button" variant="ghost" aria-pressed={mobileColumn === column.id} disabled={count === 0} onClick={() => setMobileStatus(column.id)}>{column.title}<span>{count}</span></Button>; })}</div>
      <div className="task-kanban-board">
        {COLUMNS.map((column) => (
          <BoardColumn
            key={column.id}
            column={column}
            tasks={filteredTasks.filter((task) => task.columnId === column.id)}
            visibleOnMobile={column.id === mobileColumn}
            canManage={canManage}
            canEditTask={canEditTask}
            canChangeStatus={canChangeStatus}
            pendingTaskIds={pendingTaskIds}
            onStatusChange={changeTaskStatus}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={dropAnimation}>
        {activeTask && (
          <TaskCard
            task={activeTask}
            canManage={canManage}
            canEditTask={canEditTask}
            canChangeStatus={canChangeStatus}
            isPending={pendingTaskIds.has(activeTask.task.id)}
            onStatusChange={changeTaskStatus}
            onEdit={onEdit}
            onDelete={onDelete}
            isOverlay
          />
        )}
      </DragOverlay>
    </DndContext>
  );

  const vueBureau = appareil === "bureau";

  return (
    <OperationalLedgerPage className="taches-work-ledger taches-page entete-module font-sans">
      <PageHeaderBar
        presentation="cartes"
        className="operational-signature-banner"
        title="Mes tâches"
        eyebrow={dateDuJour()}
        description={description}
        metrics={[
          { label: "Ouvertes", value: summary.open, tone: "warning" },
          { label: "À faire", value: summary.todo },
          { label: "En cours", value: summary.doing },
          { label: "Terminées", value: summary.done, tone: "success" },
        ]}
        action={canManage ? { label: "Nouvelle tâche", onClick: onCreate } : undefined}
        exerciceSocieteId={exerciceSocieteId}
      />

      <section className="taches-outils" aria-label="Outils des tâches">
        <div className="taches-outils__ligne">
          <div className="taches-recherche">
            <span className="taches-recherche__icone" aria-hidden="true"><Search /></span>
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher une tâche…"
              aria-label="Rechercher une tâche"
            />
            {searchQuery && (
              <button type="button" className="taches-recherche__effacer" aria-label="Effacer la recherche" onClick={() => setSearchQuery("")}>
                <X aria-hidden="true" />
              </button>
            )}
            <span className="taches-recherche__sep" aria-hidden="true" />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" className="taches-recherche__outil">
                  <ArrowUpDown aria-hidden="true" />
                  <span>Trier : {TRIS_TACHES.find((t) => t.id === tri)?.label}</span>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {TRIS_TACHES.map((t) => (
                  <DropdownMenuItem key={t.id} onSelect={() => setTri(t.id)}>
                    <Check className={cn("size-4", tri === t.id ? "opacity-100" : "opacity-0")} aria-hidden="true" />
                    {t.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          <span className="taches-outils__nb">{filteredTasks.length} tâche{filteredTasks.length > 1 ? "s" : ""}</span>
          <div className="taches-exports">
            <button type="button" disabled={filteredTasks.length === 0} onClick={() => exporter("csv")}>
              <FileText aria-hidden="true" />
              CSV
            </button>
            <button type="button" disabled={filteredTasks.length === 0} onClick={() => exporter("xlsx")}>
              <FileSpreadsheet aria-hidden="true" />
              Excel
            </button>
          </div>
        </div>
        <div className="taches-outils__ligne">
          <div className="taches-seg" role="group" aria-label="Filtrer par statut">
            <button type="button" aria-pressed={statut === "all"} onClick={() => setStatut("all")}>Toutes ({searchedTasks.length})</button>
            {COLUMNS.map((c) => (
              <button key={c.id} type="button" aria-pressed={statut === c.id} onClick={() => setStatut(c.id)}>
                {c.title} ({compteurs[c.id]})
              </button>
            ))}
          </div>
          <div className="taches-seg" role="group" aria-label="Périmètre">
            {PERIMETRES.map((p) => (
              <button key={p.id} type="button" aria-pressed={perimetre === p.id} onClick={() => setPerimetre(p.id)}>{p.label}</button>
            ))}
          </div>
          {vueBureau && (
            <div className="taches-seg taches-seg--vue" role="group" aria-label="Présentation">
              <button type="button" aria-pressed={view === "societes"} aria-label="Par société" title="Par société" onClick={() => { setView("societes"); setActiveTask(null); }}>
                <Building2 aria-hidden="true" />
              </button>
              <button type="button" aria-pressed={view === "kanban"} aria-label="Colonnes Kanban" title="Colonnes Kanban" onClick={() => { setView("kanban"); setActiveTask(null); }}>
                <LayoutGrid aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      </section>

      <div data-tour="tasks-board" className="min-w-0">
        {filteredTasks.length === 0 ? (
          <div className="taches-vide"><TasksEmptyState message={emptyMessage} /></div>
        ) : view === "societes" ? (
          <TaskSocieteGroupsView tasks={filteredTasks} tri={tri} onCreateFor={onCreateFor} {...taskActions} />
        ) : (
          <div className="taches-vue-carte">
            {view === "gantt" ? <TaskGanttView tasks={filteredTasks} {...taskActions} /> : view === "list" ? <TaskListView table={taskTable} emptyMessage={emptyMessage} {...taskActions} /> : view === "table" ? <TaskTableView table={taskTable} emptyMessage={emptyMessage} {...taskActions} /> : kanbanBoard}
          </div>
        )}
      </div>
    </OperationalLedgerPage>
  );
}

function TasksEmptyState({ message }: { message: string }) {
  return (
    <div className="px-4 py-6 text-center">
      <p className="text-sm font-medium text-foreground">{message}</p>
    </div>
  );
}

interface BoardColumnProps {
  column: Column;
  tasks: PresentedTask[];
  canManage: boolean;
  canEditTask: (task: Tache) => boolean;
  visibleOnMobile: boolean;
  canChangeStatus: (task: Tache, status: TacheStatut) => boolean;
  pendingTaskIds: Set<string>;
  onStatusChange: (task: Tache, status: TacheStatut) => Promise<void>;
  onEdit: (task: Tache) => void;
  onDelete: (task: Tache) => void;
}

function BoardColumn({ column, tasks, visibleOnMobile, ...taskActions }: BoardColumnProps) {
  const { setNodeRef, isOver } = useDroppable({
    id: column.id,
    data: {
      type: "Column",
      column,
    },
  });
  const taskIds = useMemo(() => tasks.map((task) => task.task.id), [tasks]);

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "task-board-column",
        !visibleOnMobile && "is-mobile-hidden",
        isOver && "border-primary/35 ring-1 ring-primary/10",
      )}
    >
      <div className="task-board-column-heading">
        <div className="flex items-center gap-2.5">
          <span className={`task-column-dot task-column-dot--${column.id}`} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-primary">
            {column.title}
          </h2>
          <Badge
            variant="secondary"
            className="rounded-md border-0 bg-card px-2 text-xs font-medium tabular-nums text-primary"
          >
            {tasks.length}
          </Badge>
        </div>
      </div>

      <div className="task-board-column-body">
        <SortableContext items={taskIds} strategy={verticalListSortingStrategy}>
          {tasks.map((task) => (
            <TaskCard
              key={task.task.id}
              task={task}
              canManage={taskActions.canManage}
              canEditTask={taskActions.canEditTask}
              canChangeStatus={taskActions.canChangeStatus}
              isPending={taskActions.pendingTaskIds.has(task.task.id)}
              onStatusChange={taskActions.onStatusChange}
              onEdit={taskActions.onEdit}
              onDelete={taskActions.onDelete}
            />
          ))}
        </SortableContext>
        {tasks.length === 0 && (
          <div className="px-3 py-8 text-center text-base text-muted-foreground">
            Aucune tâche
          </div>
        )}
      </div>
    </div>
  );
}

interface TaskCardProps {
  task: PresentedTask;
  canManage: boolean;
  canEditTask: (task: Tache) => boolean;
  canChangeStatus: (task: Tache, status: TacheStatut) => boolean;
  isPending: boolean;
  onStatusChange: (task: Tache, status: TacheStatut) => Promise<void>;
  onEdit: (task: Tache) => void;
  onDelete: (task: Tache) => void;
  isOverlay?: boolean;
}

function TaskCard({
  task,
  canManage,
  canEditTask,
  canChangeStatus,
  isPending,
  onStatusChange,
  onEdit,
  onDelete,
  isOverlay,
}: TaskCardProps) {
  const canDrag =
    !isPending &&
    COLUMNS.some(
      (column) =>
        column.id !== task.task.statut && canChangeStatus(task.task, column.id),
    );
  const {
    setNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.task.id,
    data: {
      type: "Task",
      task,
    },
    disabled: !canDrag || isOverlay,
  });

  const style = {
    transition,
    transform: CSS.Translate.toString(transform),
  };
  const module = task.task.module;
  // `societeName` joint le module à la société ; la carte les sépare (carré de société, puis étiquette du module).
  const societeNom = module ? task.societeName.replace(` · ${TACHE_MODULE_LABELS[module]}`, "") : task.societeName;
  const planning = getTaskPlanning(task.task);
  const lectureSeule = task.task.origine === "societe" && !canEditTask(task.task);
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "task-kanban-card",
        `task-kanban-card--${task.columnId}`,
        isDragging && "opacity-30",
        isPending && "pointer-events-none opacity-70",
        isOverlay && "z-50 cursor-grabbing bg-card opacity-100 shadow-pop",
      )}
    >
      <div className="flex items-center gap-2">
        {canDrag && !isOverlay && <button type="button" {...attributes} {...listeners} aria-label={`Déplacer la tâche : ${task.task.titre}`} className="task-drag-handle"><GripVertical className="size-4" aria-hidden="true" /></button>}
        <span className="flex min-w-0 flex-1 items-center gap-2" title={societeNom}>
          <span className="grid size-[22px] shrink-0 place-items-center rounded-[5px] bg-accent/20 text-[10px] font-extrabold text-primary" aria-hidden="true">{societeInitiales(societeNom)}</span>
          <span className="min-w-0 truncate text-xs font-semibold text-muted-foreground">{societeNom}</span>
        </span>
        {!isOverlay && (
          <TaskActionsMenu
            task={task.task}
            canManage={canManage}
            canChangeStatus={canChangeStatus}
            onStatusChange={onStatusChange}
            onEdit={onEdit}
            onDelete={onDelete}
            isPending={isPending}
          />
        )}
      </div>

      <div className="space-y-1">
        {canEditTask(task.task) && !isOverlay ? <button type="button" className="task-card-title text-left" onClick={() => onEdit(task.task)} disabled={isPending}>{task.task.titre}</button> : <p className="task-card-title">{task.task.titre}</p>}
        {task.task.description && (
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground" title={task.task.description}>
            {task.task.description}
          </p>
        )}
      </div>

      {(module || lectureSeule) && (
        <div className="flex flex-wrap gap-1.5">
          {module && <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary">{TACHE_MODULE_LABELS[module]}</span>}
          {lectureSeule && (
            <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" />Tâche de société{!canDrag ? " · Lecture seule" : ""}
            </span>
          )}
        </div>
      )}

      {planning ? (
        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
            <span className="font-semibold text-foreground">{planning.plage}</span>
            <span
              className={cn(
                "font-bold",
                planning.tone === "bad" && "text-destructive",
                planning.tone === "warn" && "text-warning",
                planning.tone === "ok" && "text-success",
                planning.tone === "muted" && "font-medium text-muted-foreground",
              )}
            >
              {planning.label}
            </span>
          </div>
          <div className="h-[5px] overflow-hidden rounded-full bg-border" role="img" aria-label={`Période écoulée : ${planning.progress} %`}>
            <div
              className={cn("h-full rounded-full", planning.tone === "bad" ? "bg-destructive" : planning.tone === "ok" ? "bg-success" : "bg-accent")}
              style={{ width: `${planning.progress}%` }}
            />
          </div>
        </div>
      ) : (
        <p className="rounded border border-dashed border-input px-2 py-1 text-xs text-muted-foreground">Non planifiée</p>
      )}

      <div className="task-card-footer">
        <TaskAssignee task={task} />
        {!isOverlay && <TaskNextAction task={task.task} canChangeStatus={canChangeStatus} onStatusChange={onStatusChange} isPending={isPending} variant="carte" />}
      </div>
      <TaskActivity task={task.task} className="truncate text-[11px]" />
    </div>
  );
}
