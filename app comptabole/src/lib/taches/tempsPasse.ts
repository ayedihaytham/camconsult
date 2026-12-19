import type { Tache } from "@/types";

/** Le temps passé sur une tâche (maquette 13) : du premier « Commencer » (commenceLe) à « Terminer » (termineLe), en temps écoulé. */
export type TempsPasse = { enCours: boolean; duree: string; detail: string };

const MINUTE = 60_000;
const deux = (n: number) => String(n).padStart(2, "0");
const jourMois = (d: Date) => `${deux(d.getDate())}/${deux(d.getMonth() + 1)}`;
const heure = (d: Date) => `${deux(d.getHours())}:${deux(d.getMinutes())}`;
const memeJour = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** « 35 min », « 1 h 20 », « 2 jours 4 h » : jamais plus de deux unités. */
export function dureeLisible(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / MINUTE));
  if (minutes < 1) return "moins d'une minute";
  if (minutes < 60) return `${minutes} min`;
  const heures = Math.floor(minutes / 60);
  if (heures < 24) {
    const reste = minutes % 60;
    return reste ? `${heures} h ${deux(reste)}` : `${heures} h`;
  }
  const jours = Math.floor(heures / 24);
  const resteH = heures % 24;
  return `${jours} jour${jours > 1 ? "s" : ""}${resteH ? ` ${resteH} h` : ""}`;
}

/** null quand rien ne compte : tâche à faire, ou commencée avant que l'heure de début soit enregistrée. */
export function tempsPasse(t: Pick<Tache, "statut" | "commenceLe" | "termineLe">, maintenant: Date = new Date()): TempsPasse | null {
  if (!t.commenceLe || t.statut === "a_faire") return null;
  const debut = new Date(t.commenceLe);
  if (Number.isNaN(debut.getTime())) return null;
  if (t.statut === "en_cours") {
    const jour = memeJour(debut, maintenant) ? "aujourd'hui" : `le ${jourMois(debut)}`;
    return { enCours: true, duree: `En cours depuis ${dureeLisible(maintenant.getTime() - debut.getTime())}`, detail: `Commencée ${jour} à ${heure(debut)}` };
  }
  if (!t.termineLe) return null;
  const fin = new Date(t.termineLe);
  if (Number.isNaN(fin.getTime())) return null;
  const detail = memeJour(debut, fin)
    ? `Le ${jourMois(debut)}, de ${heure(debut)} à ${heure(fin)}`
    : `Du ${jourMois(debut)} ${heure(debut)} au ${jourMois(fin)} ${heure(fin)}`;
  return { enCours: false, duree: `Faite en ${dureeLisible(fin.getTime() - debut.getTime())}`, detail };
}
