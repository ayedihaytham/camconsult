import axe from "axe-core";

/**
 * Audit d'accessibilité (axe-core, règles WCAG 2.x A/AA) d'un élément rendu dans jsdom.
 * Le contraste n'est pas mesurable sans moteur de rendu : il est vérifié dans le navigateur, pas ici.
 * Renvoie les violations sous une forme lisible dans un message d'échec.
 */
export async function violationsAxe(contexte: Element = document.body): Promise<string[]> {
  const resultat = await axe.run(contexte, {
    runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    rules: { "color-contrast": { enabled: false } },
  });
  return resultat.violations.map((v) => `${v.id} (${v.impact}) : ${v.help} — ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}
