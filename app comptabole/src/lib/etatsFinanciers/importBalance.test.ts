import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { comptesSeulement, lireBalanceClasseur, parseBalanceAmount, parseBalanceRows, tableauDeBalancePdf } from "./importBalance";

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
