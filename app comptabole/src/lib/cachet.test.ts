import { describe, expect, it } from "vitest";
import { detourer, opaciteEncre } from "./cachet";

describe("cachet : détourage de la photo", () => {
  it("garde l'encre bleue ou noire, efface le papier même ombré", () => {
    expect(opaciteEncre(30, 40, 110)).toBe(1);
    expect(opaciteEncre(20, 20, 20)).toBe(1);
    expect(opaciteEncre(185, 185, 182)).toBe(0);
    expect(opaciteEncre(150, 150, 148)).toBe(0);
  });

  it("recadre sur le tracé et ignore les poussières", () => {
    const l = 40;
    const h = 30;
    const rgba = new Uint8ClampedArray(l * h * 4);
    for (let i = 0; i < l * h; i++) rgba.set([180, 180, 178, 255], i * 4);
    const encre = (x: number, y: number) => rgba.set([30, 40, 110, 255], (y * l + x) * 4);
    for (let x = 10; x < 30; x++) for (let y = 8; y < 14; y++) encre(x, y);
    encre(1, 28);
    expect(detourer(rgba, l, h, 10)).toEqual({ x: 10, y: 8, largeur: 20, hauteur: 6 });
    expect(rgba[(28 * l + 1) * 4 + 3]).toBe(0);
    expect(rgba[3]).toBe(0);
  });

  it("ne rend rien sur une feuille vierge", () => {
    const rgba = new Uint8ClampedArray(16 * 4).fill(190);
    expect(detourer(rgba, 4, 4)).toBeNull();
  });
});
