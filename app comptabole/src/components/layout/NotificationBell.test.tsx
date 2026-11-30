// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useData } from "@/store/data";
import { useNotificationPrefs } from "@/store/notificationPrefs";
import type { AppNotification } from "@/types";
import { NotificationBell } from "./NotificationBell";

// Les suppressions demandent une confirmation : ici, elle est acceptée.
vi.mock("@/components/common/ConfirmationGlobale", () => ({ demanderConfirmation: vi.fn(() => Promise.resolve(true)) }));

const maintenant = new Date();
const ilYA = (heures: number) => new Date(maintenant.getTime() - heures * 3600_000).toISOString();
const avantHier = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() - 2, 8).toISOString();

const notif = (patch: Partial<AppNotification>): AppNotification => ({
  id: "n",
  type: "tache_assignee",
  titre: "",
  corps: "",
  lien: "/taches",
  lu: false,
  creeLe: ilYA(0),
  ...patch,
});

const liste: AppNotification[] = [
  notif({ id: "1", titre: "Tâches à suivre", lu: true, creeLe: ilYA(0) }),
  notif({ id: "2", type: "document", titre: "Nouveaux documents", lien: "/structuration", creeLe: ilYA(0) }),
  notif({ id: "3", type: "message", titre: "Point client", lien: "/messagerie", lu: true, creeLe: avantHier }),
];

const actions = {
  refreshNotifications: vi.fn().mockResolvedValue(undefined),
  markNotificationsRead: vi.fn().mockResolvedValue(undefined),
  markNotificationsUnread: vi.fn().mockResolvedValue(undefined),
  deleteNotification: vi.fn().mockResolvedValue(undefined),
  clearReadNotifications: vi.fn().mockResolvedValue(undefined),
};

function ouvrir() {
  render(
    <MemoryRouter initialEntries={["/"]}>
      <Routes>
        <Route path="/" element={<NotificationBell />} />
        <Route path="/structuration" element={<p>Page structuration</p>} />
      </Routes>
    </MemoryRouter>,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: "Notifications" }), { key: "Enter" });
}

describe("cloche de notifications", () => {
  beforeEach(() => {
    Object.values(actions).forEach((f) => f.mockClear());
    useData.setState({ notifications: liste, ...actions });
    useNotificationPrefs.setState({ typesMasques: [] });
  });
  afterEach(cleanup);

  it("regroupe par jour et compte les non lues", () => {
    ouvrir();
    expect(screen.getByText("· 1 non lue")).toBeTruthy();
    const aujourdhui = screen.getByRole("region", { name: "Aujourd'hui" });
    expect(within(aujourdhui).getByText("Tâches à suivre")).toBeTruthy();
    expect(within(screen.getByRole("region", { name: "Plus tôt" })).getByText("Point client")).toBeTruthy();
  });

  it("propose « lu » sur une non lue et « non lu » sur une lue, plus la suppression", async () => {
    ouvrir();
    const nonLue = screen.getByText("Nouveaux documents").closest("article")!;
    fireEvent.click(within(nonLue).getByRole("button", { name: "Marquer comme lu" }));
    expect(actions.markNotificationsRead).toHaveBeenCalledWith(["2"]);

    const lue = screen.getByText("Tâches à suivre").closest("article")!;
    expect(within(lue).queryByRole("button", { name: "Marquer comme lu" })).toBeNull();
    fireEvent.click(within(lue).getByRole("button", { name: "Marquer comme non lu" }));
    expect(actions.markNotificationsUnread).toHaveBeenCalledWith(["1"]);
    fireEvent.click(within(lue).getByRole("button", { name: "Supprimer la notification" }));
    await waitFor(() => expect(actions.deleteNotification).toHaveBeenCalledWith("1"));
  });

  it("« Ouvrir » mène au lien de la notification et la marque comme lue", () => {
    ouvrir();
    const nonLue = screen.getByText("Nouveaux documents").closest("article")!;
    fireEvent.click(within(nonLue).getByRole("button", { name: /Ouvrir/ }));
    expect(actions.markNotificationsRead).toHaveBeenCalledWith(["2"]);
    expect(screen.getByText("Page structuration")).toBeTruthy();
  });

  it("efface les lues et lit tout", () => {
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Effacer les lues" }));
    expect(actions.clearReadNotifications).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Tout lire/ }));
    expect(actions.markNotificationsRead).toHaveBeenCalledWith(["2"]);
  });

  it("masque les types décochés dans les préférences d'alerte (tout coché par défaut)", () => {
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Préférences d'alerte" }));
    const interrupteur = screen.getByRole("switch", { name: "Documents" });
    expect(interrupteur.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(interrupteur);
    expect(interrupteur.getAttribute("aria-checked")).toBe("false");
    expect(useNotificationPrefs.getState().typesMasques).toContain("document");
    fireEvent.click(screen.getByRole("button", { name: "Terminé" }));
    expect(screen.queryByText("Nouveaux documents")).toBeNull();
    expect(screen.getByText("· 0 non lue")).toBeTruthy();
    expect(screen.getByText("2 alertes affichées")).toBeTruthy();
  });
});
