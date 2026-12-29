// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { getToken, setToken } from "@/lib/api";
import { useAuth } from "@/store/auth";
import { useConfig } from "@/store/config";
import { useData } from "@/store/data";
import { violationsAxe } from "@/test/axe";
import { CarnetPage } from "./CarnetPage";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));

// Données SYNTHÉTIQUES uniquement ; aucun vrai mot de passe.
const reponse = (status: number, corps: unknown) => new Response(JSON.stringify(corps), { status, headers: { "Content-Type": "application/json" } });
const admin = (id: string, extra: object = {}) => ({
  id, identifiant: `id.${id}`, nom: `Admin ${id}`, fonction: "", statut: "actif", principal: false, doitChangerMotDePasse: false,
  doubleAuthentification: false, derniereConnexion: null, creeLe: "2026-10-01T08:00:00Z", creePar: "", moi: false, ...extra,
});
const PRINCIPAL = admin("p", { principal: true, moi: true, doubleAuthentification: true });
const KARIM = admin("k", { doubleAuthentification: true });
const SARA = admin("s", { statut: "desactive" });
const URI = "otpauth://totp/Cabinet%3Aadmin?secret=ABCDEFGHIJKLMNOPQRSTUVWXYZ234567&issuer=Cabinet";
const CODES = "ABCDEFGHJK".split("").map((l) => `${l}${l}${l}${l}2-EFGH3`);

/** Serveur simulé, routé par « MÉTHODE /chemin » : chaque route rend ses réponses dans l'ordre, la dernière ensuite. */
function serveur(routes: Record<string, Response[]>) {
  const files = Object.fromEntries(Object.entries(routes).map(([k, v]) => [k, [...v]]));
  const appels: { cle: string; corps: unknown }[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    const cle = `${init?.method ?? "GET"} ${String(url).replace(/^\/api/, "")}`;
    appels.push({ cle, corps: init?.body ? JSON.parse(String(init.body)) : undefined });
    const file = files[cle];
    if (!file?.length) return reponse(404, { error: `inattendu ${cle}` });
    return (file.length > 1 ? file.shift()! : file[0]).clone();
  });
  vi.stubGlobal("fetch", f);
  return appels;
}
const base = (statut = { actif: false, codesSecoursRestants: 0 }, liste: unknown[] = [PRINCIPAL, KARIM, SARA]) => ({
  "GET /auth/2fa/statut": [reponse(200, statut)],
  "GET /administrateurs": [reponse(200, liste)],
});
const ouvrir = (sujet?: string) =>
  render(
    <MemoryRouter initialEntries={[sujet ? `/parametres?sujet=${sujet}` : "/parametres"]}>
      <CarnetPage />
    </MemoryRouter>,
  );
