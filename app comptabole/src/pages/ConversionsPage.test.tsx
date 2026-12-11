// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { ConversionsPage } from "./ConversionsPage";

describe("page Conversions", () => {
  afterEach(cleanup);

  it("propose les deux sens et ouvre PDF vers Excel", () => {
    render(
      <MemoryRouter>
        <ConversionsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: "Excel vers PDF" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "PDF vers Excel" })).toBeTruthy();
    // Par défaut : Excel vers PDF.
    expect(document.querySelector('input[type="file"]')?.getAttribute("accept")).toBe(".xlsx,.xls");

    fireEvent.click(screen.getByRole("button", { name: "PDF vers Excel" }));
    expect(document.querySelector('input[type="file"]')?.getAttribute("accept")).toBe(".pdf,application/pdf");
    // Avant tout dépôt : l'écran de départ (zone de dépôt et aperçu vide).
    expect(screen.getByText("Aucun document sélectionné")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Importer un fichier" })).toBeTruthy();
  });

  it("affiche le bandeau (traitement local, compteurs) et l'écran de départ, sans options de mise en page", () => {
    render(
      <MemoryRouter>
        <ConversionsPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Conversions" })).toBeTruthy();
    expect(screen.getByText(/Traitement 100 % local/)).toBeTruthy();
    for (const l of ["Fichiers", "Convertis", "Feuilles"]) expect(screen.getAllByText(l).length).toBeGreaterThan(0);
    expect(screen.getByText("Dépôt & File de conversion")).toBeTruthy();
    // les options d'orientation, de format, d'en-tête et de fusion ont été retirées
    expect(screen.queryByRole("button", { name: "Paysage" })).toBeNull();
    expect(screen.queryByText("Options du PDF")).toBeNull();
    expect(screen.getByText(/Déposez un fichier ci-dessus/)).toBeTruthy();
  });

  it("glisser-déposer : seuls les fichiers du bon format sont convertis", async () => {
    render(
      <MemoryRouter>
        <ConversionsPage />
      </MemoryRouter>,
    );
    const zone = document.querySelector('[data-tour="conversions-upload"]') as HTMLElement;
    const texte = new File(["x"], "notes.txt", { type: "text/plain" });
    fireEvent.drop(zone, { dataTransfer: { files: [texte] } });
    // un .txt n'ajoute aucune ligne à la file
    expect(screen.queryByText("File de conversion")).toBeNull();
  });
});
