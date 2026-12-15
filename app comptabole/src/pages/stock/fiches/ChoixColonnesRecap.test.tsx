// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { FILTRES_RECAP_VIDES } from "@/lib/filtresRecapSociete";
import { recapSociete } from "@/lib/stockRecapSociete";
import type { StockMouvement } from "@/types";
import { ChoixColonnesRecap, COLONNES_RECAP_PAR_DEFAUT, colonnesMasquees, lireColonnesRecap, ecrireColonnesRecap, type ColonnesRecap } from "./ChoixColonnesRecap";
import { StockRecapSocieteTable } from "./StockRecapSocieteTable";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

const mvt = (id: string): StockMouvement => ({
  id, societeId: "s", ordre: 0, natureMarchandise: "CIMENT",
  achatDate: "2026-09-01", achatNumFacture: `A${id}`, achatDocType: "", fournisseur: "GREEN", achatDevise: "EUR", achatCours: 3.4, achatLignes: [{ designation: "CIMENT", quantite: 10, prixUnitaire: 1, montantDevise: 100, montantTnd: 340, unite: "T" }],
  venteDate: "2026-09-11", venteNumFacture: `F${id}`, venteDocType: "", client: "EVERTIS", venteDevise: "EUR", venteCours: 3.4, venteLignes: [{ designation: "CIMENT", quantite: 10, prixUnitaire: 1, montantDevise: 150, montantTnd: 510, unite: "T" }],
  douaneNumDeclaration: "", douaneDate: null, douaneRegime: "", douaneTypeDeclaration: "", douaneReference: "", douaneTauxChange: 0, douaneValeurTnd: 0, douanePtfn: 0, douaneExportateur: "", douaneImportateur: "",
  achatDocDataUrl: null, venteDocDataUrl: null, douaneDocDataUrl: null, note: "", ecart: 0, ecartUnite: "T", ecartParDesignation: [], creeLe: "", majLe: "",
});
const base = recapSociete([mvt("1")]);
const entetes = () => screen.getAllByRole("columnheader").map((th) => th.textContent ?? "");

describe("Récap Stock : choix des colonnes", () => {
  it("masquer cours, devise et TND retire leurs colonnes du tableau, en-têtes et cellules alignés", () => {
    const { rerender } = render(<StockRecapSocieteTable base={base} recap={base} filtres={FILTRES_RECAP_VIDES} onFiltres={() => undefined} />);
    const tout = entetes().length;
    expect(entetes().some((t) => t.startsWith("Cours"))).toBe(true);
    const masquees = colonnesMasquees({ cours: false, devise: false, tnd: false });
    rerender(<StockRecapSocieteTable base={base} recap={base} filtres={FILTRES_RECAP_VIDES} onFiltres={() => undefined} masquees={masquees} />);
    expect(entetes().length).toBe(tout - 7);
    expect(entetes().some((t) => t.startsWith("Cours") || t.startsWith("MT TND") || t.startsWith("Devise"))).toBe(false);
    // Chaque ligne garde autant de cellules que de colonnes affichées (N° compris).
    const colonnesVisibles = tout - 7 - 3 + 1; // en-têtes sans VENTE, ACHAT et N° (rangée 1), plus N°
    const [ligne] = within(screen.getAllByRole("rowgroup")[1]).getAllByRole("row");
    expect(within(ligne).getAllByRole("cell").length).toBe(colonnesVisibles);
  });

  it("le menu coche et décoche les colonnes, compte les masquées et rétablit l'affichage par défaut", () => {
    const retablir = vi.fn();
    function Hote() {
      const [c, setC] = useState<ColonnesRecap>(COLONNES_RECAP_PAR_DEFAUT);
      const [douane, setDouane] = useState(true);
      return <ChoixColonnesRecap colonnes={c} onColonnes={setC} douane={douane} onDouane={setDouane} densite="compact" onDensite={() => undefined} onRetablir={retablir} />;
    }
    render(<Hote />);
    fireEvent.click(screen.getByRole("button", { name: /^Colonnes/ }));
    const menu = screen.getByRole("dialog", { name: "Colonnes affichées" });
    fireEvent.click(within(menu).getByRole("checkbox", { name: /Cours/ }));
    fireEvent.click(within(menu).getByRole("checkbox", { name: /Douane/ }));
    expect(screen.getByRole("button", { name: /^Colonnes/ }).textContent).toContain("2 masquées");
    fireEvent.click(within(menu).getByRole("button", { name: "Rétablir l'affichage par défaut" }));
    expect(retablir).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("le choix est gardé dans ce navigateur", () => {
    expect(lireColonnesRecap()).toEqual(COLONNES_RECAP_PAR_DEFAUT);
    ecrireColonnesRecap({ cours: false, devise: true, tnd: false });
    expect(lireColonnesRecap()).toEqual({ cours: false, devise: true, tnd: false });
  });
});
