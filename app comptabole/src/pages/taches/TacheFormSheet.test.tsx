// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { Employe, Societe, Tache } from "@/types";
import { violationsAxe } from "@/test/axe";
import { resumePrevu, TacheFormSheet } from "./TacheFormSheet";

const S1 = "17a832e9-76a4-46bc-860d-b056509a6b30";
const SOCIETES = [{ id: S1, raisonSociale: "Atlas Conseil" }] as Societe[];
const EQUIPE = [{ id: "e1", prenom: "Amira", nom: "Ben Salah" }] as Employe[];
vi.mock("@/store/data", () => ({ useSocietes: () => SOCIETES, useCollaborateurs: () => EQUIPE }));

afterEach(cleanup);

// « Société » et « Confiée à » sont des listes ChoixTable (Radix) : on les ouvre au clavier puis on choisit l'option.
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
Element.prototype.scrollIntoView = () => {};
async function choisir(champ: HTMLElement, option: string) {
  fireEvent.keyDown(champ, { key: "Enter" });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}

function monter(props: Partial<Parameters<typeof TacheFormSheet>[0]> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const onOpenChange = vi.fn();
  render(<TacheFormSheet open onOpenChange={onOpenChange} onSubmit={onSubmit} {...props} />);
  return { onSubmit, onOpenChange, fiche: screen.getByRole("dialog", { name: /fiche/ }) };
}

describe("la fiche vierge", () => {
  it("résume les dates prévues sans parler d'échéance", () => {
    expect(resumePrevu("2026-12-08", "2026-12-14")).toMatch(/^7 jours, jusqu'au lun\. 14 déc\./);
    expect(resumePrevu("2026-12-08", "2026-12-08")).toMatch(/^Un seul jour, le/);
  });

  it("dit ce qui manque, puis crée la fiche avec la personne, le module et les dates", async () => {
    const { onSubmit, onOpenChange, fiche } = monter();
    expect(within(fiche).getByRole("heading", { name: "Nouvelle fiche" })).toBeTruthy();
    expect(document.activeElement?.id).toBe("tache-titre");
    const creer = within(fiche).getByRole("button", { name: "Créer la fiche" }) as HTMLButtonElement;
    expect(creer.disabled).toBe(true);
    expect(within(fiche).getByText("Il manque un titre et la société.")).toBeTruthy();

    fireEvent.change(within(fiche).getByLabelText("Titre"), { target: { value: "Contrôle TVA" } });
    await choisir(within(fiche).getByLabelText("Société"), "Atlas Conseil");
    await choisir(within(fiche).getByLabelText("Confiée à"), "Amira Ben Salah");
    fireEvent.click(within(fiche).getByRole("radio", { name: "Collecte de pièces" }));
    fireEvent.change(within(fiche).getByLabelText("Du"), { target: { value: "2026-12-08" } });
    fireEvent.change(within(fiche).getByLabelText("Au"), { target: { value: "2026-12-14" } });
    expect(within(fiche).getByText(/^7 jours/)).toBeTruthy();
    expect(creer.disabled).toBe(false);

    fireEvent.click(creer);
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({ titre: "Contrôle TVA", description: "", societeId: S1, assigneId: "e1", module: "collectes", debutPrevu: "2026-12-08", finPrevue: "2026-12-14" }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("refuse des dates inversées et permet de les effacer", () => {
    const { fiche } = monter({ defaultSocieteId: S1 });
    fireEvent.change(within(fiche).getByLabelText("Titre"), { target: { value: "Contrôle TVA" } });
    fireEvent.change(within(fiche).getByLabelText("Du"), { target: { value: "2026-12-14" } });
    fireEvent.change(within(fiche).getByLabelText("Au"), { target: { value: "2026-12-08" } });
    expect(within(fiche).getByText("Corrigez les dates prévues.")).toBeTruthy();
    fireEvent.click(within(fiche).getByRole("button", { name: "Effacer les dates" }));
    expect((within(fiche).getByLabelText("Du") as HTMLInputElement).value).toBe("");
    expect(within(fiche).getByText("Prête à ranger dans la boîte.")).toBeTruthy();
  });

  it("reprend une tâche existante et garde l'erreur du serveur visible", async () => {
    const tache = { id: "t1", titre: "Rapprochement", description: "Banque", societeId: S1, assigneId: null, module: null, debutPrevu: null, finPrevue: null } as unknown as Tache;
    const onSubmit = vi.fn().mockRejectedValue(new Error("Connexion perdue"));
    const { fiche } = monter({ tache, onSubmit });
    expect((within(fiche).getByLabelText("Titre") as HTMLInputElement).value).toBe("Rapprochement");
    expect((within(fiche).getByRole("radio", { name: "Aucun" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(fiche).getByRole("button", { name: "Enregistrer la fiche" }));
    expect(await within(fiche).findByText("Connexion perdue")).toBeTruthy();
  });

  it("masque la société imposée d'un responsable et reste accessible", async () => {
    const { fiche } = monter({ lockedSocieteId: S1, assignees: [] });
    expect(within(fiche).queryByLabelText("Société")).toBeNull();
    expect(within(fiche).getByText(/Aucun délégué dans votre société/)).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });
});
