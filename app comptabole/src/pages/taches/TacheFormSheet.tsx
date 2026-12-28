import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useCollaborateurs, useSocietes } from "@/store/data";
import { TACHE_MODULE_LABELS } from "@/types";
import type { Employe, Tache, TacheModule } from "@/types";
import { taskPlanningError } from "../../../shared/taskPlanning.js";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import "./tache-fiche.css";

const NONE = "__none__";
export const TITRE_MAX = 80;
const MODULES = [NONE, ...(Object.keys(TACHE_MODULE_LABELS) as TacheModule[])];

/** AAAA-MM-JJ en heure locale (le champ date du navigateur). */
export const jourLocal = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export const RACCOURCIS_DATES = [
  { label: "Une semaine", jours: 6 },
  { label: "Deux semaines", jours: 13 },
  { label: "Un mois", jours: 29 },
];

/** « 7 jours, jusqu'au ven. 12 déc. » entre deux dates AAAA-MM-JJ, fin comprise. */
export function resumePrevu(debut: string, fin: string): string {
  const n = Math.round((new Date(`${fin}T12:00:00`).getTime() - new Date(`${debut}T12:00:00`).getTime()) / 86_400_000) + 1;
  const jour = new Date(`${fin}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" });
  return n === 1 ? `Un seul jour, le ${jour}` : `${n} jours, jusqu'au ${jour}`;
}

export const tacheFormSchema = z.object({
  titre: z.string().trim().min(2, "Écrivez un titre d'au moins deux caractères."),
  description: z.string(),
  societeId: z.string().uuid("Choisissez la société concernée."),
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
  /** Personnes proposées dans « Confiée à » (défaut : équipe du cabinet). */
  assignees?: Employe[];
  /** Société imposée (responsable de société) : le choix de la société est masqué. */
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

/**
 * Créer ou modifier une tâche : une fiche bristol vierge posée sur la table (docs/taches-boite-a-fiches.md). Mêmes champs, mêmes règles
 * qu'avant : le titre et la société sont requis ; les dates prévues vont par paire (shared/taskPlanning.js) et ne créent pas d'échéance.
 */
export function TacheFormSheet({ open, onOpenChange, tache, defaultSocieteId, assignees, lockedSocieteId, initial, onSubmit }: Props) {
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
  const manque = [titre.trim().length < 2 && "un titre", !societeId && "la société"].filter(Boolean) as string[];
  const formulaireValide = manque.length === 0 && !planningError;
  const aide = formulaireValide ? "Prête à ranger dans la boîte." : manque.length ? `Il manque ${manque.join(" et ")}.` : "Corrigez les dates prévues.";
  const erreurDates = errors.debutPrevu?.message || errors.finPrevue?.message;

  const fermer = (next: boolean) => {
    if (!next && isSubmitting) return;
    onOpenChange(next);
  };
  const viderDates = () => {
    setValue("debutPrevu", "", { shouldDirty: true });
    setValue("finPrevue", "", { shouldDirty: true });
    clearErrors(["debutPrevu", "finPrevue"]);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={fermer}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="tf-voile" />
        <DialogPrimitive.Content
          className="tf"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            document.getElementById("tache-titre")?.focus();
          }}
        >
          <form
            noValidate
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
            <header className="tf-tete">
              <DialogPrimitive.Title>{isEdit ? "Modifier la fiche" : "Nouvelle fiche"}</DialogPrimitive.Title>
              <DialogPrimitive.Description>
                {isEdit
                  ? "Le contenu, la société, la personne ou les dates prévues."
                  : lockedSocieteId
                    ? "Une tâche précise, confiée à un délégué de votre société."
                    : "Une tâche précise, pour une société, confiée à quelqu'un de l'équipe."}
              </DialogPrimitive.Description>
            </header>

            <div className="tf-corps">
              <div className="tf-champ tf-champ--titre">
                <label htmlFor="tache-titre">Titre</label>
                <input
                  id="tache-titre"
                  {...register("titre")}
                  disabled={isSubmitting}
                  maxLength={TITRE_MAX}
                  autoComplete="off"
                  aria-required="true"
                  aria-invalid={Boolean(errors.titre)}
                  aria-describedby={errors.titre ? "tache-titre-erreur" : undefined}
                  placeholder="Contrôler la déclaration TVA de novembre"
                />
                {errors.titre?.message && (
                  <p id="tache-titre-erreur" className="tf-erreur" role="alert">
                    {errors.titre.message}
                  </p>
                )}
              </div>

              <div className="tf-ligne">
                {!lockedSocieteId && (
                  <div className="tf-champ">
                    <label htmlFor="tache-societe">Société</label>
                    <ChoixTable
                      id="tache-societe"
                      value={societeId}
                      onChange={(v) => setValue("societeId", v, { shouldDirty: true, shouldValidate: Boolean(errors.societeId) })}
                      placeholder="Choisir une société"
                      options={societes.map((s) => ({ value: s.id, label: s.raisonSociale }))}
                      disabled={isSubmitting || societes.length === 0}
                      aria-required
                      aria-invalid={Boolean(errors.societeId)}
                      aria-describedby={errors.societeId ? "tache-societe-erreur" : societes.length === 0 ? "tache-societe-aide" : undefined}
                    />
                    {errors.societeId?.message && (
                      <p id="tache-societe-erreur" className="tf-erreur" role="alert">
                        {errors.societeId.message}
                      </p>
                    )}
                    {societes.length === 0 && (
                      <p id="tache-societe-aide" className="tf-aide">
                        Ajoutez d'abord une société.
                      </p>
                    )}
                  </div>
                )}
                <div className="tf-champ">
                  <label htmlFor="tache-assigne">Confiée à</label>
                  <ChoixTable
                    id="tache-assigne"
                    value={assigneId}
                    onChange={(v) => setValue("assigneId", v, { shouldDirty: true })}
                    options={[{ value: NONE, label: "Personne pour l'instant" }, ...collaborateurs.map((c) => ({ value: c.id, label: `${c.prenom} ${c.nom}` }))]}
                    disabled={isSubmitting}
                    aria-describedby={lockedSocieteId && collaborateurs.length === 0 ? "tache-assigne-aide" : undefined}
                  />
                  {lockedSocieteId && collaborateurs.length === 0 && (
                    <p id="tache-assigne-aide" className="tf-aide">
                      Aucun délégué dans votre société : le cabinet peut en ajouter depuis la fiche société.
                    </p>
                  )}
                </div>
              </div>

              <div className="tf-champ">
                <label htmlFor="tache-description">Précisions</label>
                <textarea id="tache-description" {...register("description")} disabled={isSubmitting} rows={4} placeholder="Ce qu'il faut faire, les pièces à regarder…" />
              </div>

              <fieldset className="tf-groupe" disabled={isSubmitting}>
                <legend>Module</legend>
                <div className="tf-tampons">
                  {MODULES.map((m) => (
                    <label key={m} className="tf-tampon">
                      <input type="radio" name="tache-module" value={m} checked={module === m} onChange={() => setModule(m)} />
                      <span>{m === NONE ? "Aucun" : TACHE_MODULE_LABELS[m as TacheModule]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset className="tf-groupe tf-dates" disabled={isSubmitting} aria-describedby="tache-dates-aide">
                <legend>Dates prévues</legend>
                <p id="tache-dates-aide" className="tf-aide">
                  Facultatives. Elles organisent le travail ; elles ne créent pas d'échéance.
                </p>
                <div className="tf-raccourcis">
                  {RACCOURCIS_DATES.map((r) => (
                    <button
                      key={r.label}
                      type="button"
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
                  {(debutPrevu || finPrevue) && (
                    <button type="button" className="tf-effacer" onClick={viderDates}>
                      Effacer les dates
                    </button>
                  )}
                </div>
                <div className="tf-ligne tf-ligne--dates">
                  <div className="tf-champ">
                    <label htmlFor="tache-debut">Du</label>
                    <input id="tache-debut" type="date" {...register("debutPrevu")} aria-invalid={Boolean(errors.debutPrevu)} aria-describedby={erreurDates ? "tache-dates-erreur" : undefined} />
                  </div>
                  <div className="tf-champ">
                    <label htmlFor="tache-fin">Au</label>
                    <input id="tache-fin" type="date" {...register("finPrevue")} aria-invalid={Boolean(errors.finPrevue)} aria-describedby={erreurDates ? "tache-dates-erreur" : undefined} />
                  </div>
                </div>
                {debutPrevu && finPrevue && !planningError && <p className="tf-duree">{resumePrevu(debutPrevu, finPrevue)}</p>}
                {erreurDates && (
                  <p id="tache-dates-erreur" className="tf-erreur" role="alert">
                    {erreurDates}
                  </p>
                )}
              </fieldset>
            </div>

            <footer className="tf-pied">
              {submitError && (
                <p className="tf-echec" role="alert">
                  {submitError}
                </p>
              )}
              <span className="tf-etat" aria-live="polite">
                {aide}
              </span>
              <DialogPrimitive.Close type="button" className="tf-bouton" disabled={isSubmitting}>
                Annuler
              </DialogPrimitive.Close>
              <button type="submit" className="tf-bouton is-encre" disabled={isSubmitting || !formulaireValide}>
                {isSubmitting ? "Enregistrement…" : isEdit ? "Enregistrer la fiche" : "Créer la fiche"}
              </button>
            </footer>
          </form>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
