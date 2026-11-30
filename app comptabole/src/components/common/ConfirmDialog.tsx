import { useRef, useState, type ReactNode } from "react";
import { CircleHelp, Trash2 } from "lucide-react";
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
        className="max-w-[30rem] gap-0 overflow-hidden rounded-2xl border-[#E6EBF1] p-0 shadow-[0_30px_70px_-24px_rgba(13,33,66,0.55)] [&>button:last-child]:right-5 [&>button:last-child]:top-[30px] [&>button:last-child]:text-white [&>button:last-child]:opacity-80"
        aria-busy={pending}
        onEscapeKeyDown={(event) => pending && event.preventDefault()}
        onPointerDownOutside={(event) => pending && event.preventDefault()}
      >
        <DialogHeader className="flex-row items-center gap-3.5 space-y-0 bg-[#0D2142] px-6 py-5 pr-14">
          <span
            aria-hidden="true"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-xl border",
              destructive ? "border-[#9F1239]/60 bg-[#4C1D2E] text-[#FDA4AF]" : "border-[#E8AC4E]/40 bg-[#E8AC4E]/15 text-[#F2C36B]",
            )}
          >
            {destructive ? <Trash2 className="size-5" /> : <CircleHelp className="size-5" />}
          </span>
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="text-[17px] font-bold leading-snug text-white">{title}</DialogTitle>
            <p className="text-[13px] text-white/70">{sousTitre ?? (destructive ? "Action irréversible" : "Confirmation requise")}</p>
          </div>
        </DialogHeader>

        <div className="space-y-4 px-6 py-5">
          {description && (
            <DialogDescription className="text-[15px] leading-relaxed text-[#475569]">{description}</DialogDescription>
          )}
          {apercu && <div className="rounded-2xl border border-[#E6EBF1] bg-[#F8FAFC] px-5 py-4">{apercu}</div>}

          {needsPhrase && (
            <div className="space-y-2">
              <Label htmlFor="confirm-phrase">
                Saisissez{" "}
                <span className="font-semibold text-foreground">
                  {confirmPhrase}
                </span>{" "}
                pour confirmer
              </Label>
              <Input
                id="confirm-phrase"
                value={typed}
                disabled={pending}
                autoComplete="off"
                onChange={(e) => setTyped(e.target.value)}
                placeholder={confirmPhrase}
              />
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {detail ?? "L’opération a échoué. Vérifiez les données puis réessayez."}
            </p>
          )}
        </div>
        <DialogFooter className="gap-3 border-t border-[#EEF2F6] px-6 py-4">
          <Button variant="outline" disabled={pending} onClick={() => handleOpenChange(false)} className="h-11 rounded-xl border-[#CBD5E1] px-5 text-[15px] font-semibold text-[#0D2142]">
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={!canConfirm || pending}
            onClick={handleConfirm}
            className={cn("h-11 gap-2 rounded-xl px-5 text-[15px] font-bold", destructive ? "bg-[#E11D48] text-white hover:bg-[#BE123C]" : "bg-[#0D2142] text-white hover:bg-[#17325C]")}
          >
            {destructive && <Trash2 className="size-4" aria-hidden="true" />}
            {pending ? "En cours…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
