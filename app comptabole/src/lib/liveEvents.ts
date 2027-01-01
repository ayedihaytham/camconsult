import { enteteSession, setToken, signalSessionExpired } from "./api";

interface LiveEventHandlers {
  onMessage?: () => void;
  onNotification?: () => void;
  /** Une collecte de pièces a changé chez quelqu'un d'autre (lignes saisies, tableau transmis, validé, renvoyé…). */
  onCollecte?: (id: string) => void;
  /** L'arborescence (dossiers, fichiers) a changé chez quelqu'un d'autre : la liste se relit sans rechargement de page. */
  onNoeuds?: () => void;
  /** Une tâche a été ajoutée, modifiée ou supprimée : la liste se relit sans rechargement de page. */
  onTaches?: () => void;
  /** Retour sur l'onglet après une vraie absence (« retour ») ou filet de sécurité périodique (« veille ») :
   * ce qui est affiché peut avoir changé. Les relectures lourdes se réservent au « retour ». */
  onResync?: (raison: "retour" | "veille") => void;
}

/**
 * Connexion "push" légère (Server-Sent Events côté serveur) pour ne plus
 * dépendre d'un rechargement manuel : le serveur envoie juste un signal
 * quand un message ou une notification arrive, et on relance le fetch REST
 * habituel (refreshMessages / refreshNotifications) — jamais de payload
 * métier dupliqué dans ce flux, la source de vérité reste l'API REST.
 *
 * `EventSource` natif ne permet pas d'envoyer les en-têtes de session
 * (mode cookie, ou ancien jeton en Bearer) — on lit donc le
 * flux nous-même via fetch + ReadableStream, en ne reprenant du format SSE
 * que ce qui sert ici (lignes "data: ...", trame séparée par une ligne vide).
 */
/** Absence de l'onglet au-delà de laquelle son retour relit tout ce qui est affiché. */
export const ABSENCE_RATTRAPAGE_MS = 30_000;
/** Le serveur envoie un battement toutes les 25 s : au-delà de ce silence, le flux est tenu pour mort. */
export const FLUX_SILENCE_MAX_MS = 60_000;

let derniereActivite = 0;
/**
 * Le flux en direct a-t-il parlé récemment (signal ou battement) ? Tant que oui, les sondages
 * de secours (messages, notifications, collecte ouverte) n'ont rien à rattraper et ne relisent rien.
 */
export function fluxEnDirectVivant(maintenant = Date.now()): boolean {
  return derniereActivite > 0 && maintenant - derniereActivite < FLUX_SILENCE_MAX_MS;
}

export function startLiveEvents(handlers: LiveEventHandlers): () => void {
  let stopped = false;
  let controller: AbortController | null = null;
  let retryDelay = 1000;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  // Incrémenté à chaque reconnexion forcée, pour que la boucle de lecture
  // d'une connexion abandonnée (ex. mobile qui revient au premier plan)
  // sache qu'elle est périmée et ne reprogramme pas sa propre relance.
  let generation = 0;

  async function connect(myGeneration: number) {
    if (stopped || myGeneration !== generation) return;
    controller = new AbortController();
    let ouvertDepuis = 0;
    try {
      const res = await fetch("/api/events", {
        headers: enteteSession(),
        signal: controller.signal,
      });
      // Jeton refusé : inutile de réessayer en boucle, la session est à rouvrir.
      if (res.status === 401 || res.status === 403) {
        stopped = true;
        setToken(null);
        signalSessionExpired();
        return;
      }
      if (!res.ok || !res.body) throw new Error(`live-events ${res.status}`);
      ouvertDepuis = Date.now();
      derniereActivite = ouvertDepuis;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (!stopped && myGeneration === generation) {
        const { value, done } = await reader.read();
        if (done) break;
        derniereActivite = Date.now();
        buffer += decoder.decode(value, { stream: true });
        let sep;
        while ((sep = buffer.indexOf("\n\n")) !== -1) {
          const frame = buffer.slice(0, sep);
          buffer = buffer.slice(sep + 2);
          handleFrame(frame, handlers);
        }
      }
    } catch {
      // connexion coupée/refusée — on retente ci-dessous
    }
    if (myGeneration === generation) derniereActivite = 0;
    if (!stopped && myGeneration === generation) {
      // Une connexion qui a tenu plus de 10 s repart d'un délai court ; une connexion coupée aussitôt (proxy, redéploiement)
      // double son délai pour ne pas marteler le serveur, avec un peu d'aléa pour que les onglets ne se synchronisent pas.
      if (ouvertDepuis && Date.now() - ouvertDepuis > 10_000) retryDelay = 1000;
      const delai = retryDelay + Math.floor(Math.random() * 500);
      retryTimer = setTimeout(() => connect(generation), delai);
      retryDelay = Math.min(retryDelay * 2, 30_000);
    }
  }

  function reconnectNow() {
    generation++;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
    retryDelay = 1000;
    connect(generation);
  }

  connect(generation);

  // Les mobiles suspendent souvent les connexions longues (verrouillage
  // d'écran, onglet en arrière-plan) sans prévenir la boucle de lecture —
  // au retour au premier plan, on force une reconnexion et un rattrapage
  // immédiat plutôt que d'attendre un signal qui ne viendra jamais.
  // Un aller-retour rapide entre onglets ne relit pas tout : le flux en direct est resté ouvert pendant ce temps.
  let cacheDepuis = 0;
  const onVisible = () => {
    if (document.visibilityState !== "visible") {
      cacheDepuis = Date.now();
      return;
    }
    const absence = cacheDepuis ? Date.now() - cacheDepuis : 0;
    cacheDepuis = 0;
    reconnectNow();
    handlers.onMessage?.();
    handlers.onNotification?.();
    if (absence >= ABSENCE_RATTRAPAGE_MS) handlers.onResync?.("retour");
  };
  document.addEventListener("visibilitychange", onVisible);

  // Filet de sécurité pour les messages (les notifications ont le leur dans casier/OutilsCasier.tsx) : seulement
  // si la connexion est silencieusement morte sans que le navigateur le signale. Flux vivant : aucune relecture.
  const fallbackInterval = setInterval(() => {
    if (document.visibilityState === "visible" && !fluxEnDirectVivant()) handlers.onMessage?.();
  }, 20_000);
  // Même filet pour la collecte ouverte : si le flux en direct est mort sans que le navigateur le signale, elle se met à jour quand même.
  const resyncInterval = setInterval(() => {
    if (document.visibilityState === "visible" && !fluxEnDirectVivant()) handlers.onResync?.("veille");
  }, 30_000);

  return () => {
    stopped = true;
    derniereActivite = 0;
    if (retryTimer) clearTimeout(retryTimer);
    controller?.abort();
    document.removeEventListener("visibilitychange", onVisible);
    clearInterval(fallbackInterval);
    clearInterval(resyncInterval);
  };
}

function handleFrame(frame: string, handlers: LiveEventHandlers) {
  const dataLine = frame.split("\n").find((line) => line.startsWith("data: "));
  if (!dataLine) return; // commentaire/heartbeat (": ...")
  try {
    const payload = JSON.parse(dataLine.slice(6));
    if (payload.type === "message") handlers.onMessage?.();
    else if (payload.type === "notification") handlers.onNotification?.();
    else if (payload.type === "noeuds") handlers.onNoeuds?.();
    else if (payload.type === "taches") handlers.onTaches?.();
    else if (payload.type === "collecte" && typeof payload.id === "string") handlers.onCollecte?.(payload.id);
  } catch {
    // trame malformée — ignorée
  }
}
