import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, AtSign, Briefcase, Building2, CalendarDays, Check, ChevronRight, CircleCheck, CircleX, Clock, Copy, Eye, Info, KeyRound, Mail, Monitor, MonitorOff,
  PauseCircle, Pencil, RotateCcw, Search, ShieldCheck, Sparkles, Trash2, Users, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { buttonVariants } from "@/components/ui/button";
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
  actif: { classe: "bg-success/10 text-success", icone: CircleCheck },
  en_attente: { classe: "bg-warning/25 text-warning", icone: Clock },
  inactif: { classe: "bg-muted text-muted-foreground", icone: PauseCircle },
};
const POINT: Record<Statut, string> = { actif: "bg-success", en_attente: "bg-warning", inactif: "bg-faint" };
const ROLES: Record<string, string> = { admin: "Administrateur", collaborateur: "Collaborateur", societe_employe: "Compte société" };
const TEINTE_TYPE: Record<string, string> = {
  Comptable: "bg-secondary text-primary",
  Assistant: "bg-info/10 text-info",
  Stagiaire: "bg-success/10 text-success",
  "Gestionnaire de paie": "bg-warning/10 text-warning",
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
      <label htmlFor={htmlFor} className={cn("block rounded-lg border bg-card px-4 py-2.5 transition-[border-color,box-shadow] duration-rapide hover:border-faint focus-within:border-ring focus-within:shadow-[0_0_0_3px_hsl(var(--ring)/0.2)]", erreur ? "border-destructive" : "border-input")}>
        <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{libelle}</span>
        {children}
      </label>
      {erreur && <p role="alert" className="mt-1 px-1 text-[12px] text-destructive">{erreur}</p>}
    </div>
  );
}
const champTexte = "mt-0.5 w-full bg-transparent text-[14px] font-medium text-foreground outline-none";
const champSelect = "mt-0.5 h-auto w-full border-0 bg-transparent p-0 text-[14px] font-medium text-foreground shadow-none hover:border-0 focus:ring-0 focus:ring-offset-0 focus-visible:ring-0";

const copier = (valeur: string, libelle: string) =>
  void navigator.clipboard?.writeText(valeur).then(() => toast.success(`${libelle} copié`)).catch(() => toast.error("Copie impossible"));

/** Carte blanche d'une vue : en-tête (icône, titre, sous-titre, pastilles), corps et pied. */
function Panneau({ icone: Icone, titre, sousTitre, pastilles, children, pied }: { icone: ComponentType<{ className?: string }>; titre: string; sousTitre: string; pastilles?: ReactNode; children: ReactNode; pied: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-[calc(var(--radius)+4px)] border border-border bg-card">
      <header className="flex flex-wrap items-center gap-3 border-b border-border px-5 py-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-[calc(var(--radius)+2px)] bg-secondary text-primary" aria-hidden="true"><Icone className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-[18px] font-semibold leading-tight text-primary">{titre}</h3>
          <p className="text-[13px] text-muted-foreground">{sousTitre}</p>
        </div>
        {pastilles && <div className="flex flex-wrap items-center gap-2">{pastilles}</div>}
      </header>
      <div className="space-y-5 px-5 py-5">{children}</div>
      <footer className="flex flex-wrap items-center gap-2 border-t border-border bg-ivoire px-5 py-3.5">{pied}</footer>
    </section>
  );
}

