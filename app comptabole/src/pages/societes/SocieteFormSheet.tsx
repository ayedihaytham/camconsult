import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  Mail,
  MapPin,
  PauseCircle,
  Phone,
  Plus,
  Save,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { Societe, SocieteTheme, Statut } from "@/types";

const THEMES: SocieteTheme[] = [
  "PME",
  "Grande entreprise",
  "Association",
  "Profession libérale",
  "Auto-entrepreneur",
];

const schema = z.object({
  raisonSociale: z.string().min(2, "Raison sociale requise"),
  rne: z.string().min(3, "RNE requis"),
  tva: z.string().min(4, "Numéro de TVA requis"),
  theme: z.enum([
    "PME",
    "Grande entreprise",
    "Association",
    "Profession libérale",
    "Auto-entrepreneur",
  ]),
  code: z.string().min(2, "Code requis"),
  statut: z.enum(["actif", "inactif", "en_attente"]),
  // Numéro tunisien : 8 chiffres, jamais 0 ou 1 en tête (indicatif +216
  // optionnel, espaces tolérés — saisis puis retirés pour la validation).
  telephone: z
    .string()
    .refine(
      (v) => !v || /^[2-9]\d{7}$/.test(v.replace(/\D/g, "").replace(/^216/, "")),
      "Numéro tunisien invalide : 8 chiffres, sans 0 ni 1 en premier",
    )
    .optional()
    .default(""),
  email: z.string().email("Email invalide").or(z.literal("")).default(""),
  adresse: z.string().optional().default(""),
  // Adresse structurée (facture électronique El Fatoora)
  adresseRue: z.string().max(100, "100 caractères au plus").optional().default(""),
  ville: z.string().max(100, "100 caractères au plus").optional().default(""),
  codePostal: z.string().max(20, "20 caractères au plus").optional().default(""),
  pays: z.string().max(6, "Code pays à 2 lettres").optional().default("TN"),
});

export type SocieteFormValues = z.infer<typeof schema>;

