// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Employe, EmployePermissions } from "@/types";
import { EmployeAccesSheet } from "./EmployeAccesSheet";

const toastSucces = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSucces, error: vi.fn() } }));

const PERMS: EmployePermissions = { consulterDossiers: true, deposerFichiers: false, modifierSocietes: false, supprimer: false, messagerie: true };
vi.mock("@/store/data", () => ({
  useSocietes: () => [
    { id: "s1", raisonSociale: "Atlas Conseil", code: "ATL" },
    { id: "s2", raisonSociale: "Delta SARL", code: "DLT" },
  ],
  defaultPermissions: () => PERMS,
  PERMISSION_LABELS: {
    consulterDossiers: "Consulter les dossiers",
    deposerFichiers: "Déposer des fichiers",
    modifierSocietes: "Modifier les fiches sociétés",
    supprimer: "Supprimer des éléments",
    messagerie: "Accès à la messagerie",
  },
}));

const employe = {
  id: "e1",
  prenom: "Nadia",
  nom: "Ben Ali",
  identifiant: "n.benali",
  email: "n@cabinet.test",
  type: "Comptable",
  statut: "actif",
  creeLe: "2026-10-12T08:00:00.000Z",
  societesAssignees: ["s1"],
  permissions: PERMS,
} as unknown as Employe;

beforeEach(() => toastSucces.mockReset());
afterEach(cleanup);

const monter = (onSave: (id: string, s: string[], p: EmployePermissions) => void | Promise<void>, onOpenChange = vi.fn()) =>
  render(<EmployeAccesSheet open onOpenChange={onOpenChange} employe={employe} onSave={onSave} />);

describe("volet des accès d'un collaborateur", () => {
  it("enregistre les choix, annonce le succès et se ferme une fois l'enregistrement réussi", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    monter(onSave, onOpenChange);
    fireEvent.click(screen.getByRole("checkbox", { name: /Delta SARL/ }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer les accès" }));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(onSave).toHaveBeenCalledWith("e1", ["s1", "s2"], PERMS);
    expect(toastSucces).toHaveBeenCalledWith("Accès mis à jour");
  });

  it("en cas d'échec : reste ouvert, garde les choix, montre l'erreur et n'annonce aucun succès", async () => {
    const onSave = vi.fn().mockRejectedValue(new Error("Accès refusé par le serveur"));
    const onOpenChange = vi.fn();
    monter(onSave, onOpenChange);
    const delta = screen.getByRole("checkbox", { name: /Delta SARL/ });
    fireEvent.click(delta);
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer les accès" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Accès refusé par le serveur");
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(toastSucces).not.toHaveBeenCalled();
    expect(delta.getAttribute("aria-checked")).toBe("true");
  });

  it("bloque un second envoi pendant l'enregistrement", async () => {
    let terminer: () => void = () => {};
    const onSave = vi.fn(() => new Promise<void>((r) => (terminer = r)));
    monter(onSave);
    const bouton = screen.getByRole("button", { name: "Enregistrer les accès" });
    fireEvent.click(bouton);
    expect(await screen.findByRole("button", { name: /Enregistrement…/ })).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: /Enregistrement…/ }));
    expect(onSave).toHaveBeenCalledTimes(1);
    terminer();
  });
});
