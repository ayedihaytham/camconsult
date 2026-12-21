import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { existsSync, readFileSync } from "node:fs";
import { lireTextePdf } from "@/lib/pdfToTables";
import { comptesSeulement, lignesDeBalancePdf, lireBalanceClasseur, parseBalanceAmount, parseBalanceRows, tableauDeBalancePdf } from "./importBalance";

describe("parseBalanceAmount", () => {
  it.each([
    [1234.56, 1234.56],
    ["1234.56", 1234.56],
    ["1234,56", 1234.56],
    ["1 234,56", 1234.56],
    ["1\u00a0234,56", 1234.56],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
    ["", 0],
  ])("parses %s without changing its amount", (input, expected) => {
    expect(parseBalanceAmount(input)).toEqual({ ok: true, value: expected });
  });

  it.each(["12,3,4", "abc", "1.234.56", "1,234", "1.234", "Infinity"]) (
    "rejects malformed or ambiguous value %s",
    (input) => {
      expect(parseBalanceAmount(input)).toEqual({ ok: false, value: null, raw: input });
    },
  );

  it("keeps invalid amount cells unresolved in the preview row", () => {
    const parsed = parseBalanceRows([
      ["Compte", "Libellé", "Débit", "Crédit"],
      ["411000", "Client", "1.234.56", "abc"],
    ]);

    expect(parsed.headerFound).toBe(true);
    expect(parsed.rows[0]).toMatchObject({
      compte: "411000",
      debitRaw: "1.234.56",
      creditRaw: "abc",
      amountErrors: {
        debit: "Montant Débit invalide ou ambigu.",
        credit: "Montant Crédit invalide ou ambigu.",
      },
    });
  });
});

describe("balance exportée en PDF", () => {
  const t = (str: string, x: number, y: number) => ({ str, x, y, w: str.length * 5, h: 8 });
  const entete = (y: number) => [t("Compte", 40, y), t("Libellé", 120, y), t("Débit", 300, y), t("Crédit", 400, y)];

  it("lit toutes les pages, garde les colonnes et écarte en-têtes répétés et totaux", () => {
    const page1 = [t("BALANCE GÉNÉRALE 2026", 40, 780), ...entete(740), t("411000", 40, 720), t("Clients", 120, 720), t("1 234,500", 300, 720), t("101000", 40, 700), t("Capital", 120, 700), t("5 000,000", 400, 700), t("Total classe 4", 40, 680), t("1 234,500", 300, 680)];
    const page2 = [...entete(740), t("512000", 40, 720), t("Banque", 120, 720), t("3 765,500", 300, 720), t("Page 2", 40, 30)];
    const parsed = parseBalanceRows(tableauDeBalancePdf([page1, page2]));
    expect(parsed.headerFound).toBe(true);
    expect(comptesSeulement(parsed.rows).map(({ compte, libelle, debit, credit }) => ({ compte, libelle, debit, credit }))).toEqual([
      { compte: "411000", libelle: "Clients", debit: 1234.5, credit: 0 },
      { compte: "101000", libelle: "Capital", debit: 0, credit: 5000 },
      { compte: "512000", libelle: "Banque", debit: 3765.5, credit: 0 },
    ]);
  });
});

describe("formes d'export courantes", () => {
  const montants = (raw: unknown[][]) => parseBalanceRows(raw).rows.map((r) => [r.compte, r.libelle, r.debit, r.credit]);
  const octets = (texte: string) => new TextEncoder().encode(texte).buffer as ArrayBuffer;
  const csv = "Compte;Libellé;Débit;Crédit\r\n101000;Capital social;0,000;10000,000\r\n626000;Frais;250,750;0,000\r\n";
  const attendu = [["101000", "Capital social", 0, 10000], ["626000", "Frais", 250.75, 0]];
  const lire = (tampon: ArrayBuffer) => lireBalanceClasseur(XLSX, tampon).rows.map((r) => [r.compte, r.libelle, r.debit, r.credit]);

  it("CSV à virgule décimale : UTF-8, UTF-8 avec BOM et Windows-1252 donnent les mêmes montants", () => {
    expect(lire(octets(csv))).toEqual(attendu);
    expect(lire(octets("﻿" + csv))).toEqual(attendu);
    expect(lire(new Uint8Array([...csv].map((c) => c.charCodeAt(0))).buffer)).toEqual(attendu);
  });

  it.each([
    ["N° Compte", "Intitulé", "Débit", "Crédit"],
    ["N° de compte", "Intitulé du compte", "Total Débit", "Total Crédit"],
    ["Compte général", "Libellé compte", "Mouvement Débit", "Mouvement Crédit"],
    ["Compte", "Intitulé", "Solde Débiteur", "Solde Créditeur"],
    ["Code", "Désignation", "Débit", "Crédit"],
  ])("reconnaît les titres %s / %s / %s / %s", (...titres) => {
    expect(montants([titres, ["532000", "Banques", 100, 0]])).toEqual([["532000", "Banques", 100, 0]]);
  });

  it("en-tête sur deux lignes : mouvements s'ils redonnent le solde, sinon le solde", () => {
    const entetes = [["Compte", "Libellé", "Mouvements", "", "Soldes", ""], ["", "", "Débit", "Crédit", "Débit", "Crédit"]];
    expect(montants([...entetes, ["532", "Banques", 5000, 3765.5, 1234.5, 0], ["411", "Clients", 300, 100, 900, 0]])).toEqual([
      ["532", "Banques", 5000, 3765.5],
      ["411", "Clients", 900, 0],
    ]);
  });

  it("solde unique signé, lignes de total écartées", () => {
    expect(montants([["Compte", "Libellé", "Solde"], ["101", "Capital", -500], ["532", "Banques", 500], ["Total général", "", 0]])).toEqual([
      ["101", "Capital", 0, 500],
      ["532", "Banques", 500, 0],
    ]);
  });

  it("sans colonne de montants, le dit au lieu d'importer des zéros", () => {
    expect(parseBalanceRows([["Compte", "Libellé"], ["532", "Banques"]]).montantsTrouves).toBe(false);
  });

  it("trouve la balance même si elle n'est pas la première feuille", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Ventes 2025"]]), "Notes");
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Compte", "Débit", "Crédit"], ["532", 10, 0]]), "Balance");
    expect(lire(XLSX.write(wb, { type: "array", bookType: "xlsx" }))).toEqual([["532", "", 10, 0]]);
  });
});

