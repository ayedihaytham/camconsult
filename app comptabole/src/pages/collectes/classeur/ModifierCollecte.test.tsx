// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import type { CollecteFull } from "@/types";
import { ModifierCollecte } from "./ModifierCollecte";

const update = vi.fn().mockResolvedValue(undefined);
const etat = { update, list: [{ id: "c2", societeId: "s1", periode: "Novembre 2026" }] };
vi.mock("@/store/collectes", () => ({ useCollectes: (choisir: (s: typeof etat) => unknown) => choisir(etat) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const collecte = { id: "c1", societeId: "s1", periode: "Décembre 2026", devise: "TND" } as CollecteFull;

/** Le bouton « Fermer » de la fenêtre vit dans la grande carte (Dialog) : le test la reproduit. */
const monter = (onFermer = vi.fn()) =>
  render(
    <DialogPrimitive.Root open>
      <ModifierCollecte c={collecte} onFermer={onFermer} />
    </DialogPrimitive.Root>,
  );

afterEach(() => {
  cleanup();
  update.mockClear();
});

describe("Modifier la période ou la devise d'une collecte", () => {
  it("enregistre la nouvelle période et la devise choisie, puis ferme", async () => {
    const onFermer = vi.fn();
    monter(onFermer);
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: " Janvier 2027 " } });
    fireEvent.click(screen.getByRole("radio", { name: /EUR/ }));
    fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(update).toHaveBeenCalledWith("c1", { periode: "Janvier 2027", devise: "EUR" }));
    expect(onFermer).toHaveBeenCalled();
  });

  it("refuse une période vide ou déjà prise par une autre collecte du client", () => {
    monter();
    const enregistrer = screen.getByRole("button", { name: "Enregistrer" });
    expect(enregistrer).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "novembre 2026" } });
    expect(screen.getByRole("alert").textContent).toContain("déjà une collecte");
    expect(enregistrer).toHaveProperty("disabled", true);
    fireEvent.change(screen.getByLabelText("Période"), { target: { value: "" } });
    expect(screen.getByRole("alert").textContent).toContain("Indiquez la période");
  });
});
