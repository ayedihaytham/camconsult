// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { AppNotification } from "@/types";
import { society } from "@/lib/dashboard/dashboardFixtures.test-support";
import { violationsAxe } from "@/test/axe";
import { echapOuvreSommaire } from "../shell/raccourcis";
import { OutilsCasier } from "./OutilsCasier";

const markRead = vi.fn(async () => {});
const logout = vi.fn();
const notif = (id: string, lu: boolean, lien = "/collectes/1"): AppNotification => ({ id, type: "collecte", titre: `Lettre ${id}`, corps: "", lien, lu, creeLe: new Date().toISOString() });
const etat = { notifications: [notif("n1", false), notif("n2", false, "/taches"), notif("n3", true)] };
const auth = { session: { nom: "mohamed ben ali", fonction: "Comptable", role: "admin" }, logout, deconnecterAutresAppareils: vi.fn() };
const data = { refreshNotifications: vi.fn(), markNotificationsRead: markRead, clearReadNotifications: vi.fn() };

vi.mock("@/store/data", () => ({
  useNotifications: () => etat.notifications,
  useSocietes: () => [{ ...society("s1"), raisonSociale: "Atlas Conseil" }],
  useData: (sel: (s: typeof data) => unknown) => sel(data),
}));
vi.mock("@/store/auth", () => ({ useAuth: (sel?: (s: typeof auth) => unknown) => (sel ? sel(auth) : auth) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ lectureSeule: false, canSeeSociete: () => true, isAdmin: true }) }));
vi.mock("@/hooks/useSocieteActive", () => ({ useSocieteActive: () => null, useChoisirSociete: () => vi.fn() }));
vi.mock("@/components/tour/TourProvider", () => ({ usePageTour: () => ({ tour: null, contextTour: null, invitation: false, dismissInvitation: vi.fn(), start: vi.fn(), startContext: vi.fn() }) }));
vi.mock("@/components/auth/AppareilsConnectes", () => ({ MesAppareilsDialog: () => null }));

function Adresse() {
  const { pathname } = useLocation();
  return <output aria-label="Adresse">{pathname}</output>;
}

const monter = (chemin = "/collectes") =>
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <OutilsCasier />
      <Routes>
        <Route path="*" element={<Adresse />} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  markRead.mockClear();
  logout.mockClear();
});
afterEach(cleanup);

describe("outils du casier", () => {
  it("le courrier dit ses lettres non lues ; une lettre est marquée lue et ouvre son lien", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Courrier, 2 non lues" }));
    const volet = screen.getByRole("dialog", { name: /courrier/i });
    fireEvent.click(within(volet).getByRole("button", { name: /Lettre n2/ }));
    expect(markRead).toHaveBeenCalledWith(["n2"]);
    expect(screen.getByRole("status", { name: "Adresse" }).textContent).toBe("/taches");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("« Tout marquer comme lu » marque tout le courrier", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Courrier, 2 non lues" }));
    fireEvent.click(screen.getByRole("button", { name: "Tout marquer comme lu" }));
    expect(markRead).toHaveBeenCalledWith();
  });

  it("un volet se ferme avec Échap, qui n'ouvre pas le Sommaire, et rend le focus à son bouton", () => {
    monter();
    const bouton = screen.getByRole("button", { name: "Compte de Mohamed Ben Ali" });
    fireEvent.click(bouton);
    const volet = screen.getByRole("dialog");
    const echap = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    act(() => {
      within(volet).getAllByRole("link")[0].dispatchEvent(echap);
    });
    expect(echap.defaultPrevented).toBe(true);
    expect(echapOuvreSommaire(echap)).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(bouton);
  });

  it("un clic ailleurs ferme le volet", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Courrier, 2 non lues" }));
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("le compte ramène à l'accueil et déconnecte", () => {
    monter();
    fireEvent.click(screen.getByRole("button", { name: "Compte de Mohamed Ben Ali" }));
    expect(screen.getByRole("link", { name: /Revenir à l'accueil/ }).getAttribute("href")).toBe("/");
    fireEvent.click(screen.getByRole("button", { name: "Se déconnecter" }));
    expect(logout).toHaveBeenCalled();
  });

  it("n'a pas de défaut d'accessibilité détectable, volet ouvert", async () => {
    const { container } = monter();
    fireEvent.click(screen.getByRole("button", { name: "Courrier, 2 non lues" }));
    expect(await violationsAxe(container)).toEqual([]);
  });
});
