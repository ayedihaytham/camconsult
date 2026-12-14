// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CollecteFull } from "@/types";
import { setToken } from "./api";
import { ABSENCE_RATTRAPAGE_MS, FLUX_SILENCE_MAX_MS, fluxEnDirectVivant, startLiveEvents } from "./liveEvents";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("@/lib/api", async (original) => {
  const reel = await original<typeof import("./api")>();
  return { ...reel, api: { ...reel.api, get } };
});
import { useCollectes } from "@/store/collectes";

const collecte = (id: string, statut: string, extra: Partial<CollecteFull> = {}) =>
  ({ id, societeId: "s", periode: "2026", statut, onglets: ["souche_cheques"], devise: "TND", sections: [], lignes: [], notes: [], fichiers: [], ...extra }) as unknown as CollecteFull;

beforeEach(() => {
  vi.useFakeTimers();
  setToken("jeton");
  get.mockReset();
  useCollectes.setState({ current: null, list: [] });
});
afterEach(() => {
  setToken(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function flux(trames: string[]) {
  return vi.fn().mockImplementation(async () =>
    new Response(
      new ReadableStream({
        start(c) {
          for (const t of trames) c.enqueue(new TextEncoder().encode(t));
        },
      }),
      { status: 200 },
    ),
  );
}

describe("flux en direct : collecte de pièces", () => {
  it("signale la collecte modifiée par quelqu'un d'autre", async () => {
    vi.stubGlobal("fetch", flux([': ok\n\n', 'data: {"type":"collecte","id":"c-1"}\n\n', 'data: {"type":"message"}\n\n']));
    const onCollecte = vi.fn();
    const onMessage = vi.fn();
    const stop = startLiveEvents({ onCollecte, onMessage });
    await vi.advanceTimersByTimeAsync(50);
    expect(onCollecte).toHaveBeenCalledWith("c-1");
    expect(onMessage).toHaveBeenCalledTimes(1);
    stop();
  });

  it("ignore un signal de collecte sans identifiant", async () => {
    vi.stubGlobal("fetch", flux(['data: {"type":"collecte"}\n\n']));
    const onCollecte = vi.fn();
    const stop = startLiveEvents({ onCollecte });
    await vi.advanceTimersByTimeAsync(50);
    expect(onCollecte).not.toHaveBeenCalled();
    stop();
  });

  it("ne veille que si le flux s'est tu, et ne relit tout qu'au retour d'une vraie absence", async () => {
    vi.stubGlobal("fetch", flux([': ok\n\n']));
    let etat: DocumentVisibilityState = "visible";
    const visibilite = vi.spyOn(document, "visibilityState", "get").mockImplementation(() => etat);
    const changer = (nouvel: DocumentVisibilityState) => {
      etat = nouvel;
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const onResync = vi.fn();
    const stop = startLiveEvents({ onResync });
    // Le flux vient de parler : la veille des 30 s n'a rien à rattraper.
    await vi.advanceTimersByTimeAsync(30_100);
    expect(onResync).not.toHaveBeenCalled();
    // Plus aucun battement depuis 60 s : le flux est tenu pour mort, la veille relit.
    await vi.advanceTimersByTimeAsync(30_000);
    expect(onResync).toHaveBeenLastCalledWith("veille");
    expect(onResync).toHaveBeenCalledTimes(1);
    // Aller-retour rapide entre onglets : le flux en direct est resté ouvert, rien à relire.
    changer("hidden");
    await vi.advanceTimersByTimeAsync(5_000);
    changer("visible");
    expect(onResync).toHaveBeenCalledTimes(1);
    // Vraie absence : tout est relu au retour.
    changer("hidden");
    await vi.advanceTimersByTimeAsync(ABSENCE_RATTRAPAGE_MS);
    changer("visible");
    expect(onResync).toHaveBeenLastCalledWith("retour");
    stop();
    visibilite.mockRestore();
  });

  it("ne sonde les messages que lorsque le flux en direct se tait", async () => {
    vi.stubGlobal("fetch", flux([': ok\n\n']));
    const onMessage = vi.fn();
    const stop = startLiveEvents({ onMessage });
    await vi.advanceTimersByTimeAsync(50);
    expect(fluxEnDirectVivant()).toBe(true);
    await vi.advanceTimersByTimeAsync(40_000);
    expect(onMessage).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(FLUX_SILENCE_MAX_MS);
    expect(fluxEnDirectVivant()).toBe(false);
    expect(onMessage).toHaveBeenCalled();
    stop();
    expect(fluxEnDirectVivant()).toBe(false);
  });
});

describe("synchronisation de la collecte ouverte", () => {
  it("remplace la collecte ouverte par la version à jour", async () => {
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    get.mockResolvedValue(collecte("c-1", "transmis", { lignes: [{ id: "l", onglet: "souche_cheques", ordre: 0, data: { montant: 5 } }] as never }));
    await useCollectes.getState().synchroniser("c-1");
    expect(get).toHaveBeenCalledWith("/collectes/c-1");
    expect(useCollectes.getState().current?.statut).toBe("transmis");
    expect(useCollectes.getState().current?.lignes).toHaveLength(1);
  });

  it("n'y touche pas quand le changement concerne une autre collecte ou qu'aucune n'est ouverte", async () => {
    await useCollectes.getState().synchroniser("c-1");
    expect(get).not.toHaveBeenCalled();
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    await useCollectes.getState().synchroniser("c-2");
    expect(useCollectes.getState().current?.statut).toBe("brouillon");
    expect(get).not.toHaveBeenCalled();
  });

  it("relit la liste quand une autre collecte change et qu'une liste est affichée", async () => {
    useCollectes.setState({ current: null, list: [collecte("c-1", "brouillon") as never] });
    get.mockResolvedValue([collecte("c-1", "transmis")]);
    await useCollectes.getState().synchroniser("c-1");
    expect(get).toHaveBeenCalledWith("/collectes");
    expect(useCollectes.getState().list[0].statut).toBe("transmis");
  });

  it("sans identifiant, relit la collecte ouverte (retour sur l'onglet)", async () => {
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    get.mockResolvedValue(collecte("c-1", "valide"));
    await useCollectes.getState().synchroniser();
    expect(useCollectes.getState().current?.statut).toBe("valide");
  });

  it("regroupe les signaux rapprochés : une relecture en cours puis une seule de rattrapage", async () => {
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    let terminer: (c: CollecteFull) => void = () => {};
    get.mockImplementationOnce(() => new Promise<CollecteFull>((r) => (terminer = r))).mockResolvedValue(collecte("c-1", "transmis"));
    const premiere = useCollectes.getState().synchroniser("c-1");
    void useCollectes.getState().synchroniser("c-1");
    void useCollectes.getState().synchroniser("c-1");
    expect(get).toHaveBeenCalledTimes(1);
    terminer(collecte("c-1", "a_corriger"));
    await premiere;
    expect(get).toHaveBeenCalledTimes(2);
    expect(useCollectes.getState().current?.statut).toBe("transmis");
  });

  it("garde la collecte affichée quand la relecture échoue", async () => {
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    get.mockRejectedValue(new Error("réseau"));
    await useCollectes.getState().synchroniser("c-1");
    expect(useCollectes.getState().current?.statut).toBe("brouillon");
  });

  it("ne remplace pas la collecte si l'utilisateur en a ouvert une autre pendant la relecture", async () => {
    useCollectes.setState({ current: collecte("c-1", "brouillon") });
    get.mockImplementation(async () => {
      useCollectes.setState({ current: collecte("c-2", "valide") });
      return collecte("c-1", "transmis");
    });
    await useCollectes.getState().synchroniser("c-1");
    expect(useCollectes.getState().current?.id).toBe("c-2");
  });
});
