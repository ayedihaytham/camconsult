// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { echapOuvreSommaire, indexSuivant } from "./raccourcis";

const touche = (key: string, init: KeyboardEventInit = {}, cible?: HTMLElement) => {
  const e = new KeyboardEvent("keydown", { key, cancelable: true, bubbles: true, ...init });
  if (cible) Object.defineProperty(e, "target", { value: cible });
  return e;
};

afterEach(() => {
  document.body.innerHTML = "";
});

describe("Échap ouvre le Sommaire", () => {
  it("quand rien d'autre n'est ouvert", () => {
    expect(echapOuvreSommaire(touche("Escape"))).toBe(true);
  });

  it("pas pour une autre touche ni avec un modificateur", () => {
    expect(echapOuvreSommaire(touche("Enter"))).toBe(false);
    expect(echapOuvreSommaire(touche("Escape", { ctrlKey: true }))).toBe(false);
  });

  it("pas si la page a déjà traité la touche", () => {
    const e = touche("Escape");
    e.preventDefault();
    expect(echapOuvreSommaire(e)).toBe(false);
  });

  it("pas dans un champ de saisie (Échap y annule l'édition)", () => {
    expect(echapOuvreSommaire(touche("Escape", {}, document.createElement("input")))).toBe(false);
    expect(echapOuvreSommaire(touche("Escape", {}, document.createElement("textarea")))).toBe(false);
  });

  it("pas quand un dialogue ou un menu est ouvert", () => {
    document.body.innerHTML = '<div role="dialog" data-state="open"></div>';
    expect(echapOuvreSommaire(touche("Escape"))).toBe(false);
    document.body.innerHTML = '<div role="menu"></div>';
    expect(echapOuvreSommaire(touche("Escape"))).toBe(false);
  });

  it("un dialogue fermé ne bloque pas", () => {
    document.body.innerHTML = '<div role="dialog" data-state="closed"></div>';
    expect(echapOuvreSommaire(touche("Escape"))).toBe(true);
  });
});

describe("déplacement au clavier dans le Sommaire", () => {
  // Trois colonnes : 3, 2 et 4 modules (index 0-2, 3-4, 5-8).
  const colonnes = [3, 2, 4];

  it("haut et bas suivent l'ordre de lecture et bouclent", () => {
    expect(indexSuivant("ArrowDown", 0, colonnes)).toBe(1);
    expect(indexSuivant("ArrowDown", 8, colonnes)).toBe(0);
    expect(indexSuivant("ArrowUp", 0, colonnes)).toBe(8);
  });

  it("gauche et droite changent de colonne au même rang", () => {
    expect(indexSuivant("ArrowRight", 1, colonnes)).toBe(4);
    expect(indexSuivant("ArrowRight", 4, colonnes)).toBe(6);
    expect(indexSuivant("ArrowLeft", 5, colonnes)).toBe(3);
  });

  it("le rang est ramené au dernier module d'une colonne plus courte", () => {
    expect(indexSuivant("ArrowLeft", 8, colonnes)).toBe(4);
    expect(indexSuivant("ArrowRight", 8, colonnes)).toBe(2);
  });

  it("Début, Fin, et les touches sans effet", () => {
    expect(indexSuivant("Home", 5, colonnes)).toBe(0);
    expect(indexSuivant("End", 0, colonnes)).toBe(8);
    expect(indexSuivant("a", 0, colonnes)).toBeNull();
    expect(indexSuivant("ArrowDown", 0, [])).toBeNull();
  });
});
