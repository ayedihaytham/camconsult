// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { TourProvider, usePageTour } from "./TourProvider";

vi.mock("@/store/auth", () => ({
  useAuth: (select: (state: { session: { employeId: string } }) => unknown) => select({ session: { employeId: "tour-test" } }),
}));

/** Invitation minimale (le volet « Aide » des outils du casier la présente de la même façon). */
function Invitation() {
  const { invitation, start } = usePageTour();
  if (!invitation) return null;
  return <section aria-label="Découvrir cette page"><p>Découvrir cette page</p><button onClick={(event) => start(event.currentTarget)}>Lancer la visite</button></section>;
}

function Harness() {
  const { start } = usePageTour();
  return <>
    <Invitation />
    <button onClick={(event) => start(event.currentTarget)}>Relancer</button>
    <div data-tour="accueil-chiffres">Chiffres du cabinet</div>
    <div data-tour="accueil-file">File à traiter</div>
  </>;
}

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  HTMLElement.prototype.scrollIntoView = vi.fn();
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue({ length: 1 } as DOMRectList);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("guided tour lifecycle", () => {
  it("offers a first visit once, skips absent targets, and remains replayable", async () => {
    render(<MemoryRouter initialEntries={["/tableau-de-bord"]}><TourProvider><Harness /></TourProvider></MemoryRouter>);
    expect(await screen.findByText("Découvrir cette page")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Lancer la visite" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Collectes à valider")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Suivant" }));
    await waitFor(() => expect(screen.getByText("Toutes les sociétés")).toBeTruthy());
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(localStorage.getItem("camconsult:visite-guidee:tour-test:accueil-cabinet:v4")).toBe("done");
    expect(screen.queryByText("Découvrir cette page")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Relancer" }));
    expect(await screen.findByRole("dialog")).toBeTruthy();
  });

  it("closes on Escape without invoking the highlighted control", async () => {
    const action = vi.fn();
    render(<MemoryRouter initialEntries={["/tableau-de-bord"]}><TourProvider><Harness /><button onClick={action}>Action sensible</button></TourProvider></MemoryRouter>);
    const trigger = await screen.findByRole("button", { name: "Relancer" });
    trigger.focus();
    fireEvent.click(trigger);
    expect(await screen.findByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(action).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(trigger);
  });
});