// Boutons et pastilles : ceux du système (button.tsx), pas de style local.
const pastille = "rounded-md border border-border bg-card px-2.5 py-1 text-[12.5px] font-medium text-foreground";
const boutonClair = cn(buttonVariants({ variant: "outline" }), "gap-2");
const boutonMarine = cn(buttonVariants({ variant: "default" }), "gap-2");
const boutonOr = cn(buttonVariants({ variant: "ledger" }), "gap-2");
const ONGLET = "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent px-2.5 text-[13px] font-medium text-muted-foreground transition-colors duration-rapide hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:border-primary aria-pressed:font-semibold aria-pressed:text-primary";
const ACTION_ICONE = "grid size-8 place-items-center rounded-md text-muted-foreground transition-colors duration-rapide hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const titreSection = "flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground";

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
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-[760px] flex-col gap-0 overflow-hidden p-0 max-sm:bottom-0 max-sm:top-auto max-sm:max-h-[94dvh] max-sm:w-full max-sm:max-w-none max-sm:translate-y-0 max-sm:rounded-b-none [&>button:last-child]:hidden">
        {/* En-tête sur le papier : identité et statut, puis les vues du collaborateur en onglets soulignés. */}
        <div className="shrink-0 border-b border-border px-5 pt-4">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => (vue === "tableau" ? fermer() : setVue("tableau"))} aria-label={vue === "tableau" ? "Retour à l'équipe" : "Retour au tableau"} className="grid size-9 shrink-0 place-items-center rounded-md border border-input text-muted-foreground transition-colors duration-rapide hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ArrowLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="relative grid size-10 shrink-0 place-items-center rounded-full bg-primary font-display text-[14px] font-semibold text-primary-foreground" aria-hidden="true">
              {initials(nom)}
              <i className={cn("absolute bottom-0 right-0 size-2.5 rounded-full border-2 border-card", POINT[e.statut])} />
            </span>
            <div className="min-w-0 flex-1">
              <DialogTitle className="truncate">{nom}</DialogTitle>
              <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12.5px]">
                <span className="inline-flex items-center gap-1.5"><Briefcase className="size-3.5" aria-hidden="true" />{e.type}</span>
                <span className="text-faint" aria-hidden="true">·</span>
                <span className="truncate">{e.email}</span>
              </DialogDescription>
            </div>
            <span className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-semibold", classeStatut)}>
              <IconeStatut className="size-3.5" aria-hidden="true" />
              {STATUT_LABELS[e.statut]}
            </span>
            <button type="button" onClick={fermer} aria-label="Fermer" className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors duration-rapide hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
          <nav className="-mb-px mt-3 flex items-center gap-1 overflow-x-auto" aria-label="Actions du collaborateur" style={{ scrollbarWidth: "none" }}>
            <button type="button" onClick={() => setVue("tableau")} aria-pressed={vue === "tableau"} className={ONGLET}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              Tableau
            </button>
            {onglets.filter((a) => !a.danger).map((a) => (
              <button key={a.cle} type="button" onClick={a.onClick} aria-pressed={vue === a.cle} className={ONGLET}>
                <a.icone className="size-3.5" aria-hidden="true" />
                {a.onglet}
              </button>
            ))}
            {/* Actions (et non des vues) : boutons compacts en bout de rangée, nommés pour les lecteurs d'écran. */}
            <span className="ml-auto flex shrink-0 items-center gap-1 pl-2">
              {dupliquer && (
                <button type="button" onClick={dupliquer.onClick} aria-label="Dupliquer le collaborateur" title="Dupliquer" className={ACTION_ICONE}>
                  <Copy className="size-4" aria-hidden="true" />
                </button>
              )}
              {onglets.filter((a) => a.danger).map((a) => (
                <button key={a.cle} type="button" onClick={a.onClick} aria-label={`${a.onglet} le collaborateur`} title={a.onglet} className={cn(ACTION_ICONE, "text-destructive hover:bg-destructive/10 hover:text-destructive")}>
                  <a.icone className="size-4" aria-hidden="true" />
                </button>
              ))}
            </span>
          </nav>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-ivoire px-5 py-5">
          {vue === "tableau" && (
            <>
              <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-[18px] font-semibold text-primary">Tableau des actions — {nom}</h3>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">Sélectionnez une icône pour afficher ou modifier les données du collaborateur.</p>
                </div>
                <span className={pastille}>Créé le {formatDate(e.creeLe)}</span>
              </div>
              <div className="overflow-hidden rounded-[calc(var(--radius)+4px)] border border-border bg-card">
                <div className="hidden grid-cols-[64px_minmax(0,1.6fr)_minmax(0,1.2fr)_120px] gap-4 border-b border-secondary bg-muted px-5 py-3 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground sm:grid" aria-hidden="true">
                  <span>Icône</span>
                  <span>Action</span>
                  <span>Données actuelles</span>
                  <span className="text-right">Ouvrir</span>
                </div>
                <ul>
                  {actions.map((a) => (
                    <li key={a.cle} className="group grid grid-cols-[48px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 border-b border-secondary px-5 py-3.5 last:border-b-0 hover:bg-muted sm:grid-cols-[64px_minmax(0,1.6fr)_minmax(0,1.2fr)_120px]">
                      <span className={cn("grid size-10 place-items-center rounded-lg border transition-colors", a.danger ? "border-destructive/25 bg-destructive/5 text-destructive" : "border-border bg-muted text-primary group-hover:border-primary group-hover:bg-primary group-hover:text-accent")} aria-hidden="true">
                        <a.icone className="size-[18px]" />
                      </span>
                      <div className="min-w-0">
                        <p className={cn("text-[14px] font-semibold", a.danger ? "text-destructive" : "text-primary")}>{a.titre}</p>
                        <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{a.aide}</p>
                      </div>
                      <span className="col-start-2 w-fit rounded-lg border border-border bg-muted px-2.5 py-1 text-[13px] text-foreground-soft sm:col-start-auto">{a.donnees}</span>
                      <span className="col-start-2 flex sm:col-start-auto sm:justify-end">
                        <button type="button" onClick={a.onClick} className={cn("inline-flex h-9 items-center gap-1 rounded-md border px-3.5 text-[13.5px] font-semibold", a.danger ? "border-destructive/25 bg-destructive/5 text-destructive hover:bg-destructive/10" : "border-border bg-card text-primary hover:bg-muted")}>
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
              pastilles={<><span className={cn("rounded-md px-3 py-1.5 text-[12.5px] font-bold", TEINTE_TYPE[e.type] ?? "bg-muted text-primary")}>{e.type}</span><span className={pastille}>{accordees} / {PERMISSIONS.length} droits</span></>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={() => void obtenirLien()}><KeyRound className="size-4 text-muted-foreground" aria-hidden="true" />Lien d'accès</button><button type="button" className={boutonClair} onClick={ouvrirModifier}><Pencil className="size-4" aria-hidden="true" />Modifier</button><button type="button" className={boutonMarine} onClick={() => setVue("acces")}><ShieldCheck className="size-4 text-accent" aria-hidden="true" />Gérer les accès</button></>}
            >
              <dl className="-mx-5 -mt-5 grid grid-cols-2 border-b border-secondary bg-muted md:grid-cols-4">
                {[
                  ["Rôle d'accès", role, ""],
                  ["Périmètre", `${e.societesAssignees.length} société${e.societesAssignees.length > 1 ? "s" : ""}`, ""],
                  ["Tâches ouvertes", tachesOuvertes > 0 ? `${tachesOuvertes} en cours` : "Aucune", tachesOuvertes > 0 ? "text-destructive" : ""],
                  ["Dernière activité", e.derniereConnexion ? `Connexion le ${formatDate(e.derniereConnexion)}` : e.accesActive ? "Pas encore connecté" : "Accès pas encore activé", ""],
                ].map(([titre, valeur, classe]) => (
                  <div key={titre} className="border-r border-secondary px-5 py-4 last:border-r-0">
                    <dt className="text-[11px] font-bold uppercase tracking-[0.1em] text-faint">{titre}</dt>
                    <dd className={cn("mt-1.5 text-[14px] font-semibold text-primary", classe)}>{valeur}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><Users className="size-4 text-muted-foreground" aria-hidden="true" />Identité &amp; coordonnées</h4>
                  <span className="text-[12.5px] text-faint">Membre depuis le {formatDate(e.creeLe)}</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    { icone: AtSign, libelle: "Identifiant de connexion", valeur: e.identifiant, mono: true, copie: true },
                    { icone: Mail, libelle: "Adresse e-mail", valeur: e.email || "—", copie: Boolean(e.email) },
                    { icone: CalendarDays, libelle: "Date d'entrée au cabinet", valeur: formatDate(e.creeLe) },
                  ].map((c) => (
                    <div key={c.libelle} className="flex items-center gap-3 rounded-lg border border-border bg-muted px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-muted-foreground"><c.icone className="size-3.5 text-muted-foreground" aria-hidden="true" />{c.libelle}</p>
                        <p className={cn("mt-1 truncate text-[14px] font-semibold text-primary", c.mono && "font-mono font-semibold")}>{c.valeur}</p>
                      </div>
                      {c.copie && (
                        <button type="button" aria-label={`Copier : ${c.libelle}`} onClick={() => copier(c.valeur, c.libelle)} className="grid size-9 shrink-0 place-items-center rounded-md border border-border bg-card text-foreground-soft hover:text-primary">
                          <Copy className="size-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              <div className="border-t border-secondary pt-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><Building2 className="size-4 text-muted-foreground" aria-hidden="true" />Portefeuille de sociétés assignées</h4>
                  <button type="button" onClick={() => setVue("acces")} className="text-[13px] font-bold text-primary hover:underline">Modifier le périmètre →</button>
                </div>
                {e.societesAssignees.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-input px-4 py-4 text-center text-[13px] text-muted-foreground">Aucune société assignée.</p>
                ) : (
                  <ul className="grid gap-2.5 sm:grid-cols-2">
                    {e.societesAssignees.map((sid) => {
                      const s = nomsSocietes.get(sid);
                      return (
                        <li key={sid} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ivoire text-[11.5px] font-extrabold text-muted-foreground" aria-hidden="true">{initials(s?.raisonSociale ?? "?")}</span>
                          <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-primary">{s?.raisonSociale ?? sid}</span>
                          {s?.code && <span className="font-mono text-[12px] text-faint">{s.code}</span>}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <div className="border-t border-secondary pt-5">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h4 className={titreSection}><ShieldCheck className="size-4 text-muted-foreground" aria-hidden="true" />Permissions du compte</h4>
                  <span className="flex items-center gap-3 text-[13px] font-bold text-primary">
                    <span className="h-1.5 w-28 overflow-hidden rounded-full bg-border" aria-hidden="true"><i className="block h-full bg-gradient-to-r from-primary to-accent" style={{ width: `${(accordees / PERMISSIONS.length) * 100}%` }} /></span>
                    {accordees} / {PERMISSIONS.length}
                  </span>
                </div>
                <ul className="overflow-hidden rounded-lg border border-border">
                  {PERMISSIONS.map((k) => {
                    const ok = (e.permissions ?? defaultPermissions(e.type))[k];
                    return (
                      <li key={k} className={cn("flex items-center gap-3 border-b border-secondary px-4 py-3 last:border-b-0", !ok && "bg-muted")}>
                        {ok ? <CircleCheck className="size-5 shrink-0 text-success" aria-hidden="true" /> : <CircleX className="size-5 shrink-0 text-faint" aria-hidden="true" />}
                        <div className="min-w-0 flex-1">
                          <p className={cn("text-[14.5px] font-semibold", ok ? "text-primary" : "text-faint")}>{PERMISSION_LABELS[k]}</p>
                          <p className="text-[12.5px] text-muted-foreground">{PERMISSION_HINTS[k]}</p>
                        </div>
                        <span className={cn("rounded-md px-2 py-1 text-[12px] font-bold", ok ? "bg-success/10 text-success" : "bg-muted text-faint")}>{ok ? "Autorisé" : "Refusé"}</span>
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
                  <button type="button" onClick={() => setPerms(defaultPermissions(e.type))} className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-muted px-3 text-[12px] font-bold uppercase tracking-[0.04em] text-primary hover:bg-card">
                    <RotateCcw className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    Réinitialiser ({e.type})
                  </button>
                </div>
                <div className="space-y-2.5">
                  {PERMISSIONS.map((k) => (
                    <label key={k} className={cn("flex cursor-pointer items-center gap-3.5 rounded-lg border px-4 py-3 transition-colors", perms[k] ? "border-primary/30 bg-card" : "border-border bg-card hover:border-input")}>
                      <Checkbox checked={perms[k]} onCheckedChange={(c) => setPerms((p) => ({ ...p, [k]: Boolean(c) }))} className="size-5" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14.5px] font-bold text-primary">{PERMISSION_LABELS[k]}</span>
                        <span className="block text-[12.5px] text-muted-foreground">{PERMISSION_HINTS[k]}</span>
                      </span>
                      <span className={cn("rounded-md px-2 py-1 text-[12px] font-bold", perms[k] ? "bg-success/10 text-success" : "bg-muted text-faint")}>{perms[k] ? "Accordée" : "Désactivée"}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="border-t border-secondary pt-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h4 className={titreSection}>Sociétés accessibles ({assignees.length} / {societes.length})</h4>
                  <span className="flex gap-2">
                    <button type="button" className="h-8 rounded-md border border-border bg-card px-3 text-[12.5px] font-semibold text-primary hover:bg-muted" onClick={() => setAssignees(societes.map((s) => s.id))}>Tout cocher</button>
                    <button type="button" className="h-8 rounded-md border border-border bg-card px-3 text-[12.5px] font-semibold text-foreground-soft hover:bg-muted" onClick={() => setAssignees([])}>Tout décocher</button>
                  </span>
                </div>
                <label className="mb-2.5 flex h-10 items-center gap-2 rounded-md border border-border bg-muted px-3">
                  <Search className="size-4 text-faint" aria-hidden="true" />
                  <input value={filtre} onChange={(ev) => setFiltre(ev.target.value)} placeholder="Filtrer les sociétés accessibles…" aria-label="Filtrer les sociétés accessibles" className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] text-primary outline-none placeholder:text-faint" />
                </label>
                <ul className="max-h-[300px] overflow-y-auto rounded-lg border border-border">
                  {societesFiltrees.length === 0 && <li className="px-4 py-4 text-center text-[13px] text-muted-foreground">Aucune société.</li>}
                  {societesFiltrees.map((s) => (
                    <li key={s.id} className="border-b border-secondary last:border-b-0">
                      <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-muted">
                        <Checkbox checked={assignees.includes(s.id)} onCheckedChange={() => setAssignees((a) => (a.includes(s.id) ? a.filter((x) => x !== s.id) : [...a, s.id]))} />
                        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-muted text-[11px] font-extrabold text-primary" aria-hidden="true">{initials(s.raisonSociale)}</span>
                        <span className="min-w-0 flex-1 truncate text-[14px] text-primary">{s.raisonSociale}</span>
                        <span className="font-mono text-[12px] text-faint">{s.code}</span>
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
              pastilles={lien && <span className="rounded-md border border-accent/40 bg-ivoire px-3 py-1.5 text-[12.5px] font-bold text-warning">Usage unique · {lien.but === "activation" ? "72 h" : "24 h"}</span>}
              pied={<>{retour}<span className="flex-1" /><button type="button" className={boutonClair} onClick={fermer}>Fermer</button></>}
            >
              <div className="rounded-lg border border-border bg-muted px-4 py-4">
                <div className="mb-2.5 flex items-center justify-between gap-2">
                  <h4 className={titreSection}>Lien d'activation sécurisé</h4>
                  <button type="button" disabled={lienEnCours} onClick={() => void obtenirLien()} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-primary hover:underline disabled:opacity-50">
                    <RotateCcw className="size-3.5" aria-hidden="true" />
                    Régénérer
                  </button>
                </div>
                {lienEnCours ? (
                  <p className="text-[13px] text-muted-foreground">Création du lien…</p>
                ) : lien ? (
                  <div className="flex gap-2.5">
                    <input readOnly value={lien.lien} aria-label="Lien d'accès" onFocus={(ev) => ev.target.select()} className="h-11 min-w-0 flex-1 rounded-md border border-accent/40 bg-ivoire px-3.5 font-mono text-[13px] text-primary outline-none" />
                    <button type="button" className={cn(boutonMarine, "h-11 px-5")} onClick={() => copier(lien.lien, "Lien")}>
                      <Copy className="size-4 text-accent" aria-hidden="true" />
                      Copier
                    </button>
                  </div>
                ) : (
                  <p className="text-[13px] text-muted-foreground">Le lien n'a pas pu être créé. Réessayez avec « Régénérer ».</p>
                )}
              </div>
              {lien && (
                <div className="grid gap-3 sm:grid-cols-2">
                  {lien.emailEnvoi && (
                    <div className="flex gap-3 rounded-lg border border-border bg-card px-4 py-4">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-primary" aria-hidden="true">{lien.emailEnvoi === "envoye" ? <Check className="size-4" /> : <Mail className="size-4" />}</span>
                      <div>
                        <p className="text-[14px] font-bold text-primary">{lien.emailEnvoi === "envoye" ? "Envoyé par email" : "Transmission manuelle"}</p>
                        <p className="mt-0.5 text-[13px] text-muted-foreground">{ETAT_EMAIL[lien.emailEnvoi]}</p>
                      </div>
                    </div>
                  )}
                  <div className="flex gap-3 rounded-lg border border-accent/40 bg-ivoire px-4 py-4">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-accent/40 bg-card text-primary" aria-hidden="true"><Info className="size-4" /></span>
                    <div>
                      <p className="text-[14px] font-bold text-primary">Confidentialité du lien</p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">Ce lien ne sera plus affiché une fois cette fenêtre fermée. Utilisez « Lien d'accès » pour en obtenir un autre.</p>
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
                <p className="mt-1.5 px-1 text-[12.5px] text-muted-foreground">Responsable des collaborateurs : gère l'équipe et voit toutes les sociétés, sans Journal/Paramètres/État client/Bordereaux.</p>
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
              <div className="rounded-lg border border-border bg-muted p-4">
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
              <p className="text-[13.5px] text-foreground-soft">La personne pourra se reconnecter à tout moment avec son mot de passe après fermeture d'une session.</p>
              <ListeAppareils
                charger={charger}
                fermer={fermerSession}
                vide={
                  <span className="flex items-center gap-3.5 rounded-lg border border-border bg-muted px-4 py-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg border border-success/30 bg-success/10 text-success" aria-hidden="true"><CircleCheck className="size-5" /></span>
                    <span>
                      <b className="block text-[14.5px] font-bold text-primary">Aucune session ouverte pour ce compte.</b>
                      <span className="block text-[13px] text-muted-foreground">Aucun appareil n'est actuellement connecté avec les identifiants de {nom}.</span>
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
