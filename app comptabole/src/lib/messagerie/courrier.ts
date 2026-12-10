import type { Conversation, Message } from "@/types";

/*
 * Modèle du « courrier » (/messagerie, docs/cartes-table.md) : une carte par conversation ; celles où le dernier mot est à l'autre
 * attendent une réponse et passent devant. Les conversations sans aucun message ne sont pas posées sur la table : on les ouvre depuis
 * « Nouvelle conversation ».
 */

export interface LettreCourrier {
  conversation: Conversation;
  dernier: Message | null;
  /** Le dernier message vient de l'autre côté : il attend une réponse. */
  attend: boolean;
}

/** Un message est « à moi » s'il vient de mon côté ; plusieurs administrateurs partagent l'auteur « me ». */
export function estDeMoi(m: Message, moi: string, admin: boolean, monAdminId?: string | null): boolean {
  return m.auteurId === moi && (!admin || !m.adminId || !monAdminId || m.adminId === monAdminId);
}

export function trierCourrier(
  conversations: Conversation[],
  messages: Message[],
  moi: string,
): { aRepondre: LettreCourrier[]; repondu: LettreCourrier[]; vierges: Conversation[] } {
  const derniers = new Map<string, Message>();
  for (const m of messages) {
    const d = derniers.get(m.conversationId);
    if (!d || d.envoyeLe < m.envoyeLe) derniers.set(m.conversationId, m);
  }
  const lettres: LettreCourrier[] = [];
  const vierges: Conversation[] = [];
  for (const c of conversations) {
    const dernier = derniers.get(c.id) ?? null;
    if (!dernier) vierges.push(c);
    // Côté cabinet, un message d'un autre administrateur reste « de notre côté » : on ne s'y répond pas.
    else lettres.push({ conversation: c, dernier, attend: dernier.auteurId !== moi });
  }
  lettres.sort((a, b) => (b.dernier?.envoyeLe ?? "").localeCompare(a.dernier?.envoyeLe ?? ""));
  return { aRepondre: lettres.filter((l) => l.attend), repondu: lettres.filter((l) => !l.attend), vierges };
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
