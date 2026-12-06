import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Download, Paperclip, Trash2, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AmountInput } from "@/components/common/AmountInput";
import { round3 } from "@/lib/amount";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { suggestLibelle } from "@/lib/honoraires/labels";
import { cn } from "@/lib/utils";
import { useHonoraires, type HonoraireLigneInput } from "@/store/honoraires";
import { HONORAIRE_TYPE_LABELS, type HonoraireLigne, type HonoraireType } from "@/types";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  societeId: string;
  ligne?: HonoraireLigne | null;
  /** Rejette en cas d'échec (le formulaire reste ouvert, la saisie est conservée). */
  onSubmit: (data: HonoraireLigneInput) => void | Promise<void>;
  /** Affichage seulement : « Sidi Bouzid Énergie · SOC-012 » en tête de la fenêtre. */
  societeNom?: string;
  societeCode?: string;
}

/** Limite de la pièce jointe (base64 ≈ ×1,37 côté serveur, plafonné à ~8 Mo de fichier). */
const MAX_PIECE_BYTES = 8 * 1024 * 1024;

/** Raccourcis du champ « Nature » : remplissent simplement le champ texte. */
const NATURES_RAPIDES = ["TVA", "IS", "CNSS", "RS", "TCL"];

const empty = (societeId: string): HonoraireLigneInput => ({
  societeId,
  type: "mensuelle",
  nature: "",
  periode: "",
  libelle: "",
  cnss: "",
  numQuittance: "",
  montantDeclaration: 0,
  honoraire: 0,
  reglement: 0,
  dateReglement: null,
  note: "",
});

const fmt = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

// Gabarit de la maquette : champs de 48 px, coins de 12 px, texte 16 px.
const champ =
  "h-12 w-full rounded-xl border border-border bg-white px-4 text-[16px] text-primary shadow-none outline-none transition-colors placeholder:text-faint focus-visible:border-accent focus-visible:ring-0 focus-visible:shadow-[0_0_0_3px_hsl(var(--accent)/0.18)]";
const libelle = "mb-2 block text-[15px] font-semibold text-foreground-soft";

function Section({
  numero,
  titre,
  aside,
  ton,
  children,
}: {
  numero: number;
  titre: string;
  aside?: ReactNode;
  ton: "neutre" | "or" | "blanc";
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-[14px] border px-5 pb-5 pt-[18px]",
        ton === "neutre" && "border-border bg-[#F9FAFC]",
        ton === "or" && "border-[#F1E2C4] bg-[#FFFAF1]",
        ton === "blanc" && "border-border bg-white",
      )}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-3 text-[17px] font-bold text-primary">
          <span
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full text-[12px] font-bold",
              ton === "neutre" && "bg-primary text-white",
              ton === "or" && "bg-accent text-primary",
              ton === "blanc" && "bg-[#E8EDF4] text-primary",
            )}
            aria-hidden="true"
          >
            {numero}
          </span>
          {titre}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function ChampMontant({ id, label, value, onValueChange }: { id: string; label: string; value: number; onValueChange: (n: number) => void }) {
  return (
    <div>
      <label htmlFor={id} className={libelle}>{label}</label>
      <div className="relative">
        <AmountInput id={id} value={value} onValueChange={onValueChange} className={cn(champ, "pr-12 tabular-nums")} />
        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-faint">DT</span>
      </div>
    </div>
  );
}

