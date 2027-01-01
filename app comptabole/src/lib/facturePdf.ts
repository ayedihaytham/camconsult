// Vrai fichier PDF de la facture (maquette AR « Capsule claire », même contenu que l'impression), téléchargé directement : texte vectoriel
// sélectionnable, sans fenêtre d'impression. jsPDF est chargé à la demande. Le QR de contrôle est dessiné en carrés vectoriels ;
// le QR officiel de TTN (PNG renvoyé par TTN) est inséré tel quel, jamais fabriqué ici.
import type { jsPDF as JsPDF } from "jspdf";
import qrcode from "qrcode-generator";
import type { Facture, FactureCabinet } from "@/types";
import { contenuQrControle, formatTnd, montantEnLettres } from "./facturation";
import { BLEU, BLEU_FONCE, BLEU_PALE, CORAIL, ENCRE, FILET, GRIS, PALE, VERT, VIF, capsule, piedDePage } from "./pdfModele";
import { chargerPolicesPdf, familleTexte, police } from "./pdfPolices";

const MARGE = 38;

/** Les polices PDF standard n'ont ni l'espace fine insécable (séparateur de milliers fr-FR) ni les caractères hors Latin-1. */
export const propre = (s: unknown): string =>
  String(s ?? "")
    .replace(/[  ]/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[^\n -ÿ–—‘’“”•€]/g, "?");

const nombre = (n: number) => propre(formatTnd(n));
const quantite = (q: number) => propre(q.toLocaleString("fr-FR", { maximumFractionDigits: 3 }));
const jjmmaaaa = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const heureTunis = (iso: string) => new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Tunis" });
const STADES_SIGNES = ["signee", "deposee", "validee", "rejetee"];

/**
 * Paramètres d'ouverture du visualiseur PDF du navigateur pour un aperçu : page entière visible (ajustée à la fenêtre), sans barre d'outils,
 * sans panneau de miniatures, sans ascenseur. Ils s'ajoutent à l'adresse du PDF (« #… ») ; un navigateur qui ne les connaît pas affiche son
 * visualiseur habituel.
 */
export const PARAMETRES_APERCU = "#toolbar=0&navpanes=0&scrollbar=0&view=Fit&zoom=page-fit";

