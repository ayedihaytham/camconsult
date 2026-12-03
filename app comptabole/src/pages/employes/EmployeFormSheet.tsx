import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Plus, UserPlus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { IDENTIFIANT_RE, suggestIdentifiant } from "@/lib/identifiant";
import { useSocietes } from "@/store/data";
import type { Employe, EmployeType, Statut } from "@/types";

/** Champ de la fenêtre : cadre arrondi blanc, liseré or au focus. */
const CHAMP = "h-12 w-full rounded-[12px] border border-[#E2E8F0] bg-white px-4 text-[14.5px] text-[#0D2142] outline-none transition-colors placeholder:text-[#94A3B8] focus:border-[#B8862F] focus:shadow-[0_0_0_3px_rgba(184,134,47,0.14)]";
const SELECT_TRIGGER = cn(CHAMP, "shadow-none focus:ring-0 focus:ring-offset-0 data-[state=open]:border-[#0D2142] [&>svg]:size-4 [&>svg]:text-[#0D2142]");

const TYPES: EmployeType[] = [
  "Comptable",
  "Assistant",
  "Stagiaire",
  "Gestionnaire de paie",
];

const NAME_RE = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ' -]*$/;

const schema = z.object({
  prenom: z.string().min(2, "Prénom requis").regex(NAME_RE, "Lettres uniquement"),
  nom: z.string().min(2, "Nom requis").regex(NAME_RE, "Lettres uniquement"),
  identifiant: z
    .string()
    .min(3, "3 caractères minimum")
    .max(32, "32 caractères maximum")
    .regex(
      IDENTIFIANT_RE,
      "Minuscules, chiffres, points ou tirets uniquement — doit commencer par une lettre",
    ),
  type: z.enum(["Comptable", "Assistant", "Stagiaire", "Gestionnaire de paie"]),
  role: z.enum(["collaborateur", "responsable_collaborateurs"]),
  email: z.string().email("Email invalide"),
  statut: z.enum(["actif", "inactif", "en_attente"]),
  societesAssignees: z.array(z.string()),
});

// Le mot de passe n'est plus saisi ici : la personne le choisit elle-même par un lien d'activation.
const editSchema = schema;
/** Règles de validation du collaborateur, partagées avec l'onglet « Modifier » de sa fenêtre. */
export const employeSchema = schema;

export type EmployeFormValues = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employe?: Employe | null;
  /** Seul l'admin peut promouvoir un compte responsable des collaborateurs
   * — masqué sinon (le rôle reste "collaborateur"). */
  canAssignRole?: boolean;
  onSubmit: (values: EmployeFormValues) => void;
}

const emptyValues: EmployeFormValues = {
  prenom: "",
  nom: "",
  identifiant: "",
  type: "Comptable",
  role: "collaborateur",
  email: "",
  statut: "actif",
  societesAssignees: [],
};

