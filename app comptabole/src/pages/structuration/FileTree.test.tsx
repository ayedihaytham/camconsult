// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { Noeud } from "@/types";
import { FileTree } from "./FileTree";

vi.mock("@/store/data", () => ({ useSocietes: () => [{ id: "s1", raisonSociale: "01-RUSPINA" }] }));
afterEach(cleanup);

const noeud = (id: string, libelle: string, type: "dossier" | "fichier", parentId: string | null): Noeud =>
  ({ id, libelle, type, parentId, description: "", societeId: "s1", format: type === "fichier" ? "pdf" : undefined, creeLe: "2026-01-10T08:00:00Z", majLe: "2026-01-10T08:00:00Z" }) as unknown as Noeud;

const NODES = [
  noeud("r", "01-RUSPINA", "dossier", null),
  noeud("c", "Comptabilité générale 2026", "dossier", "r"),
  noeud("a", "achat", "dossier", "c"),
  noeud("f1", "FA-0012.pdf", "fichier", "a"),
  noeud("f2", "FA-0013.pdf", "fichier", "a"),
];

function afficher(extra: Partial<React.ComponentProps<typeof FileTree>> = {}) {
  const handlers = { onNavigate: vi.fn(), onAddFolder: vi.fn(), onAddFile: vi.fn(), onRename: vi.fn(), onMove: vi.fn(), onPreview: vi.fn(), onReparent: vi.fn(), onDelete: vi.fn() };
  render(<FileTree nodes={NODES} currentId={null} canCreate canEdit canDelete {...handlers} {...extra} />);
  return handlers;
}

describe("explorateur de documents (tableau et arborescence réunis)", () => {
  it("montre pour chaque dossier ce qu'il contient, et la société de chaque arborescence", () => {
    afficher({ afficherSociete: true });
    expect(screen.getAllByText(/2 fichiers/).length).toBeGreaterThan(0);
    expect(screen.getAllByText("01-RUSPINA").length).toBeGreaterThan(1); // l'arbre et la ligne de la liste
  });

  it("liste des résultats de recherche avec le dossier où se trouve chaque élément", () => {
    afficher({ items: [NODES[3], NODES[4]], resultats: true });
    expect(screen.getByText("2 résultats dans toute l'arborescence")).toBeTruthy();
    expect(screen.getAllByText("01-RUSPINA · Comptabilité générale 2026 · achat")).toHaveLength(2);
  });

  it("sélectionne des éléments pour une action groupée", () => {
    const onSelectedIdsChange = vi.fn();
    afficher({ currentId: "a", selectedIds: [], onSelectedIdsChange });
    fireEvent.click(screen.getByRole("checkbox", { name: "Sélectionner FA-0012.pdf" }));
    expect(onSelectedIdsChange).toHaveBeenCalledWith(["f1"]);
  });

  it("« Tout sélectionner » coche tous les éléments du dossier, puis les décoche", () => {
    const onSelectedIdsChange = vi.fn();
    afficher({ currentId: "a", selectedIds: [], onSelectedIdsChange });
    fireEvent.click(screen.getByRole("checkbox", { name: "Tout sélectionner" }));
    expect(onSelectedIdsChange).toHaveBeenCalledWith(["f1", "f2"]);
    cleanup();
    const encore = vi.fn();
    afficher({ currentId: "a", selectedIds: ["f1", "f2"], onSelectedIdsChange: encore });
    fireEvent.click(screen.getByRole("checkbox", { name: "Tout sélectionner" }));
    expect(encore).toHaveBeenCalledWith([]);
  });

  it("propose de dupliquer une arborescence racine, pas un sous-dossier", () => {
    const onDuplicate = vi.fn();
    afficher({ onDuplicate });
    const liste = screen.getAllByRole("list").at(-1) as HTMLElement;
    fireEvent.keyDown(within(liste).getAllByRole("button").at(-1)!, { key: "Enter" });
    expect(screen.getByText("Dupliquer")).toBeTruthy();
  });

  it("dit qu'une recherche n'a rien trouvé", () => {
    afficher({ items: [], resultats: true });
    expect(screen.getByText("Aucun résultat pour cette recherche.")).toBeTruthy();
  });
});

