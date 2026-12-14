import { formateurParesseux } from "@/lib/utils";
import type { JournalEntry } from "@/store/journal";
import type {
  AppNotification,
  Bordereau,
  Collecte,
  CollecteStatut,
  Conversation,
  Employe,
  Noeud,
  Societe,
  Tache,
  TacheStatut,
} from "@/types";

/** `responsable` : le responsable des collaborateurs — même présentation que l'administrateur, mais sans journal, bordereaux ni vue Équipe. */
export type DashboardRole = "admin" | "responsable" | "collaborateur" | "societe_employe";

/** Présentation « cabinet » : l'administrateur et le responsable des collaborateurs. */
export const vueCabinet = (role: DashboardRole) => role === "admin" || role === "responsable";
export type DashboardTone = "neutral" | "primary" | "warning" | "destructive" | "success";

export interface DashboardKpi {
  id: "clients" | "collectes" | "tasks" | "messages" | "deadline" | "documents" | "toComplete" | "validated";
  label: string;
  value: number | string;
  supportingText: string;
  tone?: DashboardTone;
}

export type AttentionGroup = "urgent" | "review" | "communication" | "other";

export interface DashboardAttentionItem {
  id: string;
  type: "collecte" | "message" | "notification" | "societe" | "bordereau";
  group: AttentionGroup;
  severity: "critical" | "warning" | "review" | "information";
  title: string;
  description: string;
  date: string;
  route: string;
  badge: string;
}

export type DeadlineBucket = "overdue" | "today" | "week" | "later";

export interface DashboardDeadline {
  id: string;
  societeName: string;
  periode: string;
  echeance: string;
  daysFromToday: number;
  bucket: DeadlineBucket;
  badge: string;
  route: string;
  statut?: CollecteStatut;
}

/** Une collecte à traiter (poste de triage) : en retard, à examiner (transmise par le client) ou à corriger côté client. */
export type TriageGroupe = "retard" | "examiner" | "corriger";

export interface DashboardTriageItem {
  id: string;
  groupe: TriageGroupe;
  societeId: string;
  societeName: string;
  periode: string;
  statut: CollecteStatut;
  echeance: string | null;
  /** Jours avant l'échéance (négatif = en retard), null sans échéance. */
  daysFromToday: number | null;
  tableauxDemandes: number;
  tableauxTransmis: number;
  tableauxValides: number;
  route: string;
  /** Autres collectes de la même société (hors archivées). */
  autres: Array<{ id: string; periode: string; statut: CollecteStatut; route: string }>;
}

export interface DashboardTaskRow extends Tache {
  societeName: string;
  assigneeName: string;
}

export interface DashboardTeamMember {
  id: string;
  name: string;
  initials: string;
  active: boolean;
  online: boolean;
  aFaire: number;
  enCours: number;
  done: number;
  open: number;
  total: number;
}

export interface DashboardFileActivity {
  id: string;
  name: string;
  format?: string;
  societeName: string;
  updatedAt: string;
}

export interface DashboardMessageActivity {
  id: string;
  label: string;
  initials: string;
  preview: string;
  updatedAt: string;
  unread: number;
  online: boolean;
}

export interface DashboardCollectionCounts {
  brouillon: number;
  transmis: number;
  a_corriger: number;
  valide: number;
}

export interface DashboardCollectionActivity {
  id: string;
  periode: string;
  /** Nom affiché : la période saisie, sinon la date de création de la collecte. */
  libelle: string;
  statut: CollecteStatut;
  echeance: string | null;
  updatedAt: string;
  route: string;
  /** Avancement côté client : tableaux transmis ou validés sur les tableaux demandés par le cabinet (null si rien n'est demandé). */
  progress: number | null;
}

export interface DashboardTaskCounts {
  a_faire: number;
  en_cours: number;
  termine: number;
}

/** Une société du portefeuille : où en sont ses collectes en cours (circuit client → cabinet). */
export interface DashboardPortefeuilleItem {
  societeId: string;
  societeName: string;
  enCours: number;
  brouillon: number;
  transmis: number;
  aCorriger: number;
  valide: number;
  enRetard: number;
  prochaine: { echeance: string; periode: string; route: string } | null;
  route: string;
}

