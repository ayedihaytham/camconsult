import { useMemo } from "react";
import { CalendarDays, Check, Lock, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { TACHE_MODULE_LABELS, TACHE_STATUT_LABELS } from "@/types";
import type { Tache, TacheStatut } from "@/types";
import { TaskActionsMenu } from "./TaskActionsMenu";
import { TaskAssignee } from "./TaskAssignee";
import { TaskNextAction } from "./TaskNextAction";
import { getTaskActivity, getTaskPlanning, societeInitiales } from "./taskTypes";
import type { PresentedTask } from "./taskTypes";

export type TriTaches = "statut" | "echeance" | "titre" | "maj";

export const TRIS_TACHES: { id: TriTaches; label: string }[] = [
  { id: "statut", label: "Statut" },
  { id: "echeance", label: "Échéance" },
  { id: "titre", label: "Titre" },
  { id: "maj", label: "Dernière mise à jour" },
];

const ORDRE_STATUT: Record<TacheStatut, number> = { en_cours: 0, a_faire: 1, termine: 2 };

function comparer(tri: TriTaches) {
  return (a: PresentedTask, b: PresentedTask) => {
    if (tri === "titre") return a.task.titre.localeCompare(b.task.titre, "fr");
    if (tri === "maj") return b.task.majLe.localeCompare(a.task.majLe);
    if (tri === "echeance") {
      const fa = a.task.finPrevue ?? "9999-12-31";
      const fb = b.task.finPrevue ?? "9999-12-31";
      return fa.localeCompare(fb) || ORDRE_STATUT[a.columnId] - ORDRE_STATUT[b.columnId];
    }
    return ORDRE_STATUT[a.columnId] - ORDRE_STATUT[b.columnId] || (a.task.finPrevue ?? "9999").localeCompare(b.task.finPrevue ?? "9999");
  };
}

/** Nom de la société seul : `societeName` y ajoute le module (« Medina Textiles · Structuration »). */
export function nomSociete(task: PresentedTask) {
  const module = task.task.module;
  return module ? task.societeName.replace(` · ${TACHE_MODULE_LABELS[module]}`, "") : task.societeName;
}

/** « 2026-12-03 » → « 03/12/2026 ». */
const dateCourte = (iso: string) => {
  const [a, m, j] = iso.slice(0, 10).split("-");
  return `${j}/${m}/${a}`;
};

interface Props {
  tasks: PresentedTask[];
  tri: TriTaches;
  canManage: boolean;
  canEditTask: (task: Tache) => boolean;
  canChangeStatus: (task: Tache, status: TacheStatut) => boolean;
  pendingTaskIds: Set<string>;
  onStatusChange: (task: Tache, status: TacheStatut) => Promise<void>;
  onEdit: (task: Tache) => void;
  onDelete: (task: Tache) => void;
  /** « Ajouter pour cette société » : création avec la société déjà choisie. */
  onCreateFor?: (societeId: string) => void;
}

/** Vue bureau de « Mes tâches » : une carte par société, une ligne par tâche. */
export function TaskSocieteGroupsView({ tasks, tri, canManage, canEditTask, canChangeStatus, pendingTaskIds, onStatusChange, onEdit, onDelete, onCreateFor }: Props) {
  const groupes = useMemo(() => {
    const parSociete = new Map<string, { id: string; nom: string; taches: PresentedTask[] }>();
    for (const t of tasks) {
      const g = parSociete.get(t.task.societeId) ?? { id: t.task.societeId, nom: nomSociete(t), taches: [] };
      g.taches.push(t);
      parSociete.set(t.task.societeId, g);
    }
    const ordre = comparer(tri);
    return [...parSociete.values()]
      .map((g) => ({ ...g, taches: [...g.taches].sort(ordre) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [tasks, tri]);

  return (
    <div className="taches-groupes">
      {groupes.map((g) => {
        const ouvertes = g.taches.filter((t) => t.columnId !== "termine").length;
        return (
          <section key={g.id} className="taches-groupe" aria-label={`Tâches de ${g.nom}`}>
            <header className="taches-groupe__tete">
              <span className="taches-groupe__initiales" aria-hidden="true">{societeInitiales(g.nom)}</span>
              <div className="min-w-0 flex-1">
                <h3 className="truncate">{g.nom}</h3>
                <p>
                  {g.taches.length} tâche{g.taches.length > 1 ? "s" : ""} · {ouvertes} ouverte{ouvertes > 1 ? "s" : ""}
                </p>
              </div>
              {canManage && onCreateFor && (
                <button type="button" className="taches-groupe__ajouter" onClick={() => onCreateFor(g.id)}>
                  <Plus aria-hidden="true" />
                  <span>Ajouter pour cette société</span>
                </button>
              )}
            </header>
            <ul className="taches-lignes">
              {g.taches.map((t) => (
                <LigneTache
                  key={t.task.id}
                  item={t}
                  canManage={canManage}
                  canEditTask={canEditTask}
                  canChangeStatus={canChangeStatus}
                  isPending={pendingTaskIds.has(t.task.id)}
                  onStatusChange={onStatusChange}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function LigneTache({
  item,
  canManage,
  canEditTask,
  canChangeStatus,
  isPending,
  onStatusChange,
  onEdit,
  onDelete,
}: {
  item: PresentedTask;
  canManage: boolean;
  canEditTask: (task: Tache) => boolean;
  canChangeStatus: (task: Tache, status: TacheStatut) => boolean;
  isPending: boolean;
  onStatusChange: (task: Tache, status: TacheStatut) => Promise<void>;
  onEdit: (task: Tache) => void;
  onDelete: (task: Tache) => void;
}) {
  const { task, columnId } = item;
  const termine = columnId === "termine";
  const peutTerminer = !termine && canChangeStatus(task, "termine");
  const modifiable = canEditTask(task);
  const lectureSeule = task.origine === "societe" && !modifiable;
  const planning = getTaskPlanning(task);
  const activite = getTaskActivity(task);
  const contexte = [task.module ? TACHE_MODULE_LABELS[task.module] : null, task.description || null].filter(Boolean).join(" · ");

  return (
    <li className={cn("taches-ligne", termine && "is-termine", isPending && "is-attente")}>
      <button
        type="button"
        className={cn("taches-ligne__case", termine && "is-coche")}
        disabled={!peutTerminer || isPending}
        aria-label={termine ? `Tâche terminée : ${task.titre}` : `Marquer terminée : ${task.titre}`}
        title={termine ? "Terminée" : peutTerminer ? "Marquer comme terminée" : undefined}
        onClick={() => void onStatusChange(task, "termine")}
      >
        {termine && <Check aria-hidden="true" />}
      </button>

      <div className="taches-ligne__corps">
        {modifiable ? (
          <button type="button" className="taches-ligne__titre" onClick={() => onEdit(task)} disabled={isPending}>{task.titre}</button>
        ) : (
          <p className="taches-ligne__titre">{task.titre}</p>
        )}
        {(contexte || lectureSeule) && (
          <p className="taches-ligne__contexte" title={contexte || undefined}>
            {lectureSeule && (
              <span className="taches-ligne__interne"><Lock aria-hidden="true" />Interne · lecture seule</span>
            )}
            {contexte}
          </p>
        )}
      </div>

      <div className="taches-ligne__assigne">
        <TaskAssignee task={item} size="ledger" />
      </div>

      <div className="taches-ligne__echeance">
        {task.finPrevue ? (
          <span className="taches-ligne__date">
            {dateCourte(task.finPrevue)}
            <CalendarDays aria-hidden="true" />
          </span>
        ) : (
          <span className="taches-ligne__date is-vide"><span aria-hidden="true">—</span><span className="sr-only">Aucune fin prévue</span></span>
        )}
        <span className="taches-ligne__meta">
          {planning && <span className={cn("taches-ligne__delai", `is-${planning.tone}`)}>{planning.label}</span>}
          {planning && <span aria-hidden="true">·</span>}
          <span>{activite.label}</span>
        </span>
      </div>

      <span className={cn("taches-statut", `is-${columnId}`)}>{TACHE_STATUT_LABELS[columnId]}</span>

      <div className="taches-ligne__actions">
        <TaskNextAction task={task} canChangeStatus={canChangeStatus} onStatusChange={onStatusChange} isPending={isPending} variant="carte" />
        <TaskActionsMenu task={task} canManage={canManage} canChangeStatus={canChangeStatus} onStatusChange={onStatusChange} onEdit={onEdit} onDelete={onDelete} isPending={isPending} />
      </div>
    </li>
  );
}
