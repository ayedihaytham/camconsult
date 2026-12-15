/**
 * Palettes de l'interface. Les couleurs vivent dans src/index.css (`[data-theme="…"]`) ; ce module ne fait que les nommer,
 * les décrire pour le sélecteur et appliquer le choix sur <html>. La clé de stockage est partagée avec public/theme-init.js,
 * qui applique la palette avant le premier rendu (pas de flash de l'ancienne palette).
 */
export const THEME_STORAGE_KEY = "cabinet-theme";

export type ThemeId = "registre" | "graphite" | "bordeaux" | "marine";

export interface ThemeOption {
  id: ThemeId;
  label: string;
  description: string;
  /** Encre, papier, accent : aperçu du sélecteur (doit refléter index.css). */
  apercu: [encre: string, papier: string, accent: string];
  /** Couleur de la barre du navigateur mobile (<meta name="theme-color">). */
  couleurNavigateur: string;
}

export const THEMES: readonly ThemeOption[] = [
  {
    id: "registre",
    label: "Registre",
    description: "Vert bouteille des registres comptables, surligneur citron pour l'action.",
    apercu: ["#123A31", "#EEF2EC", "#D3EB5E"],
    couleurNavigateur: "#0F2F28",
  },
  {
    id: "graphite",
    label: "Graphite",
    description: "Gris graphite et bleu cobalt, la plus sobre.",
    apercu: ["#1F262E", "#F1F2F4", "#3F5FE6"],
    couleurNavigateur: "#1B2128",
  },
  {
    id: "bordeaux",
    label: "Bordeaux",
    description: "Lie-de-vin et ocre, chaleureuse.",
    apercu: ["#5C1A27", "#F4F2F1", "#E2AC4E"],
    couleurNavigateur: "#3F1219",
  },
  {
    id: "marine",
    label: "Marine",
    description: "L'identité historique du cabinet : bleu nuit et or.",
    apercu: ["#0B2545", "#EDF2FA", "#E8A93F"],
    couleurNavigateur: "#0B2545",
  },
];

export const THEME_PAR_DEFAUT: ThemeId = "graphite";

/** Le choix de la palette est masqué pour l'instant : tout le monde voit Graphite (une palette enregistrée auparavant est ignorée).
 * Repasser à true rouvre le sélecteur (casier, Sommaire) ; public/theme-init.js suit la même règle (variable choixOuvert). */
export const CHOIX_PALETTE_VISIBLE = false;

export function estThemeId(valeur: unknown): valeur is ThemeId {
  return typeof valeur === "string" && THEMES.some((t) => t.id === valeur);
}

export function lireTheme(): ThemeId {
  if (!CHOIX_PALETTE_VISIBLE) return THEME_PAR_DEFAUT;
  try {
    const v = window.localStorage.getItem(THEME_STORAGE_KEY);
    return estThemeId(v) ? v : THEME_PAR_DEFAUT;
  } catch {
    return THEME_PAR_DEFAUT;
  }
}

/** Applique la palette sur <html> et met à jour la couleur de la barre du navigateur. */
export function appliquerTheme(id: ThemeId): void {
  const racine = document.documentElement;
  racine.dataset.theme = id;
  const option = THEMES.find((t) => t.id === id);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta && option) meta.content = option.couleurNavigateur;
}

export function enregistrerTheme(id: ThemeId): void {
  appliquerTheme(id);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, id);
  } catch {
    /* stockage bloqué : la palette vaut pour cette visite seulement */
  }
}
