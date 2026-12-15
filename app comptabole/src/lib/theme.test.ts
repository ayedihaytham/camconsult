// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CHOIX_PALETTE_VISIBLE, appliquerTheme, enregistrerTheme, estThemeId, lireTheme, THEME_PAR_DEFAUT, THEME_STORAGE_KEY, THEMES } from "./theme";

afterEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("palettes", () => {
  it("lit la palette par défaut quand rien n'est enregistré ou que la valeur est inconnue", () => {
    expect(lireTheme()).toBe(THEME_PAR_DEFAUT);
    window.localStorage.setItem(THEME_STORAGE_KEY, "violet");
    expect(lireTheme()).toBe(THEME_PAR_DEFAUT);
  });

  it("tant que le choix est masqué, Graphite s'impose même si une autre palette était enregistrée", () => {
    expect(CHOIX_PALETTE_VISIBLE).toBe(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, "bordeaux");
    expect(lireTheme()).toBe("graphite");
    const init = readFileSync(resolve(process.cwd(), "public/theme-init.js"), "utf8");
    expect(init).toContain("var choixOuvert = false;");
  });

  it("enregistre et applique la palette choisie", () => {
    enregistrerTheme("graphite");
    expect(document.documentElement.dataset.theme).toBe("graphite");
    expect(lireTheme()).toBe("graphite");
  });

  it("met à jour la couleur de la barre du navigateur", () => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.appendChild(meta);
    appliquerTheme("bordeaux");
    expect(meta.content).toBe(THEMES.find((t) => t.id === "bordeaux")!.couleurNavigateur);
    meta.remove();
  });

  it("refuse les identifiants inconnus", () => {
    expect(estThemeId("marine")).toBe(true);
    expect(estThemeId("<script>")).toBe(false);
    expect(estThemeId(undefined)).toBe(false);
  });

  it("chaque palette a son bloc de jetons dans index.css et figure dans theme-init.js", () => {
    const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");
    const init = readFileSync(resolve(process.cwd(), "public/theme-init.js"), "utf8");
    for (const t of THEMES) {
      expect(css).toContain(`[data-theme="${t.id}"]`);
      expect(init).toContain(`"${t.id}"`);
    }
  });
});
