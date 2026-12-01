import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, AtSign, Briefcase, Building2, CalendarDays, Check, ChevronRight, CircleCheck, CircleX, Clock, Copy, Eye, Info, KeyRound, Mail, Monitor, MonitorOff,
  PauseCircle, Pencil, RotateCcw, Search, ShieldCheck, Sparkles, Trash2, Users, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { STATUT_LABELS } from "@/components/common/badges";
import { ListeAppareils } from "@/components/auth/AppareilsConnectes";
import type { LienAcces } from "@/components/common/LienAccesDialog";
import { listerSessionsEmploye, revoquerSessionEmploye, revoquerToutesSessionsEmploye } from "@/lib/appareils";
import { cn, formatDate, initials } from "@/lib/utils";
import { employeNomComplet } from "@/data/employes";
import { defaultPermissions, PERMISSION_LABELS } from "@/store/data";
import type { Employe, EmployePermissions, EmployeType, PermissionKey, Societe, Statut } from "@/types";
import { employeSchema, type EmployeFormValues } from "./EmployeFormSheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const PASTILLE: Record<Statut, { classe: string; icone: ComponentType<{ className?: string }> }> = {
  actif: { classe: "bg-[#D1FAE5] text-[#047857]", icone: CircleCheck },
  en_attente: { classe: "bg-[#FEF3C7] text-[#B45309]", icone: Clock },
  inactif: { classe: "bg-white/15 text-white", icone: PauseCircle },
};
const POINT: Record<Statut, string> = { actif: "bg-[#10B981]", en_attente: "bg-[#F59E0B]", inactif: "bg-[#94A3B8]" };
const ROLES: Record<string, string> = { admin: "Administrateur", collaborateur: "Collaborateur", societe_employe: "Compte société" };
const TEINTE_TYPE: Record<string, string> = {
  Comptable: "bg-[#F1F5F9] text-[#0D2142]",
  Assistant: "bg-[#E0F2FE] text-[#0369A1]",
  Stagiaire: "bg-[#ECFDF5] text-[#047857]",
  "Gestionnaire de paie": "bg-[#F3E8FF] text-[#7E22CE]",
};
const PERMISSION_HINTS: Record<PermissionKey, string> = {
  consulterDossiers: "Lecture de l'arborescence documentaire",
  deposerFichiers: "Ajout de documents dans les dossiers",
  modifierSocietes: "Édition des informations clients",
  supprimer: "Suppression de dossiers et de fichiers",
  messagerie: "Échanges avec le responsable",
};
const PERMISSIONS: PermissionKey[] = ["consulterDossiers", "deposerFichiers", "modifierSocietes", "supprimer", "messagerie"];
const ETAT_EMAIL: Record<string, string> = {
  envoye: "Le lien a aussi été envoyé par email à la personne.",
  smtp: "L'envoi d'emails n'est pas configuré sur le serveur : transmettez le lien vous-même.",
  sans_email: "Ce compte n'a pas d'adresse email : transmettez le lien vous-même.",
  echec: "L'email n'a pas pu être envoyé : transmettez le lien vous-même.",
};

type Vue = "tableau" | "fiche" | "acces" | "lien" | "appareils" | "modifier";
const TYPES: EmployeType[] = ["Comptable", "Assistant", "Stagiaire", "Gestionnaire de paie"];

/** Case d'un champ du formulaire « Modifier » : point or, libellé en capitales, valeur dessous. */
function CaseChamp({ libelle, erreur, children, htmlFor }: { libelle: string; erreur?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className={cn("block rounded-xl border bg-white px-4 py-2.5 focus-within:border-[#0D2142]", erreur ? "border-[#FCA5A5]" : "border-[#E6EBF1]")}>
        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B]"><i className="size-1.5 rounded-full bg-[#E5A63E]" aria-hidden="true" />{libelle}</span>
        {children}
      </label>
      {erreur && <p role="alert" className="mt-1 px-1 text-[12px] text-[#DC2626]">{erreur}</p>}
    </div>
  );
}
const champTexte = "mt-0.5 w-full bg-transparent text-[14.5px] font-semibold text-[#0D2142] outline-none";
const champSelect = "mt-0.5 h-auto w-full border-0 bg-transparent p-0 text-[14.5px] font-semibold text-[#0D2142] shadow-none focus:ring-0 focus:ring-offset-0";

const copier = (valeur: string, libelle: string) =>
  void navigator.clipboard?.writeText(valeur).then(() => toast.success(`${libelle} copié`)).catch(() => toast.error("Copie impossible"));

