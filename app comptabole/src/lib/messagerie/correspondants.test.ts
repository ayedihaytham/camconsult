import { describe, expect, it } from "vitest";
import type { Conversation, Employe, Message, Societe } from "@/types";
import { rangerClients, rangerEquipe, rangerGroupes } from "./correspondants";

const soc = (id: string, raisonSociale: string, p: Partial<Societe> = {}) => ({ id, raisonSociale, code: id.toUpperCase(), statut: "actif", theme: "SARL", ...p }) as unknown as Societe;
const emp = (id: string, p: Partial<Employe> = {}): Employe =>
  ({ id, prenom: id, nom: "Test", role: "societe_employe", societeId: null, statut: "actif", type: "Comptable", societesAssignees: [], ...p }) as Employe;
const conv = (e: string, p: Partial<Conversation> = {}): Conversation => ({
  id: `conv-${e}`, type: "direct", employeId: e, societeId: null, dernierMessage: "", dernierMessageLe: "", nonLus: 0, enLigne: false, ...p,
});
const msg = (conversationId: string, auteurId: string, envoyeLe: string, contenu = "…"): Message => ({
  id: `${conversationId}-${envoyeLe}`, conversationId, auteurId, contenu, envoyeLe, statut: "envoye",
});

describe("les correspondants", () => {
  const societes = [soc("a", "Atlas"), soc("b", "Bora"), soc("c", "Cèdre"), soc("z", "Zénith", { statut: "inactif" })];
  const employes = [
    emp("dA", { societeId: "a", delegue: true, prenom: "Dalia" }),
    emp("rA", { societeId: "a", prenom: "Rami" }),
    emp("rB", { societeId: "b" }),
    emp("rZ", { societeId: "z" }),
    emp("col", { role: "collaborateur" }),
  ];
  const conversations = [conv("dA"), conv("rA"), conv("rB", { nonLus: 2 }), conv("rZ"), conv("col")];

  it("range un client par carte : non-lus d'abord, puis le plus récent, responsable avant les délégués", () => {
    const messages = [msg("conv-rA", "rA", "2026-12-02T10:00", "Bonjour"), msg("conv-rB", "rB", "2026-12-01T10:00")];
    const r = rangerClients({ societes, employes, conversations, messages });
    expect(r.map((c) => c.societe.id)).toEqual(["b", "a", "c"]);
    expect(r[1].personnes.map((p) => [p.employe.id, p.role])).toEqual([["rA", "Responsable"], ["dA", "Délégué"]]);
    expect(r[1].dernierDe?.employe.id).toBe("rA");
    expect(r[0].nonLus).toBe(2);
    expect(r[2].personnes).toEqual([]);
  });

  it("garde un client en sommeil seulement s'il a déjà échangé, et cherche dans les noms et les messages", () => {
    const messages = [msg("conv-rZ", "me", "2026-12-03T10:00", "Relance TVA")];
    expect(rangerClients({ societes, employes, conversations, messages }).some((c) => c.societe.id === "z")).toBe(true);
    expect(rangerClients({ societes, employes, conversations, messages: [] }).some((c) => c.societe.id === "z")).toBe(false);
    expect(rangerClients({ societes, employes, conversations, messages, recherche: "tva" }).map((c) => c.societe.id)).toEqual(["z"]);
    expect(rangerClients({ societes, employes, conversations, messages, recherche: "dalia" }).map((c) => c.societe.id)).toEqual(["a"]);
    expect(rangerClients({ societes, employes, conversations, messages, recherche: "cedre" }).map((c) => c.societe.id)).toEqual(["c"]);
  });

  it("l'équipe ne compte que les comptes du cabinet ; les groupes se rangent par récence", () => {
    expect(rangerEquipe({ employes, conversations, messages: [] }).map((p) => p.employe.id)).toEqual(["col"]);
    const g = (id: string): Conversation => ({ ...conv(id), id, type: "groupe", employeId: null, titre: id });
    const r = rangerGroupes([g("g1"), g("g2"), conv("rA")], [msg("g2", "me", "2026-12-02T10:00")]);
    expect(r.map((x) => x.conversation.id)).toEqual(["g2", "g1"]);
  });
});
