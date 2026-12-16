import type { jsPDF as JsPDF } from "jspdf";
import { propre } from "@/lib/facturePdf";
import type { Societe } from "@/types";
import { joursPayes, situationFamiliale, totaliser, type TotauxPaie } from "./bulletin";
import { declarationMensuelle, ecriturePaie, type Cnss } from "./declarations";
import type { DonneesBulletin, ParametresSociete } from "./donnees";
import { libelleMois, majuscule } from "./mois";
import { enDinars } from "./saisie";

/*
 * Les documents de la paie (docs/paie/README.md), produits dans le navigateur : bulletins A5 (seuls ou deux par page A4 paysage),
 * ordre de virement, journal de paie, récapitulatif de la déclaration mensuelle, état trimestriel CNSS, récapitulatif annuel et
 * certificats de retenue. Le fichier XML de la plateforme TEJ n'est pas produit : son format officiel reste à intégrer.
 */

type Entete = Pick<Societe, "raisonSociale" | "adresse" | "tva"> & { cnss?: string };

const m = (n: number) => propre(enDinars(n));
const pc = (bp: number) => propre(`${(bp / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
const dateFr = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
const nomFichier = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9._-]+/g, "_");

async function nouveauPdf(orientation: "portrait" | "landscape", format: "a4" | "a5"): Promise<JsPDF> {
  const { jsPDF } = await import("jspdf");
  return new jsPDF({ unit: "mm", format, orientation });
}

async function table(doc: JsPDF, opts: { startY: number; head: string[][]; body: string[][]; foot?: string[][]; marge?: number; droite?: number[] }) {
  const { autoTable } = await import("jspdf-autotable");
  const droite = Object.fromEntries((opts.droite ?? []).map((i) => [i, { halign: "right" as const }]));
  autoTable(doc, {
    startY: opts.startY,
    head: opts.head,
    body: opts.body,
    foot: opts.foot,
    margin: { left: opts.marge ?? 15, right: opts.marge ?? 15 },
    styles: { fontSize: 8.5, cellPadding: 1.6, textColor: [22, 28, 36] },
    headStyles: { fillColor: [22, 28, 36], textColor: [255, 255, 255], fontStyle: "bold" },
    footStyles: { fillColor: [238, 240, 244], textColor: [22, 28, 36], fontStyle: "bold" },
    columnStyles: droite,
    showFoot: "lastPage",
  });
  return (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
}

function enTeteDocument(doc: JsPDF, societe: Entete, titre: string, sousTitre: string) {
  const L = doc.internal.pageSize.getWidth();
  doc.setFont("helvetica", "bold").setFontSize(12).text(propre(societe.raisonSociale), 15, 18);
  doc.setFont("helvetica", "normal").setFontSize(8.5);
  const lignes = [societe.adresse, societe.tva ? `MF ${societe.tva}` : "", societe.cnss ? `CNSS employeur ${societe.cnss}` : ""].filter(Boolean);
  lignes.forEach((l, i) => doc.text(propre(l), 15, 23 + i * 4));
  doc.setFont("helvetica", "bold").setFontSize(14).text(propre(titre), L - 15, 18, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).text(propre(sousTitre), L - 15, 23, { align: "right" });
  doc.setLineWidth(0.4).line(15, 36, L - 15, 36);
  return 41;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Bulletin A5 (148 × 210 mm), dessiné à l'origine (x0, y0).

function dessinerBulletin(doc: JsPDF, x0: number, y0: number, societe: Entete, mois: string, d: DonneesBulletin) {
  const W = 148;
  const g = x0 + 10;
  const r = x0 + W - 10;
  let y = y0 + 14;
  doc.setTextColor(22, 28, 36);
  doc.setFont("helvetica", "bold").setFontSize(10).text(propre(societe.raisonSociale), g, y);
  doc.setFont("helvetica", "bold").setFontSize(12).text("Bulletin de paie", r, y, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(7.5);
  [societe.adresse, societe.tva ? `MF ${societe.tva}` : "", societe.cnss ? `CNSS employeur ${societe.cnss}` : ""]
    .filter(Boolean)
    .forEach((l, i) => doc.text(propre(l), g, y + 4.5 + i * 3.6));
  doc.text(propre(majuscule(libelleMois(mois))), r, y + 4.5, { align: "right" });
  y += 16;
  doc.setLineWidth(0.4).line(g, y, r, y);
  y += 5;

  const f = d.fiche;
  const situation = situationFamiliale(f) || "—";
  const champs: [string, string][] = [
    ["Salarié", d.nom],
    ["N° CNSS", d.cnssMatricule ? `${d.cnssMatricule}-${d.cnssCle}` : "—"],
    ["Fonction", d.fonction || "—"],
    ["Entrée", dateFr(d.dateEntree) || "—"],
    ["Situation", majuscule(situation)],
    ["Régime", `${f.regime} h · ${joursPayes(d.variables)} jours`],
  ];
  doc.setFontSize(7.5);
  champs.forEach(([k, v], i) => {
    const x = i % 2 === 0 ? g : x0 + W / 2 + 2;
    const yy = y + Math.floor(i / 2) * 4;
    doc.setFont("helvetica", "normal").text(propre(`${k} : `), x, yy);
    const dx = doc.getTextWidth(propre(`${k} : `));
    doc.setFont("helvetica", i === 0 ? "bold" : "normal").text(propre(v), x + dx, yy, { maxWidth: W / 2 - 14 - dx });
  });
  y += 14;

  // Colonnes : libellé, base, taux, gain, retenue.
  // Bords droits des colonnes chiffrées (le libellé part du bord gauche).
  const droites = [g + 72, g + 88, g + 108, r];
  const ligne = (cells: [string, string, string, string, string], gras = false) => {
    doc.setFont("helvetica", gras ? "bold" : "normal").setFontSize(7.8);
    doc.text(propre(cells[0]), g, y, { maxWidth: 52 });
    for (let i = 1; i < 5; i++) if (cells[i]) doc.text(propre(cells[i]), droites[i - 1], y, { align: "right" });
    y += 4.6;
  };
  doc.setFont("helvetica", "bold").setFontSize(6.8);
  ["LIBELLÉ", "BASE", "TAUX", "GAIN", "RETENUE"].forEach((t, i) => doc.text(propre(t), i === 0 ? g : droites[i - 1], y, { align: i === 0 ? "left" : "right" }));
  y += 1.6;
  doc.setLineWidth(0.3).line(g, y, r, y);
  y += 4;
  for (const l of d.bulletin.lignes) {
    ligne(
      [
        l.cle === "cnss" ? "CNSS" : l.libelle,
        l.baseTexte ?? (l.base !== undefined ? m(l.base) : ""),
        l.tauxBp !== undefined ? pc(l.tauxBp) : "",
        l.gain !== undefined ? m(l.gain) : "",
        l.retenue !== undefined ? m(l.retenue) : "",
      ],
      l.total,
    );
  }
  doc.setLineWidth(0.4).line(g, y - 2.6, r, y - 2.6);
  y += 2;
  doc.setFont("helvetica", "bold").setFontSize(10).text("Net à payer", g, y);
  doc.text(m(d.bulletin.netAPayer), r, y, { align: "right" });
  y += 7;
  const b = d.bulletin;
  const pied = [
    `Charges patronales : CNSS ${m(b.cnssPatronale)} · fonds ${m(b.fondsPatronal)} · accident du travail ${m(b.accidentTravail)} · TFP ${m(b.tfp)} · FOPROLOS ${m(b.foprolos)}.`,
    d.variables.congesPris ? `Congés pris ce mois : ${d.variables.congesPris} j.` : "",
    d.rib ? `Virement · ${d.banque || "banque"} · RIB ${d.rib}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  doc.setLineWidth(0.2).line(g, y - 3, r, y - 3);
  doc.setFont("helvetica", "normal").setFontSize(6.6).text(doc.splitTextToSize(propre(pied), W - 20) as string[], g, y);
}

