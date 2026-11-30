import { isValidElement, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { toast, useSonner, type ToastT } from "sonner";
import { cn } from "@/lib/utils";
import "./notification-modale.css";

/**
 * Notifications du cabinet : chaque `toast.*()` du projet s'affiche dans une fenêtre centrée
 * (pastille animée, titre, message, « Compris » et barre de fermeture automatique).
 * Succès / information → coche ; erreur / avertissement → croix. Les notifications arrivées
 * pendant qu'une autre est affichée passent ensuite, dans l'ordre.
 */
const TITRES: Record<string, string> = {
  success: "Enregistrement confirmé",
  error: "Opération impossible",
  warning: "Attention",
  info: "Information",
  loading: "Traitement en cours",
};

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
  const duree = courante?.duration === Infinity ? null : courante?.duration ?? (echec ? 6000 : DUREE_PAR_DEFAUT);

  const fermer = () => {
    if (!courante) return;
    courante.onDismiss?.(courante);
    toast.dismiss(courante.id);
  };

  const description = courante ? texte(courante.description) : null;

  return (
    <DialogPrimitive.Root open={Boolean(courante)} onOpenChange={(open) => !open && fermer()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="notif-modale__fond" />
        {courante && (
          <DialogPrimitive.Content
            key={courante.id}
            className={cn("notif-modale", `is-${echec ? (type === "warning" ? "attention" : "erreur") : chargement ? "chargement" : "ok"}`)}
            aria-describedby={`notif-modale-${courante.id}`}
            onInteractOutside={(e) => chargement && e.preventDefault()}
          >
            <DialogPrimitive.Close className="notif-modale__fermer" aria-label="Fermer">
              <X aria-hidden="true" />
            </DialogPrimitive.Close>
            <div className="notif-modale__badge" aria-hidden="true">
              {chargement ? (
                <span className="notif-modale__roue" />
              ) : (
                <svg viewBox="0 0 52 52">
                  {echec
                    ? <><path className="notif-modale__trait" d="M18 18 L34 34" /><path className="notif-modale__trait notif-modale__trait--2" d="M34 18 L18 34" /></>
                    : <path className="notif-modale__trait" d="M16 27 l7 7 l13 -15" />}
                </svg>
              )}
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
                {estAction(courante.action) && (
                  <button
                    type="button"
                    className="notif-modale__secondaire"
                    onClick={(e) => {
                      (courante.action as { onClick: (e: React.MouseEvent<HTMLButtonElement, MouseEvent>) => void }).onClick(e);
                      if (!e.defaultPrevented) fermer();
                    }}
                  >
                    {(courante.action as { label: ReactNode }).label}
                  </button>
                )}
                <DialogPrimitive.Close className="notif-modale__bouton">Compris</DialogPrimitive.Close>
              </div>
            )}
            {duree !== null && !chargement && (
              <span
                className="notif-modale__temps"
                style={{ animationDuration: `${duree}ms` }}
                onAnimationEnd={() => {
                  courante.onAutoClose?.(courante);
                  toast.dismiss(courante.id);
                }}
                aria-hidden="true"
              />
            )}
          </DialogPrimitive.Content>
        )}
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
};

export { Toaster };
