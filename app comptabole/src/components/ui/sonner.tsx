import { isValidElement, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { createPortal } from "react-dom";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import { toast, useSonner, type ToastT } from "sonner";
import { cn } from "@/lib/utils";
import "@/components/layout/casier/casier.css";
import "./notification-modale.css";

/**
 * Notifications du cabinet, en verre sombre (21/12/2026, proposition B) : une réussite (`toast.success`) s'affiche en pilule en bas de
 * l'écran, sans voile ni blocage, et part seule ; les autres issues (refus, attention, information, chargement) restent une fenêtre
 * centrée avec une pastille qui dit l'issue, un titre, le message et « Compris ». Un fin trait de la couleur de l'issue se vide jusqu'à la
 * fermeture automatique. Les notifications arrivées pendant qu'une autre est affichée passent ensuite, dans l'ordre.
 */
const TITRES: Record<string, string> = {
  success: "C'est fait",
  error: "Opération impossible",
  warning: "Attention",
  info: "Pour information",
  loading: "Traitement en cours",
};

/** La pastille, selon l'issue. */
const PASTILLES: Record<string, typeof Check> = { ok: Check, info: Info, attention: AlertTriangle, erreur: X };

const DUREE_PAR_DEFAUT = 4500;

function texte(valeur: unknown): ReactNode {
  if (typeof valeur === "function") return (valeur as () => ReactNode)();
  if (typeof valeur === "string" || typeof valeur === "number" || isValidElement(valeur)) return valeur as ReactNode;
  return null;
}

function estAction(a: ToastT["action"]): a is { label: ReactNode; onClick: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void } {
  return Boolean(a) && typeof a === "object" && !isValidElement(a) && "onClick" in (a as object);
}

const Toaster = () => {
  const { toasts } = useSonner();
  // Les plus récentes sont en tête de liste : on affiche la plus ancienne encore active.
  const courante = toasts.length > 0 ? toasts[toasts.length - 1] : null;
  const type = courante?.type ?? "default";
  const echec = type === "error" || type === "warning";
  const chargement = type === "loading";
  const issue = echec ? (type === "warning" ? "attention" : "erreur") : chargement ? "chargement" : type === "info" ? "info" : "ok";
  const duree = courante?.duration === Infinity ? null : courante?.duration ?? (echec ? 6000 : DUREE_PAR_DEFAUT);

  const fermer = () => {
    if (!courante) return;
    courante.onDismiss?.(courante);
    toast.dismiss(courante.id);
  };

  const description = courante ? texte(courante.description) : null;
  const Pastille = PASTILLES[issue] ?? Info;
  const action = courante && estAction(courante.action) ? (courante.action as { label: ReactNode; onClick: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void }) : null;
  const temps = (classe: string) =>
    courante && duree !== null && !chargement ? (
      <span
        className={classe}
        style={{ animationDuration: `${duree}ms` }}
        onAnimationEnd={() => {
          courante.onAutoClose?.(courante);
          toast.dismiss(courante.id);
        }}
        aria-hidden="true"
      />
    ) : null;

  // Une réussite : la pilule en bas, qui ne bloque pas la page (on continue à travailler, elle part seule).
  if (courante && type === "success" && typeof document !== "undefined")
    return createPortal(
      <div key={courante.id} className="notif-pilule is-ok" role="status" aria-live="polite">
        <span className="notif-pilule__pastille" aria-hidden="true">
          <Check />
        </span>
        <div className="notif-pilule__texte">
          <p className="notif-pilule__titre">{TITRES.success}</p>
          <p className="notif-pilule__message">{texte(courante.title)}</p>
          {description && <p className="notif-pilule__detail">{description}</p>}
        </div>
        {action && (
          <button
            type="button"
            className="notif-pilule__action"
            onClick={(e) => {
              action.onClick(e);
              if (!e.defaultPrevented) fermer();
            }}
          >
            {action.label}
          </button>
        )}
        <button type="button" className="notif-pilule__fermer" aria-label="Fermer" onClick={fermer}>
          <X aria-hidden="true" />
        </button>
        {temps("notif-pilule__temps")}
      </div>,
      document.body,
    );

  return (
    <DialogPrimitive.Root open={Boolean(courante)} onOpenChange={(open) => !open && fermer()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="notif-modale__fond" />
        {courante && (
          <DialogPrimitive.Content
            key={courante.id}
            className={cn("notif-modale", `is-${issue}`)}
            aria-describedby={`notif-modale-${courante.id}`}
            onInteractOutside={(e) => chargement && e.preventDefault()}
          >
            <DialogPrimitive.Close className="notif-modale__fermer" aria-label="Fermer">
              <X aria-hidden="true" />
            </DialogPrimitive.Close>
            <div className="notif-modale__badge" aria-hidden="true">
              {chargement ? <span className="notif-modale__roue" /> : <span className="notif-modale__pastille"><Pastille /></span>}
            </div>
            <DialogPrimitive.Title className="notif-modale__titre">
              {TITRES[type] ?? "Nouvelle notification"}
            </DialogPrimitive.Title>
            <DialogPrimitive.Description asChild>
              <div id={`notif-modale-${courante.id}`} className="notif-modale__message">
                <p>{texte(courante.title)}</p>
                {description && <p className="notif-modale__detail">{description}</p>}
              </div>
            </DialogPrimitive.Description>
            {!chargement && (
              <div className="notif-modale__actions">
                {action && (
                  <button
                    type="button"
                    className="notif-modale__secondaire"
                    onClick={(e) => {
                      action.onClick(e);
                      if (!e.defaultPrevented) fermer();
                    }}
                  >
                    {action.label}
                  </button>
                )}
                <DialogPrimitive.Close className="notif-modale__bouton">Compris</DialogPrimitive.Close>
              </div>
            )}
            {temps("notif-modale__temps")}
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export { Toaster };
