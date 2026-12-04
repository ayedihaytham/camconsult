import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Plus } from "lucide-react";
import { useCollaborateurs, useSocietes } from "@/store/data";
import { cn } from "@/lib/utils";
import { TACHE_MODULE_LABELS } from "@/types";
import type { Employe, Tache, TacheModule } from "@/types";
import { taskPlanningError } from "../../../shared/taskPlanning.js";
import "@/components/tasks/taches-page.css";

const NONE = "__none__";
/** Case de champ : cadre arrondi, étiquette en capitales au-dessus de la valeur. */
const CASE = "rounded-[14px] border border-[#E2E8F0] bg-white px-4 py-3 transition-colors focus-within:border-[#B8862F] focus-within:shadow-[0_0_0_3px_rgba(184,134,47,0.14)]";
const ETIQUETTE = "block text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]";
const SANS_CADRE = "h-8 border-0 bg-transparent p-0 text-[15px] font-semibold text-[#0D2142] shadow-none focus:ring-0 focus-visible:ring-0 focus-visible:ring-offset-0";
const TITRE_MAX = 80;

/** AAAA-MM-JJ en heure locale (le champ date du navigateur). */
const jourLocal = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const RACCOURCIS_DATES = [
  { label: "Aujourd'hui → 7 j", jours: 7 },
  { label: "2 semaines", jours: 14 },
  { label: "1 mois", jours: 30 },
];

/** « 7 jours » entre deux dates AAAA-MM-JJ, fin comprise. */
function dureeJours(debut: string, fin: string): string {
  const n = Math.round((new Date(`${fin}T12:00:00`).getTime() - new Date(`${debut}T12:00:00`).getTime()) / 86_400_000) + 1;
  return `${n} jour${n > 1 ? "s" : ""}`;
}

export const tacheFormSchema = z.object({
  titre: z.string().trim().min(2, "Titre requis"),
  description: z.string(),
  societeId: z.string().uuid("Société requise"),
  assigneId: z.string(),
  debutPrevu: z.string().default(""),
  finPrevue: z.string().default(""),
}).superRefine((values, context) => {
  const message = taskPlanningError(values.debutPrevu, values.finPrevue);
  if (message) context.addIssue({ code: z.ZodIssueCode.custom, path: [!values.debutPrevu && values.finPrevue ? "debutPrevu" : "finPrevue"], message });
});

export type TacheFormValues = z.infer<typeof tacheFormSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tache?: Tache | null;
  defaultSocieteId?: string | null;
  /** Personnes proposées dans « Assigné à » (défaut : équipe du cabinet). */
  assignees?: Employe[];
  /** Société imposée (responsable de société) : le sélecteur est masqué. */
  lockedSocieteId?: string | null;
  /** Valeurs proposées à la création (titre, description) : par exemple depuis un message de la Messagerie. */
  initial?: { titre?: string; description?: string } | null;
  onSubmit: (values: {
    titre: string;
    description: string;
    societeId: string;
    assigneId: string | null;
    module: TacheModule | null;
    debutPrevu: string | null;
    finPrevue: string | null;
  }) => Promise<void>;
}

