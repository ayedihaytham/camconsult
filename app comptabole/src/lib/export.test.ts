import { describe, it, expect } from "vitest";
import { neutraliserFormule } from "./export";

describe("neutralisation des formules", () => {
  it.each(["=1+1", "=cmd|' /C calc'!A0", "+SUM(A1)", "@SUM(1)", "-2+3", "\tx", "\rx", "-cmd"])("neutralise %j", (v) => {
    expect(neutraliserFormule(v)).toBe("'" + v);
  });

  it("laisse intacts les textes ordinaires et les montants", () => {
    for (const v of ["Société A", "", "12,500", "-4 500,500", "+1.234,567", "0.3", "a=b", "x-y"]) expect(neutraliserFormule(v)).toBe(v);
  });
});

describe("injection de formules : cas complémentaires de la revue", () => {
  it.each([" =1+1", "  +SUM(A1)", "\u0001=1", " =1".replace(" ", " "), "\t-2+3", "\r=1", "\n=1"])("neutralise %j (caractères avant le premier signe)", (v) => {
    expect(neutraliserFormule(v)).toBe("'" + v);
  });

  it("conserve les textes ordinaires, unicode, identifiants et montants, sans double préfixe", () => {
    for (const v of ["Société Ünïcode é", "日本語", "REF-2026-001", "a=b", "12-34", "-4 500,500", "-0.001", "+1.234,567", "1234.567", "'=déjà préfixé", "x@y.tn"]) {
      expect(neutraliserFormule(v)).toBe(v);
    }
    const une = neutraliserFormule("=1+1");
    expect(neutraliserFormule(une)).toBe(une);
  });
});

describe("export XLSX : les chaînes saisies restent des cellules texte (jamais des formules)", () => {
  it("aoa_to_sheet écrit « =1+1 » comme texte, sans formule, et la relecture ne trouve aucune formule", async () => {
    const XLSX = await import("xlsx");
    const ws = XLSX.utils.aoa_to_sheet([["=1+1", "+SUM(A1)", "@x", "-2+3", -4500.5]]);
    for (const ref of ["A1", "B1", "C1", "D1"]) {
      expect(ws[ref].t).toBe("s");
      expect(ws[ref].f).toBeUndefined();
    }
    expect(ws.E1.t).toBe("n");
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "S");
    const relu = XLSX.read(XLSX.write(wb, { bookType: "xlsx", type: "array" }), { type: "array" });
    expect(relu.Sheets.S.A1.f).toBeUndefined();
    expect(relu.Sheets.S.A1.v).toBe("=1+1");
  });
});
