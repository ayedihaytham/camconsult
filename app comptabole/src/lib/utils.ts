import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Formatte un nombre en séparateurs français : 1 234 */
export function formatNumber(n: number): string {
  return FORMAT_NOMBRE().format(n);
}

/**
 * Formateur créé au premier usage, puis réutilisé : en construire un à chaque appel coûtait cher sur les longues listes
 * (fil de messages, tables), et le créer dès le chargement du fichier faisait payer à chaque page l'initialisation des
 * données de langue du navigateur (plusieurs centaines de millisecondes sur mobile), même sans date à afficher.
 */
export function formateurParesseux<T>(creer: () => T): () => T {
  let valeur: T | undefined;
  return () => (valeur ??= creer());
}

const FORMAT_NOMBRE = formateurParesseux(() => new Intl.NumberFormat("fr-FR"));
const FORMAT_DATE = formateurParesseux(() => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" }));
const FORMAT_HEURE = formateurParesseux(() => new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit" }));
const FORMAT_MONTANT = formateurParesseux(() => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }));

/** Montant à trois décimales, à la française (« 18 210,500 »). Formateur créé une fois : `toLocaleString` à chaque montant est
 * 60 fois plus lent et pesait sur les longues listes (docs/performance.md). */
export const formatMontant = (n: number): string => FORMAT_MONTANT().format(n);

/** Date courte fr : 07/09/2026 */
export function formatDate(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return FORMAT_DATE().format(date);
}

/** Heure : 14:32 */
export function formatTime(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  return FORMAT_HEURE().format(date);
}

/** Étiquette relative simple (Aujourd'hui / Hier / date) */
export function formatDayLabel(d: Date | string): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(date, today)) return "Aujourd'hui";
  if (isSameDay(date, yesterday)) return "Hier";
  return formatDate(date);
}

/** Temps relatif court : « à l'instant », « il y a 3 min », « il y a 2 h », « hier à 14:30 », « le 05/09/2026 ». */
export function formatRelative(d: Date | string | null | undefined): string {
  if (!d) return "jamais";
  const date = typeof d === "string" ? new Date(d) : d;
  const diffMs = Date.now() - date.getTime();
  const min = Math.floor(diffMs / 60000);
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(date, yesterday)) return `hier à ${formatTime(date)}`;
  const days = Math.floor(h / 24);
  if (days < 7) return `il y a ${days} j`;
  return `le ${formatDate(date)}`;
}

/** true si la date ISO tombe dans le mois calendaire courant. */
export function isCurrentMonth(d: string | Date | null | undefined): boolean {
  if (!d) return false;
  const date = typeof d === "string" ? new Date(d) : d;
  const now = new Date();
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth()
  );
}

/** Classes Tailwind écrites en toutes lettres (jamais construites par
 * interpolation) — le scanner JIT de Tailwind ne détecte que des chaînes
 * littérales présentes dans le code source. */
const AVATAR_PALETTE = [
  "bg-[#3F7F73] text-white",
  "bg-[#5A3F8C] text-white",
  "bg-[#8A6A2E] text-white",
  "bg-[#2F5F8C] text-white",
  "bg-[#0B2545] text-white",
] as const;

/** Couleur d'avatar stable par identifiant — chaque personne garde toujours
 * la même teinte (dérivée de la palette de graphiques du thème), pour se
 * repérer visuellement dans une liste de conversations comme Slack/Teams. */
export function avatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

/** Casse capitalisée respectueuse des accents/traits d'union/apostrophes
 * (« haytham ayedi » → « Haytham Ayedi », « jean-pierre » → « Jean-Pierre »)
 * — les noms sont normalisés à l'affichage, jamais en base, quelle que soit
 * la façon dont ils ont été saisis. */
export function toTitleCase(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/(^|[\s'-])\p{L}/gu, (m) => m.toUpperCase());
}

export function initials(name: string): string {
  // Les sociétés sont numérotées (« 05-I CARGO LINE ») : le numéro sert de monogramme.
  const order = name.trim().match(/^\d{1,3}/);
  if (order) return order[0];
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** "{prefix} X mois/ans" à partir d'une date ISO — donnée réelle (jamais une
 * estimation), utilisé pour les repères "Client depuis…" / "Collaborateur
 * depuis…" dans les tableaux d'entités. */
export function sinceLabel(iso: string, prefix: string): string {
  const start = new Date(iso);
  if (Number.isNaN(start.getTime())) return "";
  const now = new Date();
  const months =
    (now.getFullYear() - start.getFullYear()) * 12 +
    (now.getMonth() - start.getMonth());
  if (months < 1) return `${prefix} ce mois-ci`;
  if (months < 12) return `${prefix} ${months} mois`;
  const years = Math.floor(months / 12);
  return `${prefix} ${years} an${years > 1 ? "s" : ""}`;
}