/** Initiales de l'aperçu : deux premières lettres des deux premiers mots, « ·· » tant que vide. */
function previewInitials(name: string) {
  const order = name.trim().match(/^\d{1,3}/);
  if (order) return order[0];
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "··";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

const STATUTS: { valeur: Statut; libelle: string; icone: typeof CheckCircle2; actif: string }[] = [
  { valeur: "actif", libelle: "Actif", icone: CheckCircle2, actif: "bg-[#ECFDF5] text-[#047857] shadow-[inset_0_0_0_1.5px_#34D399] hover:text-[#047857]" },
  { valeur: "en_attente", libelle: "En attente", icone: Clock, actif: "bg-[#FFFBEB] text-[#B45309] shadow-[inset_0_0_0_1.5px_#FBBF24] hover:text-[#B45309]" },
  { valeur: "inactif", libelle: "Inactif", icone: PauseCircle, actif: "bg-[#F1F5F9] text-[#0D2142] shadow-[inset_0_0_0_1.5px_#94A3B8]" },
];

/** Section de la carte : titre en capitales avec son icône. */
function Rubrique({ icone: Icone, titre, children }: { icone: typeof FileText; titre: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3 border-t border-[#EEF2F6] pt-4 first:border-t-0 first:pt-0">
      <h3 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
        <Icone className="size-4 text-[#0D2142]" aria-hidden="true" />
        {titre}
      </h3>
      {children}
    </section>
  );
}

/** Champ avec libellé, icône dans la case et message d'erreur dessous. */
function Champ({
  id,
  label,
  requis,
  icone: Icone,
  erreur,
  lien,
  children,
}: {
  id: string;
  label: string;
  requis?: boolean;
  icone?: typeof FileText;
  erreur?: string;
  lien?: React.ReactNode;
  children: (classe: string) => React.ReactNode;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <div className="flex items-baseline justify-between gap-2">
        <Label htmlFor={id} className="text-[12.5px] font-semibold text-[#334155]">
          {label}
          {requis && <span className="ml-1 text-[#E11D48]" aria-hidden="true">*</span>}
        </Label>
        {lien}
      </div>
      <div className="relative">
        {Icone && <Icone className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />}
        {children(cn("h-10 rounded-[10px] border-[#E2E8F0] bg-white text-[13.5px] text-[#0D2142] shadow-none placeholder:text-[#94A3B8] focus-visible:border-[#0D2142] focus-visible:ring-2 focus-visible:ring-[#0D2142]/10 focus-visible:ring-offset-0", Icone && "pl-9", erreur && "border-destructive bg-destructive/5"))}
      </div>
      {erreur && (
        <p id={`${id}-error`} role="alert" className="flex items-center gap-1.5 text-[11.5px] text-destructive">
          <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
          {erreur}
        </p>
      )}
    </div>
  );
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** undefined = création */
  societe?: Societe | null;
  nextCode: string;
  onSubmit: (values: SocieteFormValues) => Promise<void>;
}

export function SocieteFormSheet({
  open,
  onOpenChange,
  societe,
  nextCode,
  onSubmit,
}: Props) {
  const isEdit = Boolean(societe);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    clearErrors,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SocieteFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      raisonSociale: "",
      rne: "",
      tva: "",
      theme: "PME",
      code: nextCode,
      statut: "actif",
      telephone: "",
      email: "",
      adresse: "",
      adresseRue: "",
      ville: "",
      codePostal: "",
      pays: "TN",
    },
  });

  useEffect(() => {
    if (!open) return;
    if (societe) {
      reset({ adresseRue: "", ville: "", codePostal: "", pays: "TN", ...societe });
    } else {
      reset({
        raisonSociale: "",
        rne: "",
        tva: "",
        theme: "PME",
        code: nextCode,
        statut: "actif",
        telephone: "",
        email: "",
        adresse: "",
        adresseRue: "",
        ville: "",
        codePostal: "",
        pays: "TN",
      });
    }
  }, [open, societe, nextCode, reset]);

  const theme = watch("theme");
  const statut = watch("statut");
  const email = watch("email");
  const raisonSociale = watch("raisonSociale");
  const rne = watch("rne");
  const tva = watch("tva");

  const aideBouton = isEdit
    ? isDirty
      ? "Modifications non enregistrées"
      : "Aucune modification en attente"
    : !raisonSociale.trim() || !rne.trim() || !tva.trim()
      ? "Raison sociale, RNE et TVA requis"
      : "Prête à être créée";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[540px] flex-col gap-0 overflow-hidden rounded-2xl border-[#E6EBF1] p-0 shadow-[0_30px_70px_-24px_rgba(13,33,66,0.55)] [&>button:last-child]:right-5 [&>button:last-child]:top-[27px] [&>button:last-child]:text-white [&>button:last-child]:opacity-80">
        <div className="flex shrink-0 items-center gap-3.5 bg-[#0D2142] px-5 py-4 pr-14">
          <span
            aria-hidden="true"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-[11px] border text-[15px] font-extrabold",
              raisonSociale.trim() ? "border-[#E8AC4E]/50 bg-[#E8AC4E]/15 text-[#F2C36B]" : "border-dashed border-white/25 bg-white/5 text-white/60",
            )}
          >
            {previewInitials(raisonSociale)}
          </span>
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-[19px] font-bold leading-tight tracking-[-0.01em] text-white">
              {isEdit ? "Modifier la société" : "Ajouter une société"}
            </DialogTitle>
            <DialogDescription className="mt-0.5 truncate text-[13px] text-white/70">
              {isEdit
                ? (societe?.raisonSociale ?? "")
                : "Renseignez les informations de la nouvelle société cliente."}
            </DialogDescription>
          </div>
        </div>

        <form
          id="societe-form"
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit(async (values) => {
            clearErrors("root");
            try {
              await onSubmit(values);
              onOpenChange(false);
            } catch (error) {
              setError("root", {
                message:
                  error instanceof Error
                    ? `${error.message} Vérifiez les informations puis réessayez.`
                    : "Enregistrement impossible. Vérifiez les informations puis réessayez.",
              });
            }
          })}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
            <input type="hidden" {...register("code")} />
            <Rubrique icone={FileText} titre="Identité">
              <Champ id="societe-raison-sociale" label="Raison sociale" requis erreur={errors.raisonSociale?.message}>
                {(classe) => (
                  <Input
                    id="societe-raison-sociale"
                    {...register("raisonSociale")}
                    placeholder="Ex. CAMCONSULT"
                    className={cn(classe, "text-[14px] font-semibold")}
                    aria-invalid={Boolean(errors.raisonSociale)}
                    aria-describedby={errors.raisonSociale ? "societe-raison-sociale-error" : undefined}
                  />
                )}
              </Champ>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Champ id="societe-rne" label="RNE" requis icone={FileText} erreur={errors.rne?.message}>
                  {(classe) => (
                    <Input
                      id="societe-rne"
                      {...register("rne")}
                      placeholder="1234567A"
                      className={classe}
                      aria-invalid={Boolean(errors.rne)}
                      aria-describedby={errors.rne ? "societe-rne-error" : undefined}
                    />
                  )}
                </Champ>
                <Champ id="societe-tva" label="Matricule fiscal (N° TVA)" requis icone={FileText} erreur={errors.tva?.message}>
                  {(classe) => (
                    <Input
                      id="societe-tva"
                      {...register("tva")}
                      placeholder="1234567A/A/M/000"
                      className={classe}
                      aria-invalid={Boolean(errors.tva)}
                      aria-describedby={errors.tva ? "societe-tva-error" : undefined}
                    />
                  )}
                </Champ>
              </div>
            </Rubrique>

            <Rubrique icone={Layers} titre="Classification">
              <div className="space-y-1">
                <p id="societe-theme-label" className="text-[12.5px] font-semibold text-[#334155]">Type de structure</p>
                <div role="radiogroup" aria-labelledby="societe-theme-label" className="flex flex-wrap gap-2 pt-0.5">
                  {THEMES.map((t) => (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={theme === t}
                      disabled={isSubmitting}
                      onClick={() => setValue("theme", t, { shouldDirty: true })}
                      className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3.5 text-[12.5px] font-semibold transition-colors disabled:opacity-50",
                        theme === t
                          ? "border-[#0D2142] bg-[#0D2142] text-white"
                          : "border-[#E2E8F0] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#0D2142]",
                      )}
                    >
                      {theme === t && <Building2 className="size-3.5 text-[#E8AC4E]" aria-hidden="true" />}
                      {t}
                    </button>
                  ))}
                </div>
                {errors.theme?.message && <p role="alert" className="text-[11.5px] text-destructive">{errors.theme.message}</p>}
              </div>
              <div className="grid grid-cols-1 gap-2.5">
                <div className="space-y-1">
                  <p id="societe-statut-label" className="text-[12.5px] font-semibold text-[#334155]">Statut</p>
                  <div role="radiogroup" aria-labelledby="societe-statut-label" className="flex overflow-hidden rounded-[10px] border border-[#E2E8F0]">
                    {STATUTS.map(({ valeur, libelle, icone: Icone, actif }) => (
                      <button
                        key={valeur}
                        type="button"
                        role="radio"
                        aria-checked={statut === valeur}
                        disabled={isSubmitting}
                        onClick={() => setValue("statut", valeur, { shouldDirty: true })}
                        className={cn(
                          "inline-flex h-10 flex-1 items-center justify-center gap-1.5 border-r border-[#E2E8F0] bg-white text-[13px] font-semibold text-[#475569] transition-colors last:border-r-0 hover:text-[#0D2142] disabled:opacity-50",
                          statut === valeur && actif,
                        )}
                      >
                        <Icone className="size-3.5" aria-hidden="true" />
                        {libelle}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Rubrique>

            <Rubrique icone={Phone} titre="Coordonnées">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Champ id="societe-telephone" label="Téléphone" icone={Phone} erreur={errors.telephone?.message}>
                  {(classe) => (
                    <Input
                      id="societe-telephone"
                      {...register("telephone")}
                      type="tel"
                      placeholder="+216 00 00 00 00"
                      className={classe}
                      aria-invalid={Boolean(errors.telephone)}
                      aria-describedby={errors.telephone ? "societe-telephone-error" : undefined}
                    />
                  )}
                </Champ>
                <Champ
                  id="societe-email"
                  label="Email"
                  icone={Mail}
                  erreur={errors.email?.message}
                  lien={
                    email && !errors.email ? (
                      <a
                        href={`mailto:${email}`}
                        aria-label={`Envoyer un email à ${email}`}
                        className="text-[11.5px] font-bold text-primary underline underline-offset-2"
                      >
                        Envoyer un email
                      </a>
                    ) : undefined
                  }
                >
                  {(classe) => (
                    <Input
                      id="societe-email"
                      {...register("email")}
                      type="email"
                      placeholder="contact@societe.tn"
                      className={classe}
                      aria-invalid={Boolean(errors.email)}
                      aria-describedby={errors.email ? "societe-email-error" : undefined}
                    />
                  )}
                </Champ>
              </div>
              <Champ id="societe-adresse" label="Adresse" icone={MapPin} erreur={errors.adresse?.message}>
                {(classe) => (
                  <Input
                    id="societe-adresse"
                    {...register("adresse")}
                    placeholder="N°, rue, code postal, ville"
                    className={classe}
                    aria-invalid={Boolean(errors.adresse)}
                    aria-describedby={errors.adresse ? "societe-adresse-error" : undefined}
                  />
                )}
              </Champ>
              <div className="space-y-3 rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] p-3.5">
              <p className="text-[12.5px] text-[#475569]">Pour la facture électronique (El Fatoora), détaillez aussi l'adresse :</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Champ id="societe-rue" label="Rue" icone={MapPin} erreur={errors.adresseRue?.message}>
                  {(classe) => <Input id="societe-rue" {...register("adresseRue")} placeholder="Rue (35 caractères au plus)" className={classe} />}
                </Champ>
                <Champ id="societe-ville" label="Ville" icone={MapPin} erreur={errors.ville?.message}>
                  {(classe) => <Input id="societe-ville" {...register("ville")} placeholder="Tunis" className={classe} />}
                </Champ>
                <Champ id="societe-cp" label="Code postal" icone={MapPin} erreur={errors.codePostal?.message}>
                  {(classe) => <Input id="societe-cp" {...register("codePostal")} placeholder="1000" className={cn(classe, "font-mono")} />}
                </Champ>
                <Champ id="societe-pays" label="Pays (code)" icone={MapPin} erreur={errors.pays?.message}>
                  {(classe) => <Input id="societe-pays" {...register("pays")} maxLength={2} placeholder="TN" className={cn(classe, "font-mono")} />}
                </Champ>
              </div>
              </div>
            </Rubrique>

            {errors.root?.message && (
              <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errors.root.message}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#EEF2F6] bg-[#F8FAFC] px-5 py-3">
            <span className={cn("mr-auto text-[12.5px]", (isEdit ? isDirty : false) ? "font-bold text-warning" : "text-[#64748B]")}>{aideBouton}</span>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-[10px] border-[#CBD5E1] px-4 text-[13.5px] font-semibold text-[#0D2142]"
            >
              Annuler
            </Button>
            <Button
              type="submit"
              variant="ledger"
              className={cn(
                "h-10 gap-2 rounded-[10px] border-0 bg-gradient-to-b from-[#F2BE5C] to-[#E5A63E] px-4 text-[13.5px] font-bold text-[#0D2142] shadow-[0_10px_22px_-12px_rgba(229,166,62,0.9)] hover:brightness-105",
                !isEdit && (!raisonSociale.trim() || !rne.trim() || !tva.trim()) && "opacity-45 shadow-none",
              )}
              disabled={isSubmitting || (isEdit && !isDirty)}
            >
              {isEdit ? <Save className="size-4" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
              {isSubmitting
                ? isEdit
                  ? "Enregistrement…"
                  : "Création…"
                : isEdit
                  ? "Enregistrer"
                  : "Créer la société"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
