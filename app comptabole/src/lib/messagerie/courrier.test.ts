import { describe, expect, it } from "vitest";
import type { Message } from "@/types";
import { estDeMoi, jourDuFil } from "./courrier";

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
