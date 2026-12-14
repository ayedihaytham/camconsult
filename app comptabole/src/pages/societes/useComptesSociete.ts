import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { LienAcces } from "@/lib/lienAcces";
import { IDENTIFIANT_RE, suggestIdentifiant } from "@/lib/identifiant";
import { api, ApiError } from "@/lib/api";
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
