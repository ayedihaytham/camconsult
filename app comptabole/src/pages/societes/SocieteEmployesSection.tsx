import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowLeft,
  AtSign,
  CheckCircle2,
  KeyRound,
  Info,
  Mail,
  Pencil,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  User,
  Users,
  Link2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LienAccesCorps, type LienAcces } from "@/components/common/LienAccesDialog";
import { Switch } from "@/components/common/Switch";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { IDENTIFIANT_RE, suggestIdentifiant } from "@/lib/identifiant";
import { api, ApiError } from "@/lib/api";
import { cn, initials } from "@/lib/utils";
import { useData, useSocieteById, useSocieteEmployes } from "@/store/data";
import type { EmailEnvoi, Employe, EmployePermissions } from "@/types";

const SOC_EMP_PERMS: EmployePermissions = {
  consulterDossiers: true,
  deposerFichiers: false,
  modifierSocietes: false,
  supprimer: false,
  messagerie: true,
};

const emptyDraft = () => ({
  prenom: "",
  nom: "",
  identifiant: "",
  email: "",
  delegue: false,
});

type Draft = ReturnType<typeof emptyDraft>;
type FormMode = { kind: "add" } | { kind: "edit"; employe: Employe } | null;

/**
 * Comptes de la société (responsable, délégués) : l'état du formulaire et du lien d'accès. La fiche de la société l'utilise pour changer
 * de vue DANS LA MÊME CARTE (fiche, nouveau compte, accès créé) au lieu d'empiler des fenêtres.
 */
