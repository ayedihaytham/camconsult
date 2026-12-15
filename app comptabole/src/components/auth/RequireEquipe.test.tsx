// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { RequireEquipe } from "./RequireEquipe";

afterEach(cleanup);

function monter(poste: string) {
  useAuth.setState({ session: { poste, role: poste === "admin" ? "admin" : "employe" } as never });
  render(
    <MemoryRouter initialEntries={["/simulation-paie"]}>
      <Routes>
        <Route element={<RequireEquipe />}>
          <Route path="/simulation-paie" element={<p>Simulation de paie</p>} />
        </Route>
        <Route path="/" element={<p>Accueil</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Simulation de paie : réservée à l'équipe du cabinet", () => {
  it("laisse entrer l'administrateur et le collaborateur", () => {
    monter("admin");
    expect(screen.getByText("Simulation de paie")).toBeTruthy();
    cleanup();
    monter("collaborateur");
    expect(screen.getByText("Simulation de paie")).toBeTruthy();
  });
  it("renvoie le responsable ou délégué de société à l'accueil, même par l'adresse", () => {
    monter("societe_employe");
    expect(screen.getByText("Accueil")).toBeTruthy();
  });
});
