import { useRef, useState, type ReactNode } from "react";
import { CircleHelp, Loader2, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { runConfirmation } from "@/lib/confirmation";
import { cn } from "@/lib/utils";

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: ReactNode;
  /** Texte que l'utilisateur doit ressaisir pour confirmer (double confirmation). */
  confirmPhrase?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  /** Petite ligne sous le titre ; par défaut « Action irréversible » (suppression) ou « Confirmation requise ». */
  sousTitre?: ReactNode;
  /** Carte de rappel de l'élément concerné (n°, nom, quantité…), sous le texte. */
  apercu?: ReactNode;
  onConfirm: () => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmPhrase,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  destructive = true,
  sousTitre,
  apercu,
  onConfirm,
}: ConfirmDialogProps) {
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const needsPhrase = Boolean(confirmPhrase);
  const canConfirm = !needsPhrase || typed.trim() === confirmPhrase;

  function handleOpenChange(next: boolean) {
    if (pendingRef.current) return;
    if (!next) setTyped("");
    setError(false);
    setDetail(null);
    onOpenChange(next);
  }

  async function handleConfirm() {
    if (!canConfirm) return;
    await runConfirmation(onConfirm, pendingRef, {
      setPending,
      setError,
      setDetail,
      close: () => handleOpenChange(false),
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="max-w-[30rem] gap-0 overflow-hidden p-0"
        aria-busy={pending}
        onEscapeKeyDown={(event) => pending && event.preventDefault()}
        onPointerDownOutside={(event) => pending && event.preventDefault()}
      >
        <DialogHeader className="flex-row items-start gap-3.5 space-y-0 px-6 pb-2 pt-6 pr-14">
          <span
            aria-hidden="true"
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-[calc(var(--radius)+2px)]",
              destructive ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary",
            )}
          >
            {destructive ? <Trash2 className="size-5" /> : <CircleHelp className="size-5" />}
          </span>
          <div className="min-w-0 space-y-1">
            <DialogTitle>{title}</DialogTitle>
            <p className={cn("text-[12.5px] font-semibold", destructive ? "text-destructive" : "text-muted-foreground")}>
              {sousTitre ?? (destructive ? "Action irréversible" : "Confirmation requise")}
            </p>
          </div>
        </DialogHeader>

        <div className="space-y-4 px-6 pb-5 pt-3">
          {description && <DialogDescription className="text-[14.5px]">{description}</DialogDescription>}
          {apercu && <div className="rounded-[calc(var(--radius)+4px)] border border-border bg-ivoire px-4 py-3.5">{apercu}</div>}

          {needsPhrase && (
            <div className="space-y-2">
              <Label htmlFor="confirm-phrase">
                Saisissez <span className="font-mono font-semibold text-foreground">{confirmPhrase}</span> pour confirmer
              </Label>
              <Input
                id="confirm-phrase"
                value={typed}
                disabled={pending}
                autoComplete="off"
                spellCheck={false}
                aria-describedby={error ? "confirm-erreur" : undefined}
                onChange={(e) => setTyped(e.target.value)}
                placeholder={confirmPhrase}
              />
            </div>
          )}

          {error && (
            <p id="confirm-erreur" role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {detail ?? "L’opération a échoué. Vérifiez les données puis réessayez."}
            </p>
          )}
        </div>
        <DialogFooter className="gap-2 border-t border-border bg-ivoire px-6 py-3.5">
          <Button variant="outline" disabled={pending} onClick={() => handleOpenChange(false)}>
            {cancelLabel}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} disabled={!canConfirm || pending} onClick={handleConfirm} className="gap-2">
            {pending ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" /> : destructive && <Trash2 className="size-4" aria-hidden="true" />}
            {pending ? "En cours…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
