import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useLocation } from "react-router-dom";
import { safeLocalStorage } from "@/lib/safeStorage";
import { useAuth } from "@/store/auth";
import { getPageTour, type Tour } from "./tourRegistry";
import {
  nextAvailableStep,
  tourStorageKey,
  visibleTourTarget,
} from "./tourCore";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import "./visite.css";

type TourContextValue = {
  tour: Tour | null;
  contextTour: Tour | null;
  /** Vrai tant que la visite de la page n'a pas été vue : la bulle d'invitation est portée par l'icône d'aide de la barre du haut. */
  invitation: boolean;
  dismissInvitation: () => void;
  setContextTour: (tour: Tour | null) => void;
  start: (trigger?: HTMLElement | null) => void;
  startContext: (trigger?: HTMLElement | null) => void;
};

const TourContext = createContext<TourContextValue | null>(null);
const NO_TOUR: TourContextValue = { tour: null, contextTour: null, invitation: false, dismissInvitation: () => {}, setContextTour: () => {}, start: () => {}, startContext: () => {} };

export function usePageTour() {
  return useContext(TourContext) ?? NO_TOUR;
}

function useMobileTour() {
  const [mobile, setMobile] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 1024,
  );
  useEffect(() => {
    const update = () => setMobile(window.innerWidth < 1024);
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return mobile;
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { pathname, search } = useLocation();
  const session = useAuth((state) => state.session);
  const mobile = useMobileTour();
  const tour = useMemo(
    () => getPageTour(pathname, session, search),
    [pathname, session, search],
  );
  const storageKey = tour ? tourStorageKey(tour, session) : null;
  const [invitation, setInvitation] = useState(false);
  const [contextTour, setContextTour] = useState<Tour | null>(null);
  const [activeTour, setActiveTour] = useState<Tour | null>(null);
  const [open, setOpen] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    setOpen(false);
    setActiveTour(null);
    setStepIndex(0);
    setRect(null);
    setInvitation(
      Boolean(storageKey && safeLocalStorage.getItem(storageKey) !== "done"),
    );
  }, [storageKey, pathname]);

  const dismissInvitation = useCallback(() => {
    if (storageKey) safeLocalStorage.setItem(storageKey, "done");
    setInvitation(false);
  }, [storageKey]);

  const close = useCallback(() => {
    setOpen(false);
    setRect(null);
    if (activeTour) safeLocalStorage.setItem(tourStorageKey(activeTour, session), "done");
    setInvitation(Boolean(storageKey && activeTour?.id !== tour?.id && safeLocalStorage.getItem(storageKey) !== "done"));
    setActiveTour(null);
  }, [activeTour, session, storageKey, tour]);

  const start = useCallback(
    (trigger?: HTMLElement | null) => {
      if (!tour) return;
      returnFocus.current =
        trigger ??
        (document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null);
      setInvitation(false);
      setActiveTour(tour);
      setStepIndex(0);
      setOpen(true);
    },
    [tour],
  );

  const startContext = useCallback((trigger?: HTMLElement | null) => {
    if (!contextTour) return;
    returnFocus.current = trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setInvitation(false);
    setActiveTour(contextTour);
    setStepIndex(0);
    setOpen(true);
  }, [contextTour]);

  const step = activeTour?.steps[stepIndex];

  useEffect(() => {
    if (!open || !activeTour) return;
    const match = nextAvailableStep(activeTour.steps, stepIndex, mobile, 1);
    if (!match) {
      close();
      return;
    }
    if (match.index !== stepIndex) {
      setStepIndex(match.index);
      return;
    }
    const reducedMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches ?? false;
    match.target.scrollIntoView({
      block: "center",
      behavior: reducedMotion ? "instant" : "smooth",
    });
    const update = () => {
      if (!visibleTourTarget(activeTour.steps[match.index], mobile)) {
        setStepIndex((current) => current + 1);
        return;
      }
      const nextRect = match.target.getBoundingClientRect();
      setRect((previous) => previous && previous.left === nextRect.left && previous.top === nextRect.top && previous.width === nextRect.width && previous.height === nextRect.height ? previous : nextRect);
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    const resizeObserver = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(update);
    resizeObserver?.observe(match.target);
    const mutationObserver = new MutationObserver(update);
    mutationObserver.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["hidden", "style", "class"],
    });
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
  }, [open, activeTour, stepIndex, mobile, close]);

  const move = (direction: 1 | -1) => {
    if (!activeTour) return;
    const match = nextAvailableStep(
      activeTour.steps,
      stepIndex + direction,
      mobile,
      direction,
    );
    if (match) setStepIndex(match.index);
    else if (direction === 1) close();
  };

  // Seules les étapes dont la zone est à l'écran comptent : « Étape 1 sur 4 » ne doit pas finir sur « Terminer ».
  const presentes =
    open && activeTour
      ? activeTour.steps.flatMap((s, i) => (i === stepIndex || visibleTourTarget(s, mobile) ? [i] : []))
      : [];

  const viewportWidth =
    typeof window === "undefined" ? 1024 : window.innerWidth;
  const viewportHeight =
    typeof window === "undefined" ? 768 : window.innerHeight;
  const cardWidth = Math.min(360, viewportWidth - 32);
  const cardLeft = rect
    ? Math.max(16, Math.min(rect.left, viewportWidth - cardWidth - 16))
    : 16;
  const cardTop = rect
    ? rect.bottom < viewportHeight * 0.55
      ? Math.max(16, Math.min(viewportHeight - 230, rect.bottom + 14))
      : Math.max(16, rect.top - 210)
    : 16;

  return (
    <TourContext.Provider value={{ tour, contextTour, invitation: Boolean(tour && invitation && !open), dismissInvitation, setContextTour, start, startContext }}>
      {children}
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        {open && activeTour && step && rect && (
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="visite-voile tt-jetons" onPointerDown={(event) => event.preventDefault()}>
              <span
                className="visite-cercle"
                aria-hidden="true"
                style={{ left: Math.max(0, rect.left - 6), top: Math.max(0, rect.top - 6), width: rect.width + 12, height: rect.height + 12 }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              className="visite tt-jetons"
              style={mobile ? { left: 16 } : { left: cardLeft, top: cardTop, width: cardWidth }}
              aria-describedby="tour-description"
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                returnFocus.current?.focus();
              }}
            >
              <p className="visite__pas" aria-live="polite">
                <span className="visite__barres" aria-hidden="true">
                  {presentes.map((i) => <i key={i} className={i <= stepIndex ? "is-fait" : undefined} />)}
                </span>
                Étape {Math.max(1, presentes.indexOf(stepIndex) + 1)} sur {presentes.length}
              </p>
              <DialogPrimitive.Title className="visite__titre">{step.title}</DialogPrimitive.Title>
              <DialogPrimitive.Description id="tour-description" className="visite__texte">{step.body}</DialogPrimitive.Description>
              <div className="visite__pied">
                <button type="button" className="visite__quitter" onClick={close}>Quitter la visite</button>
                {stepIndex > 0 && <button type="button" className="tt-b is-petit" onClick={() => move(-1)}>Précédent</button>}
                <button type="button" className="tt-b is-petit is-plein" onClick={() => move(1)}>
                  {nextAvailableStep(activeTour.steps, stepIndex + 1, mobile, 1) ? "Suivant" : "Terminer"}
                </button>
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        )}
      </DialogPrimitive.Root>
    </TourContext.Provider>
  );
}
