import type { Conversation, Employe, Message, Societe } from "@/types";

/*
 * Messagerie, « les correspondants » (docs/messagerie-correspondants.md) : côté cabinet, une carte par client ; on l'ouvre, on choisit
 * son responsable ou un délégué, puis la conversation s'ouvre. L'équipe du cabinet et les groupes se rangent de la même façon.
 * Les conversations, non-lus et présences restent ceux de src/store/data.ts (useConversations) : ce module ne fait que les ranger.
 */

export interface Correspondant {
  employe: Employe;
  conversation: Conversation;
  dernier: Message | null;
  /** « Responsable » ou « Délégué » pour un client ; le type de poste pour l'équipe. */
  role: string;
}

export interface CarteClient {
  societe: Societe;
  personnes: Correspondant[];
  nonLus: number;
  dernier: Message | null;
  /** Auteur du dernier message, parmi les personnes du client ; null si c'est le cabinet. */
  dernierDe: Correspondant | null;
  enLigne: boolean;
}

export const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function derniersMessages(messages: Message[]): Map<string, Message> {
  const derniers = new Map<string, Message>();
  for (const m of messages) {
    const d = derniers.get(m.conversationId);
    if (!d || d.envoyeLe < m.envoyeLe) derniers.set(m.conversationId, m);
  }
  return derniers;
}

const actif = (e: Employe, dernier: Message | null) => e.statut !== "inactif" || Boolean(dernier);
const parRecence = (a: { dernier: Message | null }, b: { dernier: Message | null }) =>
  (b.dernier?.envoyeLe ?? "").localeCompare(a.dernier?.envoyeLe ?? "");
const nom = (e: Employe) => `${e.prenom} ${e.nom}`;

function correspondant(e: Employe, convs: Map<string, Conversation>, derniers: Map<string, Message>, role: string): Correspondant | null {
  const conversation = convs.get(e.id);
  if (!conversation) return null;
  const dernier = derniers.get(conversation.id) ?? null;
  return actif(e, dernier) ? { employe: e, conversation, dernier, role } : null;
}

/** Les clients du cabinet : non-lus d'abord, puis le plus récent échange, puis l'ordre alphabétique. */
export function rangerClients({
  societes,
  employes,
  conversations,
  messages,
  recherche = "",
}: {
  societes: Societe[];
  employes: Employe[];
  conversations: Conversation[];
  messages: Message[];
  recherche?: string;
}): CarteClient[] {
  const derniers = derniersMessages(messages);
  const convs = new Map(conversations.filter((c) => c.type === "direct" && c.employeId).map((c) => [c.employeId!, c]));
  const q = sansAccent(recherche.trim());
  const cartes: CarteClient[] = [];
  for (const societe of societes) {
    const personnes = employes
      .filter((e) => e.role === "societe_employe" && e.societeId === societe.id)
      .sort((a, b) => Number(Boolean(a.delegue)) - Number(Boolean(b.delegue)) || nom(a).localeCompare(nom(b), "fr"))
      .map((e) => correspondant(e, convs, derniers, e.delegue ? "Délégué" : "Responsable"))
      .filter((p): p is Correspondant => p !== null);
    const dernierP = [...personnes].filter((p) => p.dernier).sort(parRecence)[0] ?? null;
    const dernier = dernierP?.dernier ?? null;
    if (societe.statut === "inactif" && !dernier) continue;
    if (q) {
      const texte = sansAccent(
        [societe.raisonSociale, societe.code, ...personnes.map((p) => `${nom(p.employe)} ${p.dernier?.contenu ?? ""}`)].join(" "),
      );
      if (!texte.includes(q)) continue;
    }
    cartes.push({
      societe,
      personnes,
      nonLus: personnes.reduce((n, p) => n + (p.conversation.nonLus ?? 0), 0),
      dernier,
      dernierDe: dernier && dernierP && dernier.auteurId === dernierP.employe.id ? dernierP : null,
      enLigne: personnes.some((p) => p.conversation.enLigne),
    });
  }
  return cartes.sort(
    (a, b) =>
      Number(b.nonLus > 0) - Number(a.nonLus > 0) || parRecence(a, b) || a.societe.raisonSociale.localeCompare(b.societe.raisonSociale, "fr"),
  );
}

/** L'équipe interne du cabinet (collaborateurs et responsables des collaborateurs), les plus récents échanges d'abord. */
export function rangerEquipe({
  employes,
  conversations,
  messages,
  recherche = "",
}: {
  employes: Employe[];
  conversations: Conversation[];
  messages: Message[];
  recherche?: string;
}): Correspondant[] {
  const derniers = derniersMessages(messages);
  const convs = new Map(conversations.filter((c) => c.type === "direct" && c.employeId).map((c) => [c.employeId!, c]));
  const q = sansAccent(recherche.trim());
  return employes
    .filter((e) => e.role !== "societe_employe")
    .map((e) => correspondant(e, convs, derniers, e.role === "responsable_collaborateurs" ? "Responsable des collaborateurs" : e.type))
    .filter((p): p is Correspondant => p !== null)
    .filter((p) => !q || sansAccent(`${nom(p.employe)} ${p.role} ${p.dernier?.contenu ?? ""}`).includes(q))
    .sort((a, b) => Number(b.conversation.nonLus > 0) - Number(a.conversation.nonLus > 0) || parRecence(a, b) || nom(a.employe).localeCompare(nom(b.employe), "fr"));
}

/** Les groupes, les plus récents d'abord. */
export function rangerGroupes(conversations: Conversation[], messages: Message[], recherche = ""): { conversation: Conversation; dernier: Message | null }[] {
  const derniers = derniersMessages(messages);
  const q = sansAccent(recherche.trim());
  return conversations
    .filter((c) => c.type === "groupe")
    .map((conversation) => ({ conversation, dernier: derniers.get(conversation.id) ?? null }))
    .filter((g) => !q || sansAccent(`${g.conversation.titre ?? ""} ${g.dernier?.contenu ?? ""}`).includes(q))
    .sort((a, b) => Number(b.conversation.nonLus > 0) - Number(a.conversation.nonLus > 0) || parRecence(a, b));
}
