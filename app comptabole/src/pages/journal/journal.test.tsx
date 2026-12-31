// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { violationsAxe } from "@/test/axe";
import { useJournal } from "@/store/journal";
import { JournalMainCourante } from "./JournalMainCourante";

// Données SYNTHÉTIQUES uniquement, datées d'aujourd'hui à midi pour rester dans le même jour quel que soit le fuseau.
const d = new Date();
const auj = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ENTREES = [
  { id: "1", at: `${auj}T12:30:00`, actor: "Mohamed Ayedi", action: "suppression", entity: "bordereau", label: "Bordereau RC-115 supprimé" },
  { id: "2", at: `${auj}T12:10:00`, actor: "Sana Trabelsi", action: "creation", entity: "societe", label: "Société « Cèdre » ajoutée" },
  { id: "3", at: `${auj}T11:00:00`, actor: "Sana Trabelsi", action: "connexion", entity: "compte", label: "Sana Trabelsi (collaborateur)" },
  { id: "4", at: "2026-01-05T12:00:00", actor: "Karim Jaziri", action: "modification", entity: "facture", label: "Facture 2026-001 modifiée" },
];
vi.mock("@/lib/api", async (orig) => {
  const vrai = await orig<typeof import("@/lib/api")>();
  const get = async (path: string) => {
    if (path === "/journal/mois") return [...new Set(ENTREES.map((e) => e.at.slice(0, 7)))].map((mois) => ({ mois, total: 1, sansConnexions: 1 }));
    const mois = path.match(/^\/journal\?mois=(.+)$/)?.[1];
    return mois ? structuredClone(ENTREES.filter((e) => e.at.startsWith(mois))) : [];
  };
  return { ...vrai, api: { ...vrai.api, get } };
});

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  useJournal.setState({ entries: [], mois: [], parMois: {} });
});

const monter = () =>
  render(
    <MemoryRouter initialEntries={["/journal"]}>
      <JournalMainCourante />
    </MemoryRouter>,
  );

// Le contrôle axe peut dépasser 5 s quand toute la suite tourne.
describe("journal, la main courante", { timeout: 20_000 }, () => {
  it("range les gestes par jour, connexions masquées, gestes sensibles marqués", async () => {
    monter();
    expect(await screen.findByText("Bordereau RC-115 supprimé")).toBeTruthy();
    expect(screen.getByRole("heading", { name: /^Aujourd'hui/ })).toBeTruthy();
    expect(screen.queryByText("Facture 2026-001 modifiée")).toBeNull();
    expect(screen.queryByText("Sana Trabelsi (collaborateur)")).toBeNull();
    expect(screen.getByText(/geste sensible/)).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("montre les connexions sur demande et filtre les gestes sensibles", async () => {
    monter();
    await screen.findByText("Bordereau RC-115 supprimé");
    fireEvent.click(screen.getByRole("button", { name: "Avec les connexions" }));
    expect(screen.getByText("Sana Trabelsi (collaborateur)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /accès, suppressions/ }));
    expect(screen.queryByText("Société « Cèdre » ajoutée")).toBeNull();
    expect(screen.getByText("Bordereau RC-115 supprimé")).toBeTruthy();
  });

  it("cherche une société sans tenir compte des accents", async () => {
    monter();
    await screen.findByText("Bordereau RC-115 supprimé");
    fireEvent.change(screen.getByRole("searchbox", { name: "Chercher dans le journal" }), { target: { value: "cedre" } });
    expect(screen.getByText("Société « Cèdre » ajoutée")).toBeTruthy();
    expect(screen.queryByText("Bordereau RC-115 supprimé")).toBeNull();
  });

  it("lit un ancien mois à la demande", async () => {
    monter();
    await screen.findByText("Bordereau RC-115 supprimé");
    fireEvent.keyDown(screen.getByRole("button", { name: /\d{4}$/ }), { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitemradio", { name: /Janvier 2026/ }));
    expect(await screen.findByText("Facture 2026-001 modifiée")).toBeTruthy();
    expect(screen.queryByText("Bordereau RC-115 supprimé")).toBeNull();
  });
});
