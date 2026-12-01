import { useEffect } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  FolderOpen,
  Mail,
  MapPin,
  Pencil,
  PauseCircle,
  Phone,
  Copy,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useCollectes } from "@/store/collectes";
import type { Societe, Statut } from "@/types";
import { AccesCreeVue, CompteFormVue, SocieteEmployesSection, useComptesSociete, type ComptesSociete } from "./SocieteEmployesSection";

const STATUT_PASTILLE: Record<Statut, { icone: typeof CheckCircle2; libelle: string; classe: string }> = {
  actif: { icone: CheckCircle2, libelle: "Actif", classe: "bg-[#D1FAE5] text-[#047857]" },
  en_attente: { icone: Clock, libelle: "En attente", classe: "bg-[#FEF3C7] text-[#B45309]" },
  inactif: { icone: PauseCircle, libelle: "Inactif", classe: "bg-white/15 text-white" },
};

function initiales(nom: string) {
  const ordre = nom.trim().match(/^\d{1,3}/);
  if (ordre) return ordre[0];
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  return mots.length > 1 ? `${mots[0][0]}${mots[1][0]}`.toUpperCase() : nom.slice(0, 2).toUpperCase();
}

function Carte({ icone: Icone, titre, children }: { icone: typeof FileText; titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-[#E6EBF1] bg-white px-4 pb-1 pt-3">
      <h3 className="flex items-center gap-2 border-b border-[#EEF2F6] pb-2 text-[11px] font-bold uppercase tracking-[0.1em] text-[#0D2142]">
        <Icone className="size-4" aria-hidden="true" />
        {titre}
      </h3>
      {children}
    </section>
  );
}

/** Copie une valeur (RNE, TVA, e-mail) d'un clic. */
function Copier({ valeur, libelle }: { valeur: string; libelle: string }) {
  return (
    <button
      type="button"
      aria-label={`Copier ${libelle}`}
      title="Copier"
      onClick={() => void navigator.clipboard?.writeText(valeur).then(() => toast.success(`${libelle} copié`)).catch(() => toast.error("Copie impossible"))}
      className="grid size-7 shrink-0 place-items-center rounded-md text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#0D2142]"
    >
      <Copy className="size-3.5" aria-hidden="true" />
    </button>
  );
}

function Ligne({ icone: Icone, libelle, children, action, mono = false }: { icone?: typeof FileText; libelle: string; children: React.ReactNode; action?: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-2 border-b border-[#EEF2F6] py-2 text-[12.5px] last:border-b-0">
      {Icone && <Icone className="size-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />}
      <span className="shrink-0 text-[#64748B]">{libelle}</span>
      <span className={cn("ml-auto min-w-0 truncate text-right font-semibold text-[#0D2142]", mono && "font-mono")}>{children}</span>
      {action}
    </div>
  );
}

/** Bouton rond d'appel ou d'e-mail, réservé au téléphone (cible de 40 px). */
function Rond({ href, libelle, children }: { href: string; libelle: string; children: React.ReactNode }) {
  return (
    <a href={href} aria-label={libelle} className="hidden size-10 shrink-0 place-items-center rounded-full border border-border text-primary max-sm:grid">
      {children}
    </a>
  );
}

interface Etape {
  cle: string;
  titre: string;
  aide: string;
  fait: boolean;
  /** Rappel à droite d'une étape faite (date, « Active »). */
  detail?: string;
  detailVert?: boolean;
  action?: { libelle: string; onClick: () => void };
}

/** Cadre « Pour démarrer » d'une société neuve : ce qu'il reste à faire, avec un raccourci pour chaque étape. */
function PourDemarrer({ etapes }: { etapes: Etape[] }) {
  const faites = etapes.filter((e) => e.fait).length;
  const complet = faites === etapes.length;
  return (
    <section aria-label="Pour démarrer" className="overflow-hidden rounded-xl border border-[#E6EBF1] bg-white">
      <header className="flex items-center gap-2.5 px-4 py-2.5">
        <span className="grid size-7 place-items-center rounded-lg bg-[#F1F5F9] text-[#0D2142]" aria-hidden="true"><ShieldCheck className="size-4" /></span>
        <h3 className="text-[13.5px] font-bold text-[#0D2142]">Pour démarrer</h3>
        <span className={cn("ml-auto font-mono text-[12px] font-semibold", complet ? "text-[#059669]" : "text-[#0D2142]")}>{faites} sur {etapes.length}</span>
      </header>
      <div className="h-1.5 bg-[#EEF2F6]" aria-hidden="true">
        <i className={cn("block h-full transition-all", complet ? "bg-[#10B981]" : "bg-[#0D2142]")} style={{ width: `${Math.round((faites / etapes.length) * 100)}%` }} />
      </div>
      <ol>
        {etapes.map((e, i) => (
          <li key={e.cle} className={cn("flex items-center gap-2.5 border-t border-[#EEF2F6] px-4 py-2 first:border-t-0", !e.fait && "bg-[#F8FAFC]")}>
            <span className={cn("grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-extrabold", e.fait ? "bg-[#ECFDF5] text-[#059669]" : "bg-[#0D2142] text-white")}>
              {e.fait ? <Check className="size-4" aria-hidden="true" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-[#0D2142]">{e.titre}</p>
              {!e.fait && e.aide && <p className="text-[11.5px] text-[#64748B]">{e.aide}</p>}
            </div>
            {e.fait && e.detail && <span className={cn("shrink-0 text-[11.5px]", e.detailVert ? "font-semibold text-[#059669]" : "font-mono text-[#64748B]")}>{e.detail}</span>}
            {!e.fait && e.action && (
              <button
                type="button"
                onClick={e.action.onClick}
                className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#0D2142] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {e.action.libelle}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

export function SocieteViewSheet({
  open,
  onOpenChange,
  societe,
  onEdit,
  onOpenDossiers,
  onCreerCollecte,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  societe: Societe | null;
  onEdit?: (societe: Societe) => void;
  onOpenDossiers?: (societe: Societe) => void;
  /** Ouvre la création d'une collecte pour cette société (étape « Pour démarrer »). */
  onCreerCollecte?: (societe: Societe) => void;
}) {
  const comptes = useComptesSociete(societe?.id ?? "");
  const { reinitialiser } = comptes;
  // À la fermeture, ou quand on change de société, la carte repart de la fiche.
  useEffect(() => {
    if (!open) reinitialiser();
  }, [open, societe?.id, reinitialiser]);
  // Toutes les vues (fiche, compte, accès) ont un en-tête marine : la croix reste blanche.
  const surBandeau = true;

  return (
    <Dialog open={open} onOpenChange={(ouvert) => { if (!ouvert && comptes.busy) return; onOpenChange(ouvert); }}>
      <DialogContent
        // Pleine page sur téléphone ; carte centrée ailleurs.
        className={cn(
          "flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] flex-col gap-0 overflow-hidden rounded-2xl border-[#E6EBF1] p-0 shadow-[0_30px_70px_-24px_rgba(13,33,66,0.55)] max-sm:left-0 max-sm:top-0 max-sm:h-[100dvh] max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none [&>button.absolute]:z-10",
          comptes.vue === "fiche" ? "max-w-[640px]" : "max-w-[520px]",
          surBandeau && "[&>button.absolute]:right-5 [&>button.absolute]:top-[25px] [&>button.absolute]:text-white [&>button.absolute]:opacity-90",
        )}
      >
        {societe && <Contenu societe={societe} comptes={comptes} onEdit={onEdit} onOpenDossiers={onOpenDossiers} onCreerCollecte={onCreerCollecte} />}
      </DialogContent>
    </Dialog>
  );
}

function Contenu({
  societe,
  comptes,
  onEdit,
  onOpenDossiers,
  onCreerCollecte,
}: {
  societe: Societe;
  comptes: ComptesSociete;
  onEdit?: (societe: Societe) => void;
  onOpenDossiers?: (societe: Societe) => void;
  onCreerCollecte?: (societe: Societe) => void;
}) {
  const { isAdmin, can, canManageCollaborateurs, isCollaborateur } = usePermissions();
  // Les comptes de la société (responsable, délégués) : l'administrateur et le responsable des collaborateurs les gèrent.
  const gereContacts = isAdmin || canManageCollaborateurs;
  const canEdit = isAdmin || can("modifierSocietes");
  const peutCreerCollecte = Boolean(isAdmin || isCollaborateur) && Boolean(onCreerCollecte);
  const aDesCollectes = useCollectes((s) => s.list.some((c) => c.societeId === societe.id));

  // La carte change de vue sur place : fiche, nouveau compte, accès créé.
  if (gereContacts && comptes.vue === "compte") return <CompteFormVue comptes={comptes} />;
  if (gereContacts && comptes.vue === "acces") return <AccesCreeVue comptes={comptes} />;

  const etapes: Etape[] = [
    { cle: "creee", titre: "Société créée", aide: "", fait: true, detail: formatDate(societe.creeLe) },
    ...(gereContacts
      ? [{
          cle: "responsable",
          titre: "Ajouter le responsable",
          aide: "Reçoit un lien d'accès et gère ses délégués.",
          fait: comptes.employes.some((e) => !e.delegue),
          action: { libelle: "Ajouter", onClick: comptes.openAdd },
        }]
      : []),
    ...(peutCreerCollecte
      ? [{
          cle: "collecte",
          titre: "Créer la première collecte",
          aide: "Demandez les pièces du mois à la société.",
          fait: aDesCollectes,
          detail: "Active",
          detailVert: true,
          action: { libelle: "Créer", onClick: () => onCreerCollecte?.(societe) },
        }]
      : []),
  ];
  // Le cadre n'apparaît que s'il reste quelque chose à faire (et seulement pour les étapes que la personne peut accomplir).
  const demarrage = etapes.length > 1 && etapes.some((e) => !e.fait);
  const { icone: IconeStatut, libelle: libelleStatut, classe: classeStatut } = STATUT_PASTILLE[societe.statut];

  return (
    <>
      <DialogHeader className="flex-row items-center gap-3 space-y-0 bg-[#0D2142] px-5 py-3.5 pr-14 text-white">
        <span className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-gradient-to-b from-[#F2BE5C] to-[#E5A63E] text-[15px] font-extrabold text-[#0D2142] shadow-[0_8px_18px_-10px_rgba(229,166,62,0.9)]" aria-hidden="true">
          {initiales(societe.raisonSociale)}
        </span>
        <div className="min-w-0 flex-1">
          <DialogTitle className="truncate text-[18px] font-bold leading-tight tracking-[-0.01em] text-white">{societe.raisonSociale}</DialogTitle>
          <DialogDescription className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-white/90">
            <b className="font-bold">{societe.theme}</b>
            <span className="text-white/40" aria-hidden="true">·</span>
            <span className="font-mono">{societe.rne || "RNE non renseigné"}</span>
            {societe.code && <><span className="text-white/40" aria-hidden="true">·</span><span className="font-mono text-[#E8AC4E]">{societe.code}</span></>}
          </DialogDescription>
        </div>
        <span className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] font-bold", classeStatut)}>
          <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
          <IconeStatut className="sr-only" aria-hidden="true" />
          {libelleStatut}
        </span>
      </DialogHeader>

      <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto bg-[#F8FAFC] px-5 py-4">
        {demarrage && <PourDemarrer etapes={etapes} />}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <Carte icone={FileText} titre="Identité">
            <Ligne libelle="RNE" mono action={societe.rne ? <Copier valeur={societe.rne} libelle="RNE" /> : undefined}>{societe.rne || "—"}</Ligne>
            <Ligne libelle="N° TVA" mono action={societe.tva ? <Copier valeur={societe.tva} libelle="N° TVA" /> : undefined}>{societe.tva || "—"}</Ligne>
            <Ligne libelle="Créée le" mono>{formatDate(societe.creeLe)}</Ligne>
          </Carte>

          <Carte icone={Phone} titre="Coordonnées">
            <Ligne
              icone={Phone}
              libelle="Téléphone"
              action={societe.telephone ? <Rond href={`tel:${societe.telephone}`} libelle={`Appeler ${societe.telephone}`}><Phone className="size-4" aria-hidden="true" /></Rond> : undefined}
            >
              {societe.telephone ? <a className="hover:underline" href={`tel:${societe.telephone}`}>{societe.telephone}</a> : "—"}
            </Ligne>
            <Ligne
              icone={Mail}
              libelle="Email"
              action={societe.email ? <><Copier valeur={societe.email} libelle="Email" /><Rond href={`mailto:${societe.email}`} libelle={`Écrire à ${societe.email}`}><Mail className="size-4" aria-hidden="true" /></Rond></> : undefined}
            >
              {societe.email ? <a className="hover:underline" href={`mailto:${societe.email}`}>{societe.email}</a> : "—"}
            </Ligne>
            <Ligne icone={MapPin} libelle="Adresse">{societe.adresse || "—"}</Ligne>
          </Carte>
        </div>

        {gereContacts && <SocieteEmployesSection comptes={comptes} peutSupprimer={isAdmin} videMasque={demarrage} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EEF2F6] bg-white px-5 py-3 max-sm:flex-col-reverse max-sm:items-stretch [&>button]:max-sm:h-12">
        {canEdit && onEdit && (
          <Button type="button" variant="outline" className="h-9 gap-1.5 rounded-[10px] border-[#E2E8F0] px-3.5 text-[13px] font-semibold text-[#0D2142]" onClick={() => onEdit(societe)}>
            <Pencil className="size-4" aria-hidden="true" />
            Modifier la société
          </Button>
        )}
        {onOpenDossiers && (
          <Button type="button" className="ml-auto h-9 gap-1.5 rounded-[10px] bg-[#0D2142] px-4 text-[13px] font-bold text-white hover:bg-[#17325C] max-sm:ml-0" onClick={() => onOpenDossiers(societe)}>
            <FolderOpen className="size-4 text-[#E8AC4E]" aria-hidden="true" />
            Mes dossiers
          </Button>
        )}
      </div>
    </>
  );
}
