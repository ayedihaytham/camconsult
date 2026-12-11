// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/lib/api", () => ({ api: { get: vi.fn(() => new Promise(() => {})), post: vi.fn(() => new Promise(() => {})), put: vi.fn(), patch: vi.fn(() => new Promise(() => {})), del: vi.fn() } }));

import { useAuth } from "@/store/auth";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import type { Employe, Message, Societe } from "@/types";
import { CourrierPage } from "./CourrierPage";

const societe = (id: string, raisonSociale: string, code: string): Societe =>
  ({ id, raisonSociale, code, theme: "SARL", statut: "actif", email: "", telephone: "" }) as unknown as Societe;
const employe = (id: string, prenom: string, p: Partial<Employe> = {}): Employe =>
  ({ id, prenom, nom: "Essai", role: "societe_employe", societeId: null, statut: "actif", type: "Comptable", societesAssignees: [], creeLe: "2026-01-01T00:00:00Z", permissions: {}, ...p }) as unknown as Employe;
const message = (conversationId: string, auteurId: string, contenu: string, envoyeLe: string): Message =>
  ({ id: `${conversationId}-${envoyeLe}`, conversationId, auteurId, contenu, envoyeLe, statut: "envoye" }) as Message;

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => {};
});
beforeEach(() => {
  useAuth.setState({ session: { role: "admin", cabinetNom: "Cabinet" } as never });
  useData.setState({
    hydrated: true,
    societes: [societe("a", "Atlas Conseil", "SOC-002"), societe("b", "Blue Lagoon", "SOC-003")],
    employes: [
      employe("ra", "Rami", { societeId: "a" }),
      employe("da", "Dalia", { societeId: "a", delegue: true }),
      employe("col", "Sana", { role: "collaborateur" }),
    ],
    messages: [message("conv-da", "da", "Les relevés sont partis.", "2026-12-10T09:00:00Z")],
    groupConversations: [],
    enLigneIds: [],
    noeuds: [],
  } as never);
});
afterEach(cleanup);

const afficher = () =>
  render(
    <MemoryRouter initialEntries={["/messagerie"]}>
      <CourrierPage />
    </MemoryRouter>,
  );

describe("messagerie : les correspondants", () => {
  it("une carte par client ; elle se déplie sur place sur le responsable et les délégués", async () => {
    afficher();
    expect(screen.getByRole("heading", { level: 1, name: "Messagerie" })).toBeTruthy();
    const onglets = screen.getAllByRole("tab");
    expect(onglets.map((o) => [o.textContent, o.getAttribute("aria-selected")])).toEqual([
      [expect.stringContaining("Vos clients"), "true"],
      [expect.stringContaining("Le cabinet"), "false"],
    ]);
    expect(onglets[0].textContent).toContain("1");
    const clients = screen.getByRole("tabpanel", { name: /Vos clients/ });
    const atlas = within(clients).getByRole("button", { name: /SOC-002/ });
    expect(atlas.textContent).toContain("Rami Essai, et 1 délégué");
    expect(atlas.textContent).toContain("Dalia : Les relevés sont partis.");
    expect(within(clients).getByRole("button", { name: /SOC-003/ }).textContent).toContain("Aucun compte client");

    fireEvent.click(atlas);
    expect(atlas.getAttribute("aria-expanded")).toBe("true");
    const depli = screen.getByRole("region", { name: "Atlas Conseil : À qui écrire ?" });
    const personnes = within(depli).getAllByRole("button", { name: /Essai/ });
    expect(personnes.map((b) => b.textContent)).toEqual([expect.stringContaining("Responsable"), expect.stringContaining("Délégué")]);
    const v = await violationsAxe(document.body);
    expect(v).toEqual([]);

    fireEvent.click(personnes[1]);
    expect(await screen.findByRole("dialog", { name: "Conversation avec Dalia Essai" })).toBeTruthy();
  });

  it("un client sans compte le dit, et l'équipe se déplie de la même façon", () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: /SOC-003/ }));
    expect(screen.getByText(/pas encore de compte client/)).toBeTruthy();
    fireEvent.keyDown(screen.getByRole("tab", { name: /Vos clients/ }), { key: "ArrowRight" });
    expect(screen.getByRole("tab", { name: /Le cabinet/ }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tabpanel", { name: /Le cabinet/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /L'équipe du cabinet/ }));
    expect(screen.queryByText(/pas encore de compte client/)).toBeNull();
    const depli = screen.getByRole("region", { name: "L'équipe du cabinet : À qui écrire ?" });
    expect(within(depli).getByRole("button", { name: /Sana Essai/ })).toBeTruthy();
    fireEvent.keyDown(depli, { key: "Escape" });
    expect(screen.queryByRole("region", { name: /L'équipe du cabinet : / })).toBeNull();
  });

  it("la recherche sans résultat de ce côté mène à l'autre", () => {
    afficher();
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher dans la messagerie" }), { target: { value: "sana" } });
    fireEvent.click(screen.getByRole("button", { name: "1 résultat dans « Le cabinet »" }));
    expect(screen.getByRole("tab", { name: /Le cabinet/ }).getAttribute("aria-selected")).toBe("true");
  });

  it("la recherche trouve un client par une personne", () => {
    afficher();
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher dans la messagerie" }), { target: { value: "dalia" } });
    const clients = screen.getByRole("tabpanel", { name: /Vos clients/ });
    expect(within(clients).getAllByRole("button").map((b) => b.textContent)).toEqual([expect.stringContaining("Atlas Conseil")]);
  });
});
