// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import type { FactureFournisseur } from "@/types";
import { Reglement } from "./Reglement";

// Données SYNTHÉTIQUES uniquement.
const suivi = { numProforma: "", dateProforma: null, montantProforma: 0, qteProforma: 0, etatProforma: "", numTitre: "", etatChargement: "", vuPasse: "" };
const facture = (devise: string, montant: number) =>
  ({ id: "f1", fournisseur: "ACIERS EXPORT", fournisseurCle: "aciers", numFacture: "EX-2607", date: "2026-03-01", devise, cours: 3.4, quantite: 1, designation: "ACIER", prixUnitaire: montant, montant, montantTnd: montant * 3.4, venteNumFacture: "", douaneNumDeclaration: "", suivi }) as unknown as FactureFournisseur;
const prefill = (devise: string, montant: number) => ({ mouvementId: "m1", date: "2026-03-20", montant, libelle: "VIR ACIERS EXPORT EX-2607", reference: "VIR 9", banque: "BIAT", devise });
const ouvrir = (f: FactureFournisseur, p: ReturnType<typeof prefill>) =>
  render(<Reglement societeId="s1" fournisseurCle="aciers" factures={[f]} reglements={[]} reglement={null} prefill={p} doublons={new Set()} onFermer={() => {}} onEnregistrer={async () => {}} />);

afterEach(cleanup);

describe("Règlement depuis un paiement en banque", () => {
  it("facture en EUR payée d'un compte en dinars : pas de retenue déduite ni de faux écart, cours tiré du débit réel", () => {
    ouvrir(facture("EUR", 1000), prefill("TND", 3420));
    expect(screen.queryByText(/ne tombe pas sur le paiement en banque/)).toBeNull();
    expect(screen.queryByText(/Au cours saisi/)).toBeNull();
    expect(screen.getByDisplayValue(/3[,.]42/)).toBeTruthy();
  });

  it("même devise : l'écart restant devient la retenue, sans alerte", () => {
    ouvrir(facture("TND", 1000), prefill("TND", 985));
    expect(screen.queryByText(/ne tombe pas sur le paiement en banque/)).toBeNull();
  });
});

describe("Règlement depuis un paiement en banque : cours faux", () => {
  it("compte en dinars, cours saisi qui ne tombe pas sur le débit : l'écart est dit en TND", async () => {
    const { fireEvent } = await import("@testing-library/react");
    ouvrir(facture("EUR", 1000), prefill("TND", 3420));
    fireEvent.change(screen.getByLabelText(/Cours du jour/), { target: { value: "3,2" } });
    expect(screen.getByText(/Au cours saisi, le viré vaut/).textContent).toMatch(/TND/);
  });
});