describe("modèle fixe « Balance des comptes » (Sage)", () => {
  const t = (str: string, x: number, droite: number, y: number) => ({ str, x, y, w: droite - x, h: 9 });
  // Positions relevées sur une vraie balance Sage : Mvt débit / Mvt crédit / Solde débit / Solde crédit alignés à droite.
  const ligne = (y: number, compte: string, libelle: string, ...m: [string, number][]) => [t(compte, 17, 48, y), t(libelle, 104, 200, y), ...m.map(([v, d]) => t(v, d - v.length * 4.5, d, y))];
  const page = [
    t("Mouvements", 308, 363, 736), t("Soldes", 487, 517, 736), t("Numéro", 40, 74, 735), t("Intitulé des comptes", 137, 225, 725),
    ...ligne(678, "101000", "CAPITAL SOCIAL", ["50 000,000", 418], ["50 000,000", 578]),
    ...ligne(654, "163000", "EMPRUN AUPRES D'AUTRES ETA", ["10 196,029", 338], ["26 360,208", 418], ["16 164,179", 578]),
    ...ligne(642, "421000", "PERS AVCES & ACPTES", ["50,000", 338], ["1 800,000", 418], ["1 750,000", 578]),
    ...ligne(630, "28281000", "AMORT AMENAG DIVER", ["24,411", 418], ["24,411", 578]),
    ...ligne(618, "411000", "CLIENT", ["4 399 102,295", 338], ["3 839 310,200", 418], ["559 792,095", 498]),
    t("A reporter", 212, 256, 37), t("13 974 842,728", 300, 338, 37),
  ];

  it("range chaque montant dans sa colonne, sans dépendre des titres", () => {
    const rows = parseBalanceRows(lignesDeBalancePdf([page])!).rows.map((r) => [r.compte, r.libelle, r.debit, r.credit]);
    expect(rows).toEqual([
      ["101000", "CAPITAL SOCIAL", 0, 50000],
      ["163000", "EMPRUN AUPRES D'AUTRES ETA", 10196.029, 26360.208],
      ["421000", "PERS AVCES & ACPTES", 50, 1800],
      ["28281000", "AMORT AMENAG DIVER", 0, 24.411],
      ["411000", "CLIENT", 4399102.295, 3839310.2],
    ]);
  });

  it("classeur sans ligne de titres : colonnes déduites du contenu", () => {
    const rows = parseBalanceRows([
      ["BALANCE 2026", "", "", "", "", ""],
      [101000, "CAPITAL SOCIAL", "", 50000, "", 50000],
      [411000, "CLIENT", 4399102.295, 3839310.2, 559792.095, ""],
    ]).rows.map((r) => [r.compte, r.libelle, r.debit, r.credit]);
    expect(rows).toEqual([["101000", "CAPITAL SOCIAL", 0, 50000], ["411000", "CLIENT", 4399102.295, 3839310.2]]);
  });

  const SAGE = "samples/balances/BALANCE P2.pdf";
  it.skipIf(!existsSync(SAGE))("vraie balance Sage I CARGO LINE : 52 comptes, totaux de la page", async () => {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const buf = readFileSync(SAGE);
    const pages = await lireTextePdf(pdfjs as never, buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
    const { rows } = parseBalanceRows(lignesDeBalancePdf(pages)!);
    const somme = (f: (r: (typeof rows)[number]) => number) => Math.round(rows.reduce((s, r) => s + f(r), 0) * 1000) / 1000;
    expect(rows).toHaveLength(52);
    expect(rows.every((r) => Object.keys(r.amountErrors).length === 0)).toBe(true);
    expect(somme((r) => r.debit)).toBe(13974842.728);
    expect(somme((r) => r.credit)).toBe(13524812.933);
    expect(somme((r) => r.debit - r.credit)).toBe(450029.795);
    expect(somme((r) => Math.max(r.debit - r.credit, 0))).toBe(1176030.067);
  });
});

describe("balance en ancien format Excel (.xls 2 à 4)", () => {
  it("passe le contrôle du fichier puis se lit comme un .xlsx", async () => {
    const XLSX = await import("xlsx");
    const { lireTamponClasseur } = await import("@/lib/fichierImport");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Compte", "Intitule", "Debit", "Credit"], ["101000", "CAPITAL", 0, 10000], ["512000", "BANQUE", 10000, 0]]), "Balance");
    // Titres sans accents : l'écriture de ces anciens formats par la bibliothèque ne sait pas les encoder.
    for (const bookType of ["biff2", "biff3", "biff4"] as const) {
      const octets = new Uint8Array(XLSX.write(wb, { bookType: bookType as import("xlsx").BookType, type: "array" }));
      const tampon = await lireTamponClasseur(new File([octets], "balance.xls", { type: "application/vnd.ms-excel" }));
      const lu = lireBalanceClasseur(XLSX, tampon);
      expect(lu.rows.map((r) => [r.compte, r.debit, r.credit])).toEqual([["101000", 0, 10000], ["512000", 10000, 0]]);
    }
  });
});
