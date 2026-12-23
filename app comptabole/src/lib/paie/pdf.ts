import type { jsPDF as JsPDF } from "jspdf";
import { propre } from "@/lib/facturePdf";
import { ENCRE as ENCRE_AR, FILET as FILET_AR, GRIS as GRIS_AR, PALE as PALE_AR, capsule, piedDePage } from "@/lib/pdfModele";
import { chargerPolicesPdf, familleTexte, police } from "@/lib/pdfPolices";
import type { Societe } from "@/types";
import { totaliser, type TotauxPaie } from "./bulletin";
import { declarationMensuelle, ecriturePaie, type Cnss } from "./declarations";
import type { DonneesBulletin, ParametresSociete } from "./donnees";
import { modeleBulletin } from "./modeleBulletin";
import { libelleMois, majuscule } from "./mois";
import { enDinars } from "./saisie";

/*
 * Les documents de la paie (docs/paie/README.md), produits dans le navigateur : bulletins A4 portrait (un par page),
 * ordre de virement, journal de paie, récapitulatif de la déclaration mensuelle, état trimestriel CNSS, récapitulatif annuel et
 * certificats de retenue. Le fichier XML de la plateforme TEJ n'est pas produit : son format officiel reste à intégrer.
 * Charte : maquette AR « Capsule claire » (26), comme les autres PDF de l'application (capsule en tête, polices de l'application).
 */

type Entete = Pick<Societe, "raisonSociale" | "adresse" | "tva"> & { cnss?: string };