export function useComptesSociete(societeId: string) {
  const employes = useSocieteEmployes(societeId);
  const societe = useSocieteById(societeId);
  const addEmploye = useData((s) => s.addEmploye);
  const updateEmploye = useData((s) => s.updateEmploye);

  const [mode, setMode] = useState<FormMode>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [identifiantTouched, setIdentifiantTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [lienAcces, setLienAcces] = useState<LienAcces | null>(null);

  const isEdit = mode?.kind === "edit";

  // Propose un identifiant à partir du prénom/nom tant que l'utilisateur n'a
  // pas tapé le sien (création uniquement).
  useEffect(() => {
    if (mode?.kind !== "add" || identifiantTouched) return;
    setDraft((d) => ({ ...d, identifiant: suggestIdentifiant(d.prenom, d.nom) }));
  }, [mode, identifiantTouched, draft.prenom, draft.nom]);

  function openAdd() {
    setDraft(emptyDraft());
    setIdentifiantTouched(false);
    setError(null);
    setMode({ kind: "add" });
  }

  function openEdit(e: Employe) {
    setDraft({
      prenom: e.prenom,
      nom: e.nom,
      identifiant: e.identifiant,
      email: e.email ?? "",
      delegue: Boolean(e.delegue),
    });
    setIdentifiantTouched(true);
    setError(null);
    setMode({ kind: "edit", employe: e });
  }

  function validate(): string | null {
    if (draft.prenom.trim().length < 2 || draft.nom.trim().length < 2)
      return "Prénom et nom requis.";
    const identifiant = draft.identifiant.trim();
    if (identifiant.length < 3) return "Identifiant : 3 caractères minimum.";
    if (!IDENTIFIANT_RE.test(identifiant))
      return "Identifiant : minuscules, chiffres, points ou tirets uniquement — doit commencer par une lettre.";
    const email = draft.email.trim();
    if (!email) return "Email requis.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Email invalide.";
    return null;
  }

  async function submit() {
    setError(null);
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    const prenom = draft.prenom.trim();
    const nom = draft.nom.trim();
    const identifiant = draft.identifiant.trim();
    const email = draft.email.trim();
    setBusy(true);
    try {
      if (mode?.kind === "edit") {
        await updateEmploye(mode.employe.id, {
          prenom,
          nom,
          identifiant,
          email,
          delegue: draft.delegue,
        });
        toast.success("Compte modifié", { description: `${prenom} ${nom}` });
      } else {
        const cree = await addEmploye({
          prenom,
          nom,
          identifiant,
          type: "Assistant",
          role: "societe_employe",
          societeId,
          email,
          statut: "actif",
          societesAssignees: [],
          permissions: SOC_EMP_PERMS,
          delegue: draft.delegue,
        });
        toast.success(draft.delegue ? "Délégué ajouté" : "Responsable ajouté", { description: `${prenom} ${nom}` });
        if (cree?.lienAcces) setLienAcces({ nom: `${prenom} ${nom}`, lien: cree.lienAcces, emailEnvoi: cree.emailEnvoi, but: "activation" });
      }
      setMode(null);
    } catch (err) {
      // Le store affiche déjà le message du serveur ; on garde le formulaire ouvert.
      setError(
        err instanceof ApiError ? err.message : "Impossible d'enregistrer ce compte.",
      );
    } finally {
      setBusy(false);
    }
  }

  /** Émet un lien d'accès à usage unique (activation ou nouveau mot de passe), l'envoie par email si possible et l'affiche une fois. */
  async function envoyerAcces(e: Employe) {
    setEnvoiEnCours(true);
    try {
      const r = await api.post<{ emailEnvoi: EmailEnvoi; lienAcces: string; but: "activation" | "reset" }>(`/employes/${e.id}/envoyer-acces`);
      setLienAcces({ nom: `${e.prenom} ${e.nom}`, lien: r.lienAcces, emailEnvoi: r.emailEnvoi, but: r.but });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Lien d'accès impossible.");
    } finally {
      setEnvoiEnCours(false);
    }
  }

  const modifie =
    mode?.kind === "edit"
      ? draft.prenom !== mode.employe.prenom ||
        draft.nom !== mode.employe.nom ||
        draft.identifiant !== mode.employe.identifiant ||
        draft.email !== (mode.employe.email ?? "") ||
        draft.delegue !== Boolean(mode.employe.delegue)
      : true;

  return {
    employes,
    societe,
    mode,
    isEdit,
    draft,
    setDraft,
    identifiantTouched,
    setIdentifiantTouched,
    error,
    busy,
    envoiEnCours,
    lienAcces,
    setLienAcces,
    openAdd,
    openEdit,
    fermerFormulaire: () => setMode(null),
    /** À la fermeture de la carte : on repart de la fiche (ni formulaire, ni lien d'accès restés ouverts). */
    reinitialiser: () => {
      setMode(null);
      setLienAcces(null);
      setError(null);
    },
    submit,
    envoyerAcces,
    modifie,
    probleme: mode ? validate() : null,
    /** Vue de la carte : la fiche, le formulaire d'un compte, ou l'accès créé. */
    vue: (lienAcces ? "acces" : mode ? "compte" : "fiche") as "fiche" | "compte" | "acces",
  };
}

export type ComptesSociete = ReturnType<typeof useComptesSociete>;

/** Liste des responsables et délégués, avec « Ajouter » (ouvre le formulaire dans la même carte). */
export function SocieteEmployesSection({ comptes, peutSupprimer = true, videMasque = false }: { comptes: ComptesSociete; peutSupprimer?: boolean; /** Le cadre « Pour démarrer » guide déjà : pas d'encadré « Aucun compte ». */ videMasque?: boolean }) {
  const { employes, openAdd, openEdit, envoyerAcces } = comptes;
  const updateEmploye = useData((s) => s.updateEmploye);
  const deleteEmployes = useData((s) => s.deleteEmployes);
  const [toDelete, setToDelete] = useState<Employe | null>(null);

  const responsables = employes.filter((e) => !e.delegue);
  const delegues = employes.filter((e) => e.delegue);

  return (
    <section className="overflow-hidden rounded-xl border border-[#E6EBF1] bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-[#EEF2F6] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#F1F5F9] text-[#0D2142]" aria-hidden="true"><Users className="size-4" /></span>
          <div className="min-w-0">
            <h4 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
              Responsables et délégués
              <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11.5px] font-semibold tracking-normal text-[#0D2142]">{employes.length}</span>
            </h4>
            <p className="mt-0.5 text-[11.5px] text-[#64748B]">Les responsables donnent les tâches aux délégués.</p>
          </div>
        </div>
        <Button size="sm" className="h-8 shrink-0 gap-1 rounded-lg bg-[#0D2142] px-3 text-[12.5px] font-bold text-white hover:bg-[#17325C] max-sm:h-10" onClick={openAdd}>
          <Plus className="size-3.5" aria-hidden="true" />
          Ajouter
        </Button>
      </div>

      {employes.length === 0 && !videMasque && (
        <div className="flex flex-col items-center gap-2 px-4 py-4 text-center">
          <p className="text-[12.5px] text-[#475569]">Aucun responsable ni délégué assigné pour le moment.</p>
          <Button type="button" variant="outline" className="h-8 rounded-lg border-[#E2E8F0] px-3 text-[12.5px] font-semibold text-[#0D2142]" onClick={openAdd}>
            Ajouter un responsable
          </Button>
        </div>
      )}

      {[...responsables, ...delegues].length > 0 && (
        <ul className="divide-y divide-[#EEF2F6]" aria-label="Responsables et délégués">
          {[...responsables, ...delegues].map((e) => {
            const actif = e.statut === "actif";
            return (
              <li key={e.id} className="bg-white">
                <div className="flex items-center gap-2.5 px-4 py-2.5">
                  <span className="relative grid size-9 shrink-0 place-items-center rounded-[10px] bg-[#EEF2F6] text-[12.5px] font-extrabold text-[#0D2142]">
                    {initials(`${e.prenom} ${e.nom}`)}
                    <span
                      className={cn(
                        "absolute -bottom-px -right-px size-2.5 rounded-full border-2 border-card",
                        actif ? "bg-success" : "bg-muted-foreground/50",
                      )}
                      aria-hidden="true"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="truncate text-[13.5px] font-semibold text-[#0D2142]">{e.prenom} {e.nom}</p>
                      <span className="shrink-0 rounded-md bg-[#0D2142] px-1.5 py-px text-[11px] font-bold text-white">
                        {e.delegue ? "Délégué" : "Responsable"}
                      </span>
                    </div>
                    <p className="mt-0.5 break-all text-[12px] text-[#64748B]">
                      {e.identifiant}
                      {e.email ? ` · ${e.email}` : ""}
                    </p>
                    {e.doitChangerMotDePasse && (
                      <span className="mt-1 inline-flex items-center gap-1.5 rounded bg-warning/10 px-2 py-0.5 text-[11.5px] font-bold text-warning">
                        <AlertCircle className="size-3.5" aria-hidden="true" />
                        Doit changer son mot de passe
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F1F5F9] bg-[#F8FAFC] px-4 py-1.5">
                  <div className="mr-auto flex items-center gap-2 text-[12.5px] font-bold text-foreground">
                    <Switch
                      checked={actif}
                      onCheckedChange={(on) =>
                        updateEmploye(e.id, { statut: on ? "actif" : "inactif" })
                      }
                      label={actif ? `Désactiver ${e.prenom}` : `Activer ${e.prenom}`}
                    />
                    {actif ? "Actif" : "Inactif"}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 px-2.5 text-xs font-semibold shadow-none max-sm:h-10"
                    onClick={() => openEdit(e)}
                    aria-label={`Modifier ${e.prenom} ${e.nom}`}
                  >
                    <Pencil className="size-3.5" aria-hidden="true" />
                    Modifier
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 gap-1.5 px-2.5 text-xs font-semibold shadow-none max-sm:h-10"
                    onClick={() => void envoyerAcces(e)}
                    aria-label={`Lien d'accès de ${e.prenom}`}
                  >
                    <KeyRound className="size-3.5" aria-hidden="true" />
                    Lien d'accès
                  </Button>
                  {peutSupprimer && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 border-destructive/30 px-2.5 text-xs font-semibold text-destructive shadow-none hover:bg-destructive/10 hover:text-destructive max-sm:h-10"
                      onClick={() => setToDelete(e)}
                      aria-label={`Supprimer ${e.prenom} ${e.nom}`}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Supprimer
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={toDelete?.delegue ? "Supprimer ce délégué ?" : "Supprimer ce responsable ?"}
        description={
          <>
            Le compte de{" "}
            <span className="font-medium text-foreground">
              {toDelete ? `${toDelete.prenom} ${toDelete.nom}` : ""}
            </span>{" "}
            sera supprimé et perdra l'accès aux documents partagés.
          </>
        }
        confirmLabel="Supprimer"
        onConfirm={() => {
          if (toDelete) deleteEmployes([toDelete.id]);
          setToDelete(null);
        }}
      />
    </section>
  );
}

/** Fil d'étapes de l'ajout : 1 Compte, 2 Accès. */
function FilEtapes({ etape }: { etape: 1 | 2 }) {
  const pastille = (n: 1 | 2, libelle: string) => {
    const fait = etape > n;
    const actuel = etape === n;
    return (
      <span className={cn("flex items-center gap-1.5 text-[12.5px] font-bold", actuel ? "text-[#0D2142]" : fait ? "text-[#059669]" : "text-[#94A3B8]")}>
        <i className={cn("grid size-[22px] place-items-center rounded-full border-2 text-[11px] not-italic", actuel ? "border-[#0D2142] bg-[#0D2142] text-white" : fait ? "border-[#10B981] bg-[#10B981] text-white" : "border-[#CBD5E1] bg-white")}>
          {fait ? "✓" : n}
        </i>
        {libelle}
      </span>
    );
  };
  return (
    <div className="-mx-5 -mt-4 mb-1 flex items-center gap-3 border-b border-[#EEF2F6] bg-[#F8FAFC] px-5 py-2.5" aria-label={`Étape ${etape} sur 2`}>
      {pastille(1, "Compte")}
      <hr className="flex-1 border-t-2 border-[#E2E8F0]" />
      {pastille(2, "Accès")}
    </div>
  );
}

/** En-tête commun des vues « compte » et « accès » : retour à la fiche, titre, société. */
function EnteteVue({ onRetour, titre, sousTitre, avatar }: { onRetour?: () => void; titre: string; sousTitre: React.ReactNode; avatar?: React.ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-3 bg-[#0D2142] px-5 py-4 pr-14">
      {onRetour && (
        <button
          type="button"
          onClick={onRetour}
          aria-label="Retour à la fiche"
          className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-white/15 bg-white/10 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
        </button>
      )}
      {avatar}
      <div className="min-w-0 flex-1">
        <DialogTitle className="text-[18px] font-bold leading-tight tracking-[-0.01em] text-white">{titre}</DialogTitle>
        <DialogDescription className="mt-0.5 truncate text-[12.5px] text-white/75">{sousTitre}</DialogDescription>
      </div>
    </div>
  );
}

/** Vue « nouveau compte » / « modifier le compte » : le formulaire, dans la même carte que la fiche. */
export function CompteFormVue({ comptes }: { comptes: ComptesSociete }) {
  const { mode, isEdit, draft, setDraft, identifiantTouched, setIdentifiantTouched, error, busy, envoiEnCours, societe, modifie, probleme, submit, envoyerAcces, fermerFormulaire } = comptes;
  const roleLabel = draft.delegue ? "délégué" : "responsable";

  return (
    <>
      <EnteteVue
        onRetour={busy ? undefined : fermerFormulaire}
        titre={isEdit ? `Modifier le ${roleLabel}` : draft.delegue ? "Nouveau délégué" : "Nouveau responsable"}
        sousTitre={
          isEdit
            ? `${`${draft.prenom} ${draft.nom}`.trim()}${societe ? ` · ${societe.raisonSociale}` : ""}`
            : societe
              ? <>Société · <b className="font-bold text-white">{societe.raisonSociale}</b></>
              : "Informations du compte de la société."
        }
        avatar={
          <span
            aria-hidden="true"
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-[10px] text-[14px] font-extrabold max-sm:hidden",
              draft.prenom.trim() || draft.nom.trim()
                ? "bg-gradient-to-b from-[#F2BE5C] to-[#E5A63E] text-[#0D2142]"
                : "border border-dashed border-white/30 bg-white/10 text-white/70",
            )}
          >
            {draft.prenom.trim() || draft.nom.trim() ? initials(`${draft.prenom} ${draft.nom}`) : "··"}
          </span>
        }
      />

      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(ev) => {
          ev.preventDefault();
          void submit();
        }}
      >
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {!isEdit && <FilEtapes etape={1} />}

          <section className="space-y-2.5">
            <h3 id="emp-role-titre" className="flex items-center gap-2.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Rôle
            </h3>
            <div role="radiogroup" aria-labelledby="emp-role-titre" className="grid grid-cols-2 gap-3">
              {[
                { value: false, label: "Responsable", hint: "Donne les tâches", Icone: ShieldCheck },
                { value: true, label: "Délégué", hint: "Reçoit les tâches", Icone: Users },
              ].map((o) => {
                const selected = draft.delegue === o.value;
                return (
                  <button
                    key={o.label}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDraft((d) => ({ ...d, delegue: o.value }))}
                    className={cn(
                      "grid grid-cols-[36px_1fr] items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors",
                      selected
                        ? "border-[#0D2142] bg-[#F5F8FD] shadow-[0_0_0_1px_#0D2142]"
                        : "border-[#E2E8F0] bg-white hover:border-[#CBD5E1]",
                    )}
                  >
                    <span className={cn("grid size-9 place-items-center rounded-[10px]", selected ? "bg-[#0D2142] text-[#E8AC4E]" : "bg-[#F1F5F9] text-[#64748B]")}>
                      <o.Icone className="size-4" aria-hidden="true" />
                    </span>
                    <span>
                      <span className="block text-[13.5px] font-bold text-[#0D2142]">{o.label}</span>
                      <span className="block text-[12px] text-[#64748B]">{o.hint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
              <User className="size-4" aria-hidden="true" />
              Identité
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="emp-prenom" className="text-[12px] font-semibold text-[#334155]">
                  Prénom <span className="text-[#E11D48]" aria-hidden="true">*</span>
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                  <Input
                    id="emp-prenom"
                    autoFocus
                    value={draft.prenom}
                    onChange={(ev) => setDraft((d) => ({ ...d, prenom: ev.target.value }))}
                    placeholder="Prénom"
                    className="h-9 rounded-[10px] border-[#E2E8F0] bg-white pl-9 text-[13px] text-[#0D2142] shadow-none placeholder:text-[#94A3B8] focus-visible:border-[#0D2142] focus-visible:ring-2 focus-visible:ring-[#0D2142]/10 focus-visible:ring-offset-0"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="emp-nom" className="text-[12px] font-semibold text-[#334155]">
                  Nom <span className="text-[#E11D48]" aria-hidden="true">*</span>
                </Label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                  <Input
                    id="emp-nom"
                    value={draft.nom}
                    onChange={(ev) => setDraft((d) => ({ ...d, nom: ev.target.value }))}
                    placeholder="Nom"
                    className="h-9 rounded-[10px] border-[#E2E8F0] bg-white pl-9 text-[13px] text-[#0D2142] shadow-none placeholder:text-[#94A3B8] focus-visible:border-[#0D2142] focus-visible:ring-2 focus-visible:ring-[#0D2142]/10 focus-visible:ring-offset-0"
                  />
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
              <Link2 className="size-4" aria-hidden="true" />
              Connexion
            </h3>
            <div className="space-y-1">
              <Label htmlFor="emp-identifiant" className="text-[12px] font-semibold text-[#334155]">
                Identifiant <span className="text-[#E11D48]" aria-hidden="true">*</span>
              </Label>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                <Input
                  id="emp-identifiant"
                  value={draft.identifiant}
                  onChange={(ev) => {
                    setIdentifiantTouched(true);
                    setDraft((d) => ({ ...d, identifiant: ev.target.value }));
                  }}
                  placeholder="prenom.nom"
                  className="h-9 rounded-[10px] font-mono border-[#E2E8F0] bg-white pl-9 text-[13px] text-[#0D2142] shadow-none placeholder:text-[#94A3B8] focus-visible:border-[#0D2142] focus-visible:ring-2 focus-visible:ring-[#0D2142]/10 focus-visible:ring-offset-0"
                />
              </div>
              <p className="flex items-start gap-1.5 text-[11.5px] text-[#64748B]">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                {isEdit
                  ? `C'est avec cet identifiant que ${draft.prenom || "la personne"} se connecte — prévenez-la s'il change.`
                  : !identifiantTouched
                    ? "Proposé à partir du prénom et du nom — modifiable."
                    : "Minuscules, chiffres, points ou tirets uniquement — doit commencer par une lettre."}
              </p>
            </div>

            {!isEdit && (
              <p className="flex items-start gap-2.5 rounded-[10px] border border-[#E6EBF1] bg-[#F8FAFC] px-3 py-2 text-[12.5px] leading-relaxed text-[#334155]">
                <Info className="mt-0.5 size-4 shrink-0 text-[#0D2142]" aria-hidden="true" />
                À l'enregistrement, un lien d'accès à usage unique est créé : {draft.prenom || "la personne"} choisit elle-même son mot de passe.
              </p>
            )}

            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="emp-email" className="text-[12px] font-semibold text-[#334155]">
                  Email <span className="text-[#E11D48]" aria-hidden="true">*</span>
                </Label>
                {mode?.kind === "edit" && draft.email.trim() === mode.employe.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()) && (
                  <button
                    type="button"
                    disabled={envoiEnCours}
                    onClick={() => void envoyerAcces(mode.employe)}
                    className="inline-flex items-center gap-1 text-[11.5px] font-bold text-primary underline underline-offset-2 disabled:opacity-50"
                  >
                    <Mail className="size-3.5" aria-hidden="true" />
                    {envoiEnCours ? "Création du lien…" : "Lien d'accès"}
                  </button>
                )}
              </div>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                <Input
                  id="emp-email"
                  type="email"
                  required
                  value={draft.email}
                  onChange={(ev) => setDraft((d) => ({ ...d, email: ev.target.value }))}
                  placeholder="prenom@societe.tn"
                  className="h-9 rounded-[10px] border-[#E2E8F0] bg-white pl-9 text-[13px] text-[#0D2142] shadow-none placeholder:text-[#94A3B8] focus-visible:border-[#0D2142] focus-visible:ring-2 focus-visible:ring-[#0D2142]/10 focus-visible:ring-offset-0"
                />
              </div>
            </div>
          </section>

          {error && (
            <p role="alert" className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2.5 border-t border-[#EEF2F6] bg-[#F8FAFC] px-5 py-3 max-sm:flex-col-reverse max-sm:items-stretch [&>button]:max-sm:h-12">
          <span className={cn("mr-auto text-[12.5px] max-sm:mr-0 max-sm:text-center", isEdit ? (modifie || probleme ? "font-semibold text-[#C2410C]" : "text-[#64748B]") : probleme ? "font-semibold text-[#C2410C]" : "text-[#64748B]")}>
            {isEdit
              ? modifie
                ? (probleme ?? "Modifications non enregistrées")
                : "Aucune modification en attente"
              : (probleme ?? "Prêt à être ajouté")}
          </span>
          <Button type="button" variant="outline" disabled={busy} onClick={fermerFormulaire} className="h-9 rounded-[10px] border-[#CBD5E1] px-4 text-[13px] font-semibold text-[#0D2142]">
            Annuler
          </Button>
          <Button
            type="submit"
            variant="ledger"
            className={cn(
              "h-9 gap-1.5 rounded-[10px] border-0 px-4 text-[13px] font-bold",
              probleme && !isEdit ? "bg-[#E2E8F0] text-[#94A3B8] shadow-none hover:bg-[#E2E8F0]" : "bg-gradient-to-b from-[#F2BE5C] to-[#E5A63E] text-[#0D2142] shadow-[0_10px_22px_-12px_rgba(229,166,62,0.9)] hover:brightness-105",
            )}
            disabled={busy || (isEdit && !modifie)}
          >
            {isEdit ? <Save className="size-4" aria-hidden="true" /> : <Plus className={cn("size-4", probleme && !isEdit && "text-[#E8AC4E]")} aria-hidden="true" />}
            {isEdit ? "Enregistrer" : draft.delegue ? "Ajouter le délégué" : "Ajouter le responsable"}
          </Button>
        </div>
      </form>
    </>
  );
}

/** Vue « accès créé » : le lien à usage unique, dans la même carte (remplace la fenêtre qui s'ouvrait par-dessus). */
export function AccesCreeVue({ comptes }: { comptes: ComptesSociete }) {
  const { lienAcces: acces, setLienAcces, openAdd, societe, mode } = comptes;
  if (!acces) return null;
  const creation = acces.but !== "reset" && mode === null;
  return (
    <>
      <EnteteVue
        onRetour={() => setLienAcces(null)}
        titre={acces.but === "reset" ? "Nouveau mot de passe" : "Accès créé"}
        sousTitre={societe ? `Société ${societe.raisonSociale}` : acces.nom}
      />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
        {creation && <FilEtapes etape={2} />}
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-success/10 text-success">
            <CheckCircle2 className="size-6" aria-hidden="true" />
          </span>
          <p className="text-[13.5px] text-foreground">
            {acces.but === "reset" ? (
              <>Nouveau lien pour <b>{acces.nom}</b>.</>
            ) : (
              <><b>{acces.nom}</b> est ajouté. Il ouvre ce lien et choisit lui-même son mot de passe.</>
            )}
          </p>
          <p className="text-xs text-muted-foreground">
            Le lien ne fonctionne qu'une fois et expire ({acces.but === "reset" ? "24 heures" : "72 heures"}).
          </p>
        </div>
        <LienAccesCorps acces={acces} />
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/40 px-[18px] py-3 max-sm:flex-col-reverse max-sm:items-stretch [&>button]:max-sm:h-12">
        {creation && (
          <Button
            type="button"
            variant="outline"
            className="mr-auto gap-2 max-sm:mr-0"
            onClick={() => {
              setLienAcces(null);
              openAdd();
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Ajouter un autre
          </Button>
        )}
        <Button type="button" variant="ledger" onClick={() => setLienAcces(null)}>
          Terminer
        </Button>
      </div>
    </>
  );
}