export function EmployeFormSheet({
  open,
  onOpenChange,
  employe,
  canAssignRole = false,
  onSubmit,
}: Props) {
  const isEdit = Boolean(employe);
  const societes = useSocietes();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<EmployeFormValues>({
    resolver: zodResolver(isEdit ? editSchema : schema),
    defaultValues: emptyValues,
  });

  const [identifiantTouched, setIdentifiantTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setIdentifiantTouched(false);
    reset(
      employe
        ? {
            ...employe,
            role:
              canAssignRole && employe.role === "responsable_collaborateurs"
                ? "responsable_collaborateurs"
                : "collaborateur",
          }
        : emptyValues,
    );
  }, [open, employe, canAssignRole, reset]);

  const type = watch("type");
  const role = watch("role");
  const statut = watch("statut");
  const assigned = watch("societesAssignees");
  const prenom = watch("prenom");
  const nom = watch("nom");

  useEffect(() => {
    if (isEdit || identifiantTouched) return;
    setValue("identifiant", suggestIdentifiant(prenom, nom));
  }, [prenom, nom, isEdit, identifiantTouched, setValue]);

  function toggleSociete(id: string) {
    setValue(
      "societesAssignees",
      assigned.includes(id)
        ? assigned.filter((x) => x !== id)
        : [...assigned, id],
    );
  }

  const requisManquants = !prenom?.trim() || !nom?.trim();
  const aide = requisManquants
    ? "Prénom et nom requis."
    : Object.keys(errors).length > 0
      ? "Corrigez les champs signalés."
      : isEdit
        ? "Prêt à être enregistré."
        : "Un lien d'accès sera créé : la personne choisit son mot de passe.";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="equipe-fenetre flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[720px] flex-col gap-0 overflow-hidden rounded-[22px] p-0 max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[94dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none [&>button]:text-white [&>button]:opacity-80 [&>button:hover]:opacity-100">
        <DialogHeader className="flex-row items-center gap-3.5 space-y-0 bg-[linear-gradient(135deg,#0D2142,#17325C)] px-6 py-[18px] pr-14 text-left">
          <button
            type="button"
            aria-label="Retour"
            onClick={() => onOpenChange(false)}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/15 bg-white/[0.08] text-[#E8AC4E] transition-colors hover:bg-white/[0.14]"
          >
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
          <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[linear-gradient(180deg,#F2BE5C,#E5A63E)] text-[#0D2142]" aria-hidden="true">
            <UserPlus className="size-[22px]" />
          </span>
          <div className="min-w-0 space-y-0.5">
            <DialogTitle className="text-[21px] font-bold leading-tight text-white">
              {isEdit ? "Modifier le collaborateur" : "Nouveau collaborateur"}
            </DialogTitle>
            <DialogDescription className="text-[13.5px] text-white/75">
              {isEdit
                ? "Mettre à jour la fiche et les accès du collaborateur."
                : "Ajouter un membre à l'équipe du cabinet et configurer ses accès."}
            </DialogDescription>
          </div>
        </DialogHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit((v) => {
            onSubmit(v);
            onOpenChange(false);
          })}
        >
          <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] px-6 py-6">
            <div className="space-y-5 rounded-[18px] border border-[#E6EBF1] bg-white p-6 shadow-[0_1px_2px_rgba(13,33,66,0.04)]">
              <div className="space-y-2">
                <p className="text-[14px] font-bold text-[#0D2142]">Type <span aria-hidden="true">*</span></p>
                <div role="group" aria-label="Type de collaborateur" className="flex flex-wrap gap-2">
                  {TYPES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      aria-pressed={type === t}
                      onClick={() => setValue("type", t, { shouldValidate: true })}
                      className={cn(
                        "h-10 rounded-[11px] border px-4 text-[14px] font-semibold transition-colors",
                        type === t
                          ? "border-[#0D2142] bg-[#0D2142] text-white"
                          : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#B8862F] hover:text-[#0D2142]",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {errors.type?.message && <p role="alert" className="text-xs text-destructive">{errors.type.message}</p>}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Prénom" requis error={errors.prenom?.message}>
                  {(id) => <input id={id} className={CHAMP} {...register("prenom")} placeholder="Ex. Nadia" autoComplete="off" />}
                </Field>
                <Field label="Nom" requis error={errors.nom?.message}>
                  {(id) => <input id={id} className={CHAMP} {...register("nom")} placeholder="Ex. Mansouri" autoComplete="off" />}
                </Field>
                <Field
                  label="Identifiant"
                  error={errors.identifiant?.message}
                  hint={!isEdit && !identifiantTouched ? "Proposé à partir du prénom et du nom — modifiable." : undefined}
                >
                  {(id) => (
                    <input
                      id={id}
                      className={cn(CHAMP, "font-mono")}
                      {...register("identifiant", { onChange: () => setIdentifiantTouched(true) })}
                      placeholder="prenom.nom"
                      autoComplete="off"
                    />
                  )}
                </Field>
                <Field label="E-mail" error={errors.email?.message}>
                  {(id) => <input id={id} className={CHAMP} {...register("email")} type="email" placeholder="prenom.nom@camconsult.com.tn" />}
                </Field>
                <Field
                  label="Rôle d'accès"
                  hint={canAssignRole && role === "responsable_collaborateurs" ? "Gère l'équipe et voit toutes les sociétés, sans Journal, Paramètres, État client ni Bordereaux." : undefined}
                >
                  {(id) => (
                    <Select value={role} disabled={!canAssignRole} onValueChange={(v) => setValue("role", v as EmployeFormValues["role"])}>
                      <SelectTrigger id={id} className={SELECT_TRIGGER}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="collaborateur">Collaborateur</SelectItem>
                        {canAssignRole && <SelectItem value="responsable_collaborateurs">Responsable des collaborateurs</SelectItem>}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
                <Field label={isEdit ? "Statut" : "Statut initial"} error={errors.statut?.message}>
                  {(id) => (
                    <Select value={statut} onValueChange={(v) => setValue("statut", v as Statut)}>
                      <SelectTrigger id={id} className={SELECT_TRIGGER}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="actif">Actif</SelectItem>
                        <SelectItem value="inactif">Inactif</SelectItem>
                        <SelectItem value="en_attente">En attente</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              </div>

              <div className="space-y-2">
                <p className="text-[14px] font-bold text-[#0D2142]">
                  Sociétés accessibles ({assigned.length} / {societes.length})
                </p>
                <div className="max-h-52 overflow-y-auto rounded-[12px] border border-[#E2E8F0] bg-white">
                  {societes.length === 0 && (
                    <p className="px-4 py-3 text-sm text-muted-foreground">
                      Aucune société enregistrée. Ajoutez des sociétés pour pouvoir les assigner.
                    </p>
                  )}
                  {societes.map((s) => (
                    <label
                      key={s.id}
                      className="flex cursor-pointer items-center gap-3 border-b border-[#EEF2F6] px-4 py-2.5 last:border-b-0 hover:bg-[#F8FAFC]"
                    >
                      <span className="min-w-0 flex-1 truncate text-[14.5px] text-[#0D2142]">{s.raisonSociale}</span>
                      <span className="font-mono text-xs text-[#94A3B8]">{s.code}</span>
                      <Checkbox checked={assigned.includes(s.id)} onCheckedChange={() => toggleSociete(s.id)} aria-label={s.raisonSociale} />
                    </label>
                  ))}
                </div>
              </div>

              <p className="text-xs text-muted-foreground">
                {isEdit
                  ? "Le mot de passe n'est jamais affiché. Pour en changer, utilisez « Lien d'accès » dans la fenêtre du collaborateur."
                  : "À l'enregistrement, un lien d'accès à usage unique est créé : la personne choisit elle-même son mot de passe."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EEF2F6] bg-[#F8FAFC] px-6 py-4">
            <span className="mr-auto text-[13.5px] text-[#64748B]">{aide}</span>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-[12px] border-[#E2E8F0] bg-white px-5 text-[14px] font-bold text-[#0D2142]"
              onClick={() => onOpenChange(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              variant="ledger"
              className={cn(
                "h-11 gap-2 rounded-[12px] bg-[linear-gradient(180deg,#F2BE5C,#E5A63E)] px-5 text-[14px] font-bold text-[#0D2142] shadow-[0_10px_22px_-12px_rgba(229,166,62,0.9)] hover:brightness-105",
                requisManquants && "opacity-55",
              )}
            >
              {!isEdit && <Plus className="size-4" aria-hidden="true" />}
              {isEdit ? "Enregistrer" : "Ajouter le collaborateur"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Étiquette au-dessus du champ, aide ou erreur en dessous ; l'identifiant relie l'étiquette au champ. */
function Field({
  label,
  requis = false,
  error,
  hint,
  children,
}: {
  label: string;
  requis?: boolean;
  error?: string;
  hint?: string;
  children: (id: string) => React.ReactNode;
}) {
  const id = useId();
  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-[14px] font-bold text-[#0D2142]">
        {label}
        {requis && <span aria-hidden="true"> *</span>}
      </label>
      {children(id)}
      {error ? (
        <p role="alert" className="text-xs text-destructive">{error}</p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
