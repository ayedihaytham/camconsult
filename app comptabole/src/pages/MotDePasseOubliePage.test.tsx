// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { LoginPage } from "./LoginPage";
import { MotDePasseOubliePage } from "./MotDePasseOubliePage";

const reponse = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });
const MESSAGE = "Si un compte de société correspond à cette adresse, un email vient de lui être envoyé avec un lien valable 24 heures.";

function afficher(chemin = "/mot-de-passe-oublie") {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/mot-de-passe-oublie" element={<MotDePasseOubliePage />} />
      </Routes>
    </MemoryRouter>,
  );
}
const saisir = (valeur: string) => fireEvent.change(screen.getByLabelText("Adresse email"), { target: { value: valeur } });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("mot de passe oublié", () => {
  it("l'écran de connexion propose le lien et ouvre la page de demande", () => {
    useAuth.setState({ status: "anon", session: null });
    afficher("/login");
    fireEvent.click(screen.getByRole("button", { name: "Mot de passe oublié ?" }));
    expect(screen.getByRole("heading", { name: "Mot de passe oublié" })).toBeTruthy();
  });

  it("refuse une adresse mal formée sans appeler le serveur", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    afficher();
    saisir("pas-un-email");
    fireEvent.click(screen.getByRole("button", { name: /Envoyer le lien/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/adresse email valide/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("affiche le message du serveur, identique pour toute adresse, et ne dit jamais si le compte existe", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reponse(200, { ok: true, message: MESSAGE }));
    vi.stubGlobal("fetch", fetchMock);
    afficher();
    saisir("  vous@societe.tn ");
    fireEvent.click(screen.getByRole("button", { name: /Envoyer le lien/ }));
    expect(await screen.findByText(MESSAGE)).toBeTruthy();
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("/auth/mot-de-passe-oublie");
    expect(JSON.parse(options.body)).toEqual({ email: "vous@societe.tn" });
    expect(screen.getByRole("link", { name: /Retour à la connexion/ })).toBeTruthy();
    expect(screen.queryByText(/introuvable|inconnu|n'existe pas/i)).toBeNull();
  });

  it("signale trop de demandes et laisse réessayer", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reponse(429, { error: "Trop de demandes. Réessayez plus tard." })));
    afficher();
    saisir("vous@societe.tn");
    fireEvent.click(screen.getByRole("button", { name: /Envoyer le lien/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/Trop de demandes/));
    expect((screen.getByRole("button", { name: /Envoyer le lien/ }) as HTMLButtonElement).disabled).toBe(false);
  });
});