export function TacheFormSheet({
  open,
  onOpenChange,
  tache,
  defaultSocieteId,
  assignees,
  lockedSocieteId,
  initial,
  onSubmit,
}: Props) {
  const isEdit = Boolean(tache);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [module, setModule] = useState<string>(NONE);
  const societes = useSocietes();
  const cabinetTeam = useCollaborateurs();
  const collaborateurs = assignees ?? cabinetTeam;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<TacheFormValues>({
    resolver: zodResolver(tacheFormSchema),
    defaultValues: { titre: "", description: "", societeId: "", assigneId: NONE, debutPrevu: "", finPrevue: "" },
  });

  useEffect(() => {
    if (!open) return;
    setSubmitError(null);
    setModule(tache?.module ?? NONE);
    reset(
      tache
        ? {
            titre: tache.titre,
            description: tache.description ?? "",
            societeId: tache.societeId,
            assigneId: tache.assigneId ?? NONE,
            debutPrevu: tache.debutPrevu ?? "",
            finPrevue: tache.finPrevue ?? "",
          }
        : {
            titre: initial?.titre ?? "",
            description: initial?.description ?? "",
            societeId: lockedSocieteId ?? defaultSocieteId ?? "",
            assigneId: NONE,
            debutPrevu: "",
            finPrevue: "",
          },
    );
  }, [open, tache, defaultSocieteId, lockedSocieteId, initial, reset]);

  const societeId = watch("societeId");
  const assigneId = watch("assigneId");
  const titre = watch("titre") ?? "";
  const debutPrevu = watch("debutPrevu") ?? "";
  const finPrevue = watch("finPrevue") ?? "";

  const planningError = taskPlanningError(debutPrevu, finPrevue);
  const formulaireValide = titre.trim().length >= 2 && Boolean(societeId) && !planningError;
  const aideBouton = formulaireValide
    ? "Prête à être enregistrée"
    : titre.trim().length < 2 && !societeId
      ? "Titre et société requis"
      : titre.trim().length < 2
        ? "Titre requis"
        : !societeId
          ? "Société requise"
          : "Corrigez les dates";

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!next && isSubmitting) return;
      onOpenChange(next);
    }}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] taches-fenetre max-w-[640px] flex-col gap-0 overflow-hidden rounded-[22px] p-0 max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[94dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none [&>button]:text-white [&>button]:opacity-80 [&>button:hover]:opacity-100">
        <DialogHeader className="flex-row items-center gap-3.5 space-y-0 bg-[linear-gradient(135deg,#0D2142,#17325C)] px-6 py-[18px] pr-14 text-left">
          <button
            type="button"
            aria-label="Retour"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.08] text-[#E8AC4E] transition-colors hover:bg-white/[0.14]"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="text-[21px] font-bold leading-tight text-white">
              {isEdit ? "Modifier la tâche" : lockedSocieteId ? "Nouvelle tâche" : "Nouvelle tâche cabinet"}
            </DialogTitle>
            <DialogDescription className="text-[13.5px] text-white/75">
              {isEdit
                ? "Mettez à jour le contenu, la société ou l'assignation."
                : lockedSocieteId
                  ? "Confier une mission précise à un délégué de votre société."
                  : "Confier une mission précise à un collaborateur pour une société."}
            </DialogDescription>
          </div>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit(async (v) => {
            setSubmitError(null);
            try {
              await onSubmit({
                titre: v.titre,
                description: v.description.trim(),
                societeId: v.societeId,
                assigneId: v.assigneId === NONE ? null : v.assigneId,
                module: module === NONE ? null : (module as TacheModule),
                debutPrevu: v.debutPrevu || null,
                finPrevue: v.finPrevue || null,
              });
              onOpenChange(false);
            } catch (error) {
              setSubmitError(error instanceof Error ? error.message : "Enregistrement impossible. Réessayez.");
            }
          })}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-[#F8FAFC] px-6 pb-5 pt-6">
            <div className="space-y-1">
              <div className={CASE}>
              <Label htmlFor="tache-titre" className={ETIQUETTE}>Titre de la tâche <span className="text-destructive" aria-hidden="true">*</span></Label>
              <Input
                id="tache-titre"
                {...register("titre")}
                disabled={isSubmitting}
                maxLength={TITRE_MAX}
                autoComplete="off"
                autoFocus
                aria-invalid={Boolean(errors.titre)}
                aria-describedby={errors.titre ? "tache-titre-error" : undefined}
                placeholder="Ex. Contrôler la déclaration TVA mensuelle"
                className={cn(SANS_CADRE, "mt-1 placeholder:font-normal placeholder:text-[#94A3B8]")}
              />
              </div>
              {errors.titre?.message && (
                <p id="tache-titre-error" role="alert" className="text-xs text-destructive">{errors.titre.message}</p>
              )}
            </div>

            <div className={cn("grid gap-3", !lockedSocieteId && "sm:grid-cols-2")}>
              <div className={lockedSocieteId ? "hidden" : cn(CASE, "space-y-1")}>
                <Label htmlFor="tache-societe" className={ETIQUETTE}>Société concernée <span className="text-destructive" aria-hidden="true">*</span></Label>
                <Select
                  value={societeId}
                  disabled={isSubmitting}
                  onValueChange={(v) =>
                    setValue("societeId", v, { shouldValidate: true })
                  }
                >
                  <SelectTrigger id="tache-societe" className={SANS_CADRE} aria-label="Société cliente" aria-invalid={Boolean(errors.societeId)} aria-describedby={errors.societeId ? "tache-societe-error" : undefined}>
                    <SelectValue placeholder="Choisir…" />
                  </SelectTrigger>
                  <SelectContent>
                    {societes.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.raisonSociale}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.societeId?.message && (
                  <p id="tache-societe-error" role="alert" className="text-xs text-destructive">
                    {errors.societeId.message}
                  </p>
                )}
                {societes.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Ajoutez d'abord une société.
                  </p>
                )}
              </div>

              <div className={cn(CASE, "space-y-1")}>
                <Label htmlFor="tache-assigne" className={ETIQUETTE}>{lockedSocieteId ? "Délégué assigné" : "Collaborateur assigné"}</Label>
                <Select
                  value={assigneId}
                  disabled={isSubmitting}
                  onValueChange={(v) => setValue("assigneId", v)}
                >
                  <SelectTrigger id="tache-assigne" className={SANS_CADRE}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Non assignée</SelectItem>
                    {collaborateurs.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.prenom} {c.nom}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {lockedSocieteId && collaborateurs.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Aucun délégué pour votre société — le cabinet peut en ajouter
                    depuis la fiche société.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="tache-description" className={ETIQUETTE}>Description</Label>
                <Textarea
                  id="tache-description"
                  {...register("description")}
                  disabled={isSubmitting}
                  rows={1}
                  className="min-h-[96px] resize-y rounded-[14px] border-[#E2E8F0] bg-white px-4 py-3 text-[14.5px] placeholder:text-[#94A3B8] focus-visible:ring-[#B8862F]/30"
                  placeholder="Décrivez le travail à réaliser…"
                />
              </div>

              <div className="space-y-1">
                <p className={cn(ETIQUETTE, "leading-none")}>Module concerné</p>
                <div role="group" aria-label="Module concerné" className="flex flex-wrap gap-2 pt-2">
                  {[NONE, ...(Object.keys(TACHE_MODULE_LABELS) as TacheModule[])].map((m) => (
                    <button
                      key={m}
                      type="button"
                      disabled={isSubmitting}
                      aria-pressed={module === m}
                      onClick={() => setModule(m)}
                      className={cn(
                        "h-10 rounded-full border px-4 text-[14px] font-semibold transition-colors disabled:opacity-50",
                        module === m
                          ? "border-[#0D2142] bg-[#0D2142] text-white"
                          : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#B8862F] hover:text-[#0D2142]",
                      )}
                    >
                      {m === NONE ? "Aucun" : TACHE_MODULE_LABELS[m as TacheModule]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-[16px] border border-[#E6EBF1] bg-[#EEF2F6]/70 p-4" role="group" aria-labelledby="tache-planning-title">
                <div className="flex items-baseline justify-between">
                  <p id="tache-planning-title" className={cn(ETIQUETTE, "leading-none")}>Planification</p>
                  {(debutPrevu || finPrevue) && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-muted-foreground underline underline-offset-2 hover:text-foreground disabled:opacity-50"
                      onClick={() => { setValue("debutPrevu", "", { shouldDirty: true }); setValue("finPrevue", "", { shouldDirty: true }); clearErrors(["debutPrevu", "finPrevue"]); }}
                    >
                      Effacer les dates
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2" aria-label="Raccourcis de dates">
                  {RACCOURCIS_DATES.map((r) => (
                    <button
                      key={r.label}
                      type="button"
                      disabled={isSubmitting}
                      className="h-9 rounded-full border border-[#E2E8F0] bg-white px-4 text-[13.5px] font-semibold text-[#0D2142] transition-colors hover:border-[#B8862F] hover:bg-[#FFFBF2] disabled:opacity-50"
                      onClick={() => {
                        const debut = new Date();
                        const fin = new Date();
                        fin.setDate(debut.getDate() + r.jours);
                        setValue("debutPrevu", jourLocal(debut), { shouldDirty: true });
                        setValue("finPrevue", jourLocal(fin), { shouldDirty: true });
                        clearErrors(["debutPrevu", "finPrevue"]);
                      }}
                    >
                      {r.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input id="tache-debut" type="date" aria-label="Début prévu" className="h-12 rounded-[12px] border-[#E2E8F0] bg-white px-4 text-[14.5px]" {...register("debutPrevu")} disabled={isSubmitting} aria-invalid={Boolean(errors.debutPrevu)} aria-describedby={errors.debutPrevu || errors.finPrevue ? "tache-planning-error" : undefined} />
                  <Input id="tache-fin" type="date" aria-label="Fin prévue" className="h-12 rounded-[12px] border-[#E2E8F0] bg-white px-4 text-[14.5px]" {...register("finPrevue")} disabled={isSubmitting} aria-invalid={Boolean(errors.finPrevue)} aria-describedby={errors.debutPrevu || errors.finPrevue ? "tache-planning-error" : undefined} />
                </div>
                {debutPrevu && finPrevue && !planningError && (
                  <p className="text-xs text-muted-foreground">
                    <b className="font-semibold text-primary">{dureeJours(debutPrevu, finPrevue)}</b> · fin {new Date(`${finPrevue}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}
                  </p>
                )}
                {(errors.debutPrevu?.message || errors.finPrevue?.message) && <p id="tache-planning-error" role="alert" className="text-xs text-destructive">{errors.debutPrevu?.message || errors.finPrevue?.message}</p>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EEF2F6] bg-[#F8FAFC] px-6 py-4">
            {submitError && <p role="alert" className="w-full text-xs text-destructive">{submitError}</p>}
            <span className="mr-auto text-[11.5px] text-muted-foreground">{aideBouton}</span>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-[12px] border-[#E2E8F0] bg-white px-5 text-[14px] font-bold text-[#0D2142]"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button type="submit" variant="ledger" className="h-11 gap-2 rounded-[12px] bg-[linear-gradient(180deg,#F2BE5C,#E5A63E)] px-5 text-[14px] font-bold text-[#0D2142] shadow-[0_10px_22px_-12px_rgba(229,166,62,0.9)] hover:brightness-105 disabled:opacity-45" disabled={isSubmitting || !formulaireValide}>
              {!isSubmitting && !isEdit && <Plus className="size-4" aria-hidden="true" />}
              {isSubmitting ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer la tâche"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
