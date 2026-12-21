import { describe, expect, it } from "vitest";
import { parCodeClient } from "./ordre";

describe("ordre des sociétés", () => {
  it("suit le code client croissant, chiffres compris, puis le nom ; sans code à la fin", () => {
    const liste = [
      { code: "CLI-0010", raisonSociale: "Alpha" },
      { code: "", raisonSociale: "Sans code" },
      { code: "CLI-0002", raisonSociale: "Zeta" },
      { code: "CLI-0001", raisonSociale: "Gamma" },
    ];
    expect([...liste].sort(parCodeClient).map((s) => s.code || s.raisonSociale)).toEqual(["CLI-0001", "CLI-0002", "CLI-0010", "Sans code"]);
  });
});