/** Carte blanche d'une vue : en-tête (icône, titre, sous-titre, pastilles), corps et pied. */
function Panneau({ icone: Icone, titre, sousTitre, pastilles, children, pied }: { icone: ComponentType<{ className?: string }>; titre: string; sousTitre: string; pastilles?: ReactNode; children: ReactNode; pied: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border border-[#E6EBF1] bg-white">
      <header className="flex flex-wrap items-center gap-3.5 border-b border-[#EEF2F6] bg-[#FBFCFD] px-5 py-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#F1F5F9] text-[#B8862F]" aria-hidden="true"><Icone className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-[17px] font-bold text-[#0D2142]">{titre}</h3>
          <p className="text-[13px] text-[#64748B]">{sousTitre}</p>
        </div>
        {pastilles && <div className="flex flex-wrap items-center gap-2">{pastilles}</div>}
      </header>
      <div className="space-y-5 px-5 py-5">{children}</div>
      <footer className="flex flex-wrap items-center gap-2.5 border-t border-[#EEF2F6] bg-[#FBFCFD] px-5 py-4">{pied}</footer>
    </section>
  );
}

const pastille = "rounded-[10px] border border-[#E2E8F0] bg-white px-3 py-1.5 text-[12.5px] font-semibold text-[#0D2142]";
const boutonClair = "inline-flex h-10 items-center gap-2 rounded-[11px] border border-[#E2E8F0] bg-white px-4 text-[13.5px] font-semibold text-[#0D2142] hover:bg-[#F8FAFC]";
const boutonMarine = "inline-flex h-10 items-center gap-2 rounded-[11px] bg-[#0D2142] px-4 text-[13.5px] font-bold text-white hover:bg-[#17325C]";
const boutonOr = "inline-flex h-10 items-center gap-2 rounded-[11px] bg-gradient-to-b from-[#F2BE5C] to-[#E5A63E] px-5 text-[13.5px] font-bold text-[#0D2142] shadow-[0_10px_22px_-12px_rgba(229,166,62,0.9)] hover:brightness-105";
const titreSection = "flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.1em] text-[#0D2142]";

/**
 * « Ouvrir » un collaborateur : en-tête marine et onglets. Tableau des actions, Fiche, Accès (modifiables),
 * Lien d'accès et Appareils s'affichent dans la fenêtre ; Modifier, Dupliquer et Supprimer ouvrent leur fenêtre.
 */
export function EmployeTableauDialog({
  open,
  onOpenChange,
  employe: e,
  societes,
  tachesOuvertes,
  onSaveAcces,
  demanderLien,
  onAppareils,
  onDupliquer,
  onModifier,
  peutChangerRole = false,
  onSupprimer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employe: Employe | null;
  societes: Societe[];
  tachesOuvertes: number;
  onSaveAcces: (id: string, societesAssignees: string[], permissions: EmployePermissions) => void;
  /** Émet un lien d'accès à usage unique (activation ou nouveau mot de passe). */
  demanderLien: (e: Employe) => Promise<LienAcces | null>;
  /** Réservé à l'administrateur (absent sinon). */
  onAppareils?: boolean;
  onDupliquer: (e: Employe) => void;
  onModifier: (e: Employe, values: EmployeFormValues) => void;
  /** Seul l'administrateur change le rôle d'accès. */
  peutChangerRole?: boolean;
  /** Réservé à l'administrateur (absent sinon). */
  onSupprimer?: (e: Employe) => void;
}) {
  const [vue, setVue] = useState<Vue>("tableau");
  const [lien, setLien] = useState<LienAcces | null>(null);
  const [lienEnCours, setLienEnCours] = useState(false);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [perms, setPerms] = useState<EmployePermissions>(defaultPermissions("Assistant"));
  const [filtre, setFiltre] = useState("");
  const [brouillon, setBrouillon] = useState<EmployeFormValues | null>(null);
  const [erreurs, setErreurs] = useState<Partial<Record<keyof EmployeFormValues, string>>>({});
  const id = e?.id ?? "";
  const charger = useCallback(() => listerSessionsEmploye(id), [id]);
  const fermerSession = useCallback((sid: string) => revoquerSessionEmploye(id, sid), [id]);

  // Nouvel employé ou réouverture : retour au tableau, lien effacé, accès repris de la fiche.
  useEffect(() => {
    if (!open) return;
    setVue("tableau");
    setLien(null);
    setFiltre("");
    setBrouillon(null);
    setErreurs({});
  }, [open, id]);
  useEffect(() => {
    if (!e) return;
    setAssignees(e.societesAssignees);
    setPerms(e.permissions ?? defaultPermissions(e.type));
    // Les accès suivent la fiche enregistrée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e?.id, e?.societesAssignees, e?.permissions]);

  if (!e) return null;
  const nom = employeNomComplet(e);
  const role = ROLES[e.role] ?? e.role;
  const accordees = PERMISSIONS.filter((k) => (e.permissions ?? defaultPermissions(e.type))[k]).length;
  const accordeesEdit = PERMISSIONS.filter((k) => perms[k]).length;
  const { classe: classeStatut, icone: IconeStatut } = PASTILLE[e.statut];
  const nomsSocietes = new Map(societes.map((s) => [s.id, s]));
  const fermer = () => onOpenChange(false);
  const lancer = (fn: (x: Employe) => void) => () => {
    onOpenChange(false);
    fn(e);
  };

  const valeursDe = (x: Employe): EmployeFormValues => ({
    prenom: x.prenom, nom: x.nom, identifiant: x.identifiant, type: x.type,
    role: (x.role === "responsable_collaborateurs" ? "responsable_collaborateurs" : "collaborateur"),
    email: x.email, statut: x.statut, societesAssignees: x.societesAssignees,
  });
  function ouvrirModifier() {
    setBrouillon(valeursDe(e as Employe));
    setErreurs({});
    setVue("modifier");
  }
  function enregistrer() {
    if (!brouillon) return;
    const res = employeSchema.safeParse(brouillon);
    if (!res.success) {
      const liste: Partial<Record<keyof EmployeFormValues, string>> = {};
      for (const i of res.error.issues) liste[i.path[0] as keyof EmployeFormValues] ??= i.message;
      setErreurs(liste);
      return;
    }
    onModifier(e as Employe, res.data);
    setVue("fiche");
  }
  const changer = (patch: Partial<EmployeFormValues>) => setBrouillon((b) => (b ? { ...b, ...patch } : b));

  async function obtenirLien() {
    setVue("lien");
    setLienEnCours(true);
    try {
      setLien(await demanderLien(e as Employe));
    } finally {
      setLienEnCours(false);
    }
  }

  const actions = [
    { cle: "fiche", icone: Eye, onglet: "Fiche", titre: "Voir la fiche", aide: "Identité, sociétés assignées et permissions du collaborateur", donnees: `@${e.identifiant} · ${accordees} sur ${PERMISSIONS.length} autorisées`, bouton: "Ouvrir", onClick: () => setVue("fiche") },
    { cle: "acces", icone: ShieldCheck, onglet: "Accès", titre: "Gestion des accès", aide: "Permissions documentaires, messagerie et sociétés accessibles", donnees: `${accordees} / ${PERMISSIONS.length} accordées · ${e.societesAssignees.length} / ${societes.length} sociétés`, bouton: "Accès", onClick: () => setVue("acces") },
    { cle: "lien", icone: KeyRound, onglet: "Lien d'accès", titre: "Lien d'accès / Mot de passe", aide: "Générer un lien unique de choix de mot de passe", donnees: "Lien à usage unique", bouton: "Lien", onClick: () => void obtenirLien() },
    ...(onAppareils ? [{ cle: "appareils", icone: Monitor, onglet: "Appareils", titre: "Appareils connectés", aide: "Consulter et fermer les sessions actives de ce compte", donnees: e.derniereConnexion ? `Dernière connexion le ${formatDate(e.derniereConnexion)}` : "Jamais connecté", bouton: "Sessions", onClick: () => setVue("appareils") }] : []),
    { cle: "dupliquer", icone: Copy, onglet: "Dupliquer", titre: "Dupliquer", aide: "Créer une copie avec les mêmes droits et sociétés accessibles", donnees: `${e.type} · ${role}`, bouton: "Dupliquer", onClick: lancer(onDupliquer) },
    { cle: "modifier", icone: Pencil, onglet: "Modifier", titre: "Modifier le collaborateur", aide: "Prénom, nom, email, rôle, type, statut et identifiant", donnees: `${e.type} · ${STATUT_LABELS[e.statut]}`, bouton: "Modifier", onClick: ouvrirModifier },
    ...(onSupprimer ? [{ cle: "supprimer", icone: Trash2, onglet: "Supprimer", titre: "Supprimer", aide: "Retirer définitivement ce collaborateur du cabinet", donnees: "Action avec confirmation", bouton: "Supprimer", onClick: lancer(onSupprimer), danger: true }] : []),
  ] as { cle: string; icone: ComponentType<{ className?: string }>; onglet: string; titre: string; aide: string; donnees: string; bouton: string; onClick: () => void; danger?: boolean }[];
  const onglets = actions.filter((a) => a.cle !== "dupliquer");
  const dupliquer = actions.find((a) => a.cle === "dupliquer");
  const retour = (
    <button type="button" className={boutonClair} onClick={() => setVue("tableau")}>
      <ArrowLeft className="size-4" aria-hidden="true" />
      Retour au tableau
    </button>
  );
  const societesFiltrees = societes.filter((s) => !filtre.trim() || `${s.raisonSociale} ${s.code}`.toLowerCase().includes(filtre.trim().toLowerCase()));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[760px] equipe-fenetre flex-col gap-0 overflow-hidden rounded-2xl border-[#E6EBF1] p-0 shadow-[0_30px_70px_-24px_rgba(13,33,66,0.55)] [&>button:last-child]:hidden">
        {/* En-tête marine : identité, statut et onglets */}
        <div className="shrink-0 bg-[#0D2142] px-5 pb-3 pt-3.5 text-white">
          <div className="flex items-center gap-3 border-b border-white/10 pb-3">
            <button type="button" onClick={() => (vue === "tableau" ? fermer() : setVue("tableau"))} aria-label={vue === "tableau" ? "Retour à l'équipe" : "Retour au tableau"} className="grid size-8 shrink-0 place-items-center rounded-[9px] border border-white/15 bg-white/10 text-[#E8AC4E] hover:bg-white/15">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="relative grid size-10 shrink-0 place-items-center rounded-full border border-white/15 bg-[#17325C] text-[13px] font-extrabold text-[#E8AC4E]" aria-hidden="true">
              {initials(nom)}
              <i className={cn("absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-[#0D2142]", POINT[e.statut])} />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate text-[17px] font-bold leading-tight tracking-[-0.01em] text-white">{nom}</DialogTitle>
              <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-white/80">
                <span className="inline-flex items-center gap-1.5"><Briefcase className="size-3.5 text-[#E8AC4E]" aria-hidden="true" />{e.type}</span>
                <span className="text-white/40" aria-hidden="true">·</span>
                <span className="truncate">{e.email}</span>
              </DialogDescription>
            </div>
            <span className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-bold", classeStatut)}>
              <IconeStatut className="size-3.5" aria-hidden="true" />
              {STATUT_LABELS[e.statut]}
            </span>
            <button type="button" onClick={fermer} aria-label="Fermer" className="grid size-7 shrink-0 place-items-center rounded-lg text-white/80 hover:bg-white/10 hover:text-white">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <nav className="mt-2.5 flex flex-wrap items-center gap-1.5" aria-label="Actions du collaborateur">
            <button type="button" onClick={() => setVue("tableau")} aria-pressed={vue === "tableau"} className={cn("inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-bold", vue === "tableau" ? "bg-[#F2BE5C] text-[#0D2142]" : "bg-white/10 text-white hover:bg-white/15")}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              Tableau ({actions.length} icônes)
            </button>
            {onglets.map((a) => (
              <button
                key={a.cle}
                type="button"
                onClick={a.onClick}
                aria-pressed={vue === a.cle}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-[12px] font-semibold",
                  vue === a.cle ? "bg-[#F2BE5C] font-bold text-[#0D2142]" : cn("bg-white/10 hover:bg-white/15", a.danger ? "text-[#FDA4AF]" : "text-white"),
                )}
              >
                <a.icone className="size-3.5" aria-hidden="true" />
                {a.onglet}
              </button>
            ))}
            {dupliquer && (
              <button type="button" onClick={dupliquer.onClick} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-[9px] bg-white/10 px-2.5 text-[12px] font-semibold text-white hover:bg-white/15">
                <Copy className="size-3.5 text-[#E8AC4E]" aria-hidden="true" />
                Dupliquer
              </button>
            )}
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-[#F8FAFC] px-6 py-5">
          {vue === "tableau" && (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-[17px] font-bold text-[#0D2142]">Tableau des actions — {nom}</h3>
                  <p className="mt-0.5 text-[13px] text-[#64748B]">Sélectionnez une icône pour afficher ou modifier les données du collaborateur.</p>
                </div>
                <span className={pastille}>Créé le {formatDate(e.creeLe)}</span>
              </div>
              <div className="overflow-hidden rounded-2xl border border-[#E6EBF1] bg-white">
                <div className="hidden grid-cols-[64px_minmax(0,1.6fr)_minmax(0,1.2fr)_120px] gap-4 border-b border-[#EEF2F6] bg-[#F8FAFC] px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-[#64748B] sm:grid" aria-hidden="true">
                  <span>Icône</span>
                  <span>Action</span>
                  <span>Données actuelles</span>
                  <span className="text-right">Ouvrir</span>
                </div>
                <ul>
                  {actions.map((a) => (
                    <li key={a.cle} className="group grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-[#EEF2F6] px-5 py-3.5 last:border-b-0 hover:bg-[#F8FAFC] sm:grid-cols-[64px_minmax(0,1.6fr)_minmax(0,1.2fr)_120px]">
                      <span className={cn("grid size-10 place-items-center rounded-xl border transition-colors", a.danger ? "border-[#FECACA] bg-[#FEF2F2] text-[#E11D48]" : "border-[#E2E8F0] bg-[#F1F5F9] text-[#0D2142] group-hover:border-[#0D2142] group-hover:bg-[#0D2142] group-hover:text-[#E8AC4E]")} aria-hidden="true">
                        <a.icone className="size-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className={cn("text-[15px] font-bold", a.danger ? "text-[#BE123C]" : "text-[#0D2142]")}>{a.titre}</p>
                        <p className="mt-0.5 text-[13px] leading-snug text-[#64748B]">{a.aide}</p>
                      </div>
                      <span className="col-start-2 w-fit rounded-lg border border-[#E6EBF1] bg-[#F8FAFC] px-2.5 py-1 text-[13px] text-[#334155] sm:col-start-auto">{a.donnees}</span>
                      <span className="col-start-2 flex sm:col-start-auto sm:justify-end">
                        <button type="button" onClick={a.onClick} className={cn("inline-flex h-9 items-center gap-1 rounded-[10px] border px-3.5 text-[13.5px] font-semibold", a.danger ? "border-[#FECDD3] bg-[#FFF1F2] text-[#BE123C] hover:bg-[#FFE4E6]" : "border-[#E2E8F0] bg-white text-[#0D2142] hover:bg-[#F8FAFC]")}>
                          {a.bouton}
                          <ChevronRight className="size-4" aria-hidden="true" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}

          {vue === "fiche" && (
            <Panneau
              icone={Eye}
              titre="Fiche du collaborateur"
              sousTitre="Identité, portefeuille de sociétés assignées et niveau d'autorisation."
              pastilles={<><span className={cn("rounded-[10px] px-3 py-1.5 text-[12.5px] font-bold", TEINTE_TYPE[e.type] ?? "bg-[#F1F5F9] text-[#0D2142]")}>{e.type}</span><span className={pastille}>{accordees} / {PERMISSIONS.length} droits</span></>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={() => void obtenirLien()}><KeyRound className="size-4 text-[#B8862F]" aria-hidden="true" />Lien d'accès</button><button type="button" className={boutonClair} onClick={ouvrirModifier}><Pencil className="size-4" aria-hidden="true" />Modifier</button><button type="button" className={boutonMarine} onClick={() => setVue("acces")}><ShieldCheck className="size-4 text-[#E8AC4E]" aria-hidden="true" />Gérer les accès</button></>}
            >
              <dl className="-mx-5 -mt-5 grid grid-cols-2 border-b border-[#EEF2F6] bg-[#FBFCFD] md:grid-cols-4">
                {[
                  ["Rôle d'accès", role, ""],
                  ["Périmètre", `${e.societesAssignees.length} société${e.societesAssignees.length > 1 ? "s" : ""}`, ""],
                  ["Tâches ouvertes", tachesOuvertes > 0 ? `${tachesOuvertes} en cours` : "Aucune", tachesOuvertes > 0 ? "text-[#C2410C]" : ""],
                  ["Dernière activité", e.derniereConnexion ? `Connexion le ${formatDate(e.derniereConnexion)}` : e.accesActive ? "Pas encore connecté" : "Accès pas encore activé", ""],
                ].map(([titre, valeur, classe]) => (
                  <div key={titre} className="border-r border-[#EEF2F6] px-5 py-4 last:border-r-0">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">{titre}</dt>
                    <dd className={cn("mt-1.5 text-[15px] font-bold text-[#0D2142]", classe)}>{valeur}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><Users className="size-4 text-[#B8862F]" aria-hidden="true" />Identité &amp; coordonnées</h4>
                  <span className="text-[12.5px] text-[#94A3B8]">Membre depuis le {formatDate(e.creeLe)}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { icone: AtSign, libelle: "Identifiant de connexion", valeur: e.identifiant, mono: true, copie: true },
                    { icone: Mail, libelle: "Adresse e-mail", valeur: e.email || "—", copie: Boolean(e.email) },
                    { icone: CalendarDays, libelle: "Date d'entrée au cabinet", valeur: formatDate(e.creeLe) },
                  ].map((c) => (
                    <div key={c.libelle} className="flex items-center gap-3 rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#64748B]"><c.icone className="size-3.5 text-[#B8862F]" aria-hidden="true" />{c.libelle}</p>
                        <p className={cn("mt-1 truncate text-[15px] font-bold text-[#0D2142]", c.mono && "font-mono font-semibold")}>{c.valeur}</p>
                      </div>
                      {c.copie && (
                        <button type="button" aria-label={`Copier : ${c.libelle}`} onClick={() => copier(c.valeur, c.libelle)} className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-[#E2E8F0] bg-white text-[#475569] hover:text-[#0D2142]">
                          <Copy className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EEF2F6] pt-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><Building2 className="size-4 text-[#B8862F]" aria-hidden="true" />Portefeuille de sociétés assignées</h4>
                  <button type="button" onClick={() => setVue("acces")} className="text-[13px] font-bold text-[#0D2142] hover:underline">Modifier le périmètre →</button>
                </div>
                {e.societesAssignees.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[#CBD5E1] px-4 py-4 text-center text-[13px] text-[#64748B]">Aucune société assignée.</p>
                ) : (
                  <ul className="grid gap-2.5 sm:grid-cols-2">
                    {e.societesAssignees.map((sid) => {
                      const s = nomsSocietes.get(sid);
                      return (
                        <li key={sid} className="flex items-center gap-3 rounded-xl border border-[#E6EBF1] bg-white px-3.5 py-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#FEF7E8] text-[11.5px] font-extrabold text-[#B8862F]" aria-hidden="true">{initials(s?.raisonSociale ?? "?")}</span>
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#0D2142]">{s?.raisonSociale ?? sid}</span>
                          {s?.code && <span className="font-mono text-[12px] text-[#94A3B8]">{s.code}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="border-t border-[#EEF2F6] pt-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><ShieldCheck className="size-4 text-[#B8862F]" aria-hidden="true" />Permissions du compte</h4>
                  <span className="flex items-center gap-3 text-[13px] font-bold text-[#0D2142]">
                    <span className="h-1.5 w-28 overflow-hidden rounded-full bg-[#E2E8F0]" aria-hidden="true"><i className="block h-full bg-gradient-to-r from-[#0D2142] to-[#E8AC4E]" style={{ width: `${(accordees / PERMISSIONS.length) * 100}%` }} /></span>
                    {accordees} / {PERMISSIONS.length}
                  </span>
                </div>
                <ul className="overflow-hidden rounded-xl border border-[#E6EBF1]">
                  {PERMISSIONS.map((k) => {
                    const ok = (e.permissions ?? defaultPermissions(e.type))[k];
                    return (
                      <li key={k} className={cn("flex items-center gap-3 border-b border-[#EEF2F6] px-4 py-3 last:border-b-0", !ok && "bg-[#F8FAFC]")}>
                        {ok ? <CircleCheck className="size-5 shrink-0 text-[#059669]" aria-hidden="true" /> : <CircleX className="size-5 shrink-0 text-[#94A3B8]" aria-hidden="true" />}
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-[14.5px] font-semibold", ok ? "text-[#0D2142]" : "text-[#94A3B8]")}>{PERMISSION_LABELS[k]}</p>
                          <p className="text-[12.5px] text-[#64748B]">{PERMISSION_HINTS[k]}</p>
                        </div>
                        <span className={cn("rounded-md px-2 py-1 text-[12px] font-bold", ok ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#F1F5F9] text-[#94A3B8]")}>{ok ? "Autorisé" : "Refusé"}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Panneau>
          )}

          {vue === "acces" && (
            <Panneau
              icone={ShieldCheck}
              titre="Gestion des accès"
              sousTitre={`Droits et périmètre de ${nom} appliqués à sa session.`}
              pastilles={<><span className={pastille}>{accordeesEdit} / {PERMISSIONS.length} droits</span><span className={pastille}>{assignees.length} / {societes.length} sociétés</span></>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={() => { setAssignees(e.societesAssignees); setPerms(e.permissions ?? defaultPermissions(e.type)); }}>Annuler</button><button type="button" className={boutonOr} onClick={() => { onSaveAcces(e.id, assignees, perms); toast.success("Accès mis à jour"); setVue("fiche"); }}>Enregistrer les accès</button></>}
            >
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className={titreSection}>Permissions ({accordeesEdit} / {PERMISSIONS.length} accordées)</h4>
                  <button type="button" onClick={() => setPerms(defaultPermissions(e.type))} className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[12px] font-bold uppercase tracking-[0.04em] text-[#0D2142] hover:bg-white">
                    <RotateCcw className="size-3.5 text-[#B8862F]" aria-hidden="true" />
                    Réinitialiser ({e.type})
                  </button>
                </div>
                <div className="space-y-2.5">
                  {PERMISSIONS.map((k) => (
                    <label key={k} className={cn("flex cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3 transition-colors", perms[k] ? "border-[#F3D18A] bg-[#FFFBF2]" : "border-[#E6EBF1] bg-white hover:border-[#CBD5E1]")}>
                      <Checkbox checked={perms[k]} onCheckedChange={(c) => setPerms((p) => ({ ...p, [k]: Boolean(c) }))} className="size-5 rounded-[6px] data-[state=checked]:border-[#D99A35] data-[state=checked]:bg-[#E5A63E] data-[state=checked]:text-[#0D2142]" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-bold text-[#0D2142]">{PERMISSION_LABELS[k]}</span>
                        <span className="block text-[12.5px] text-[#64748B]">{PERMISSION_HINTS[k]}</span>
                      </span>
                      <span className={cn("rounded-md px-2 py-1 text-[12px] font-bold", perms[k] ? "bg-[#ECFDF5] text-[#047857]" : "bg-[#F1F5F9] text-[#94A3B8]")}>{perms[k] ? "Accordée" : "Désactivée"}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="border-t border-[#EEF2F6] pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className={titreSection}>Sociétés accessibles ({assignees.length} / {societes.length})</h4>
                  <span className="flex gap-2">
                    <button type="button" className="h-8 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12.5px] font-semibold text-[#0D2142] hover:bg-[#F8FAFC]" onClick={() => setAssignees(societes.map((s) => s.id))}>Tout cocher</button>
                    <button type="button" className="h-8 rounded-[9px] border border-[#E2E8F0] bg-white px-3 text-[12.5px] font-semibold text-[#475569] hover:bg-[#F8FAFC]" onClick={() => setAssignees([])}>Tout décocher</button>
                  </span>
                </div>
                <label className="mb-2.5 flex h-10 items-center gap-2 rounded-[11px] border border-[#E2E8F0] bg-[#F8FAFC] px-3">
                  <Search className="size-4 text-[#94A3B8]" aria-hidden="true" />
                  <input value={filtre} onChange={(ev) => setFiltre(ev.target.value)} placeholder="Filtrer les sociétés accessibles…" aria-label="Filtrer les sociétés accessibles" className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-[#0D2142] outline-none placeholder:text-[#94A3B8]" />
                </label>
                <ul className="max-h-[300px] overflow-y-auto rounded-xl border border-[#E6EBF1]">
                  {societesFiltrees.length === 0 && <li className="px-4 py-4 text-center text-[13px] text-[#64748B]">Aucune société.</li>}
                  {societesFiltrees.map((s) => (
                    <li key={s.id} className="border-b border-[#EEF2F6] last:border-b-0">
                      <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-[#F8FAFC]">
                        <Checkbox checked={assignees.includes(s.id)} onCheckedChange={() => setAssignees((a) => (a.includes(s.id) ? a.filter((x) => x !== s.id) : [...a, s.id]))} />
                        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[#F1F5F9] text-[11px] font-extrabold text-[#0D2142]" aria-hidden="true">{initials(s.raisonSociale)}</span>
                        <span className="min-w-0 flex-1 truncate text-[14px] text-[#0D2142]">{s.raisonSociale}</span>
                        <span className="font-mono text-[12px] text-[#94A3B8]">{s.code}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </Panneau>
          )}

          {vue === "lien" && (
            <Panneau
              icone={KeyRound}
              titre={lien?.but === "activation" ? `Lien d'activation pour ${nom}` : `Nouveau mot de passe pour ${nom}`}
              sousTitre="La personne ouvre ce lien et choisit elle-même son mot de passe."
              pastilles={lien && <span className="rounded-[10px] border border-[#F3D18A] bg-[#FFF7E6] px-3 py-1.5 text-[12.5px] font-bold text-[#B45309]">Usage unique · {lien.but === "activation" ? "72 h" : "24 h"}</span>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={fermer}>Fermer</button></>}
            >
              <div className="rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] px-4 py-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h4 className={titreSection}>Lien d'activation sécurisé</h4>
                  <button type="button" disabled={lienEnCours} onClick={() => void obtenirLien()} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0D2142] hover:underline disabled:opacity-50">
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Régénérer
                  </button>
                </div>
                {lienEnCours ? (
                  <p className="text-[13px] text-[#64748B]">Création du lien…</p>
                ) : lien ? (
                  <div className="flex gap-2.5">
                    <input readOnly value={lien.lien} aria-label="Lien d'accès" onFocus={(ev) => ev.target.select()} className="h-12 min-w-0 flex-1 rounded-[11px] border border-[#F3D18A] bg-[#FFFBF2] px-3.5 font-mono text-[13px] text-[#0D2142] outline-none" />
                    <button type="button" className={cn(boutonMarine, "h-12 px-5")} onClick={() => copier(lien.lien, "Lien")}>
                      <Copy className="size-4 text-[#E8AC4E]" aria-hidden="true" />
                      Copier
                    </button>
                  </div>
                ) : (
                  <p className="text-[13px] text-[#64748B]">Le lien n'a pas pu être créé. Réessayez avec « Régénérer ».</p>
                )}
              </div>
              {lien && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {lien.emailEnvoi && (
                    <div className="flex gap-3 rounded-xl border border-[#E6EBF1] bg-white px-4 py-4">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#F1F5F9] text-[#0D2142]" aria-hidden="true">{lien.emailEnvoi === "envoye" ? <Check className="size-4" /> : <Mail className="size-4" />}</span>
                      <div>
                        <p className="text-[14px] font-bold text-[#0D2142]">{lien.emailEnvoi === "envoye" ? "Envoyé par email" : "Transmission manuelle"}</p>
                        <p className="mt-0.5 text-[13px] text-[#64748B]">{ETAT_EMAIL[lien.emailEnvoi]}</p>
                      </div>
                    </div>
                  )}
                  <div className="flex gap-3 rounded-xl border border-[#F3D18A] bg-[#FFFBF2] px-4 py-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#F3D18A] bg-white text-[#0D2142]" aria-hidden="true"><Info className="size-4" /></span>
                    <div>
                      <p className="text-[14px] font-bold text-[#0D2142]">Confidentialité du lien</p>
                      <p className="mt-0.5 text-[13px] text-[#64748B]">Ce lien ne sera plus affiché une fois cette fenêtre fermée. Utilisez « Lien d'accès » pour en obtenir un autre.</p>
                    </div>
                  </div>
                </div>
              )}
            </Panneau>
          )}

          {vue === "modifier" && brouillon && (
            <Panneau
              icone={Pencil}
              titre="Modifier le collaborateur"
              sousTitre="Mettez à jour l'identité, le rôle et les paramètres de connexion."
              pastilles={<span className={pastille}>{brouillon.type}</span>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={() => { setBrouillon(valeursDe(e)); setErreurs({}); }}>Annuler</button><button type="button" className={boutonOr} onClick={enregistrer}>Enregistrer</button></>}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <CaseChamp libelle="Prénom" erreur={erreurs.prenom} htmlFor="emp-mod-prenom"><input id="emp-mod-prenom" className={champTexte} value={brouillon.prenom} onChange={(ev) => changer({ prenom: ev.target.value })} /></CaseChamp>
                <CaseChamp libelle="Nom" erreur={erreurs.nom} htmlFor="emp-mod-nom"><input id="emp-mod-nom" className={champTexte} value={brouillon.nom} onChange={(ev) => changer({ nom: ev.target.value })} /></CaseChamp>
              </div>
              <CaseChamp libelle="Email" erreur={erreurs.email} htmlFor="emp-mod-email"><input id="emp-mod-email" type="email" className={champTexte} value={brouillon.email} onChange={(ev) => changer({ email: ev.target.value })} /></CaseChamp>
              <div>
                <CaseChamp libelle="Rôle">
                  {peutChangerRole ? (
                    <Select value={brouillon.role} onValueChange={(v) => changer({ role: v as EmployeFormValues["role"] })}>
                      <SelectTrigger className={champSelect} aria-label="Rôle"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="collaborateur">Collaborateur</SelectItem>
                        <SelectItem value="responsable_collaborateurs">Responsable des collaborateurs</SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <p className={champTexte}>{brouillon.role === "responsable_collaborateurs" ? "Responsable des collaborateurs" : "Collaborateur"}</p>
                  )}
                </CaseChamp>
                <p className="mt-1.5 px-1 text-[12.5px] text-[#64748B]">Responsable des collaborateurs : gère l'équipe et voit toutes les sociétés, sans Journal/Paramètres/État client/Bordereaux.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <CaseChamp libelle="Type">
                  <Select value={brouillon.type} onValueChange={(v) => changer({ type: v as EmployeType })}>
                    <SelectTrigger className={champSelect} aria-label="Type"><SelectValue /></SelectTrigger>
                    <SelectContent>{TYPES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                  </Select>
                </CaseChamp>
                <CaseChamp libelle="Statut">
                  <Select value={brouillon.statut} onValueChange={(v) => changer({ statut: v as Statut })}>
                    <SelectTrigger className={champSelect} aria-label="Statut"><SelectValue /></SelectTrigger>
                    <SelectContent>{(["actif", "en_attente", "inactif"] as Statut[]).map((st) => <SelectItem key={st} value={st}>{STATUT_LABELS[st]}</SelectItem>)}</SelectContent>
                  </Select>
                </CaseChamp>
              </div>
              <div className="rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] p-4">
                <h4 className={cn(titreSection, "mb-3")}>Identifiants de connexion</h4>
                <CaseChamp libelle="Identifiant" erreur={erreurs.identifiant} htmlFor="emp-mod-identifiant"><input id="emp-mod-identifiant" className={cn(champTexte, "font-mono")} value={brouillon.identifiant} onChange={(ev) => changer({ identifiant: ev.target.value })} /></CaseChamp>
              </div>
            </Panneau>
          )}

          {vue === "appareils" && onAppareils && (
            <Panneau
              icone={Monitor}
              titre={`Appareils connectés — ${nom}`}
              sousTitre="Fermez une session en cas d'appareil perdu ou de doute."
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={fermer}>Fermer</button></>}
            >
              <p className="text-[13.5px] text-[#475569]">La personne pourra se reconnecter à tout moment avec son mot de passe après fermeture d'une session.</p>
              <ListeAppareils
                charger={charger}
                fermer={fermerSession}
                vide={
                  <span className="flex items-center gap-3.5 rounded-xl border border-[#E6EBF1] bg-[#F8FAFC] px-4 py-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857]" aria-hidden="true"><CircleCheck className="size-5" /></span>
                    <span>
                      <b className="block text-[14.5px] font-bold text-[#0D2142]">Aucune session ouverte pour ce compte.</b>
                      <span className="block text-[13px] text-[#64748B]">Aucun appareil n'est actuellement connecté avec les identifiants de {nom}.</span>
                    </span>
                  </span>
                }
                actions={(recharger, sessions) =>
                  sessions.length > 0 && (
                    <button
                      type="button"
                      className={boutonClair}
                      onClick={async () => {
                        try {
                          const r = await revoquerToutesSessionsEmploye(id);
                          toast.success(`${r.revoquees} session${r.revoquees > 1 ? "s" : ""} fermée${r.revoquees > 1 ? "s" : ""}`);
                        } catch {
                          toast.error("Action impossible.");
                        }
                        await recharger();
                      }}
                    >
                      <MonitorOff className="size-4" aria-hidden="true" />
                      Tout fermer
                    </button>
                  )
                }
              />
            </Panneau>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
