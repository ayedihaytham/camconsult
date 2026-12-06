// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LayoutDashboard, ListChecks } from "lucide-react";
import { Sommaire } from "./Sommaire";
import { ChoixPalette } from "./ChoixPalette";
import { CommandPalette } from "../CommandPalette";
import { useUi } from "@/store/ui";
import { violationsAxe } from "@/test/axe";
import type { NavGroup } from "../sidebar/navigation";

const groupes: NavGroup[] = [
  {
    label: "Aujourd'hui",
    items: [
      { label: "Tableau de bord", description: "Priorités du jour", to: "/", icon: LayoutDashboard },
      { label: "Mes tâches", to: "/taches", icon: ListChecks, badgeKey: "taches" },
    ],
  },
];

vi.mock("../sidebar/useNavigationGroups", () => ({ useNavigationGroups: () => groupes }));
vi.mock("../sidebar/useCompteursMenu", () => ({ useCompteursMenu: () => ({ unreadMessages: 0, compteurs: { taches: 2, collectes: 0 } }) }));
vi.mock("@/store/data", () => ({ useNotifications: () => [], useSocietes: () => [{ id: "s1", raisonSociale: "Atlas", code: "ATL" }] }));
vi.mock("@/store/auth", () => ({ useAuth: () => ({ session: { nom: "Nadia", fonction: "Comptable" } }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ poste: "collaborateur", canSeeSociete: () => true, lectureSeule: false }) }));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null, useChoisirSociete: () => () => undefined }));
vi.mock("@/store/societeActive", () => ({ useSocieteActiveStore: () => () => undefined }));

beforeEach(() => useUi.setState({ sommaireOpen: false, paletteOpen: false }));
afterEach(cleanup);

describe("accessibilité de la coque (axe-core, WCAG A/AA hors contraste)", () => {
  it("Sommaire ouvert : aucune violation", async () => {
    useUi.setState({ sommaireOpen: true });
    render(
      <MemoryRouter initialEntries={["/taches"]}>
        <Sommaire />
      </MemoryRouter>,
    );
    expect(screen.getByRole("dialog", { name: "Sommaire" })).toBeTruthy();
    expect(await violationsAxe()).toEqual([]);
  });

  it("« Aller à… » ouvert : aucune violation", async () => {
    useUi.setState({ paletteOpen: true });
    render(
      <MemoryRouter>
        <CommandPalette />
      </MemoryRouter>,
    );
    expect(await violationsAxe()).toEqual([]);
  });

  it("choix de la palette : groupe radio nommé, une seule option dans l'ordre de tabulation", async () => {
    render(<ChoixPalette />);
    const radios = screen.getAllByRole("radio");
    expect(radios.filter((r) => r.getAttribute("tabindex") === "0")).toHaveLength(1);
    expect(await violationsAxe()).toEqual([]);
  });
});
