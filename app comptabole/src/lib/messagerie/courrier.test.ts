import { describe, expect, it } from "vitest";
import type { Conversation, Message } from "@/types";
import { estDeMoi, jourDuFil, trierCourrier } from "./courrier";

const conv = (id: string): Conversation => ({
  id,
  type: "direct",
  employeId: id,
  societeId: null,
  dernierMessage: "",
  dernierMessageLe: "",
  nonLus: 0,
  enLigne: false,
});
const msg = (conversationId: string, auteurId: string, envoyeLe: string, p: Partial<Message> = {}): Message => ({
  id: `${conversationId}-${envoyeLe}`,
  conversationId,
  auteurId,
  contenu: "…",
  envoyeLe,
  statut: "envoye",
  ...p,
});

describe("le courrier", () => {
  it("met devant les conversations où le dernier mot est à l'autre, et écarte celles sans message", () => {
    const r = trierCourrier(
      [conv("a"), conv("b"), conv("c")],
      [msg("a", "me", "2026-12-01T10:00"), msg("a", "a", "2026-12-02T10:00"), msg("b", "b", "2026-12-01T09:00"), msg("b", "me", "2026-12-03T09:00")],
      "me",
    );
    expect(r.aRepondre.map((l) => l.conversation.id)).toEqual(["a"]);
    expect(r.repondu.map((l) => l.conversation.id)).toEqual(["b"]);
    expect(r.vierges.map((c) => c.id)).toEqual(["c"]);
  });

  it("reconnaît un message d'un autre administrateur", () => {
    const m = msg("a", "me", "2026-12-01T10:00", { adminId: "adm2" });
    expect(estDeMoi(m, "me", true, "adm1")).toBe(false);
    expect(estDeMoi(m, "me", true, "adm2")).toBe(true);
  });

  it("nomme le jour du fil", () => {
    const now = new Date("2026-12-09T12:00:00");
    expect(jourDuFil("2026-12-09T08:00:00", now)).toBe("Aujourd'hui");
    expect(jourDuFil("2026-12-08T08:00:00", now)).toBe("Hier");
  });
});
