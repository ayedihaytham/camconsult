import { beforeEach, describe, expect, it, vi } from "vitest";

const post = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => {
  const actuel = await importOriginal<typeof import("@/lib/api")>();
  return { ...actuel, api: { ...actuel.api, post: (...a: unknown[]) => post(...a) } };
});

import { useData } from "./data";

const message = { conversationId: "conv-1", auteurId: "e1", contenu: "Bonjour", envoyeLe: "2026-01-01T00:00:00Z", statut: "envoye" as const };

describe("envoi d'un message", () => {
  beforeEach(() => {
    post.mockReset();
    useData.setState({ messages: [] });
  });

  it("un même message envoyé deux fois d'affilée (double clic) n'est posté qu'une fois", async () => {
    let fin!: (m: unknown) => void;
    post.mockReturnValue(new Promise((r) => (fin = r)));
    const a = useData.getState().addMessage(message);
    const b = useData.getState().addMessage(message);
    fin({ id: "m1", ...message });
    await Promise.all([a, b]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(useData.getState().messages).toHaveLength(1);
  });

  it("le même texte renvoyé après la réponse du serveur est bien envoyé (message volontairement répété)", async () => {
    post.mockResolvedValue({ id: "m", ...message });
    await useData.getState().addMessage(message);
    await useData.getState().addMessage(message);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it("un échec libère l'envoi : on peut réessayer", async () => {
    post.mockRejectedValueOnce(new Error("réseau")).mockResolvedValueOnce({ id: "m", ...message });
    await useData.getState().addMessage(message).catch(() => undefined);
    await useData.getState().addMessage(message);
    expect(post).toHaveBeenCalledTimes(2);
  });
});
