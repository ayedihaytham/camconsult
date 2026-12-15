// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { Building2, ClipboardList, LayoutDashboard } from "lucide-react";
import type { NavGroup } from "../sidebar/navigation";
import { society } from "@/lib/dashboard/dashboardFixtures.test-support";
import { violationsAxe } from "@/test/axe";
import { useUi } from "@/store/ui";
import { BarreCasier } from "./BarreCasier";

const groupes: NavGroup[] = [
  { label: "Aujourd'hui", items: [{ label: "Tableau de bord", to: "/", icon: LayoutDashboard }] },
  {
    label: "Clients",
    items: [
      { label: "Sociétés", to: "/societes", icon: Building2 },
      { label: "Collectes de pièces", to: "/collectes", icon: ClipboardList },
    ],
  },
];

vi.mock("../sidebar/useNavigationGroups", () => ({ useNavigationGroups: () => groupes }));
vi.mock("@/store/data", () => ({ useSocietes: () => [{ ...society("s1"), raisonSociale: "Atlas Conseil" }] }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ canSeeSociete: () => true, lectureSeule: false }) }));
const auth = { session: { poste: null as string | null } };
vi.mock("@/store/auth", () => ({ useAuth: (sel: (s: typeof auth) => unknown) => sel(auth) }));
vi.mock("./OutilsCasier", () => ({ OutilsCasier: () => <div role="group" aria-label="Société active, courrier et compte" /> }));

function Adresse() {
  const { pathname, search } = useLocation();
  return <output aria-label="Adresse">{pathname + search}</output>;
}

const monter = (chemin = "/collectes") =>
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <BarreCasier />
      <Routes>
        <Route path="*" element={<Adresse />} />
      </Routes>
    </MemoryRouter>,
  );

afterEach(() => {
  cleanup();
  useUi.setState({ sommaireOpen: false });
});

describe("barre du casier", () => {
  it("la poignée ramène à l'accueil, pour le cabinet comme pour un compte de société", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Tous les modules" }));
    expect(screen.getByRole("status", { name: "Adresse" }).textContent).toBe("/");
    expect(useUi.getState().sommaireOpen).toBe(false);
    cleanup();
    auth.session.poste = "societe_employe";
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Tous les modules" }));
    expect(screen.getByRole("status", { name: "Adresse" }).textContent).toBe("/");
    expect(useUi.getState().sommaireOpen).toBe(false);
    auth.session.poste = null;
  });

  it("porte l'accueil et l'étiquette du module ouvert", () => {
    monter();
    const fil = screen.getByRole("navigation", { name: "Fil d'Ariane" });
    expect(fil.querySelector('a[href="/"]')?.textContent).toContain("Accueil");
    expect(fil.querySelector('[aria-current="page"]')?.textContent).toBe("Collectes de pièces");
    expect(screen.queryByRole("link", { name: /Retour/ })).toBeNull();
  });

  it("propose le retour à la liste sur une page de détail", () => {
    monter("/collectes/42");
    expect(screen.getByRole("link", { name: /Retour/ }).getAttribute("href")).toBe("/collectes");
  });

  it("« / » rejoint le ruban ; les flèches choisissent une carte, Entrée l'ouvre", () => {
    monter();
    const champ = screen.getByRole("combobox", { name: "Piocher un module ou un dossier client" });
    fireEvent.keyDown(document.body, { key: "/" });
    expect(document.activeElement).toBe(champ);
    fireEvent.change(champ, { target: { value: "soc" } });
    const options = screen.getAllByRole("option");
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    fireEvent.keyDown(champ, { key: "ArrowDown" });
    expect(champ.getAttribute("aria-activedescendant")).toBe(options[1]?.id ?? options[0].id);
    fireEvent.keyDown(champ, { key: "ArrowUp" });
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(screen.getByRole("status", { name: "Adresse" }).textContent).toBe("/societes");
  });

  it("dit quand rien ne correspond, et Échap vide le ruban sans ouvrir le Sommaire", () => {
    monter();
    const champ = screen.getByRole("combobox");
    fireEvent.change(champ, { target: { value: "zzz" } });
    expect(screen.getByText(/Rien ne correspond à « zzz »/)).toBeTruthy();
    fireEvent.keyDown(champ, { key: "Escape" });
    expect((champ as HTMLInputElement).value).toBe("");
    expect(useUi.getState().sommaireOpen).toBe(false);
  });

  it("n'a pas de défaut d'accessibilité détectable", async () => {
    const { container } = monter("/collectes/42");
    expect(await violationsAxe(container)).toEqual([]);
  });
});
