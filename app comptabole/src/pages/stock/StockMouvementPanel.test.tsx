// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { StockLigne, StockMouvement } from "@/types";
import { StockMouvementPanel } from "./StockMouvementPanel";

afterEach(cleanup);

const ligne = (designation: string, quantite: number, prix: number, unite = "T"): StockLigne => ({ designation, quantite, prixUnitaire: prix, montantDevise: quantite * prix, montantTnd: quantite * prix * 3.3, unite });

const mouvement = (patch: Partial<StockMouvement> = {}): StockMouvement => ({
  id: "m2", societeId: "s", ordre: 2, natureMarchandise: "HOT WASHED PET FLAKES",
  achatDate: "2026-08-29", achatNumFacture: "260083", achatDocType: "", fournisseur: "GREEN RECYCLING SARL", achatDevise: "EUR", achatCours: 3.3, achatLignes: [ligne("HOT WASHED PET FLAKES", 61.305, 740)],
  venteDate: "2026-09-04", venteNumFacture: "2600086", venteDocType: "", client: "ENPLATER ALTA SEGARRA,SL", venteDevise: "EUR", venteCours: 3.3, venteLignes: [ligne("HOT WASHED PET FLAKES", 61.305, 950)],
  douaneNumDeclaration: "447898", douaneDate: "2026-09-07", douaneRegime: "", douaneTypeDeclaration: "E", douaneReference: "", douaneTauxChange: 3.2842, douaneValeurTnd: 170778.4, douanePtfn: 52000, douaneExportateur: "STE DES CIMENTS D'ENFIDHA", douaneImportateur: "RUSPINA IMP EXP",
  achatDocDataUrl: null, venteDocDataUrl: "data:application/pdf;base64,AAAA", douaneDocDataUrl: null, note: "", ecart: 0, ecartUnite: "T", ecartParDesignation: [], creeLe: "", majLe: "", ...patch,
});

function afficher(m: StockMouvement | null = mouvement(), extra: Partial<React.ComponentProps<typeof StockMouvementPanel>> = {}) {
  const actions = { onNaviguer: vi.fn(), onFermer: vi.fn(), onEdit: vi.fn(), onDelete: vi.fn(), onRetirerCote: vi.fn(), onClasser: vi.fn(), onPreview: vi.fn() };
  render(<StockMouvementPanel mouvement={m} position={2} total={5} classing={null} {...actions} {...extra} />);
  return actions;
}

