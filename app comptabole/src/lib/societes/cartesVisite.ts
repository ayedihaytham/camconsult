import type { Collecte, Employe, Societe, SocieteTheme } from "@/types";
import { parCodeClient } from "@/lib/societes/ordre";

/*
 * Modèle des « cartes de visite » (/societes, docs/cartes-table.md) : chaque société est une carte ; une fiche à laquelle il manque
 * quelque chose passe devant et dit ce qui lui manque ; les sociétés en sommeil (statut inactif) forment une pile à part.
 */

/** Teinte de repère par type de structure (catégories --chart-*, jamais un état). */
export const TEINTE_TYPE: Record<SocieteTheme, string> = {
  PME: "hsl(var(--chart-1))",
  "Grande entreprise": "hsl(var(--chart-2))",
  Association: "hsl(var(--warning))",
  "Profession libérale": "hsl(var(--chart-4))",
  "Auto-entrepreneur": "hsl(var(--chart-5))",
};

export type TonCollecte = "retard" | "client" | "valider" | "corriger" | "validee";

export interface CarteVisite {
  societe: Societe;
  /** Ce qui manque à la fiche, en mots (« un compte client », « l'e-mail »…). Vide : fiche complète. */
  manques: string[];
  /** Collaborateurs du cabinet qui suivent la société. */
  suivie: Employe[];
  /** Comptes de la société cliente (responsable, délégués). */
  comptes: Employe[];
  ville: string;
  collecte: { libelle: string; ton: TonCollecte } | null;
}

/** « a », « a et b », « a, b et c ». */
export function enPhrase(mots: string[]): string {
  if (mots.length <= 1) return mots[0] ?? "";
  return `${mots.slice(0, -1).join(", ")} et ${mots[mots.length - 1]}`;
}

export function villeDe(s: Societe): string {
  if (s.ville?.trim()) return s.ville.trim();
  // Ancienne adresse en un seul texte : le dernier morceau qui n'est pas le pays.
  const morceaux = (s.adresse ?? "").split(",").map((m) => m.trim()).filter((m) => m && !/^tunisie$/i.test(m));
  return (morceaux.length > 1 ? morceaux[morceaux.length - 1] : "").replace(/^\d{4,5}\s*/, "");
}

/** Adresse lisible, reconstruite depuis l'adresse structurée (rue, code postal, ville). */
export function adresseComposee(rue: string, codePostal: string, ville: string): string {
  const fin = [codePostal, ville].filter(Boolean).join(" ");
  return [rue, fin].filter(Boolean).join(", ");
}

export function manquesSociete(s: Societe, comptes: number, suivie: number): string[] {
  const m: string[] = [];
  if (comptes === 0) m.push("un compte client");
  if (suivie === 0) m.push("un collaborateur pour la suivre");
  if (!s.telephone?.trim()) m.push("le téléphone");
  if (!s.email?.trim()) m.push("l'e-mail");
  if (!s.adresseRue?.trim() && !s.adresse?.trim()) m.push("l'adresse");
  if (!s.rne?.trim()) m.push("le RNE");
  if (!s.tva?.trim() && s.theme !== "Association") m.push("le matricule fiscal");
  return m;
}

const jour = (d: Date) => d.toISOString().slice(0, 10);

export function collecteDuMois(c: Collecte | undefined, mois: string, aujourdhui: Date): CarteVisite["collecte"] {
  if (!c) return null;
  const nom = mois.split(" ")[0];
  const m = nom.charAt(0).toUpperCase() + nom.slice(1);
  if (c.statut === "valide") return { libelle: `${m} validée`, ton: "validee" };
  if (c.echeance && c.echeance.slice(0, 10) < jour(aujourdhui)) {
    const jours = Math.max(1, Math.round((aujourdhui.getTime() - new Date(c.echeance.slice(0, 10)).getTime()) / 86400000));
    return { libelle: `${m} en retard de ${jours} jour${jours > 1 ? "s" : ""}`, ton: "retard" };
  }
  if (c.statut === "transmis") return { libelle: `${m} à valider`, ton: "valider" };
  if (c.statut === "a_corriger") return { libelle: `${m} à corriger`, ton: "corriger" };
  return { libelle: `${m} chez le client`, ton: "client" };
}

const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function rangerCartes({
  societes,
  employes,
  collectes,
  mois,
  aujourdhui,
  recherche,
}: {
  societes: Societe[];
  employes: Employe[];
  collectes: Collecte[];
  /** Période du mois en cours, au format des collectes (« Décembre 2026 »). */
  mois: string;
  aujourdhui: Date;
  recherche: string;
}) {
  const parSociete = new Map<string, Collecte>();
  for (const c of collectes) {
    if (c.statut === "archive" || c.periode.trim().toLowerCase() !== mois.toLowerCase()) continue;
    if (!parSociete.has(c.societeId)) parSociete.set(c.societeId, c);
  }
  const q = sansAccent(recherche.trim());
  const cartes: CarteVisite[] = societes
    .filter((s) => !q || sansAccent([s.raisonSociale, s.code, s.ville ?? "", s.adresse, s.theme, s.rne, s.tva, s.email, s.telephone].join(" ")).includes(q))
    .map((societe) => {
      const comptes = employes.filter((e) => e.role === "societe_employe" && e.societeId === societe.id);
      const suivie = employes.filter((e) => e.role === "collaborateur" && e.statut !== "inactif" && e.societesAssignees.includes(societe.id));
      return {
        societe,
        comptes,
        suivie,
        manques: manquesSociete(societe, comptes.length, suivie.length),
        ville: villeDe(societe),
        collecte: collecteDuMois(parSociete.get(societe.id), mois, aujourdhui),
      };
    })
    .sort((a, b) => parCodeClient(a.societe, b.societe));
  const actives = cartes.filter((c) => c.societe.statut !== "inactif");
  return {
    aCompleter: actives.filter((c) => c.manques.length > 0),
    completes: actives.filter((c) => c.manques.length === 0),
    sommeil: cartes.filter((c) => c.societe.statut === "inactif"),
  };
}