/** Un bulletin A5, ou tous les bulletins du mois deux par page A4 paysage. */
export async function telechargerBulletins(societe: Entete, mois: string, bulletins: DonneesBulletin[], deuxParPage: boolean) {
  if (!bulletins.length) return;
  if (!deuxParPage) {
    const doc = await nouveauPdf("portrait", "a5");
    bulletins.forEach((d, i) => {
      if (i) doc.addPage("a5", "portrait");
      dessinerBulletin(doc, 0, 0, societe, mois, d);
    });
    doc.save(`bulletin_${nomFichier(bulletins.length === 1 ? bulletins[0].nom : societe.raisonSociale)}_${mois}.pdf`);
    return;
  }
  const doc = await nouveauPdf("landscape", "a4");
  bulletins.forEach((d, i) => {
    if (i && i % 2 === 0) doc.addPage("a4", "landscape");
    if (i % 2 === 1) doc.setLineDashPattern([1.5, 1.5], 0).setLineWidth(0.1).line(148.5, 6, 148.5, 204).setLineDashPattern([], 0);
    dessinerBulletin(doc, i % 2 === 0 ? 0 : 148.5, 0, societe, mois, d);
  });
  doc.save(`bulletins_${nomFichier(societe.raisonSociale)}_${mois}.pdf`);
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Ordre de virement des nets à payer, à remettre à la banque de la société. */
export async function telechargerOrdreVirement(societe: Entete, mois: string, bulletins: DonneesBulletin[]) {
  const doc = await nouveauPdf("portrait", "a4");
  let y = enTeteDocument(doc, societe, "Ordre de virement", `Salaires de ${libelleMois(mois)}`);
  doc.setFont("helvetica", "normal").setFontSize(9.5);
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
    doc.setFont("helvetica", "normal").setFontSize(10);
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
  doc.save(`recapitulatif_annuel_${nomFichier(societe.raisonSociale)}_${annee}.pdf`);
}