describe("explorateur : presse-papiers", () => {
  it("copie la sélection puis colle dans le dossier ouvert", () => {
    const onCopier = vi.fn();
    const onColler = vi.fn();
    afficher({ currentId: "a", selectedIds: ["f1"], onSelectedIdsChange: vi.fn(), presse: { nb: 0, enCours: false, onCopier, onColler, onVider: vi.fn() } });
    fireEvent.click(screen.getByRole("button", { name: "Copier (1)" }));
    expect(onCopier).toHaveBeenCalledWith(["f1"]);
    cleanup();
    afficher({ currentId: "a", presse: { nb: 2, enCours: false, onCopier, onColler, onVider: vi.fn() } });
    fireEvent.click(screen.getByRole("button", { name: "Coller (2)" }));
    expect(onColler).toHaveBeenCalled();
    expect(screen.getByText(/Presse-papiers/)).toBeTruthy();
  });
});

describe("explorateur : compte de société (ajout de fichiers sans création de dossier)", () => {
  it("propose « Nouveau fichier » dans un dossier, sans « Nouveau dossier »", () => {
    const h = afficher({ currentId: "a", canCreate: false, canAddFile: true, canEdit: false, canDelete: false, items: [NODES[3]] });
    fireEvent.click(screen.getByRole("button", { name: "Nouveau fichier" }));
    expect(h.onAddFile).toHaveBeenCalledWith("a");
    expect(screen.queryByRole("button", { name: "Nouveau dossier" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nouveau dossier racine" })).toBeNull();
  });

  it("dans un dossier vide : « Nouveau fichier » et la zone de dépôt, pas « Sous-dossier »", () => {
    const h = afficher({ currentId: "a", canCreate: false, canAddFile: true, items: [] });
    expect(screen.getByRole("button", { name: "Nouveau fichier" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Parcourir →" }));
    expect(h.onAddFile).toHaveBeenCalledWith("a");
    expect(screen.queryByRole("button", { name: /Sous-dossier/ })).toBeNull();
  });

  it("à la racine (aucun dossier ouvert), « Nouveau fichier » est inactif", () => {
    afficher({ currentId: null, canCreate: false, canAddFile: true });
    expect((screen.getByRole("button", { name: "Nouveau fichier" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("sans aucun droit, aucun bouton d'ajout", () => {
    afficher({ currentId: "a", canCreate: false, canAddFile: false, items: [] });
    expect(screen.queryByRole("button", { name: "Nouveau fichier" })).toBeNull();
  });
});

describe("explorateur : filtres du dossier ouvert", () => {
  it("« Racine » et un sous-dossier filtrent la liste, même quand la page fournit le contenu", () => {
    const nodes = [...NODES, noeud("s", "Imports", "dossier", "a"), noeud("f3", "DOUANE-01.pdf", "fichier", "s")];
    const contenu = nodes.filter((n) => n.parentId === "a");
    const handlers = { onNavigate: vi.fn(), onAddFolder: vi.fn(), onAddFile: vi.fn(), onRename: vi.fn(), onMove: vi.fn(), onPreview: vi.fn(), onReparent: vi.fn(), onDelete: vi.fn() };
    render(<FileTree nodes={nodes} items={contenu} currentId="a" canCreate canEdit canDelete {...handlers} />);
    fireEvent.click(screen.getByRole("button", { name: /^Imports \(1\)/ }));
    expect(screen.getByText("DOUANE-01.pdf")).toBeTruthy();
    expect(screen.queryByText("FA-0012.pdf")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Racine (2)" }));
    expect(screen.getByText("FA-0012.pdf")).toBeTruthy();
    expect(screen.queryByText("DOUANE-01.pdf")).toBeNull();
  });
});
