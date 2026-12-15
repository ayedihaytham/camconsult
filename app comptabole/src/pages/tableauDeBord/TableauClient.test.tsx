// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TableauClient } from "./TableauClient";

const CONVERSATIONS = [
  { id: "f1", type: "direct", employeId: "emp-9", dernierMessage: "Bonjour", dernierMessageLe: "2026-12-10T09:00:00Z", nonLus: 0, enLigne: true },
  { id: "f2", type: "groupe", titre: "Clôture 2026", employeId: null, dernierMessage: "Il manque le relevé", dernierMessageLe: "2026-12-01T09:00:00Z", nonLus: 2, enLigne: false },
];
let conversations: unknown[] = CONVERSATIONS;

vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ employeId: "emp-9", isAdmin: false, can: () => true }) }));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null }));
vi.mock("@/hooks/usePortefeuille", () => ({ usePortefeuille: () => ({ chargement: false, erreur: false, recharger: vi.fn() }) }));
vi.mock("@/store/auth", () => ({ useAuth: (choisir: (s: unknown) => unknown) => choisir({ session: { nom: "haytham ayedi", cabinetNom: "Cabinet Ayadi Mohamed" } }) }));
vi.mock("@/store/data", () => ({ useConversations: () => conversations }));
vi.mock("@/store/collectes", () => ({ useCollectes: (choisir: (s: unknown) => unknown) => choisir({ list: [] }) }));
vi.mock("@/components/layout/tapis/CoinTable", () => ({ CoinTable: () => null, JourTable: () => null }));

afterEach(() => {
  cleanup();
  conversations = CONVERSATIONS;
});

const monter = () =>
  render(
    <MemoryRouter>
      <TableauClient />
    </MemoryRouter>,
  );

describe("carte Messagerie d'un compte de société (comme l'onglet Messages d'app comptobole)", () => {
  it("montre le contact au cabinet et ouvre les fils non lus", () => {
    monter();
    expect(screen.getByText("Votre contact au cabinet")).toBeTruthy();
    expect(screen.getByText("Cabinet Ayadi Mohamed")).toBeTruthy();
    const fil = screen.getByRole("link", { name: /Ouvrir la conversation avec Clôture 2026, 2 non lus/ });
    expect(fil.getAttribute("href")).toBe("/messagerie?conversation=f2");
    expect(screen.getByRole("link", { name: "Écrire au cabinet" }).getAttribute("href")).toBe("/messagerie?conversation=f1");
  });

  it("dit que tout est à jour sans message non lu", () => {
    conversations = [CONVERSATIONS[0]];
    monter();
    expect(screen.getByText("Vous êtes à jour avec le cabinet.")).toBeTruthy();
  });
});
