import { describe, expect, it } from "vitest";
import { comptesSeulement, parseBalanceAmount, parseBalanceRows, tableauDeBalancePdf } from "./importBalance";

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