/** Logo du cabinet : image de l'application (null si elle est introuvable : la facture reste valable sans logo). */
export async function chargerLogo(origine = ""): Promise<string | null> {
  try {
    const reponse = await fetch(`${origine}/brand/logo-cabinet-navy.png`);
    if (!reponse.ok) return null;
    const blob = await reponse.blob();
    return await new Promise<string | null>((resolve) => {
      const lecteur = new FileReader();
      lecteur.onload = () => resolve(typeof lecteur.result === "string" ? lecteur.result : null);
      lecteur.onerror = () => resolve(null);
      lecteur.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

interface Options {
  /** Logo en data URL PNG (voir chargerLogo) ; sans logo, seul le nom du cabinet est imprimé. */
  logo?: string | null;
  /** Mot affiché en grand, en filigrane clair, sur chaque page (ex. « Aperçu ») : un aperçu ne doit jamais passer pour la vraie facture. */
  filigrane?: string;
}

/** Lignes emmenées sur la page suivante quand les totaux n'y tiennent pas : ils ne sont jamais seuls sur une page. */
const LIGNES_REPORTEES = 2;

/** Construit le PDF de la facture (sans le télécharger). Maquette AR « Capsule claire » (26). */
export async function construireFacturePdf(f: Facture, cabinet: FactureCabinet | null, options: Options = {}, reporter = 0): Promise<JsPDF> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  await chargerPolicesPdf(doc);
  const L = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const utile = L - 2 * MARGE;
  const c = cabinet ?? { nom: "", adresse: "", matriculeFiscal: "", telephone: "", email: "", rib: "", mentions: "" };
  const nomCabinet = propre((c.raisonSociale || c.nom || "").trim());
  const villeCabinet = [c.codePostal, c.ville].filter(Boolean).join(" ");
  const adresseCabinet = propre(c.adresse?.trim() || [c.rue, villeCabinet].filter(Boolean).join(", "));
  const taux = `${f.tvaTaux.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
  // Une facture annulée porte son filigrane et ne reçoit jamais le cachet.
  const annulee = f.statut === "annulee";
  const filigrane = options.filigrane ?? (annulee ? "Annulée" : undefined);
  const cachet = !annulee && /^data:image\/png;base64,/.test(c.cachet ?? "") ? (c.cachet as string) : null;
  const hCadre = cachet ? 128 : 46;

  const ecrire = (texte: string, x: number, y: number, o: { taille?: number; gras?: boolean; couleur?: [number, number, number]; align?: "left" | "right" | "center"; maxLargeur?: number; titre?: boolean } = {}) => {
    police(doc, o.titre ? "titre" : o.gras ? "fort" : "texte");
    doc.setFontSize(o.taille ?? 9);
    doc.setTextColor(...(o.couleur ?? ENCRE));
    const lignes = o.maxLargeur ? (doc.splitTextToSize(propre(texte), o.maxLargeur) as string[]) : [propre(texte)];
    doc.text(lignes, x, y, { align: o.align ?? "left", lineHeightFactor: 1.25 });
    return lignes.length * (o.taille ?? 9) * 1.25;
  };
  /** Petite étiquette en gras gris, précédée d'un point de couleur s'il est donné. */
  const etiquette = (texte: string, x: number, y: number, o: { point?: [number, number, number]; aDroite?: boolean } = {}) => {
    let xx = x;
    if (o.point) {
      doc.setFillColor(...o.point);
      doc.circle(x + 2.5, y - 2.4, 2.5, "F");
      xx += 9;
    }
    ecrire(texte, xx, y, { taille: 7.5, gras: true, couleur: GRIS, align: o.aDroite ? "right" : "left" });
  };

  // ── En-tête : la capsule (numéro, dates, devise) à gauche, le logo du cabinet à droite ──
  const dates = [`émise le ${jjmmaaaa(f.dateEmission)}`, f.echeance && `échéance le ${jjmmaaaa(f.echeance)}`, "devise TND"].filter(Boolean).join(", ");
  const basCapsule = capsule(doc, MARGE, MARGE, utile - 170, `Facture ${f.numero}`, `Facture d'honoraires · ${dates}`, false);
  let logoPose = false;
  if (options.logo) {
    try {
      const p = doc.getImageProperties(options.logo);
      const h = 34;
      const l = Math.min(150, (p.width / p.height) * h);
      const hh = (l / p.width) * p.height;
      doc.addImage(options.logo, "PNG", L - MARGE - l, MARGE + (basCapsule - MARGE - hh) / 2, l, hh, undefined, "FAST");
      logoPose = true;
    } catch {
      // logo illisible : le nom du cabinet le remplace
    }
  }
  if (!logoPose && nomCabinet) ecrire(nomCabinet, L - MARGE, MARGE + (basCapsule - MARGE) / 2 + 5, { taille: 15, titre: true, align: "right", maxLargeur: 160 });
  let y = basCapsule + 18;

  // ── Émetteur et client côte à côte, dans des cartes arrondies, avec leurs identifiants fiscaux ──
  const largeurBoite = (utile - 14) / 2;
  const champs = (liste: [string, string | undefined | null][]) => liste.filter(([, v]) => v && String(v).trim()) as [string, string][];
  const mesurer = (nom: string, lignes: [string, string][]) => {
    const interieur = largeurBoite - 28;
    police(doc, "fort");
    doc.setFontSize(11);
    const nomL = doc.splitTextToSize(propre(nom), interieur) as string[];
    police(doc, "texte");
    doc.setFontSize(8.5);
    const valeurs = lignes.map(([, v]) => doc.splitTextToSize(propre(v), interieur - 52) as string[]);
    return { nomL, valeurs, hauteur: 30 + nomL.length * 13.5 + valeurs.reduce((s, v) => s + v.length * 10.6 + 2, 0) + 10 };
  };
  const emetteur = champs([["Adresse", adresseCabinet], ["Tél.", c.telephone], ["E-mail", c.email], ["MF", c.matriculeFiscal], ["RC", c.rc]]);
  const client = champs([["MF", f.clientTva], ["RNE / RC", f.clientRne], ["Adresse", f.clientAdresse]]);
  const m1 = mesurer(nomCabinet || "Cabinet", emetteur);
  const m2 = mesurer(f.societeNom, client);
  const hBoites = Math.max(m1.hauteur, m2.hauteur);
  const boite = (x: number, titre: string, point: [number, number, number], m: ReturnType<typeof mesurer>, lignes: [string, string][]) => {
    doc.setDrawColor(...FILET);
    doc.setLineWidth(0.75);
    doc.roundedRect(x, y, largeurBoite, hBoites, 12, 12, "S");
    etiquette(titre, x + 14, y + 18, { point });
    police(doc, "fort");
    doc.setFontSize(11);
    doc.setTextColor(...ENCRE);
    doc.text(m.nomL, x + 14, y + 34, { lineHeightFactor: 1.2 });
    let yy = y + 34 + m.nomL.length * 13.5 + 2;
    lignes.forEach(([k], i) => {
      ecrire(k, x + 14, yy, { taille: 8.5, couleur: GRIS });
      police(doc, "texte");
      doc.setFontSize(8.5);
      doc.setTextColor(...ENCRE);
      doc.text(m.valeurs[i], x + 66, yy, { lineHeightFactor: 1.25 });
      yy += m.valeurs[i].length * 10.6 + 2;
    });
  };
  boite(MARGE, "Émetteur", VIF, m1, emetteur);
  boite(MARGE + largeurBoite + 14, "Facturé à", CORAIL, m2, client);
  y += hBoites + 16;

  // ── Lignes de la facture, dans un cadre arrondi ──
  const cadres = new Map<number, { haut: number; bas: number }>();
  const colonnes = new Set<number>();
  const corps = f.lignes.map((l, i) => [String(i + 1), propre(l.description), quantite(l.quantite), nombre(l.montantHt), propre(taux), nombre(l.quantite * l.montantHt)]);
  const table: Parameters<typeof autoTable>[1] = {
    startY: y,
    rowPageBreak: "avoid",
    margin: { left: MARGE, right: MARGE, bottom: 120 },
    head: [["#", "Désignation", "Qté", "P.U. HT", "TVA", "Total HT"]],
    // Bandeau d'en-tête aux coins arrondis, comme le cadre qui l'entoure.
    willDrawCell: (d) => {
      if (d.section !== "head" || d.column.index !== 0) return;
      doc.setFillColor(...PALE);
      doc.roundedRect(MARGE, d.cell.y, utile, d.cell.height, 12, 12, "F");
      doc.rect(MARGE, d.cell.y + 12, utile, Math.max(0, d.cell.height - 12), "F");
      doc.setTextColor(...GRIS);
    },
    body: reporter ? corps.slice(0, -reporter) : corps,
    theme: "plain",
    styles: { font: familleTexte(doc), fontSize: 9, textColor: ENCRE, cellPadding: { top: 7, bottom: 7, left: 10, right: 10 }, lineColor: FILET, lineWidth: { bottom: 0.6 } },
    headStyles: { fillColor: false, textColor: GRIS, fontSize: 8, fontStyle: "bold", lineWidth: 0 },
    columnStyles: { 0: { cellWidth: 34, textColor: GRIS, cellPadding: { top: 7, bottom: 7, left: 10, right: 4 } }, 2: { halign: "right", cellWidth: 46 }, 3: { halign: "right", cellWidth: 74 }, 4: { halign: "right", cellWidth: 46 }, 5: { halign: "right", cellWidth: 82, fontStyle: "bold" } },
    didParseCell: (d) => {
      if (d.section === "head" && [2, 3, 4, 5].includes(d.column.index)) d.cell.styles.halign = "right";
    },
    didDrawCell: (d) => {
      if (d.section === "head" && d.column.index > 0) colonnes.add(d.cell.x);
      // Page du document (et non du tableau) : les lignes reportées forment un second tableau.
      const page = doc.getCurrentPageInfo().pageNumber;
      const b = cadres.get(page);
      cadres.set(page, b ? { haut: Math.min(b.haut, d.cell.y), bas: Math.max(b.bas, d.cell.y + d.cell.height) } : { haut: d.cell.y, bas: d.cell.y + d.cell.height });
    },
  };
  autoTable(doc, table);
  if (reporter) {
    doc.addPage();
    autoTable(doc, { ...table, startY: MARGE, body: corps.slice(-reporter) });
  }
  // ── La page est tenue jusqu'en bas : totaux et cachet ancrés au pied, le tableau s'étire jusqu'à eux ──
  const ei = f.einvoice;
  const validee = ei?.statut === "validee" && Boolean(ei.refTtn);
  const signee = Boolean(ei && STADES_SIGNES.includes(ei.statut) && ei.shaSigne);
  const hElectronique = ei && (validee || signee) ? 94 : 0;
  const largeurDroite = 210;
  const largeurGauche = utile - largeurDroite - 22;
  const hTotaux = 3 * 15 + 34 + 46;
  const hDroite = hTotaux + 14 + 10 + hCadre;
  // Hauteur du règlement, du montant en lettres et de la note (une note longue remonte le bloc).
  const mesure = (texte: string, taille: number) => {
    police(doc, "texte");
    doc.setFontSize(taille);
    return (doc.splitTextToSize(propre(texte), largeurGauche) as string[]).length * taille * 1.25;
  };
  const hGauche = (c.rib || f.echeance ? 60 : 0) + 34 + mesure(montantEnLettres(f.netAPayer), 10) + (f.note ? 16 + mesure(f.note, 8.5) : 0);
  const basZone = H - MARGE - 24 - hElectronique;
  const hautZone = basZone - Math.max(hDroite, hGauche);

  const finTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  const pageTable = doc.getNumberOfPages();
  doc.setPage(pageTable);
  doc.setDrawColor(...FILET);
  doc.setLineWidth(0.75);
  if (finTable + 14 > hautZone && !reporter && f.lignes.length > LIGNES_REPORTEES) return construireFacturePdf(f, cabinet, options, LIGNES_REPORTEES);
  if (finTable + 14 <= hautZone) {
    const b = cadres.get(pageTable);
    if (b) {
      for (const x of colonnes) doc.line(x, b.bas, x, hautZone - 14);
      b.bas = hautZone - 14;
    }
  }
  for (const [page, b] of cadres) {
    doc.setPage(page);
    doc.roundedRect(MARGE, b.haut, utile, b.bas - b.haut, 12, 12, "S");
  }
  doc.setPage(pageTable);
  if (finTable + 14 > hautZone) doc.addPage();
  y = hautZone;

  // ── Règlement et montant en lettres (gauche) ; totaux, récapitulatif de TVA puis cachet (droite) ──
  let yg = y;
  if (c.rib || f.echeance) {
    const lignes: string[] = [];
    if (f.echeance) lignes.push(`Règlement avant le ${jjmmaaaa(f.echeance)}${c.rib ? " par virement :" : "."}`);
    if (c.rib) lignes.push(`RIB / IBAN ${c.rib}`);
    const hauteur = lignes.length * 12 + 14;
    doc.setFillColor(...PALE);
    doc.roundedRect(MARGE, yg, largeurGauche, hauteur, 10, 10, "F");
    lignes.forEach((l, i) => ecrire(l, MARGE + 12, yg + 16 + i * 12, { taille: 9, gras: i === 0, maxLargeur: largeurGauche - 24 }));
    yg += hauteur + 12;
  }
  etiquette("Arrêtée la présente facture à la somme de", MARGE, yg + 8);
  yg += 12 + ecrire(montantEnLettres(f.netAPayer), MARGE, yg + 22, { taille: 10, gras: true, maxLargeur: largeurGauche });
  if (f.note) ecrire(f.note, MARGE, yg + 30, { taille: 8.5, couleur: GRIS, maxLargeur: largeurGauche });

  const xd = L - MARGE - largeurDroite;
  doc.setFillColor(...PALE);
  doc.roundedRect(xd, y, largeurDroite, hTotaux + 14, 14, 14, "F");
  const xi = xd + 12;
  const xf = L - MARGE - 12;
  let yd = y + 8;
  for (const [k, v] of [["Total HT", `${nombre(f.totalHt)} TND`], [`TVA (${taux})`, `${nombre(f.tva)} TND`], ["Droit de timbre", `${nombre(f.timbre)} TND`]] as [string, string][]) {
    ecrire(k, xi, yd + 10, { taille: 9, couleur: GRIS });
    ecrire(v, xf, yd + 10, { taille: 9, gras: true, align: "right" });
    yd += 15;
  }
  // Comme le net à payer du bulletin de paie : boîte bleu pâle, liseré bleu à gauche.
  doc.setFillColor(...BLEU);
  doc.roundedRect(xd + 6, yd + 4, 14, 30, 6, 6, "F");
  doc.setFillColor(...BLEU_PALE);
  doc.roundedRect(xd + 9, yd + 4, largeurDroite - 15, 30, 6, 6, "F");
  ecrire("Net à payer", xd + 18, yd + 23, { taille: 9.5, gras: true, couleur: BLEU_FONCE });
  police(doc, "fort");
  doc.setFontSize(9);
  const largeurDevise = doc.getTextWidth("TND");
  ecrire("TND", xf - 6, yd + 23, { taille: 9, gras: true, couleur: BLEU, align: "right" });
  ecrire(nombre(f.netAPayer), xf - 10 - largeurDevise, yd + 24.5, { taille: 17, titre: true, couleur: BLEU_FONCE, align: "right" });
  yd += 50;
  etiquette("Taux TVA", xi, yd);
  etiquette("Base HT", xi + 112, yd, { aDroite: true });
  etiquette("Montant TVA", xf, yd, { aDroite: true });
  doc.setDrawColor(...FILET).setLineWidth(0.6).line(xi, yd + 4, xf, yd + 4);
  ecrire(taux, xi, yd + 16, { taille: 8.5 });
  ecrire(nombre(f.totalHt), xi + 112, yd + 16, { taille: 8.5, align: "right" });
  ecrire(nombre(f.tva), xf, yd + 16, { taille: 8.5, align: "right" });
  // ── Facture électronique : QR officiel TTN (validée) ou QR de contrôle (signée), en bas de page ──
  if (ei && (validee || signee)) {
    const hBloc = 84;
    const yb = basZone + 10;
    doc.setDrawColor(...FILET);
    doc.setLineWidth(0.75);
    doc.roundedRect(MARGE, yb, utile, hBloc, 16, 16, "S");
    const tQr = 64;
    const xQr = MARGE + 10;
    const yQr = yb + 10;
    let dessine = false;
    if (validee && ei.qrPng && /^[A-Za-z0-9+/=]+$/.test(ei.qrPng)) {
      try {
        doc.addImage(`data:image/png;base64,${ei.qrPng}`, "PNG", xQr, yQr, tQr, tQr);
        dessine = true;
      } catch {
        dessine = false;
      }
    }
    if (!dessine && !validee) {
      try {
        const q = qrcode(0, "M");
        q.addData(contenuQrControle(f, c, ei.shaSigne as string));
        q.make();
        const n = q.getModuleCount();
        const pas = tQr / n;
        doc.setFillColor(255, 255, 255).rect(xQr, yQr, tQr, tQr, "F");
        doc.setFillColor(0, 0, 0);
        for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) doc.rect(xQr + k * pas, yQr + r * pas, pas + 0.15, pas + 0.15, "F");
      } catch {
        // contenu trop long pour un QR : le bloc reste lisible sans lui
      }
    }
    const xt = xQr + tQr + 14;
    const lt = utile - tQr - 44;
    let yt = yb + 20;
    if (validee) {
      yt += ecrire("Facture électronique validée par TTN (El Fatoora)", xt, yt, { taille: 9.5, gras: true, couleur: VERT, maxLargeur: lt });
      yt += ecrire(`Référence TTN : ${ei.refTtn}`, xt, yt, { taille: 8.5, maxLargeur: lt });
      if (ei.refTtnDate) yt += ecrire(`Validée le ${jjmmaaaa(ei.refTtnDate)} à ${heureTunis(ei.refTtnDate)}`, xt, yt, { taille: 8.5, maxLargeur: lt });
      if (ei.shaSigne) ecrire(`Empreinte SHA-256 du fichier signé : ${ei.shaSigne}`, xt, yt, { taille: 6.5, couleur: GRIS, maxLargeur: lt });
    } else {
      yt += ecrire("Facture électronique signée", xt, yt, { taille: 9.5, gras: true, couleur: VERT, maxLargeur: lt });
      yt += ecrire(`Signée${ei.signeLe ? ` le ${jjmmaaaa(ei.signeLe)}` : ""} avec le certificat du cabinet (format El Fatoora / TEIF).`, xt, yt, { taille: 8, maxLargeur: lt });
      yt += ecrire(`Empreinte SHA-256 du fichier signé : ${ei.shaSigne}`, xt, yt, { taille: 6.5, couleur: GRIS, maxLargeur: lt });
      ecrire("Le QR permet de contrôler l'intégrité du fichier ; le QR officiel de TTN n'est ajouté qu'après le dépôt de la facture.", xt, yt + 2, { taille: 7, couleur: GRIS, maxLargeur: lt });
    }
  }

  // ── Cadre du cachet, sous les totaux ; mentions légales au pied de la dernière page ──
  const pied = c.mentions?.trim() || [nomCabinet, c.rc && `RC ${c.rc}`, c.matriculeFiscal && `MF ${c.matriculeFiscal}`].filter(Boolean).join(" · ") || `Facture ${f.numero}`;
  ecrire(pied, MARGE, H - MARGE - 4, { taille: 7.5, couleur: GRIS, maxLargeur: utile - 120 });
  const yCadre = hautZone + hTotaux + 14 + 10;
  doc.setDrawColor(196, 204, 214).setLineWidth(0.75).setLineDashPattern([2, 2], 0).roundedRect(xd, yCadre, largeurDroite, hCadre, 12, 12, "S").setLineDashPattern([], 0);
  etiquette("Cachet et signature", xd + 12, yCadre + 14);
  if (cachet) {
    try {
      const p = doc.getImageProperties(cachet);
      const echelle = Math.min((largeurDroite - 12) / p.width, (hCadre - 22) / p.height);
      const l = p.width * echelle;
      const h = p.height * echelle;
      doc.addImage(cachet, "PNG", xd + (largeurDroite - l) / 2, yCadre + 18 + (hCadre - 22 - h) / 2, l, h, undefined, "FAST");
    } catch {
      // image illisible : le cadre reste vide
    }
  }
  const pages = doc.getNumberOfPages();
  if (pages > 1)
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page);
      piedDePage(doc, "", `Page ${page} / ${pages}`);
    }

  if (filigrane) {
    const GState = (doc as unknown as { GState: new (o: { opacity: number }) => unknown }).GState;
    const setGState = (doc as unknown as { setGState: (g: unknown) => void }).setGState.bind(doc);
    for (let page = 1; page <= doc.getNumberOfPages(); page++) {
      doc.setPage(page);
      setGState(new GState({ opacity: 0.08 }));
      police(doc, "titre");
      doc.setFontSize(110).setTextColor(...ENCRE);
      doc.text(propre(filigrane).toUpperCase(), L / 2, H / 2, { align: "center", angle: 35 });
      setGState(new GState({ opacity: 1 }));
    }
  }

  doc.setProperties({ title: `Facture ${f.numero}`, subject: `Facture d'honoraires ${f.numero}`, author: nomCabinet || "Cabinet" });
  return doc;
}

/** Construit et télécharge `<numéro>.pdf`. */
export async function telechargerFacturePdf(f: Facture, cabinet: FactureCabinet | null): Promise<void> {
  const doc = await construireFacturePdf(f, cabinet, { logo: await chargerLogo(window.location.origin) });
  doc.save(`${f.numero.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`);
}