describe("détail d'un lot (pleine page)", () => {
  it("ne montre rien sans lot", () => {
    afficher(null);
    expect(screen.queryByRole("region", { name: "Détail du lot" })).toBeNull();
  });

  it("montre le rang, la marchandise, la situation et les deux factures avec leurs champs", () => {
    afficher(mouvement(), { societeNom: "Medina Textiles" });
    const vue = within(screen.getByRole("region", { name: "Détail du lot" }));
    expect(vue.getByText("Lot 2 sur 5")).toBeTruthy();
    expect(vue.getByText("Medina Textiles")).toBeTruthy();
    expect(vue.getByText("HOT WASHED PET FLAKES", { selector: "h2" })).toBeTruthy();
    expect(vue.getByText("Soldé")).toBeTruthy();
    for (const titre of ["Facture de vente", "Facture d'achat"]) expect(vue.getByText(titre, { selector: "h3" })).toBeTruthy();
    for (const valeur of ["2600086", "ENPLATER ALTA SEGARRA,SL", "260083", "GREEN RECYCLING SARL"]) expect(vue.getAllByText(valeur).length).toBeGreaterThan(0);
    for (const champ of ["Devise · cours", "Quantité", "Total TND"]) expect(vue.getAllByText(champ).length).toBeGreaterThanOrEqual(2);
    expect(vue.getByText("Client")).toBeTruthy();
    expect(vue.getByText("Fournisseur")).toBeTruthy();
    expect(vue.getByRole("tab", { name: "Pièces (1)" })).toBeTruthy();
  });

  it("montre la douane sur une ligne, avec l'exportateur et l'importateur", () => {
    afficher();
    const douane = within(screen.getByRole("article", { name: "Douane" }));
    expect(douane.getByText("447898")).toBeTruthy();
    for (const champ of ["Taux de change", "Valeur en douane (TND)", "PTFN", "Exportateur", "Importateur"]) expect(douane.getByText(champ)).toBeTruthy();
    expect(douane.getByText("STE DES CIMENTS D'ENFIDHA")).toBeTruthy();
  });

  it("propose « + Ajouter » pour un côté absent et l'ouvre dans la fenêtre de modification", () => {
    const { onEdit } = afficher(mouvement({ achatLignes: [], achatNumFacture: "", fournisseur: "", achatDate: null, douaneNumDeclaration: "", douaneDate: null, douaneValeurTnd: 0, douanePtfn: 0, douaneExportateur: "", douaneImportateur: "", douaneTypeDeclaration: "", douaneTauxChange: 0, ecart: -61.305 }));
    expect(screen.getByText("Vendu sans achat")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "+ Ajouter la facture d'achat" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Aucune déclaration douanière.")).toBeTruthy();
  });

  it("modifie, supprime le lot ou une seule facture, et revient à la liste", () => {
    const { onEdit, onDelete, onRetirerCote, onFermer } = afficher();
    fireEvent.click(screen.getByRole("button", { name: "Modifier le lot" }));
    fireEvent.click(screen.getByRole("button", { name: "Éditer la facture de vente" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer le lot" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer la facture d'achat" }));
    fireEvent.click(screen.getByRole("button", { name: "Supprimer la facture de vente" }));
    fireEvent.click(screen.getByRole("button", { name: "Retour aux lots" }));
    expect(onEdit).toHaveBeenCalledTimes(2);
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }));
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }));
    expect(onRetirerCote).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }), "achat");
    expect(onRetirerCote).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }), "vente");
    expect(onFermer).toHaveBeenCalled();
  });

  it("passe au lot précédent ou suivant, aux boutons comme aux flèches du clavier", () => {
    const { onNaviguer } = afficher();
    fireEvent.click(screen.getByRole("button", { name: "Mouvement suivant" }));
    fireEvent.click(screen.getByRole("button", { name: "Mouvement précédent" }));
    expect(onNaviguer).toHaveBeenNthCalledWith(1, 1);
    expect(onNaviguer).toHaveBeenNthCalledWith(2, -1);
    const vue = screen.getByRole("region", { name: "Détail du lot" });
    fireEvent.keyDown(vue, { key: "ArrowDown" });
    fireEvent.keyDown(vue, { key: "ArrowUp" });
    expect(onNaviguer).toHaveBeenNthCalledWith(3, 1);
    expect(onNaviguer).toHaveBeenNthCalledWith(4, -1);
  });

  it("n'a pas de navigation quand il n'y a qu'un seul lot", () => {
    afficher(mouvement(), { total: 1, position: 1 });
    expect((screen.getByRole("button", { name: "Mouvement suivant" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("l'onglet Pièces n'offre que les documents joints et affiche le premier disponible", () => {
    afficher();
    fireEvent.click(screen.getByRole("tab", { name: /Pièces/ }));
    const groupe = within(screen.getByRole("group", { name: "Pièce à afficher" }));
    expect((groupe.getByRole("button", { name: "Vente" }) as HTMLButtonElement).disabled).toBe(false);
    expect((groupe.getByRole("button", { name: "Achat" }) as HTMLButtonElement).disabled).toBe(true);
    expect((groupe.getByRole("button", { name: "Douane" }) as HTMLButtonElement).disabled).toBe(true);
    expect(groupe.getByRole("button", { name: "Vente" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("sans aucune pièce, l'onglet Pièces le dit", () => {
    afficher(mouvement({ venteDocDataUrl: null }));
    fireEvent.click(screen.getByRole("tab", { name: "Pièces (0)" }));
    expect(screen.getByText(/Aucune pièce jointe à ce lot/)).toBeTruthy();
  });
});

describe("modification sur place d'une carte", () => {
  it("« Éditer » ouvre l'éditeur de la facture, enregistre les champs modifiés et revient à la carte", async () => {
    const onEnregistrer = vi.fn().mockResolvedValue(undefined);
    afficher(mouvement(), { onEnregistrer });
    fireEvent.click(screen.getByRole("button", { name: "Éditer la facture de vente" }));
    const editeur = within(screen.getByRole("article", { name: "Modification · Facture de vente" }));
    fireEvent.change(editeur.getByDisplayValue("2600086"), { target: { value: "FV-2026-089" } });
    fireEvent.click(editeur.getAllByRole("button", { name: "Enregistrer" })[0]);
    await vi.waitFor(() => expect(onEnregistrer).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }), expect.objectContaining({ venteNumFacture: "FV-2026-089", client: "ENPLATER ALTA SEGARRA,SL" })));
    await vi.waitFor(() => expect(screen.queryByRole("article", { name: "Modification · Facture de vente" })).toBeNull());
  });

  it("« Annuler » referme l'éditeur sans rien enregistrer", () => {
    const onEnregistrer = vi.fn();
    afficher(mouvement(), { onEnregistrer });
    fireEvent.click(screen.getByRole("button", { name: "Éditer la déclaration douanière" }));
    fireEvent.click(within(screen.getByRole("article", { name: "Modification · Douane" })).getAllByRole("button", { name: "Annuler" })[0]);
    expect(onEnregistrer).not.toHaveBeenCalled();
    expect(screen.getByRole("article", { name: "Douane" })).toBeTruthy();
  });
});

describe("« Tout modifier » dans la page", () => {
  it("affiche la marchandise, les deux factures et la douane, puis enregistre le tout en une fois", async () => {
    const onEnregistrer = vi.fn().mockResolvedValue(undefined);
    afficher(mouvement(), { onEnregistrer, societeNom: "Medina Textiles" });
    fireEvent.click(screen.getAllByRole("button", { name: "Tout modifier" })[0]);
    expect(screen.getByRole("region", { name: "Informations du lot" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Modification · Facture de vente" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Modification · Facture d'achat" })).toBeTruthy();
    expect(screen.getByRole("article", { name: "Modification · Douane" })).toBeTruthy();
    fireEvent.change(within(screen.getByRole("region", { name: "Informations du lot" })).getByDisplayValue("HOT WASHED PET FLAKES"), { target: { value: "PET FLAKES LAVÉS" } });
    fireEvent.click(screen.getAllByRole("button", { name: "Enregistrer" })[0]);
    await vi.waitFor(() => expect(onEnregistrer).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }), expect.objectContaining({ natureMarchandise: "PET FLAKES LAVÉS", venteNumFacture: "2600086", achatNumFacture: "260083", douaneNumDeclaration: "447898" })));
  });

  it("décocher « Douane » vide la déclaration à l'enregistrement", async () => {
    const onEnregistrer = vi.fn().mockResolvedValue(undefined);
    afficher(mouvement(), { onEnregistrer });
    fireEvent.click(screen.getAllByRole("button", { name: "Tout modifier" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Douane", pressed: true }));
    expect(screen.queryByRole("article", { name: "Modification · Douane" })).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: "Enregistrer" })[0]);
    await vi.waitFor(() => expect(onEnregistrer).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ douaneNumDeclaration: "" })));
  });
});
