// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { violationsAxe } from "@/test/axe";
import { SaisieLot } from "./suiviDevise/releve/Saisies";

afterEach(cleanup);

/** Chaque champ visible de la saisie porte un nom accessible venu d'une étiquette (pas d'un simple placeholder). */
function champsSansEtiquette(cadre: HTMLElement): string[] {
  return [...cadre.querySelectorAll<HTMLElement>("input:not([type=hidden]), textarea")]
    .filter((e) => e.getAttribute("aria-hidden") !== "true")
    .filter((e) => {
      const labels = (e as HTMLInputElement).labels;
      return !(labels && labels.length > 0) && !e.getAttribute("aria-labelledby") && !e.getAttribute("aria-label");
    })
    .map((e) => e.outerHTML.slice(0, 80));
}

describe("saisies sur place : chaque champ a son étiquette", () => {
  it("lot LC : le régime (choix) et le prix de référence (avec son aide)", async () => {
    render(<SaisieLot devise="EUR" onFermer={vi.fn()} onEnregistrer={vi.fn()} />);
    const cadre = screen.getByRole("form", { name: "Nouvelle lettre de crédit" });
    expect(screen.getByRole("group", { name: "Écart du lot" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Écart par tonne/ }));
    expect(screen.getByLabelText(/Prix de référence par tonne \(EUR\)/)).toBeTruthy();
    expect(champsSansEtiquette(cadre)).toEqual([]);
    expect(await violationsAxe(cadre)).toEqual([]);
  });
});