export interface DashboardViewModel {
  role: DashboardRole;
  kpis: DashboardKpi[];
  attentionItems: DashboardAttentionItem[];
  deadlines: DashboardDeadline[];
  /** File « À traiter maintenant » : les collectes qui demandent une action du cabinet, les plus urgentes d'abord. */
  triage: DashboardTriageItem[];
  /** Une ligne par société ayant des collectes non archivées, les plus en retard d'abord. */
  portefeuille: DashboardPortefeuilleItem[];
  taskCounts: DashboardTaskCounts;
  taskRows: DashboardTaskRow[];
  otherTaskRows: DashboardTaskRow[];
  resumeTask: DashboardTaskRow | null;
  collectionCounts: DashboardCollectionCounts;
  team: DashboardTeamMember[];
  recentFiles: DashboardFileActivity[];
  recentMessages: DashboardMessageActivity[];
  unreadMessages: DashboardMessageActivity[];
  collections: DashboardCollectionActivity[];
  journalEntries: JournalEntry[];
  currentCollection: Collecte | null;
  nextDeadline: DashboardDeadline | null;
  unpointedBordereaux: number;
  unpointedAmount: number;
}

export interface DashboardDataInput {
  role: DashboardRole;
  viewerEmployeId: string | null;
  canUseMessaging: boolean;
  now: Date;
  societes: Societe[];
  collaborateurs: Employe[];
  noeuds: Noeud[];
  taches: Tache[];
  conversations: Conversation[];
  notifications: AppNotification[];
  collectes: Collecte[];
  bordereaux: Bordereau[];
  journalEntries: JournalEntry[];
  adminName: string;
  selectedEmployeeId?: string | null;
}

/** A local lens can only narrow the server-authorized inputs. Messages stay viewer-specific. */
export function scopeDashboardInput(input: DashboardDataInput): DashboardDataInput {
  if (input.role !== "admin" || !input.selectedEmployeeId) return input;
  const employee = input.collaborateurs.find((item) => item.id === input.selectedEmployeeId);
  const taches = input.taches.filter((task) => task.assigneId === employee?.id);
  const ids = new Set([...(employee?.societesAssignees ?? []), ...taches.map((task) => task.societeId)]);
  const societes = input.societes.filter((item) => ids.has(item.id));
  const allowed = new Set(societes.map((item) => item.id));
  return { ...input, societes, taches,
    collectes: input.collectes.filter((item) => allowed.has(item.societeId)),
    noeuds: input.noeuds.filter((item) => item.societeId && allowed.has(item.societeId)),
    bordereaux: [],
  };
}

export function dashboardDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function dashboardDateStrip(now: Date): Date[] {
  return Array.from({ length: 6 }, (_, index) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + index));
}

export function transmissionRows(deadlines: DashboardDeadline[], date: string) {
  return { selected: deadlines.filter((item) => item.echeance === date),
    upcoming: deadlines.filter((item) => item.echeance > date).slice(0, 2) };
}

