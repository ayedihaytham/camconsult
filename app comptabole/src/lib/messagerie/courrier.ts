import type { Message } from "@/types";

/* Règles partagées du fil de la messagerie (docs/messagerie-correspondants.md). */

/** Un message est « à moi » s'il vient de mon côté ; plusieurs administrateurs partagent l'auteur « me ». */
export function estDeMoi(m: Message, moi: string, admin: boolean, monAdminId?: string | null): boolean {
  return m.auteurId === moi && (!admin || !m.adminId || !monAdminId || m.adminId === monAdminId);
}

/** Jour d'un message pour le séparateur du fil : « Aujourd'hui », « Hier », sinon la date. */
export function jourDuFil(iso: string, maintenant = new Date()): string {
  const d = new Date(iso);
  const meme = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const hier = new Date(maintenant);
  hier.setDate(maintenant.getDate() - 1);
  if (meme(d, maintenant)) return "Aujourd'hui";
  if (meme(d, hier)) return "Hier";
  return new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(d);
}