const m = (n: number) => propre(enDinars(n));
const pc = (bp: number) => propre(`${(bp / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
const nomFichier = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_");

async function nouveauPdf(orientation: "portrait" | "landscape", format: "a4" | "a5"): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format, orientation });
  await chargerPolicesPdf(doc);
  return doc;
}

/** La pastille de page au pied de chaque page, avant l'enregistrement. */
function paginer(doc: JsPDF) {
  const n = doc.getNumberOfPages();
  for (let p = 1; p <= n; p++) {
    doc.setPage(p);
    piedDePage(doc, "", `Page ${p} / ${n}`, 15);
  }
}

async function table(doc: JsPDF, opts: { startY: number; head: string[][]; body: string[][]; foot?: string[][]; marge?: number; droite?: number[] }) {
  const { autoTable } = await import("jspdf-autotable");
  const droite = Object.fromEntries((opts.droite ?? []).map((i) => [i, { halign: "right" as const }]));
  const marge = opts.marge ?? 15;
  const cadres = new Map<number, { haut: number; bas: number }>();
  autoTable(doc, {
    startY: opts.startY,
    head: opts.head,
    body: opts.body,
    foot: opts.foot,
    margin: { left: marge, right: marge, bottom: 18 },
    theme: "plain",
    styles: { font: familleTexte(doc), fontSize: 8.5, cellPadding: { top: 2, bottom: 2, left: 2.6, right: 2.6 }, textColor: ENCRE_AR, lineColor: FILET_AR, lineWidth: { bottom: 0.2 } },
    headStyles: { fillColor: PALE_AR, textColor: GRIS_AR, fontStyle: "bold", fontSize: 7.8, lineWidth: 0 },
    footStyles: { fillColor: ENCRE_AR, textColor: [255, 255, 255], fontStyle: "bold", lineColor: ENCRE_AR, lineWidth: 0.2 },
    columnStyles: droite,
    showFoot: "lastPage",
    didParseCell: (d) => {
      if (d.section !== "body" && (opts.droite ?? []).includes(d.column.index)) d.cell.styles.halign = "right";
    },
    didDrawCell: (d) => {
      const c = cadres.get(d.pageNumber);
      cadres.set(d.pageNumber, c ? { haut: Math.min(c.haut, d.cell.y), bas: Math.max(c.bas, d.cell.y + d.cell.height) } : { haut: d.cell.y, bas: d.cell.y + d.cell.height });
    },
  });
  // Le cadre arrondi du tableau, sur chaque page où il passe.
  doc.setDrawColor(...FILET_AR).setLineWidth(0.26);
  const L = doc.internal.pageSize.getWidth();
  for (const [page, c] of cadres) {
    doc.setPage(page);
    doc.roundedRect(marge - 2, c.haut - 2, L - 2 * marge + 4, c.bas - c.haut + 4, 3.5, 3.5, "S");
  }
  doc.setPage(doc.getNumberOfPages());
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 2;
}

/** En-tête AR : la capsule (titre, sous-titre) à gauche, la société et ses identifiants à droite. Renvoie l'ordonnée du contenu. */
function enTeteDocument(doc: JsPDF, societe: Entete, titre: string, sousTitre: string) {
  const L = doc.internal.pageSize.getWidth();
  const bas = capsule(doc, 15, 14, (L - 30) * 0.6, titre, sousTitre, false);
  const droite = L - 15;
  police(doc, "titre");
  doc.setFontSize(13).setTextColor(...ENCRE_AR);
  const nom = doc.splitTextToSize(propre(societe.raisonSociale), (L - 30) * 0.36) as string[];
  doc.text(nom, droite, 20, { align: "right", lineHeightFactor: 1.05 });
  police(doc, "texte");
  doc.setFontSize(8).setTextColor(...GRIS_AR);
  const lignes = [societe.adresse, societe.tva ? `MF ${societe.tva}` : "", societe.cnss ? `CNSS employeur ${societe.cnss}` : ""].filter(Boolean);
  let y = 20 + nom.length * 4.8;
  for (const l of lignes) {
    const morceaux = doc.splitTextToSize(propre(l), (L - 30) * 0.36) as string[];
    doc.text(morceaux, droite, y, { align: "right" });
    y += morceaux.length * 3.8;
  }
  return Math.max(bas, y) + 8;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Bulletin A4 portrait (210 × 297 mm) : le modèle validé (maquette « 5 · Modèle de bulletin »), comme la feuille à l'écran.

type Rvb = [number, number, number];
const ENCRE: Rvb = ENCRE_AR;
const GRIS: Rvb = GRIS_AR;
const CLAIR: Rvb = [140, 147, 158];
const PALE: Rvb = PALE_AR;
const SEPARATEUR: Rvb = [238, 240, 243];
const SOUS_TOTAL: Rvb = [217, 221, 227];
/** Encart du net à payer, aux couleurs du bulletin à l'écran (paie.css : --f-bleu, --f-bleu-pale, --f-bleu-fonce). */
const BLEU: Rvb = [47, 79, 184];
const BLEU_PALE: Rvb = [238, 242, 251];
const BLEU_FONCE: Rvb = [29, 52, 134];

function dessinerBulletin(doc: JsPDF, societe: Entete, mois: string, d: DonneesBulletin) {
  const md = modeleBulletin(d);
  const g = 14;
  const r = 196;
  const W = r - g;
  const couleur = (c: Rvb) => doc.setTextColor(c[0], c[1], c[2]);
  const texte = (t: string, x: number, y: number, taille: number, c: Rvb, gras = false, opts: Record<string, unknown> = {}) => {
    police(doc, gras ? "fort" : "texte");
    doc.setFontSize(taille);
    couleur(c);
    doc.text(propre(t), x, y, opts);
  };
  const trait = (c: Rvb, epaisseur: number, x1: number, y1: number, x2: number, y2: number) => {
    doc.setDrawColor(c[0], c[1], c[2]).setLineWidth(epaisseur).line(x1, y1, x2, y2);
  };
  const fond = (c: Rvb, x: number, y: number, w: number, h: number, rayon: number) => {
    doc.setFillColor(c[0], c[1], c[2]).roundedRect(x, y, w, h, rayon, rayon, "F");
  };

  // En-tête AR : la capsule (le mois, « Bulletin de paie ») à gauche, la société et ses identifiants à droite.
  const employeur = [societe.cnss ? `Affiliation CNSS ${societe.cnss}` : "", societe.tva ? `MF ${societe.tva}` : ""].filter(Boolean).join(" · ");
  const basCapsule = capsule(doc, g, 13, W * 0.56, majuscule(libelleMois(mois)), "Bulletin de paie", false);
  police(doc, "titre");
  doc.setFontSize(12.5);
  couleur(ENCRE);
  const nomSoc = doc.splitTextToSize(propre(societe.raisonSociale), W * 0.4) as string[];
  doc.text(nomSoc, r, 19, { align: "right", lineHeightFactor: 1.05 });
  let yd = 19 + nomSoc.length * 4.6;
  for (const l of [societe.adresse, employeur].filter(Boolean)) {
    police(doc, "texte");
    doc.setFontSize(8);
    couleur(GRIS);
    const morceaux = doc.splitTextToSize(propre(l), W * 0.4) as string[];
    doc.text(morceaux, r, yd, { align: "right" });
    yd += morceaux.length * 3.8;
  }
  let y = Math.max(basCapsule, yd);

  // Identité du salarié : encart gris clair, trois colonnes.
  y += 6;
  const lignesId = Math.ceil(md.identite.length / 3);
  const hautId = 6 + lignesId * 9.5;
  fond(PALE, g, y, W, hautId, 4);
  md.identite.forEach((c, i) => {
    const x = g + 5 + (i % 3) * (W / 3);
    const yy = y + 6.5 + Math.floor(i / 3) * 9.5;
    texte(c.cle, x, yy, 7, GRIS, true);
    police(doc, c.fort ? "fort" : "texte");
    doc.setFontSize(9);
    couleur(ENCRE);
    doc.text(propre(c.valeur), x, yy + 4.2, { maxWidth: W / 3 - 8 });
  });
  y += hautId + 6;

  // Tableau : N°, Libellé, Nombre, Taux, Valeur, Déduction.
  const xN = g + 3;
  const xLib = g + 13;
  const droites = [g + 104, g + 128, g + 154, r - 3];
  fond(PALE, g, y, W, 7.5, 3.75);
  texte("N°", xN, y + 4.9, 7.2, GRIS, true);
  texte("Libellé", xLib, y + 4.9, 7.2, GRIS, true);
  ["Nombre", "Taux", "Valeur", "Déduction"].forEach((t, i) => texte(t, droites[i], y + 4.9, 7.2, GRIS, true, { align: "right" }));
  y += 7.5;
  for (const l of md.lignes) {
    if (l.total) trait(SOUS_TOTAL, 0.25, g, y, r, y);
    const base = y + 4.4;
    texte(String(l.n), xN, base, 7, CLAIR);
    police(doc, l.total ? "fort" : "texte");
    doc.setFontSize(8.8);
    couleur(ENCRE);
    doc.text(propre(l.libelle), xLib, base, { maxWidth: droites[0] - xLib - 26 });
    if (l.nombre) texte(l.nombre, droites[0], base, 8.8, GRIS, false, { align: "right" });
    if (l.taux) texte(l.taux, droites[1], base, 8.8, GRIS, false, { align: "right" });
    if (l.valeur) texte(l.valeur, droites[2], base, 8.8, ENCRE, Boolean(l.total), { align: "right" });
    if (l.deduction) texte(l.deduction, droites[3], base, 8.8, GRIS, false, { align: "right" });
    y += 6.6;
    trait(SEPARATEUR, 0.2, g, y, r, y);
  }

  // Net à payer : comme le bulletin à l'écran, encart bleu pâle avec un filet bleu à gauche, le montant en Big Shoulders bleu foncé.
  y += 5;
  fond(BLEU, g, y, 8, 15, 3.2);
  fond(BLEU_PALE, g + 0.9, y, W - 0.9, 15, 3.2);
  texte("Net à payer", g + 6, y + 6.6, 10, ENCRE, true);
  texte("Virement du mois", g + 6, y + 11, 7.5, GRIS);
  police(doc, "titre");
  doc.setFontSize(20);
  couleur(BLEU_FONCE);
  doc.text(propre(md.netAPayer), r - 6, y + 10.3, { align: "right" });
  y += 15 + 7;

  // Signatures.
  const largeur = (W - 5) / 2;
  doc.setDrawColor(213, 217, 224).setLineWidth(0.25).setLineDashPattern([1.2, 1.2], 0);
  [g, g + largeur + 5].forEach((x, i) => {
    doc.roundedRect(x, y, largeur, 24, 4, 4, "S");
    texte(i === 0 ? "L'employeur" : "L'employé", x + 4, y + 5.5, 7.2, GRIS, true);
    texte("Signature", x + 4, y + 20.5, 7.2, CLAIR);
  });
  doc.setLineDashPattern([], 0);
  y += 24 + 7;

  const pied = [d.variables.congesPris ? `Congés pris ce mois : ${d.variables.congesPris} j.` : "", d.rib ? `Virement · ${d.banque || "banque"} · RIB ${d.rib}` : ""]
    .filter(Boolean)
    .join(" ");
  if (pied) texte(pied, g, y, 7.5, GRIS, false, { maxWidth: W });
  couleur(ENCRE);
}

/** Bulletins de paie, chacun sur sa page A4 portrait (un seul ou tous ceux du mois). */
export async function telechargerBulletins(societe: Entete, mois: string, bulletins: DonneesBulletin[]) {
  if (!bulletins.length) return;
  const doc = await nouveauPdf("portrait", "a4");
  bulletins.forEach((d, i) => {
    if (i) doc.addPage("a4", "portrait");
    dessinerBulletin(doc, societe, mois, d);
  });
  doc.save(`${bulletins.length === 1 ? "bulletin" : "bulletins"}_${nomFichier(bulletins.length === 1 ? bulletins[0].nom : societe.raisonSociale)}_${mois}.pdf`);
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Ordre de virement des nets à payer, à remettre à la banque de la société. */
export async function telechargerOrdreVirement(societe: Entete, mois: string, bulletins: DonneesBulletin[]) {
  const doc = await nouveauPdf("portrait", "a4");
  let y = enTeteDocument(doc, societe, "Ordre de virement", `Salaires de ${libelleMois(mois)}`);
  police(doc, "texte");
  doc.setFontSize(9.5).setTextColor(...ENCRE_AR);
  doc.text(propre("Merci de bien vouloir virer, par le débit de notre compte, les salaires nets ci-dessous :"), 15, y + 2);
  const total = bulletins.reduce((s, d) => s + d.bulletin.netAPayer, 0);
  y = await table(doc, {
    startY: y + 6,
    head: [["Salarié", "Banque", "RIB", "Net à payer (DT)"]],
    body: bulletins.map((d) => [propre(d.nom), propre(d.banque || "—"), propre(d.rib || "RIB à renseigner"), m(d.bulletin.netAPayer)]),
    foot: [[propre(`${bulletins.length} salarié${bulletins.length > 1 ? "s" : ""}`), "", "Total", m(total)]],
    droite: [3],
  });
  doc.setFontSize(9.5).text(propre("Signature et cachet de la société"), 195, y + 18, { align: "right" });
  paginer(doc);
  doc.save(`ordre_virement_${nomFichier(societe.raisonSociale)}_${mois}.pdf`);
}

/** Journal de paie : l'écriture équilibrée du mois et le livre de paie (une ligne par salarié). */
export async function telechargerJournalPdf(societe: Entete, mois: string, bulletins: DonneesBulletin[]) {
  const doc = await nouveauPdf("landscape", "a4");
  const t = totaliser(bulletins.map((d) => d.bulletin));
  let y = enTeteDocument(doc, societe, "Journal de paie", majuscule(libelleMois(mois)));
  y = await table(doc, {
    startY: y,
    head: [["Salarié", "Brut", "CNSS", "Fonds", "Imposable", "IRPP", "CSS", "Avance", "Net à payer", "Charges patronales"]],
    body: bulletins.map((d) => {
      const b = d.bulletin;
      return [propre(d.nom), m(b.brut), m(b.cnss), m(b.fonds), m(b.imposableMois), m(b.irpp), m(b.css), m(b.avance), m(b.netAPayer), m(b.chargesPatronales)];
    }),
    foot: [["Total", m(t.brut), m(t.cnss), m(t.fonds), "", m(t.irpp), m(t.css), m(t.avance), m(t.netAPayer), m(t.chargesPatronales)]],
    droite: [1, 2, 3, 4, 5, 6, 7, 8, 9],
  });
  const e = ecriturePaie(t);
  await table(doc, {
    startY: y + 8,
    head: [["Compte", "Libellé", "Débit", "Crédit"]],
    body: e.map((l) => [l.compte, propre(l.libelle), l.debit ? m(l.debit) : "", l.credit ? m(l.credit) : ""]),
    foot: [["", "Total", m(e.reduce((s, l) => s + l.debit, 0)), m(e.reduce((s, l) => s + l.credit, 0))]],
    droite: [2, 3],
  });
  paginer(doc);
  doc.save(`journal_paie_${nomFichier(societe.raisonSociale)}_${mois}.pdf`);
}

/** Récapitulatif de ce que la paie du mois fait reporter sur la déclaration mensuelle. */
export async function telechargerRecapMensuelle(societe: Entete, mois: string, t: TotauxPaie, p: ParametresSociete) {
  const doc = await nouveauPdf("portrait", "a4");
  const d = declarationMensuelle(t);
  const y = enTeteDocument(doc, societe, "Déclaration mensuelle", `Salaires de ${libelleMois(mois)}`);
  await table(doc, {
    startY: y,
    head: [["Impôt ou taxe", "Base (DT)", "Montant (DT)"]],
    body: [
      ["Retenue à la source sur salaires", m(t.brut), m(d.retenue)],
      ["Contribution sociale de solidarité", "", m(d.css)],
      [propre(`TFP ${pc(p.tauxTfpBp)}`), m(t.brut), m(d.tfp)],
      [propre(`FOPROLOS ${pc(p.tauxFoprolosBp)}`), m(t.brut), m(d.foprolos)],
    ],
    foot: [["À reporter sur la déclaration", "", m(d.total)]],
    droite: [1, 2],
  });
  paginer(doc);
  doc.save(`declaration_mensuelle_${nomFichier(societe.raisonSociale)}_${mois}.pdf`);
}

export interface LigneTrimestre {
  nom: string;
  cnss: string;
  cin: string;
  bruts: number[];
}

/** État trimestriel CNSS : salaires bruts par salarié et par mois, puis les cotisations dues. */
export async function telechargerEtatCnss(societe: Entete, annee: number, trimestre: number, moisDuTrimestre: string[], lignes: LigneTrimestre[], c: Cnss) {
  const doc = await nouveauPdf("portrait", "a4");
  let y = enTeteDocument(doc, societe, "Déclaration CNSS", `${trimestre}${trimestre === 1 ? "er" : "e"} trimestre ${annee}`);
  y = await table(doc, {
    startY: y,
    head: [["Salarié", "N° CNSS", "CIN", ...moisDuTrimestre.map((mm) => propre(majuscule(libelleMois(mm, false)))), "Total"]],
    body: lignes.map((l) => [propre(l.nom), l.cnss || "—", l.cin || "—", ...l.bruts.map(m), m(l.bruts.reduce((s, v) => s + v, 0))]),
    foot: [[propre(`${lignes.length} salarié${lignes.length > 1 ? "s" : ""}`), "", "", ...moisDuTrimestre.map((_, i) => m(lignes.reduce((s, l) => s + l.bruts[i], 0))), m(c.brut)]],
    droite: [3, 4, 5, 6],
  });
  await table(doc, {
    startY: y + 8,
    head: [["Cotisations", "Salaires déclarés (DT)", "Taux", "Montant à payer (DT)"]],
    body: [
      [propre("Sécurité sociale"), m(c.brut), c.tauxSecuriteSocialeBp ? pc(c.tauxSecuriteSocialeBp) : "", m(c.securiteSociale)],
      [propre("Accidents du travail"), m(c.brut), c.tauxAccidentTravailBp ? pc(c.tauxAccidentTravailBp) : "", m(c.accidentTravail)],
    ],
    foot: [["Total à payer", "", "", m(c.total)]],
    droite: [1, 2, 3],
  });
  paginer(doc);
  doc.save(`etat_cnss_${nomFichier(societe.raisonSociale)}_T${trimestre}_${annee}.pdf`);
}

export interface CumulAnnuel {
  nom: string;
  cin: string;
  cnss: string;
  fonction: string;
  mois: number;
  brut: number;
  cnssRetenue: number;
  imposable: number;
  irpp: number;
  css: number;
  net: number;
}

/** Récapitulatif annuel de l'employeur (base de la déclaration annuelle sur TEJ) et certificats de retenue, un par salarié. */
export async function telechargerAnnuel(societe: Entete, annee: number, cumuls: CumulAnnuel[]) {
  const doc = await nouveauPdf("landscape", "a4");
  const y = enTeteDocument(doc, societe, "Récapitulatif annuel des salaires", `Année ${annee} · à reporter sur la plateforme TEJ`);
  const somme = (k: keyof CumulAnnuel) => cumuls.reduce((s, c) => s + (c[k] as number), 0);
  await table(doc, {
    startY: y,
    head: [["Salarié", "CIN", "Mois", "Brut", "CNSS et fonds", "Imposable", "IRPP retenu", "CSS retenue", "Net versé"]],
    body: cumuls.map((c) => [propre(c.nom), c.cin || "—", String(c.mois), m(c.brut), m(c.cnssRetenue), m(c.imposable), m(c.irpp), m(c.css), m(c.net)]),
    foot: [["Total", "", "", m(somme("brut")), m(somme("cnssRetenue")), m(somme("imposable")), m(somme("irpp")), m(somme("css")), m(somme("net"))]],
    droite: [2, 3, 4, 5, 6, 7, 8],
  });
  for (const c of cumuls) {
    doc.addPage("a4", "portrait");
    const yy = enTeteDocument(doc, societe, "Certificat de retenue", `Traitements et salaires ${annee}`);
    police(doc, "texte");
    doc.setFontSize(10).setTextColor(...ENCRE_AR);
    doc.text(propre(`Bénéficiaire : ${c.nom}${c.fonction ? `, ${c.fonction}` : ""}`), 15, yy + 2);
    doc.text(propre(`CIN : ${c.cin || "—"} · N° CNSS : ${c.cnss || "—"}`), 15, yy + 8);
    const fin = await table(doc, {
      startY: yy + 14,
      head: [["Rubrique", "Montant (DT)"]],
      body: [
        ["Salaires bruts versés", m(c.brut)],
        ["Retenues CNSS et fonds", m(c.cnssRetenue)],
        ["Revenu imposable", m(c.imposable)],
        ["Retenue à la source (IRPP)", m(c.irpp)],
        ["Contribution sociale de solidarité", m(c.css)],
        ["Net versé", m(c.net)],
      ],
      droite: [1],
    });
    doc.setFontSize(9.5).text(propre("Certifié exact. Signature et cachet de l'employeur"), 195, fin + 18, { align: "right" });
  }
  paginer(doc);
  doc.save(`recapitulatif_annuel_${nomFichier(societe.raisonSociale)}_${annee}.pdf`);
}