/** Les gestes d'un compte sont des boutons visibles, groupés sous « Gérer … ». */
const gestesDe = (nom: RegExp) => within(screen.getByRole("group", { name: nom }));

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});
beforeEach(() => {
  localStorage.clear();
  setToken("jeton-initial");
  useAuth.setState({ session: { nom: "Admin p", fonction: "Associé", identifiant: "id.p", role: "admin" } as never });
  useConfig.setState({ donneesModifiables: true } as never);
  useData.setState({ societes: [], employes: [], noeuds: [], messages: [] } as never);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("les onglets des paramètres", () => {
  it("quatre sujets nommés ; « Mon compte » montre une ligne par réglage, sans formulaire ouvert", async () => {
    serveur(base());
    ouvrir();
    const onglets = screen.getByRole("navigation", { name: "Sujets des paramètres" });
    expect(within(onglets).getByRole("button", { name: "Mon compte" }).getAttribute("aria-current")).toBe("page");
    for (const titre of ["Nom et fonction", "Identifiant", "Mot de passe", /Code sur téléphone/]) expect(screen.getByRole("heading", { level: 2, name: titre })).toBeTruthy();
    expect(await screen.findByText("À faire")).toBeTruthy();
    expect(document.querySelector("input")).toBeNull();
    expect(await violationsAxe(document.body)).toEqual([]);
    fireEvent.click(within(onglets).getByRole("button", { name: "Sauvegarde" }));
    expect(screen.getByRole("button", { name: /Télécharger/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Tout réinitialiser/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Afficher : Tout effacer" }));
    expect(screen.getByRole("button", { name: /Tout réinitialiser/ })).toBeTruthy();
    expect(await violationsAxe(document.body)).toEqual([]);
  });

  it("mot de passe : l'actuel est exigé, et deux mots de passe différents sont refusés", async () => {
    serveur(base());
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Changer : Mot de passe" }));
    const enregistrer = screen.getByRole("button", { name: "Enregistrer" }) as HTMLButtonElement;
    fireEvent.change(screen.getByLabelText("Nouveau mot de passe"), { target: { value: "Un-Essai-Long-1" } });
    fireEvent.change(screen.getByLabelText("Le même, une seconde fois"), { target: { value: "Un-Autre-Long-2" } });
    expect(screen.getByText("Les deux mots de passe sont différents.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: "Mon-Mdp" } });
    expect(enregistrer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Le même, une seconde fois"), { target: { value: "Un-Essai-Long-1" } });
    expect(enregistrer.disabled).toBe(false);
  });

  it("le responsable des collaborateurs n'a que son mot de passe", () => {
    useAuth.setState({ session: { nom: "Resp", identifiant: "id.r", role: "collaborateur", poste: "responsable_collaborateurs" } as never });
    serveur(base());
    ouvrir("sauvegarde");
    expect(screen.queryByRole("button", { name: "Sauvegarde" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Administrateurs" })).toBeNull();
    expect(screen.getByRole("button", { name: "Changer : Mot de passe" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Changer : Identifiant" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Nom et fonction/ })).toBeNull();
  });
});

describe("double authentification, sur place", () => {
  it("active : codes restants, et l'avertissement quand il en reste peu", async () => {
    serveur(base({ actif: true, codesSecoursRestants: 2 }));
    ouvrir("double-authentification");
    expect(await screen.findByText(/Active : un code est demandé à chaque connexion/)).toBeTruthy();
    expect(screen.getByText(/2 codes de secours restants/)).toBeTruthy();
    expect(screen.getByText(/générer de nouveaux/)).toBeTruthy();
  });

  it("activation : mot de passe, QR et clé, code, puis codes de secours qui bloquent le carnet jusqu'à être conservés", async () => {
    const appels = serveur({
      "GET /auth/2fa/statut": [reponse(200, { actif: false, codesSecoursRestants: 0 }), reponse(200, { actif: true, codesSecoursRestants: 10 })],
      "GET /administrateurs": [reponse(200, [PRINCIPAL])],
      "POST /auth/2fa/preparer": [reponse(200, { secret: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567", uri: URI })],
      "POST /auth/2fa/activer": [reponse(200, { codesSecours: CODES, token: "jeton-apres-activation" })],
    });
    ouvrir();
    await screen.findByText("À faire");
    fireEvent.click(screen.getByRole("button", { name: "Activer : Code sur téléphone" }));
    fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: "Mon-Mdp-Admin-1" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));

    expect(await screen.findByRole("img", { name: "QR code à scanner" })).toBeTruthy();
    expect(screen.getByText("ABCD EFGH IJKL MNOP QRST UVWX YZ23 4567")).toBeTruthy();
    expect(appels.find((a) => a.cle === "POST /auth/2fa/preparer")?.corps).toEqual({ motDePasse: "Mon-Mdp-Admin-1" });
    fireEvent.change(screen.getByLabelText("Code à 6 chiffres"), { target: { value: "123 456" } });
    fireEvent.click(screen.getByRole("button", { name: "Activer" }));

    const liste = await screen.findByRole("list", { name: "Codes de secours" });
    expect(within(liste).getAllByRole("listitem")).toHaveLength(10);
    expect(getToken()).toBe("jeton-apres-activation");
    // Le carnet est bloqué : on ne quitte pas la page sans avoir conservé les codes.
    expect((screen.getByRole("button", { name: "Administrateurs" }) as HTMLButtonElement).disabled).toBe(true);
    const terminer = screen.getByRole("button", { name: "Terminer" }) as HTMLButtonElement;
    expect(terminer.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /J'ai conservé ces codes/ }));
    fireEvent.click(terminer);
    expect(await screen.findByText(/10 codes de secours restants/)).toBeTruthy();
    expect((screen.getByRole("button", { name: "Administrateurs" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("un mot de passe refusé affiche l'erreur et reste sur l'étape", async () => {
    serveur({ ...base(), "POST /auth/2fa/preparer": [reponse(400, { error: "Mot de passe incorrect." })] });
    ouvrir();
    await screen.findByText("À faire");
    fireEvent.click(screen.getByRole("button", { name: "Activer : Code sur téléphone" }));
    fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: "mauvais" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuer" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Mot de passe incorrect.");
    expect(screen.queryByRole("img", { name: "QR code à scanner" })).toBeNull();
  });

  it("désactiver : mot de passe et code, puis inactive", async () => {
    const appels = serveur({
      "GET /auth/2fa/statut": [reponse(200, { actif: true, codesSecoursRestants: 8 }), reponse(200, { actif: false, codesSecoursRestants: 0 })],
      "GET /administrateurs": [reponse(200, [PRINCIPAL])],
      "POST /auth/2fa/desactiver": [reponse(200, { ok: true, token: "jeton-apres-desactivation" })],
    });
    ouvrir("double-authentification");
    fireEvent.click(await screen.findByRole("button", { name: "Désactiver" }));
    fireEvent.change(screen.getByLabelText("Mot de passe actuel"), { target: { value: "Mon-Mdp-Admin-1" } });
    fireEvent.change(screen.getByLabelText("Code de l'application ou code de secours"), { target: { value: "654321" } });
    fireEvent.click(screen.getByRole("button", { name: "Désactiver" }));
    expect(await screen.findByText(/Désactivé : seul le mot de passe/)).toBeTruthy();
    expect(appels.find((a) => a.cle === "POST /auth/2fa/desactiver")?.corps).toEqual({ motDePasse: "Mon-Mdp-Admin-1", code: "654321" });
    expect(getToken()).toBe("jeton-apres-desactivation");
  });
});

describe("administrateurs, sur place", () => {
  it("liste les comptes et leurs repères ; vous n'avez pas de menu de gestion", async () => {
    serveur(base());
    ouvrir("administrateurs");
    const liste = await screen.findByRole("list", { name: "Liste des administrateurs" });
    const lignes = within(liste).getAllByRole("listitem");
    expect(lignes).toHaveLength(3);
    expect(within(lignes[0]).getByText("Principal")).toBeTruthy();
    expect(within(lignes[0]).getByText("Vous")).toBeTruthy();
    expect(within(lignes[0]).queryByRole("button")).toBeNull();
    expect(within(lignes[2]).getByText("Désactivé")).toBeTruthy();
    expect(gestesDe(/Gérer Admin s/).getByRole("button", { name: "Réactiver" })).toBeTruthy();
    expect(gestesDe(/Gérer Admin s/).queryByRole("button", { name: "Désactiver" })).toBeNull();
  });

  it("création : votre mot de passe, puis le mot de passe provisoire montré une fois, qui bloque le carnet tant qu'il n'est pas transmis", async () => {
    const appels = serveur({
      ...base(undefined, [PRINCIPAL]),
      "POST /administrateurs": [reponse(201, { ...admin("n", { nom: "Nadia Ben Ali", identifiant: "nadia.b", doitChangerMotDePasse: true }), motDePasseProvisoire: "Abcd-Efgh-Jkmn" })],
    });
    ouvrir("administrateurs");
    await screen.findByRole("list", { name: "Liste des administrateurs" });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter un administrateur/ }));
    const creer = screen.getByRole("button", { name: "Créer le compte" }) as HTMLButtonElement;
    expect(creer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("Nom complet"), { target: { value: "Nadia Ben Ali" } });
    fireEvent.change(screen.getByLabelText("Identifiant de connexion"), { target: { value: "nadia.b" } });
    fireEvent.change(screen.getByLabelText("Votre mot de passe"), { target: { value: "Mon-Mdp" } });
    fireEvent.click(creer);
    expect((await screen.findByTestId("mdp-provisoire")).textContent).toContain("Abcd-Efgh-Jkmn");
    expect(appels.find((a) => a.cle === "POST /administrateurs")?.corps).toEqual({ nom: "Nadia Ben Ali", fonction: "", identifiant: "nadia.b", motDePasse: "Mon-Mdp" });
    expect((screen.getByRole("button", { name: "Mon compte" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /J'ai transmis/ }));
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    await waitFor(() => expect(screen.queryByTestId("mdp-provisoire")).toBeNull());
  });

  it("un refus du serveur s'affiche dans le formulaire", async () => {
    serveur({ ...base(undefined, [PRINCIPAL]), "POST /administrateurs": [reponse(409, { error: "Cet identifiant existe déjà." })] });
    ouvrir("administrateurs");
    await screen.findByRole("list", { name: "Liste des administrateurs" });
    fireEvent.click(screen.getByRole("button", { name: /Ajouter un administrateur/ }));
    fireEvent.change(screen.getByLabelText("Nom complet"), { target: { value: "Doublon" } });
    fireEvent.change(screen.getByLabelText("Identifiant de connexion"), { target: { value: "karim.t" } });
    fireEvent.change(screen.getByLabelText("Votre mot de passe"), { target: { value: "Mon-Mdp" } });
    fireEvent.click(screen.getByRole("button", { name: "Créer le compte" }));
    expect((await screen.findByRole("alert")).textContent).toBe("Cet identifiant existe déjà.");
  });

  it("désactiver s'ouvre sous la ligne, se confirme par mot de passe, puis la liste est relue", async () => {
    const appels = serveur({
      "GET /auth/2fa/statut": [reponse(200, { actif: true, codesSecoursRestants: 8 })],
      "GET /administrateurs": [reponse(200, [PRINCIPAL, KARIM]), reponse(200, [PRINCIPAL, admin("k", { statut: "desactive" })])],
      "POST /administrateurs/k/desactiver": [reponse(200, { ok: true })],
    });
    ouvrir("administrateurs");
    await screen.findByRole("list", { name: "Liste des administrateurs" });
    fireEvent.click(gestesDe(/Gérer Admin k/).getByRole("button", { name: "Désactiver" }));
    const geste = screen.getByRole("form", { name: "Désactiver Admin k" });
    fireEvent.change(within(geste).getByLabelText("Votre mot de passe"), { target: { value: "Mon-Mdp" } });
    fireEvent.click(within(geste).getByRole("button", { name: "Désactiver" }));
    expect(await screen.findByText("Désactivé")).toBeTruthy();
    expect(appels.find((a) => a.cle === "POST /administrateurs/k/desactiver")?.corps).toEqual({ motDePasse: "Mon-Mdp" });
  });

  it("appareils d'un collègue : ses sessions sous sa ligne", async () => {
    serveur({
      ...base(undefined, [PRINCIPAL, KARIM]),
      "GET /administrateurs/k/sessions": [reponse(200, [{ id: "s1", courante: false, appareil: "Chrome sur Windows", adresse: "10.0.0.2", creeLe: "2026-10-20T08:00:00Z", derniereActivite: new Date().toISOString(), expireLe: "2026-10-21T08:00:00Z" }])],
    });
    ouvrir("administrateurs");
    await screen.findByRole("list", { name: "Liste des administrateurs" });
    fireEvent.click(gestesDe(/Gérer Admin k/).getByRole("button", { name: "Appareils connectés" }));
    expect(await screen.findByText("Chrome sur Windows")).toBeTruthy();
  });
});

describe("données et zone sensible", () => {
  it("tout réinitialiser demande la phrase exacte", async () => {
    serveur(base());
    ouvrir("zone-sensible");
    fireEvent.click(screen.getByRole("button", { name: /Tout réinitialiser/ }));
    const supprimer = screen.getByRole("button", { name: "Tout supprimer" }) as HTMLButtonElement;
    expect(supprimer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Tapez RÉINITIALISER/), { target: { value: "réinitialiser" } });
    expect(supprimer.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Tapez RÉINITIALISER/), { target: { value: "RÉINITIALISER" } });
    expect(supprimer.disabled).toBe(false);
  });

  it("fermée sur un serveur qui n'autorise pas les modifications", async () => {
    useConfig.setState({ donneesModifiables: false } as never);
    serveur(base());
    ouvrir("donnees");
    expect((screen.getByRole("button", { name: /Choisir le fichier/ }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/Fermée sur ce serveur/)).toBeTruthy();
  });
});
