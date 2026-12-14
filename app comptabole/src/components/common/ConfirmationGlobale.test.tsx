// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { violationsAxe } from "@/test/axe";
import { ConfirmationGlobale, demanderConfirmation, useDemandeConfirmation } from "./ConfirmationGlobale";

// La carte se charge à la demande : la précharger pour que le test n'attende pas la première compilation.
beforeAll(async () => {
  await import("./CarteConfirmation");
}, 20_000);

afterEach(() => {
  cleanup();
  useDemandeConfirmation.setState({ courante: null });
});

describe("confirmation commune", { timeout: 20_000 }, () => {
  it("rien n'est monté tant qu'aucune confirmation n'est demandée", () => {
    const { container } = render(<ConfirmationGlobale />);
    expect(container.innerHTML).toBe("");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("ouvre la carte de la table et résout « oui » sur l'action", async () => {
    render(<ConfirmationGlobale />);
    let reponse!: Promise<boolean>;
    act(() => {
      reponse = demanderConfirmation({ titre: "Supprimer cette ligne ?", message: "La ligne sera retirée du tableau." });
    });
    const carte = await screen.findByRole("dialog", { name: "Supprimer cette ligne ?" });
    expect(carte.textContent).toContain("La ligne sera retirée du tableau.");
    expect(await violationsAxe(document.body)).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
    await expect(reponse).resolves.toBe(true);
    expect(useDemandeConfirmation.getState().courante).toBeNull();
  });

  it("Annuler résout « non », et une nouvelle demande annule la précédente", async () => {
    render(<ConfirmationGlobale />);
    let premiere!: Promise<boolean>;
    let seconde!: Promise<boolean>;
    act(() => {
      premiere = demanderConfirmation({ titre: "Retirer cette facture ?", confirmer: "Retirer" });
    });
    act(() => {
      seconde = demanderConfirmation({ titre: "Supprimer cette ligne ?" });
    });
    await expect(premiere).resolves.toBe(false);
    await screen.findByRole("dialog", { name: "Supprimer cette ligne ?" });
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    await expect(seconde).resolves.toBe(false);
  });
});
