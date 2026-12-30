// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { CollecteFull, CollecteSection } from "@/types";
import { PageDeGarde } from "./PageDeGarde";

const actions: Record<string, ReturnType<typeof vi.fn>> = {};
const action = (cle: string) => (actions[cle] ??= vi.fn().mockResolvedValue(undefined));
vi.mock("@/store/collectes", () => ({
  useCollectes: (choisir: (s: Record<string, unknown>) => unknown) => choisir(new Proxy({}, { get: (_, cle) => action(String(cle)) })),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

const section = (onglet: string, p: Partial<CollecteSection> = {}): CollecteSection => ({
  id: onglet, onglet, commentaire: "", recapStatut: "none", recuManuel: false, dateSuivi: null, totalSaisi: null, statut: "brouillon", transmisLe: null, valideLe: null, motifRenvoi: "", ...p,
});
const collecte = (p: Partial<CollecteFull> = {}): CollecteFull => ({
  id: "c1", societeId: "s1", periode: "Décembre 2026", statut: "brouillon", devise: "TND", echeance: "2026-12-29", derniereRelanceLe: null, relanceCadenceJours: 3,
  creeLe: "2026-12-14T00:00:00Z", majLe: "2026-12-14T00:00:00Z", transmisLe: null, valideLe: null,
  onglets: ["bordereaux_remise_cheques", "bordereaux_traites_recues", "souche_cheques"],
  sections: [section("bordereaux_remise_cheques"), section("bordereaux_traites_recues"), section("souche_cheques")],
  lignes: [], notes: [], fichiers: [], demandesPieces: [],
  ...p,
});

function monter(c = collecte(), onAller = vi.fn(), vue?: "suivi") {
  render(<PageDeGarde c={c} client={false} cabinet gere onAller={onAller} onImporter={vi.fn()} vue={vue} />);
  return { onAller };
}

afterEach(() => {
  cleanup();
  for (const f of Object.values(actions)) f.mockClear();
});

describe("Page de garde du cabinet : préparer puis envoyer au client", () => {
  it("liste chaque tableau à préparer, coché pour l'envoi, souche de chèques comprise", () => {
    monter();
    expect(screen.getByRole("checkbox", { name: "Envoyer « Bordereaux remise de chèques » au client" })).toHaveProperty("checked", true);
    expect(screen.getByRole("checkbox", { name: "Envoyer « Bordereaux traites reçues » au client" })).toHaveProperty("checked", true);
    expect(screen.getByRole("checkbox", { name: "Envoyer « Souche de chèques » au client" })).toHaveProperty("checked", true);
    expect(screen.getAllByText("Pas encore envoyé")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Envoyer 3 tableaux au client" })).toBeTruthy();
  });

  it("« Remplir » ouvre le tableau pour le remplir d'abord", () => {
    const { onAller } = monter();
    fireEvent.click(screen.getByRole("button", { name: "Remplir « Bordereaux remise de chèques »" }));
    expect(onAller).toHaveBeenCalledWith("bordereaux_remise_cheques");
  });

  it("envoie au client les seuls tableaux cochés", async () => {
    monter();
    fireEvent.click(screen.getByRole("checkbox", { name: "Envoyer « Bordereaux traites reçues » au client" }));
    const barre = screen.getByRole("region", { name: "Envoi au client" });
    fireEvent.click(within(barre).getByRole("button", { name: /Envoyer 2 tableaux au client/ }));
    await waitFor(() => expect(actions.sendRecapSection).toHaveBeenCalledTimes(2));
    expect(actions.sendRecapSection).toHaveBeenCalledWith("c1", "bordereaux_remise_cheques", 1);
    expect(actions.sendRecapSection).toHaveBeenCalledWith("c1", "souche_cheques", 1);
    expect(actions.sendRecapSection).not.toHaveBeenCalledWith("c1", "bordereaux_traites_recues", expect.anything());
  });

  it("garde le suivi de la checklist sous « Plus d'options » : pièce reçue, commentaire, tout marquer reçu", async () => {
    monter(collecte(), vi.fn(), "suivi");
    expect(screen.queryByRole("button", { name: /Tout marquer reçu/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Plus d'options/ }));
    fireEvent.click(screen.getAllByRole("checkbox", { name: /^Pièce « .* » reçue$/ })[0]);
    expect(actions.saveSuivi).toHaveBeenCalledWith("c1", expect.any(String), { recuManuel: true });
    const commentaire = screen.getByRole("textbox", { name: "Commentaire sur « Bordereaux traites reçues »" });
    fireEvent.change(commentaire, { target: { value: "Relevé de novembre manquant" } });
    fireEvent.blur(commentaire);
    expect(actions.saveComment).toHaveBeenCalledWith("c1", "bordereaux_traites_recues", "Relevé de novembre manquant");
    fireEvent.click(screen.getByRole("button", { name: /Tout marquer reçu/ }));
    await waitFor(() => expect(actions.marquerRecu).toHaveBeenCalledWith("c1", expect.arrayContaining(["bordereaux_remise_cheques"]), true));
  });

  it("n'offre plus l'envoi d'un tableau déjà chez le client", () => {
    monter(collecte({ sections: [section("bordereaux_remise_cheques", { recapStatut: "envoye" }), section("bordereaux_traites_recues"), section("souche_cheques")] }));
    expect(screen.queryByRole("checkbox", { name: "Envoyer « Bordereaux remise de chèques » au client" })).toBeNull();
    expect(screen.getByText("Chez le client")).toBeTruthy();
  });
});