const DAY_MS = 86_400_000;

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function parseDateOnly(value: string): Date {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

/** Jours entre aujourd'hui et une date (négatif = passée). */
export function daysBetween(date: string, now: Date): number {
  return Math.round((startOfDay(parseDateOnly(date)).getTime() - startOfDay(now).getTime()) / DAY_MS);
}

const FORMAT_JOUR_LONG = formateurParesseux(() => new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" }));

function isCurrentMonth(value: string | null | undefined, now: Date): boolean {
  if (!value) return false;
  const date = new Date(value);
  return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth();
}

function plural(count: number, singular: string, pluralValue = `${singular}s`) {
  return `${count} ${count === 1 ? singular : pluralValue}`;
}

export function isOpenTask(task: Pick<Tache, "statut">): boolean {
  return task.statut === "a_faire" || task.statut === "en_cours";
}

export function collectionLabel(collecte: Pick<Collecte, "periode" | "creeLe">): string {
  const periode = collecte.periode?.trim();
  if (periode) return periode;
  return `Collecte du ${FORMAT_JOUR_LONG().format(new Date(collecte.creeLe))}`;
}

/** Part des tableaux demandés au client qui sont transmis ou validés, en pourcentage. */
export function collectionProgress(collecte: Pick<Collecte, "statut" | "tableauxDemandes" | "tableauxTransmis" | "tableauxValides">): number | null {
  if (collecte.statut === "valide") return 100;
  const demandes = collecte.tableauxDemandes ?? 0;
  if (demandes <= 0) return null;
  const faits = (collecte.tableauxTransmis ?? 0) + (collecte.tableauxValides ?? 0);
  return Math.min(100, Math.round((faits / demandes) * 100));
}

export function isClosedCollection(collecte: Pick<Collecte, "statut">): boolean {
  return collecte.statut === "valide" || collecte.statut === "archive";
}

/**
 * Une collecte ouverte attend le cabinet quand le client lui a transmis au moins un tableau (même règle que l'enveloppe « à examiner »
 * de Collectes). Sans le compte des tableaux (fiche hors liste), l'état « transmis » suffit.
 */
export function attendLeCabinet(collecte: Pick<Collecte, "statut" | "tableauxTransmis">): boolean {
  if (isClosedCollection(collecte)) return false;
  return (collecte.tableauxTransmis ?? Number(collecte.statut === "transmis")) > 0;
}

export function isOverdueCollection(
  collecte: Pick<Collecte, "statut" | "echeance">,
  now: Date,
): boolean {
  return Boolean(
    collecte.echeance && !isClosedCollection(collecte) && daysBetween(collecte.echeance, now) < 0,
  );
}

export function isActionableCollection(
  collecte: Pick<Collecte, "statut" | "echeance">,
  now: Date,
): boolean {
  return (
    collecte.statut === "transmis" ||
    collecte.statut === "a_corriger" ||
    isOverdueCollection(collecte, now)
  );
}

export function getDeadlineBucket(echeance: string, now: Date): DeadlineBucket {
  const days = daysBetween(echeance, now);
  if (days < 0) return "overdue";
  if (days === 0) return "today";
  if (days <= 7) return "week";
  return "later";
}

function deadlineBadge(days: number): string {
  if (days < 0) return `En retard de ${plural(Math.abs(days), "jour")}`;
  if (days === 0) return "Aujourd'hui";
  if (days === 1) return "Demain";
  return `Dans ${days} jours`;
}

function initials(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

function taskCounts(taches: Tache[]): DashboardTaskCounts {
  return {
    a_faire: taches.filter((task) => task.statut === "a_faire").length,
    en_cours: taches.filter((task) => task.statut === "en_cours").length,
    termine: taches.filter((task) => task.statut === "termine").length,
  };
}

function collectionCounts(collectes: Collecte[]): DashboardCollectionCounts {
  return {
    brouillon: collectes.filter((item) => item.statut === "brouillon").length,
    transmis: collectes.filter((item) => item.statut === "transmis").length,
    a_corriger: collectes.filter((item) => item.statut === "a_corriger").length,
    valide: collectes.filter((item) => item.statut === "valide").length,
  };
}

function buildDeadlines(
  collectes: Collecte[],
  societyNames: Map<string, string>,
  now: Date,
): DashboardDeadline[] {
  return collectes
    .filter((collecte) => collecte.echeance && !isClosedCollection(collecte))
    .map((collecte) => {
      const daysFromToday = daysBetween(collecte.echeance!, now);
      return {
        id: collecte.id,
        societeName: societyNames.get(collecte.societeId) ?? "Société",
        periode: collecte.periode,
        echeance: collecte.echeance!,
        daysFromToday,
        bucket: getDeadlineBucket(collecte.echeance!, now),
        badge: deadlineBadge(daysFromToday),
        route: `/collectes/${collecte.id}`,
        statut: collecte.statut,
      };
    })
    .sort((left, right) => left.daysFromToday - right.daysFromToday || left.societeName.localeCompare(right.societeName));
}

const TRIAGE_ORDRE: Record<TriageGroupe, number> = { retard: 0, examiner: 1, corriger: 2 };

export function buildTriage(collectes: Collecte[], societyNames: Map<string, string>, now: Date): DashboardTriageItem[] {
  const items: DashboardTriageItem[] = [];
  for (const collecte of collectes) {
    if (isClosedCollection(collecte)) continue;
    const retard = isOverdueCollection(collecte, now);
    const groupe: TriageGroupe | null = retard ? "retard" : collecte.statut === "transmis" ? "examiner" : collecte.statut === "a_corriger" ? "corriger" : null;
    if (!groupe) continue;
    items.push({
      id: collecte.id,
      groupe,
      societeId: collecte.societeId,
      societeName: societyNames.get(collecte.societeId) ?? "Société",
      periode: collecte.periode,
      statut: collecte.statut,
      echeance: collecte.echeance,
      daysFromToday: collecte.echeance ? daysBetween(collecte.echeance, now) : null,
      tableauxDemandes: collecte.tableauxDemandes ?? 0,
      tableauxTransmis: collecte.tableauxTransmis ?? 0,
      tableauxValides: collecte.tableauxValides ?? 0,
      route: `/collectes/${collecte.id}`,
      autres: collectes
        .filter((autre) => autre.societeId === collecte.societeId && autre.id !== collecte.id && autre.statut !== "archive")
        .map((autre) => ({ id: autre.id, periode: autre.periode, statut: autre.statut, route: `/collectes/${autre.id}` })),
    });
  }
  return items.sort(
    (a, b) =>
      TRIAGE_ORDRE[a.groupe] - TRIAGE_ORDRE[b.groupe] ||
      (a.daysFromToday ?? Number.MAX_SAFE_INTEGER) - (b.daysFromToday ?? Number.MAX_SAFE_INTEGER) ||
      a.societeName.localeCompare(b.societeName, "fr"),
  );
}

export function buildPortefeuille(collectes: Collecte[], societyNames: Map<string, string>, now: Date): DashboardPortefeuilleItem[] {
  const map = new Map<string, DashboardPortefeuilleItem>();
  for (const c of collectes) {
    if (c.statut === "archive") continue;
    const item = map.get(c.societeId) ?? {
      societeId: c.societeId, societeName: societyNames.get(c.societeId) ?? "Société", enCours: 0, brouillon: 0, transmis: 0, aCorriger: 0, valide: 0, enRetard: 0, prochaine: null, route: `/collectes/${c.id}`,
    };
    if (c.statut === "valide") item.valide += 1;
    else {
      item.enCours += 1;
      if (c.statut === "brouillon") item.brouillon += 1;
      else if (c.statut === "transmis") item.transmis += 1;
      else if (c.statut === "a_corriger") item.aCorriger += 1;
      if (isOverdueCollection(c, now)) item.enRetard += 1;
      if (c.echeance && (!item.prochaine || c.echeance < item.prochaine.echeance)) { item.prochaine = { echeance: c.echeance, periode: c.periode, route: `/collectes/${c.id}` }; item.route = item.prochaine.route; }
    }
    map.set(c.societeId, item);
  }
  return [...map.values()].sort((a, b) => b.enRetard - a.enRetard || b.enCours - a.enCours || a.societeName.localeCompare(b.societeName, "fr"));
}

function buildAttentionItems(
  input: DashboardDataInput,
  societyNames: Map<string, string>,
): DashboardAttentionItem[] {
  const collectionItems = input.collectes.flatMap<DashboardAttentionItem>((collecte) => {
    const title = societyNames.get(collecte.societeId) ?? "Société";
    if (isOverdueCollection(collecte, input.now)) {
      const days = Math.abs(daysBetween(collecte.echeance!, input.now));
      return [{
        id: `collecte-overdue-${collecte.id}`,
        type: "collecte",
        group: "urgent",
        severity: "critical",
        title,
        description: `${collecte.periode} · échéance dépassée de ${plural(days, "jour")}`,
        date: collecte.echeance!,
        route: `/collectes/${collecte.id}`,
        badge: "En retard",
      }];
    }
    if (collecte.statut === "a_corriger") {
      return [{
        id: `collecte-correction-${collecte.id}`,
        type: "collecte",
        group: "urgent",
        severity: "warning",
        title,
        description: `${collecte.periode} · des éléments doivent être corrigés`,
        date: collecte.majLe,
        route: `/collectes/${collecte.id}`,
        badge: "Correction",
      }];
    }
    if (collecte.statut === "transmis") {
      return [{
        id: `collecte-review-${collecte.id}`,
        type: "collecte",
        group: "review",
        severity: "review",
        title,
        description: `${collecte.periode} · collecte transmise au cabinet`,
        date: collecte.transmisLe ?? collecte.majLe,
        route: `/collectes/${collecte.id}`,
        badge: "À vérifier",
      }];
    }
    return [];
  });

  const messageItems = input.canUseMessaging
    ? input.conversations
        .filter((conversation) => conversation.nonLus > 0)
        .map<DashboardAttentionItem>((conversation) => ({
          id: `message-${conversation.id}`,
          type: "message",
          group: "communication",
          severity: "information",
          title: conversation.type === "groupe"
            ? conversation.titre ?? "Conversation de groupe"
            : conversationLabel(conversation, input),
          description: conversation.dernierMessage || "Nouveau message",
          date: conversation.dernierMessageLe,
          route: "/messagerie",
          badge: `${conversation.nonLus} non lu${conversation.nonLus > 1 ? "s" : ""}`,
        }))
    : [];

  const notificationItems = input.notifications
    .filter((notification) => !notification.lu && !["message", "collecte"].includes(notification.type))
    .map<DashboardAttentionItem>((notification) => ({
      id: `notification-${notification.id}`,
      type: "notification",
      group: "other",
      severity: "information",
      title: notification.titre,
      description: notification.corps,
      date: notification.creeLe,
      route: notification.lien || "/",
      badge: "À consulter",
    }));

  const pendingSocieties = input.role === "societe_employe"
    ? []
    : input.societes
        .filter((societe) => societe.statut === "en_attente")
        .map<DashboardAttentionItem>((societe) => ({
          id: `societe-${societe.id}`,
          type: "societe",
          group: "review",
          severity: "review",
          title: societe.raisonSociale,
          description: "Société en attente de traitement",
          date: societe.creeLe,
          route: "/societes",
          badge: "En attente",
        }));

  const unpointed = input.role === "admin"
    ? input.bordereaux.filter((bordereau) => !bordereau.pointe)
    : [];
  const bordereauItems: DashboardAttentionItem[] = unpointed.length > 0
    ? [{
        id: "bordereaux-unpointed",
        type: "bordereau",
        group: "other",
        severity: "information",
        title: "Bordereaux à pointer",
        description: `${plural(unpointed.length, "bordereau")} non pointé${unpointed.length > 1 ? "s" : ""}`,
        date: unpointed.map((item) => item.majLe).sort()[0] ?? input.now.toISOString(),
        route: "/bordereaux",
        badge: "À pointer",
      }]
    : [];

  const groupOrder: Record<AttentionGroup, number> = {
    urgent: 0,
    review: 1,
    communication: 2,
    other: 3,
  };

  return [...collectionItems, ...messageItems, ...notificationItems, ...pendingSocieties, ...bordereauItems]
    .sort((left, right) => groupOrder[left.group] - groupOrder[right.group] || left.date.localeCompare(right.date));
}

function conversationLabel(conversation: Conversation, input: DashboardDataInput): string {
  if (conversation.type === "groupe") return conversation.titre ?? "Conversation de groupe";
  if (input.role !== "admin" && conversation.employeId === input.viewerEmployeId) return input.adminName;
  const employee = input.collaborateurs.find((item) => item.id === conversation.employeId);
  return employee ? `${employee.prenom} ${employee.nom}` : input.adminName;
}

export function buildDashboardData(source: DashboardDataInput): DashboardViewModel {
  const input = scopeDashboardInput(source);
  const societyNames = new Map(input.societes.map((societe) => [societe.id, societe.raisonSociale]));
  const employees = new Map(input.collaborateurs.map((employee) => [employee.id, `${employee.prenom} ${employee.nom}`]));
  const orderedTasks = [...input.taches].sort((a, b) => b.majLe.localeCompare(a.majLe) || b.creeLe.localeCompare(a.creeLe) || a.id.localeCompare(b.id));
  const row = (task: Tache): DashboardTaskRow => ({ ...task, societeName: societyNames.get(task.societeId) ?? "Société", assigneeName: employees.get(task.assigneId ?? "") ?? "Non attribuée" });
  const taskRows = input.role === "societe_employe" ? [] : orderedTasks.filter((task) => vueCabinet(input.role) || task.assigneId === input.viewerEmployeId).map(row);
  const otherTaskRows = input.role === "collaborateur" ? orderedTasks.filter((task) => task.assigneId !== input.viewerEmployeId).map(row) : [];
  const resumeTask = taskRows.find((task) => task.statut === "en_cours") ?? null;
  const deadlines = buildDeadlines(input.collectes, societyNames, input.now);
  const tasks = taskCounts(input.role === "societe_employe" ? input.taches : taskRows);
  const collections = collectionCounts(input.collectes.filter((item) => item.statut !== "archive"));
  const openTasks = tasks.a_faire + tasks.en_cours;
  const actionableCollections = input.collectes.filter((item) => isActionableCollection(item, input.now));
  const overdueCollections = input.collectes.filter((item) => isOverdueCollection(item, input.now));
  const unreadMessages = input.canUseMessaging
    ? input.conversations.reduce((total, conversation) => total + conversation.nonLus, 0)
    : 0;
  const unreadThreads = input.canUseMessaging
    ? input.conversations.filter((conversation) => conversation.nonLus > 0).length
    : 0;
  const activeSocieties = input.societes.filter((societe) => societe.statut === "actif");
  const files = input.noeuds.filter((node) => node.type === "fichier");
  const openCollections = input.collectes.filter((item) => !isClosedCollection(item));
  const nextDeadline = deadlines.find((deadline) => deadline.daysFromToday >= 0) ?? deadlines[0] ?? null;
  const currentCollection = [...openCollections].sort((left, right) => {
    if (left.echeance && right.echeance) return left.echeance.localeCompare(right.echeance);
    if (left.echeance) return -1;
    if (right.echeance) return 1;
    return right.majLe.localeCompare(left.majLe);
  })[0] ?? null;

  const kpis: DashboardKpi[] = input.role === "societe_employe"
    ? [
        {
          id: "collectes",
          label: "Collectes ouvertes",
          value: openCollections.length,
          supportingText: overdueCollections.length > 0
            ? `${plural(overdueCollections.length, "échéance")} en retard`
            : "Aucune échéance en retard",
          tone: overdueCollections.length > 0 ? "destructive" : "neutral",
        },
        {
          id: "toComplete",
          label: "À compléter",
          value: openCollections.filter((item) => item.statut === "brouillon" || item.statut === "a_corriger").length,
          supportingText: "Collectes à remplir ou à corriger",
          tone: openCollections.some((item) => item.statut === "a_corriger") ? "warning" : "neutral",
        },
        {
          id: "validated",
          label: "Validées",
          value: input.collectes.filter((item) => item.statut === "valide").length,
          supportingText: "Collectes validées par le cabinet",
        },
      ]
    : [
        {
          id: "clients",
          label: vueCabinet(input.role) ? "Clients actifs" : "Mes sociétés",
          value: vueCabinet(input.role) ? activeSocieties.length : input.societes.length,
          supportingText: `${input.societes.filter((societe) => isCurrentMonth(societe.creeLe, input.now)).length} ajoutées ce mois`,
        },
        {
          id: "collectes",
          label: "Collectes à traiter",
          value: actionableCollections.length,
          supportingText: overdueCollections.length > 0
            ? `${plural(overdueCollections.length, "échéance")} en retard`
            : "Aucune échéance en retard",
          tone: overdueCollections.length > 0 ? "destructive" : "neutral",
        },
        {
          id: "tasks",
          label: vueCabinet(input.role) ? "Tâches ouvertes" : "Mes tâches ouvertes",
          value: openTasks,
          supportingText: `${input.taches.filter((task) => isCurrentMonth(task.creeLe, input.now)).length} créées ce mois`,
        },
        ...(input.canUseMessaging ? [{
          id: "messages" as const,
          label: "Messages non lus",
          value: unreadMessages,
          supportingText: unreadThreads > 0 ? plural(unreadThreads, "conversation") : "Aucun message non lu",
          tone: unreadMessages > 0 ? "primary" as const : "neutral" as const,
        }] : []),
      ];

  const presence = new Map(
    input.conversations.flatMap((conversation) =>
      conversation.type === "direct" && conversation.employeId
        ? [[conversation.employeId, conversation.enLigne] as const]
        : [],
    ),
  );
  const team = input.collaborateurs
    .map<DashboardTeamMember>((collaborateur) => {
      const assigned = input.taches.filter((task) => task.assigneId === collaborateur.id);
      const count = (status: TacheStatut) => assigned.filter((task) => task.statut === status).length;
      const aFaire = count("a_faire");
      const enCours = count("en_cours");
      const done = count("termine");
      const name = `${collaborateur.prenom} ${collaborateur.nom}`;
      return {
        id: collaborateur.id,
        name,
        initials: initials(name),
        active: collaborateur.statut === "actif",
        online: presence.get(collaborateur.id) ?? false,
        aFaire,
        enCours,
        done,
        open: aFaire + enCours,
        total: assigned.length,
      };
    })
    .filter((member) => !input.selectedEmployeeId || input.role !== "admin" || member.id === input.selectedEmployeeId)
    .sort((left, right) => left.name.localeCompare(right.name));

  const recentFiles = [...files]
    .sort((left, right) => right.majLe.localeCompare(left.majLe))
    .slice(0, 8)
    .map<DashboardFileActivity>((file) => ({
      id: file.id,
      name: file.libelle,
      format: file.format,
      societeName: file.societeId ? societyNames.get(file.societeId) ?? "Société" : "Cabinet",
      updatedAt: file.majLe,
    }));

  const recentMessages = input.canUseMessaging
    ? [...input.conversations]
        .sort((left, right) => right.dernierMessageLe.localeCompare(left.dernierMessageLe))
        .map<DashboardMessageActivity>((conversation) => {
          const label = conversationLabel(conversation, input);
          return {
            id: conversation.id,
            label,
            initials: initials(label),
            preview: conversation.dernierMessage,
            updatedAt: conversation.dernierMessageLe,
            unread: conversation.nonLus,
            online: conversation.enLigne,
          };
        })
    : [];

  const unpointed = input.bordereaux.filter((bordereau) => !bordereau.pointe);

  return {
    role: input.role,
    kpis,
    attentionItems: buildAttentionItems(input, societyNames),
    deadlines,
    triage: input.role === "societe_employe" ? [] : buildTriage(input.collectes, societyNames, input.now),
    portefeuille: input.role === "societe_employe" ? [] : buildPortefeuille(input.collectes, societyNames, input.now),
    taskCounts: tasks,
    taskRows,
    otherTaskRows,
    resumeTask,
    collectionCounts: collections,
    team: input.role === "admin" ? team : [],
    recentFiles,
    recentMessages: recentMessages.slice(0, 8),
    unreadMessages: recentMessages.filter((message) => message.unread > 0).slice(0, 3),
    collections: [...(input.role === "societe_employe" ? input.collectes.filter((item) => item.statut !== "archive") : openCollections)]
      .sort((left, right) => right.majLe.localeCompare(left.majLe))
      .map((collecte) => ({
        progress: collectionProgress(collecte),
        libelle: collectionLabel(collecte),
        id: collecte.id,
        periode: collecte.periode,
        statut: collecte.statut,
        echeance: collecte.echeance,
        updatedAt: collecte.majLe,
        route: `/collectes/${collecte.id}`,
      })),
    journalEntries: input.role === "admin" ? [...input.journalEntries].sort((left, right) => right.at.localeCompare(left.at)).slice(0, 8) : [],
    currentCollection,
    nextDeadline,
    unpointedBordereaux: unpointed.length,
    unpointedAmount: unpointed.reduce(
      (total, bordereau) => total + bordereau.lignes.reduce((sum, line) => sum + (Number(line.montant) || 0), 0),
      0,
    ),
  };
}
