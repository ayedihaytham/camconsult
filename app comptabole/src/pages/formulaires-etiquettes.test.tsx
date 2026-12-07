// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { ImmoCategorie } from "@/types";
import { violationsAxe } from "@/test/axe";
import { BalanceLigneFormSheet } from "./etatsFinanciers/BalanceLigneFormSheet";
import { ImmoBienFormSheet } from "./etatsFinanciers/ImmoBienFormSheet";
import { SuiviDeviseLotFormSheet } from "./suiviDevise/SuiviDeviseLotFormSheet";

// La case à cocher (Radix) mesure sa taille : jsdom n'a pas ResizeObserver.
beforeAll(() => vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} }));
afterEach(cleanup);

/** Chaque champ visible du volet porte un nom accessible venu d'une étiquette (pas d'un simple placeholder). */
function champsSansEtiquette(): string[] {
  const volet = screen.getByRole("dialog");
  return [...volet.querySelectorAll<HTMLElement>("input:not([type=hidden]), textarea, [role=combobox]")]
    .filter((e) => e.getAttribute("aria-hidden") !== "true" && !(e instanceof HTMLInputElement && e.type === "checkbox"))
    .filter((e) => {
      const labels = (e as HTMLInputElement).labels;
      return !(labels && labels.length > 0) && !e.getAttribute("aria-labelledby") && !e.getAttribute("aria-label");
    })
    .map((e) => e.outerHTML.slice(0, 80));
}

const CATEGORIE: ImmoCategorie = { id: "c1", nom: "Matériel informatique", taux: 33.33, masse: "corporelle" as ImmoCategorie["masse"], majLe: "2026-01-01" };

describe("formulaires migrés vers Field : chaque champ a son étiquette", () => {
  it("ligne de balance", async () => {
    render(<BalanceLigneFormSheet open onOpenChange={vi.fn()} onSubmit={vi.fn()} />);
    expect(champsSansEtiquette()).toEqual([]);
    expect(screen.getByLabelText("Code AFFECTAT").getAttribute("list")).toBe("affectat-codes-datalist");
    expect(await violationsAxe(screen.getByRole("dialog"))).toEqual([]);
  });

  it("lot LC : le régime (liste) et le prix de référence (avec son aide)", async () => {
    render(<SuiviDeviseLotFormSheet open onOpenChange={vi.fn()} onSubmit={vi.fn()} />);
    expect(champsSansEtiquette()).toEqual([]);
    expect(screen.getByRole("combobox", { name: /Régime/ })).toBeTruthy();
    expect(await violationsAxe(screen.getByRole("dialog"))).toEqual([]);
  });

  it("bien immobilisé", async () => {
    render(<ImmoBienFormSheet open onOpenChange={vi.fn()} categories={[CATEGORIE]} bien={null} onSubmit={vi.fn()} />);
    expect(champsSansEtiquette()).toEqual([]);
    expect(screen.getByRole("combobox", { name: /Catégorie/ })).toBeTruthy();
    expect(await violationsAxe(screen.getByRole("dialog"))).toEqual([]);
  });
});
