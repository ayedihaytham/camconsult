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
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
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

describe("messagerie : la boîte de réception", () => {
  it("une liste de conversations, la plus récente en haut ; un clic ouvre la conversation", async () => {
    afficher();
    expect(screen.getByRole("heading", { level: 1, name: "Messagerie" })).toBeTruthy();
    const liste = screen.getByRole("region", { name: "Conversations" });
    const dalia = within(liste).getByRole("button", { name: /Dalia Essai/ });
    expect(dalia.textContent).toContain("SOC-002 · Atlas Conseil");
    expect(dalia.textContent).toContain("Dalia : Les relevés sont partis.");
    // Les personnes sans échange se rangent à part, derrière « Afficher ».
    expect(within(liste).queryByRole("button", { name: /Rami Essai/ })).toBeNull();
    expect(liste.textContent).toContain("2 contacts sans échange");
    fireEvent.click(within(liste).getByRole("button", { name: "Afficher" }));
    expect(within(liste).getByRole("button", { name: /Rami Essai/ })).toBeTruthy();
    expect(within(liste).getByRole("button", { name: /Sana Essai/ }).textContent).toContain("Équipe du cabinet");
    const v = await violationsAxe(document.body);
    expect(v).toEqual([]);

    fireEvent.click(dalia);
    expect(dalia.getAttribute("aria-current")).toBe("true");
    const volet = screen.getByRole("region", { name: "Conversation avec Dalia Essai" });
    expect(within(volet).getByRole("heading", { level: 2, name: "Dalia Essai" })).toBeTruthy();
    expect(within(volet).getByText("Les relevés sont partis.")).toBeTruthy();
    expect(within(volet).queryByRole("group", { name: "Réponses prêtes" })).toBeNull();
  });

  it("les filtres et la recherche réduisent la liste", () => {
    afficher();
    const liste = screen.getByRole("region", { name: "Conversations" });
    fireEvent.click(within(liste).getByRole("button", { name: "Cabinet" }));
    expect(liste.textContent).toContain("1 contact sans échange");
    expect(within(liste).queryByRole("button", { name: /Dalia Essai/ })).toBeNull();
    fireEvent.click(within(liste).getByRole("button", { name: "Tout" }));
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher dans la messagerie" }), { target: { value: "relevés" } });
    expect(within(liste).getByRole("button", { name: /Dalia Essai/ })).toBeTruthy();
    expect(liste.textContent).not.toContain("sans échange");
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher dans la messagerie" }), { target: { value: "zzz" } });
    expect(liste.textContent).toContain("Aucune conversation ne répond à « zzz »");
  });

  it("« Nouveau message » : les clients par société, un client sans compte le dit, « Écrire » ouvre la conversation", async () => {
    afficher();
    fireEvent.click(screen.getByRole("button", { name: "Nouveau message" }));
    const fenetre = await screen.findByRole("dialog", { name: "Nouveau message" });
    const atlas = within(fenetre).getByRole("region", { name: "Atlas Conseil" });
    expect(within(atlas).getAllByRole("button").map((b) => b.textContent)).toEqual([expect.stringContaining("Responsable"), expect.stringContaining("Délégué")]);
    expect(within(within(fenetre).getByRole("region", { name: "Blue Lagoon" })).getByText(/Pas encore de compte client/)).toBeTruthy();
    fireEvent.click(within(fenetre).getByRole("button", { name: "Équipe du cabinet" }));
    fireEvent.click(within(fenetre).getByRole("button", { name: /Sana Essai/ }));
    expect(screen.getByRole("region", { name: "Conversation avec Sana Essai" })).toBeTruthy();
  });
});
