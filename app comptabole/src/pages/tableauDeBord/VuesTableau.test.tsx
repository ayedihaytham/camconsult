// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { buildDashboardData } from "@/lib/dashboard/dashboardData";
import { NOW, collection, dashboardInput, employee } from "@/lib/dashboard/dashboardFixtures.test-support";
import { BarreVues, VueActivite, VueATraiter, VueEcheances, VueEquipe, vuesPermises } from "./VuesTableau";

afterEach(cleanup);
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

  it("Échéances classe les collectes par date limite", () => {
    const data = buildDashboardData(dashboardInput({ collectes: [collection("c1", "2026-09-20"), collection("c2", "2026-09-30"), collection("c3", "2026-12-01")] }));
    dans(<VueEcheances data={data} chargement={false} />);
    for (const titre of ["En retard", "Aujourd'hui", "Plus tard"]) {
      expect(screen.getByRole("button", { name: new RegExp(`^${titre}\\s*1$`) })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole("button", { name: /^En retard\s*1$/ }));
    expect(within(screen.getByRole("table")).getAllByRole("link")).toHaveLength(1);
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
