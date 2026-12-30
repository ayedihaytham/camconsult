/** Deux initiales d'une raison sociale, sans les formes juridiques ni les parenthèses. */
export function initiales(nom: string) {
  const mots = nom.replace(/\(.*?\)/g, "").replace(/\b(SARL|SA|SUARL|SAS|Ste|Société)\b/gi, "").trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? mots[0]?.[1] ?? "")).toUpperCase() || "—";
}
