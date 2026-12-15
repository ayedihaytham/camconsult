// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { buildDashboardData } from "@/lib/dashboard/dashboardData";
import { NOW, collection, dashboardInput, employee } from "@/lib/dashboard/dashboardFixtures.test-support";
import { BarreVues, VueActivite, VueATraiter, VueEcheances, VueEquipe, vuesPermises } from "./VuesTableau";

afterEach(() => {
  cleanup();
  localStorage.clear();
});
const dans = (el: React.ReactElement) => render(<MemoryRouter>{el}</MemoryRouter>);

describe("vues du tableau de bord reprises d'app comptobole", () => {
  it("réserve la vue Équipe à l'administrateur", () => {
    expect(vuesPermises(true).map((v) => v.cle)).toContain("equipe");
    expect(vuesPermises(false).map((v) => v.cle)).not.toContain("equipe");
    const choisir = vi.fn();
    dans(<BarreVues vue="jour" onVue={choisir} admin={false} />);
    expect(screen.queryByRole("button", { name: "Équipe" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Échéances" }));
    expect(choisir).toHaveBeenCalledWith("echeances");
  });

  it("À traiter range une collecte en retard parmi les urgences", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [collection("c1", "2026-09-20", "brouillon")] }));
    dans(<VueATraiter data={data} chargement={false} />);
    const lignes = within(screen.getByRole("table")).getAllByRole("row").filter((r) => within(r).queryByRole("cell", { name: "Urgent" }));
    expect(lignes.length).toBeGreaterThan(0);
    expect(within(lignes[0]).getAllByRole("link").length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: /^Urgent/ }));
    expect(within(screen.getByRole("table")).queryAllByRole("cell", { name: "À examiner" })).toHaveLength(0);
  });

  it("À traiter dit que tout est à jour quand rien n'attend", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [] }));
    dans(<VueATraiter data={data} chargement={false} />);
    expect(screen.getAllByText(/Tout est à jour/).length).toBeGreaterThan(0);
  });

  it("Échéances classe les collectes par date limite (présentation Liste)", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [collection("c1", "2026-09-20"), collection("c2", "2026-09-30"), collection("c3", "2026-12-01")] }));
    dans(<VueEcheances data={data} chargement={false} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    for (const titre of ["En retard", "Aujourd'hui", "Plus tard"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${titre}\\s*1$`) })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: /^En retard\s*1$/ }));
    expect(within(screen.getByRole("table")).getAllByRole("link")).toHaveLength(1);
  });

  it("Échéances s'ouvre en calendrier : le jour choisi montre ses collectes, les raccourcis mènent aux retards", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [collection("c1", "2026-09-20"), collection("c2", "2026-09-30"), collection("c3", "2026-10-12")] }));
    dans(<VueEcheances data={data} chargement={false} now={NOW} />);
    expect(screen.getByRole("button", { name: "Calendrier" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("heading", { name: /^septembre 2026$/i })).toBeTruthy();
    // Aujourd'hui (30 septembre) est choisi : sa collecte est listée.
    const jour = screen.getByRole("complementary");
    expect(within(jour).getByText("1 collecte à cette date")).toBeTruthy();
    expect(within(jour).getAllByRole("link")).toHaveLength(1);
    // Le 20 septembre est en retard ; le raccourci y mène.
    expect(screen.getByRole("button", { name: /20 septembre 2026, 1 échéance/ }).className).toContain("is-retard");
    fireEvent.click(screen.getByRole("button", { name: /1 échéance en retard/ }));
    expect(screen.getByRole("button", { name: /20 septembre 2026, 1 échéance/ }).getAttribute("aria-pressed")).toBe("true");
    // Mois suivant : l'échéance d'octobre.
    fireEvent.click(screen.getByRole("button", { name: "Mois suivant" }));
    expect(screen.getByRole("heading", { name: /^octobre 2026$/i })).toBeTruthy();
    expect(screen.getByText("1 échéance ce mois")).toBeTruthy();
  });

  it("Échéances garde le dernier choix de présentation dans ce navigateur", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [collection("c1", "2026-09-20")] }));
    const { unmount } = dans(<VueEcheances data={data} chargement={false} now={NOW} />);
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    unmount();
    dans(<VueEcheances data={data} chargement={false} now={NOW} />);
    expect(screen.getByRole("button", { name: "Liste" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("table")).toBeTruthy();
  });

  it("Activité montre le journal à l'administrateur et le filtre par source", () => {
    const data = buildDashboardData(
      dashboardInput({ journalEntries: [{ id: "j1", at: NOW.toISOString(), actor: "Mohamed", action: "creation", entity: "societe", label: "Société créée" }] }),
    );
    dans(<VueActivite data={data} canUseMessaging now={NOW} admin />);
    expect(screen.getAllByText("Société créée").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Journal complet" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Fichiers/ }));
    expect(screen.queryAllByText("Société créée")).toHaveLength(0);
  });

  it("Équipe donne la charge de chaque collaborateur", () => {
    const data = buildDashboardData(dashboardInput({ collaborateurs: [employee("emp-1")] }));
    dans(<VueEquipe data={data} />);
    expect(screen.getByRole("link", { name: /en cours, 1 à faire/ })).toBeTruthy();
  });
});
