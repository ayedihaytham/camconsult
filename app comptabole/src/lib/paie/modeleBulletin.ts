import { joursDuRegime, joursPayes, situationFamiliale } from "./bulletin";
import type { DonneesBulletin } from "./donnees";
import { majuscule } from "./mois";
import { enDinars } from "./saisie";

/**
 * Le modèle du bulletin (maquette « 5 · Modèle de bulletin ») : colonnes Nombre, Taux, Valeur et Déduction, lignes numérotées, le
 * complément de salaire fondu dans la ligne des jours de présence (pas de ligne à part), puis les sous-totaux Total, Brut (CNSS), Brut (IRPP), Imposable et Net. Le net à payer
 * est rendu à part (encart). Partagé par la feuille à l'écran et le PDF : seul l'affichage change, le calcul reste celui du bulletin.
 */
export interface LigneModele {
  n: number;
  libelle: string;
  nombre: string;
  taux: string;
  valeur: string;
  deduction: string;
  /** Sous-total (en gras). */
  total?: boolean;
}

export interface ModeleBulletin {
  lignes: LigneModele[];
  netAPayer: string;
  identite: { cle: string; valeur: string; fort?: boolean }[];
}

const nb = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const taux3 = (millimes: number) => enDinars(Math.round(millimes));
const pct = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`;
const dateFr = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

export function modeleBulletin(d: DonneesBulletin): ModeleBulletin {
  const b = d.bulletin;
  const f = d.fiche;
  const mois = joursDuRegime(f.regime);
  const jours = joursPayes(d.variables, mois);
  const parJour = new Map((f.primes ?? []).filter((p) => p.calcul === "jour").map((p) => [`prime:${p.code}`, p.montant]));

  type Brute = Omit<LigneModele, "n">;
  const gains: Brute[] = [];
  const complement = b.lignes.find((l) => l.cle === "complement")?.gain ?? 0;
  const horsCnss: Brute[] = [];
  let passeCss = false;
  for (const l of b.lignes) {
    if (l.cle === "css") passeCss = true;
    if (l.total || l.gain === undefined) continue;
    let nombre = "";
    let taux = "";
    if (l.cle === "hs" && d.variables.hsHeures) {
      nombre = nb(d.variables.hsHeures);
    } else if (l.cle === "base") {
      // Le complément de salaire s'ajoute au salaire du mois : taux journalier = (salaire du mois + complément) ÷ jours payés.
      nombre = nb(jours);
      taux = complement > 0 ? (jours > 0 ? taux3((l.gain + complement) / jours) : "") : taux3(f.base / mois);
    } else if (parJour.has(l.cle)) {
      nombre = nb(jours);
      taux = taux3(parJour.get(l.cle)!);
    } else if (l.base !== undefined && l.base !== l.gain && l.cle !== "complement") {
      // Prime mensuelle au prorata de la présence : jours payés × montant mensuel / jours du régime.
      nombre = nb(jours);
      taux = taux3(l.base / mois);
    }
    if (l.cle === "complement") continue;
    const valeur = l.cle === "base" ? l.gain + complement : l.gain;
    const ligne: Brute = { libelle: l.cle === "base" ? "Jours de présence" : l.libelle, nombre, taux, valeur: enDinars(valeur), deduction: "" };
    if (passeCss) horsCnss.push(ligne);
    else gains.push(ligne);
  }

  const retenue = (cle: string) => b.lignes.find((l) => l.cle === cle);
  const cnss = retenue("cnss");
  const fonds = retenue("fonds");
  const css = retenue("css");
  const brutIrpp = b.imposableMois + b.cnss + b.fonds;
  const brutes: Brute[] = [
    ...gains,
    { libelle: "Total", nombre: "", taux: "", valeur: enDinars(b.brut), deduction: "", total: true },
    { libelle: "Brut (CNSS)", nombre: "", taux: "", valeur: enDinars(b.brut), deduction: "", total: true },
    { libelle: "CNSS", nombre: "", taux: cnss?.tauxBp !== undefined ? pct(cnss.tauxBp) : "", valeur: "", deduction: enDinars(b.cnss) },
    ...(fonds ? [{ libelle: fonds.libelle, nombre: "", taux: fonds.tauxBp !== undefined ? pct(fonds.tauxBp) : "", valeur: "", deduction: enDinars(b.fonds) }] : []),
    { libelle: "Brut (IRPP)", nombre: "", taux: "", valeur: enDinars(brutIrpp), deduction: "", total: true },
    { libelle: "Imposable", nombre: "", taux: "", valeur: enDinars(b.imposableMois), deduction: "", total: true },
    { libelle: "Impôt sur le revenu (IRPP)", nombre: "", taux: "", valeur: "", deduction: enDinars(b.irpp) },
    { libelle: "Contribution sociale de solidarité", nombre: "", taux: css?.tauxBp !== undefined ? pct(css.tauxBp) : "", valeur: "", deduction: enDinars(b.css) },
    ...horsCnss,
    { libelle: "Net", nombre: "", taux: "", valeur: enDinars(b.net), deduction: "", total: true },
    ...(b.avance > 0 ? [{ libelle: "Avance ou prêt", nombre: "", taux: "", valeur: "", deduction: enDinars(b.avance) }] : []),
  ];

  const situation = situationFamiliale(f);
  return {
    lignes: brutes.map((l, i) => ({ n: i + 1, ...l })),
    netAPayer: enDinars(b.netAPayer),
    identite: [
      { cle: "Salarié", valeur: d.nom, fort: true },
      { cle: "Fonction", valeur: d.fonction || "—" },
      { cle: "N° CNSS", valeur: d.cnssMatricule ? `${d.cnssMatricule}-${d.cnssCle}` : "—" },
      { cle: "Situation familiale", valeur: situation ? majuscule(situation) : "—" },
      { cle: "Enfants", valeur: String(f.enfants) },
      { cle: "Entrée", valeur: dateFr(d.dateEntree) },
      { cle: "Régime", valeur: `${f.regime} h · ${mois} jours` },
      { cle: "Salaire de base", valeur: enDinars(f.base) },
      { cle: "CIN", valeur: d.cin || "—" },
    ],
  };
}