export function HonoraireLigneFormSheet({
  open,
  onOpenChange,
  societeId,
  ligne,
  onSubmit,
  societeNom,
  societeCode,
}: Props) {
  const isEdit = Boolean(ligne);
  const fetchPiece = useHonoraires((st) => st.fetchPiece);
  const [v, setV] = useState<HonoraireLigneInput>(empty(societeId));
  // Le libellé se re-suggère tant que l'utilisateur ne l'a pas retouché à
  // la main — dès qu'il tape dedans, on arrête de l'écraser automatiquement.
  const [libelleTouched, setLibelleTouched] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setV(ligne ?? empty(societeId));
    setLibelleTouched(Boolean(ligne?.libelle));
  }, [open, ligne, societeId]);

  // Pièce jointe actuelle : nouveau fichier choisi > retrait demandé (null) >
  // pièce déjà enregistrée sur la ligne (contenu chargé à la demande).
  const pieceNom =
    v.pieceDataUrl === null
      ? ""
      : v.pieceDataUrl
        ? (v.pieceNom ?? "")
        : ligne?.aPiece
          ? ligne.pieceNom || "Pièce jointe"
          : "";
  const pieceTaille = v.pieceDataUrl ? (v.pieceTaille ?? "") : ligne?.aPiece && v.pieceDataUrl !== null ? ligne.pieceTaille : "";

  async function pickPiece(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > MAX_PIECE_BYTES) {
      toast.error("Fichier trop volumineux (8 Mo maximum).");
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setV((s) => ({
        ...s,
        pieceDataUrl: dataUrl,
        pieceNom: file.name,
        pieceFormat: fileExtension(file.name),
        pieceTaille: formatFileSize(file.size),
      }));
    } catch {
      toast.error("Fichier illisible.");
    }
  }

  async function openPiece() {
    if (v.pieceDataUrl) {
      downloadDataUrl(v.pieceDataUrl, v.pieceNom || "piece");
      return;
    }
    if (!ligne) return;
    const { nom, dataUrl } = await fetchPiece(ligne.id);
    downloadDataUrl(dataUrl, nom || "piece");
  }

  function set<K extends keyof HonoraireLigneInput>(
    key: K,
    value: HonoraireLigneInput[K],
  ) {
    setV((s) => {
      const next = { ...s, [key]: value };
      if (!libelleTouched && (key === "type" || key === "nature" || key === "periode")) {
        next.libelle = suggestLibelle(next.type, next.nature, next.periode);
      }
      return next;
    });
  }

  /** « Réutiliser la suggestion auto » : revient au libellé calculé et le laisse de nouveau suivre type, nature et période. */
  function reutiliserSuggestion() {
    setLibelleTouched(false);
    setV((s) => ({ ...s, libelle: suggestLibelle(s.type, s.nature, s.periode) }));
  }

  const total = round3(v.montantDeclaration + v.honoraire);
  const reste = round3(v.montantDeclaration + v.honoraire - v.reglement);
  const entete = [societeNom, societeCode].filter(Boolean).join(" · ");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="honoraires-reduit honoraires-ligne flex max-h-[calc(100vh-2rem)] w-[calc(100vw-2rem)] max-w-[600px] flex-col gap-0 overflow-hidden rounded-[18px] border-0 bg-white p-0 shadow-[0_30px_80px_-20px_rgba(10,26,51,0.55)] [&>button:last-child]:hidden"
      >
        {/* En-tête marine */}
        <div className="relative shrink-0 bg-primary px-8 pb-5 pt-6">
          {entete && <p className="mb-1.5 text-[14px] font-bold text-accent">{entete}</p>}
          <DialogTitle className="text-[26px] font-bold leading-tight tracking-[-0.01em] text-white">
            {isEdit ? "Modifier la ligne" : "Nouvelle ligne"}
          </DialogTitle>
          <DialogDescription className="mt-1.5 text-[15px] text-input">
            Remplissez simplement les étapes ci-dessous — le libellé et le solde se calculent automatiquement.
          </DialogDescription>
          <DialogClose className="absolute right-6 top-6 grid size-9 place-items-center rounded-lg text-white/85 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent">
            <X className="size-5" aria-hidden="true" />
            <span className="sr-only">Fermer</span>
          </DialogClose>
        </div>

        {/* Étapes */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-8 py-7">
          <Section numero={1} titre="Type & description de la déclaration" ton="neutre" aside={<span className="text-[14px] text-faint">Champs principaux</span>}>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <span className={libelle} id="honoraire-type-label">Type</span>
                <Select value={v.type} onValueChange={(val) => set("type", val as HonoraireType)}>
                  <SelectTrigger aria-labelledby="honoraire-type-label" className={cn(champ, "justify-between")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(HONORAIRE_TYPE_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label htmlFor="honoraire-periode" className={libelle}>Période</label>
                <input
                  id="honoraire-periode"
                  value={v.periode}
                  onChange={(e) => set("periode", e.target.value)}
                  placeholder="Ex. Avril 2026, T1 2026, 2025…"
                  className={champ}
                />
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="honoraire-nature" className="text-[15px] font-semibold text-foreground-soft">
                  Nature de l'impôt ou cotisation <span className="font-normal text-faint">(optionnel)</span>
                </label>
                <div className="flex gap-1.5" role="group" aria-label="Natures fréquentes">
                  {NATURES_RAPIDES.map((n) => {
                    const actif = v.nature.trim().toUpperCase() === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => set("nature", n)}
                        className={cn(
                          "h-8 rounded-lg border px-2.5 text-[13px] font-bold transition-colors",
                          actif ? "border-primary bg-primary text-white" : "border-border bg-white text-foreground-soft hover:border-primary/40",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                id="honoraire-nature"
                value={v.nature}
                onChange={(e) => set("nature", e.target.value)}
                placeholder="Ex. CNSS, IS, TVA…"
                className={champ}
              />
            </div>

            <div className="mt-4">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="honoraire-libelle" className="text-[15px] font-semibold text-foreground-soft">Libellé affiché dans le tableau</label>
                <button type="button" onClick={reutiliserSuggestion} className="text-[14px] font-semibold text-accent-ink hover:underline">
                  Réutiliser la suggestion auto
                </button>
              </div>
              <input
                id="honoraire-libelle"
                value={v.libelle}
                onChange={(e) => {
                  setLibelleTouched(true);
                  set("libelle", e.target.value);
                }}
                placeholder="Ex. AP 01-2025"
                className={champ}
              />
            </div>
          </Section>

          <Section
            numero={2}
            titre="Montants & règlement (en DT)"
            ton="or"
            aside={
              <button
                type="button"
                onClick={() => set("reglement", total)}
                disabled={total <= 0}
                className="h-9 rounded-lg border border-[#E8C98F] bg-[#FFF4DD] px-3.5 text-[14px] font-bold text-primary transition-colors hover:bg-[#FDEBC6] disabled:opacity-50"
              >
                Tout marquer réglé ({fmt(total)} DT)
              </button>
            }
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <ChampMontant id="honoraire-montant" label="Montant déclaration" value={v.montantDeclaration} onValueChange={(n) => set("montantDeclaration", n)} />
              <ChampMontant id="honoraire-honoraire" label="Honoraire cabinet" value={v.honoraire} onValueChange={(n) => set("honoraire", n)} />
              <ChampMontant id="honoraire-reglement" label="Règlement reçu" value={v.reglement} onValueChange={(n) => set("reglement", n)} />
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-border bg-white px-5 py-4">
              <div className="pr-6 sm:border-r sm:border-border">
                <p className="text-[14px] text-muted-foreground">Total ligne</p>
                <p className="mt-0.5 text-[18px] font-bold tabular-nums text-primary">{fmt(total)} DT</p>
              </div>
              <div>
                <p className={cn("text-[14px]", reste > 0 ? "text-accent-ink" : "text-muted-foreground")}>Reste à payer (Solde)</p>
                <p className={cn("mt-0.5 text-[18px] font-bold tabular-nums", reste > 0 ? "text-[#D98A12]" : "text-success")}>{fmt(reste)} DT</p>
              </div>
              <div className="ml-auto flex items-center gap-3">
                <label htmlFor="honoraire-date-reglement" className="text-[15px] text-foreground-soft">Date du règlement :</label>
                <input
                  id="honoraire-date-reglement"
                  type="date"
                  value={v.dateReglement ?? ""}
                  onChange={(e) => set("dateReglement", e.target.value || null)}
                  className="h-12 rounded-xl border border-border bg-white px-4 text-[16px] text-primary outline-none focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_hsl(var(--accent)/0.18)]"
                />
              </div>
            </div>
          </Section>

          <Section numero={3} titre="Références & pièce jointe" ton="blanc" aside={<span className="text-[14px] text-faint">Optionnel</span>}>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="honoraire-cnss" className={libelle}>Réf. CNSS</label>
                <input id="honoraire-cnss" value={v.cnss} onChange={(e) => set("cnss", e.target.value)} placeholder="Si déclaration sociale" className={champ} />
              </div>
              <div>
                <label htmlFor="honoraire-quittance" className={libelle}>N° Quittance</label>
                <input id="honoraire-quittance" value={v.numQuittance} onChange={(e) => set("numQuittance", e.target.value)} placeholder="Ex. Q-26-0425" className={champ} />
              </div>
              <div>
                <span className={libelle}>Pièce justificative</span>
                {pieceNom ? (
                  <div className="flex h-12 items-center gap-2 rounded-xl border border-[#E8C98F] bg-[#FFF8EA] pl-3.5 pr-1.5">
                    <Paperclip className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-primary" title={pieceTaille ? `${pieceNom} · ${pieceTaille}` : pieceNom}>
                      {pieceNom}
                    </span>
                    <button type="button" onClick={openPiece} aria-label="Ouvrir la pièce jointe" className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-white hover:text-primary">
                      <Download className="size-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Retirer la pièce jointe"
                      onClick={() => void demanderConfirmation({ titre: "Retirer la pièce jointe ?", message: "La pièce jointe sera retirée de cette ligne d'honoraires." }).then((ok) => { if (ok) setV((s) => ({ ...s, pieceDataUrl: null, pieceNom: "", pieceFormat: "", pieceTaille: "" })); })}
                      className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-white hover:text-destructive"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <label className="flex h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#E8C98F] bg-[#FFF8EA] px-4 text-[15px] font-semibold text-primary transition-colors hover:bg-[#FDEFD2]">
                    <Paperclip className="size-4 shrink-0 text-accent-ink" aria-hidden="true" />
                    Joindre un fichier
                    <input type="file" className="hidden" onChange={pickPiece} />
                  </label>
                )}
              </div>
            </div>
            <div className="mt-4">
              <label htmlFor="honoraire-note" className={libelle}>
                Note <span className="font-normal text-faint">(optionnel)</span>
              </label>
              <textarea
                id="honoraire-note"
                rows={2}
                value={v.note}
                onChange={(e) => set("note", e.target.value)}
                className={cn(champ, "h-auto min-h-[72px] resize-y py-3")}
              />
            </div>
          </Section>
        </div>

        {/* Pied */}
        <div className="flex shrink-0 flex-nowrap items-center justify-between gap-4 border-t border-border bg-muted px-8 py-4 max-sm:flex-wrap">
          <p className="min-w-0 flex-1 text-[14px] leading-snug text-muted-foreground">Les totaux du tableau seront recalculés immédiatement.</p>
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-[10px] border border-border bg-white px-4 text-[15px] font-bold text-primary transition-colors hover:bg-muted"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                try {
                  await onSubmit(v);
                  onOpenChange(false);
                } catch {
                  // le store a déjà affiché l'erreur : on garde la saisie et la pièce
                } finally {
                  setSaving(false);
                }
              }}
              className="h-10 rounded-[10px] bg-[linear-gradient(180deg,#F2B95A_0%,hsl(var(--accent))_100%)] px-5 text-[15px] font-bold text-primary shadow-[0_10px_22px_-12px_hsl(var(--accent)/0.95),inset_0_1px_0_rgba(255,255,255,0.25)] transition-[filter] hover:brightness-105 disabled:opacity-60"
            >
              {saving ? "Enregistrement…" : isEdit ? "Enregistrer" : "Ajouter la ligne"}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
