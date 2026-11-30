import { useEffect, useState, type ClipboardEvent as ReactClipboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Download, Eye, FileText, Folder, FolderOpen, FolderPlus, Plus, Search, Trash2, Upload } from "lucide-react";
import { anneeDuLibelle } from "@/lib/structurationMois";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contenuNoeud, noeudADuContenu } from "@/lib/contenus";
import { downloadDataUrl } from "@/lib/file";
import { cn, formatDate } from "@/lib/utils";
import type { Noeud, Societe } from "@/types";
import { armoiresDe, contexteDe, SelecteursSocieteAnnee, sigleTiroir, useGroupeAnnee, type SelectionGroupeAnnee } from "./useGroupeAnnee";
import "./structuration-armoire.css";

const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;

const aDesFichiers = (e: DataTransfer | null) => Boolean(e && Array.from(e.types).includes("Files"));

/** Fichiers d'un collage (Ctrl + V ou clic droit → Coller) : fichiers copiés depuis l'explorateur, ou capture d'écran / image du presse-papiers. */
export function fichiersDuPressePapiers(data: DataTransfer | null): File[] {
  if (!data) return [];
  const liste = Array.from(data.files ?? []);
  if (liste.length > 0) return liste;
  return Array.from(data.items ?? []).flatMap((item) => {
    const fichier = item.kind === "file" ? item.getAsFile() : null;
    return fichier ? [fichier] : [];
  });
}

/** Zone de dépôt du tiroir : on y glisse des fichiers, on clique pour parcourir, ou on les colle (Ctrl + V ; clic droit → Coller, menu natif du navigateur).
 * C'est un champ de saisie bloqué : le navigateur propose « Coller » dans son menu contextuel, et le collage ne dépose jamais de texte. */
function ZoneDepot({ tiroir, actif, onFichiers, onParcourir }: { tiroir: string; actif: boolean; onFichiers: (fichiers: File[]) => void; onParcourir: () => void }) {
  return (
    <div
      role="textbox"
      aria-label={`Zone de dépôt du tiroir ${tiroir} : glissez des fichiers ici ou collez-les`}
      aria-multiline="false"
      tabIndex={0}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      onClick={onParcourir}
      onPaste={(e: ReactClipboardEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        const fichiers = fichiersDuPressePapiers(e.clipboardData);
        if (fichiers.length > 0) onFichiers(fichiers);
      }}
      onBeforeInput={(e) => e.preventDefault()}
      onCut={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          onParcourir();
          return;
        }
        if (e.ctrlKey || e.metaKey || e.key === "Tab" || e.key === "Escape") return;
        e.preventDefault();
      }}
      className={cn("struct-depot", actif && "is-actif")}
    >
      <Upload className="size-4 shrink-0 text-[#B8862F]" aria-hidden="true" />
      <span className="min-w-0" contentEditable={false}>
        <b className="font-semibold text-[#0D2142]">Glissez des fichiers ici</b>, cliquez pour parcourir, ou collez avec <kbd>Ctrl</kbd> + <kbd>V</kbd>.
      </span>
      <span className="struct-depot__parcourir" contentEditable={false} aria-hidden="true">Parcourir →</span>
    </div>
  );
}

function telecharger(n: Noeud) {
  if (!noeudADuContenu(n)) {
    toast.info("Contenu non conservé (fichier volumineux) — référence seule. Redéposez-le (8 Mo au plus) pour le télécharger.");
    return;
  }
  contenuNoeud(n)
    .then((d) => d && downloadDataUrl(d, n.libelle))
    .catch(() => toast.error("Téléchargement impossible"));
}

/** Vue générale de l'arborescence d'une société : la société a une ou plusieurs armoires (ses dossiers d'année) ; chaque dossier d'une armoire est un tiroir.
 * Les tiroirs sont listés à gauche (avec leur nombre de fichiers) ; à droite, les dossiers suspendus (sous-dossiers) du tiroir filtrent un tableau de ses fichiers,
 * paginé et triable. On dépose en cliquant sur « Déposer un fichier » ou en glissant des fichiers sur le tableau ou sur un tiroir. La recherche met en évidence les tiroirs qui contiennent le fichier. */
const PAGE = 25;
const RACINE = "__racine__";
type Tri = { cle: "nom" | "date"; sens: 1 | -1 };

export function VueGenerale({ nodes, roots, getSocieteById, onOpenNode, onPreview, onDeposer, onAddFolder, onDelete, actions, emplacementSelecteurs, selection, className }: {
  nodes: Noeud[];
  roots: Noeud[];
  getSocieteById: (id: string | null) => Societe | null;
  /** Ouvre un dossier dans « Documents ». */
  onOpenNode: (n: Noeud) => void;
  /** Aperçu d'un fichier (clic sur sa fiche). */
  onPreview?: (n: Noeud) => void;
  /** Dépose des fichiers dans un dossier : sans fichiers, ouvre le choix de fichiers ; absent, la zone de dépôt n'est pas proposée. */
  onDeposer?: (dossier: Noeud, fichiers?: File[]) => void;
  /** Crée un dossier dans ce dossier (un tiroir dans l'armoire, un sous-dossier dans le tiroir) ; absent, les boutons ne sont pas proposés. */
  onAddFolder?: (parent: Noeud) => void;
  /** Supprime un fichier (après confirmation de la page) ; absent, pas de corbeille. */
  onDelete?: (n: Noeud) => void;
  /** Boutons de la barre (ajouter une arborescence, instancier pour toutes les sociétés) quand ils ne sont pas dans la barre du haut de la page. */
  actions?: ReactNode;
  /** Emplacement de la barre de contexte de la page (à côté des onglets) où se placent société et année ; absent, ils s'affichent en tête du cadre. */
  emplacementSelecteurs?: HTMLElement | null;
  /** Société et année partagées avec la page (en-tête) ; absent, la vue garde les siennes. */
  selection?: SelectionGroupeAnnee;
  className?: string;
}) {
  const propre = useGroupeAnnee(nodes, roots, getSocieteById);
  const { groupes, groupe, setChoix, annees, annee, setAnneeChoix, sansArborescence } = selection ?? propre;
  const [ouvertId, setOuvertId] = useState<string | null>(null);
  const [sousId, setSousId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");
  const [survol, setSurvol] = useState<string | null>(null);
  // Page du tableau pour le tiroir, le dossier suspendu, la recherche et le tri en cours (on repart de la première page dès que l'un d'eux change).
  const [pageEtat, setPageEtat] = useState<{ cle: string; n: number }>({ cle: "", n: 0 });
  const [tri, setTri] = useState<Tri>({ cle: "date", sens: -1 });
  const [armoireId, setArmoireId] = useState<string | null>(null);
  const q = recherche.trim().toLowerCase();

  const armoires = armoiresDe(groupe, nodes, annee);

  // Une seule armoire à la fois (celle que l'on choisit ; sinon la première qui contient des fichiers) : la page ne s'allonge pas avec le nombre d'armoires.
  const armoireVisible = armoires.find((a) => a.annuel.id === armoireId) ?? armoires.find((a) => a.tiroirs.some((t) => t.fichiers.length > 0)) ?? armoires[0] ?? null;

  // Tiroir ouvert (même règle que l'affichage) : c'est lui qui reçoit les fichiers collés ou déposés hors de sa zone.
  const tiroirCourant = armoireVisible
    ? armoireVisible.tiroirs.find((t) => t.dossier.id === ouvertId) ?? armoireVisible.tiroirs.find((t) => t.fichiers.length > 0) ?? armoireVisible.tiroirs[0] ?? null
    : null;

  // Ctrl + V n'importe où dans la vue (hors d'un champ de saisie et d'une fenêtre ouverte) : les fichiers collés vont dans le tiroir ouvert.
  useEffect(() => {
    if (!onDeposer || !tiroirCourant) return;
    const dossier = tiroirCourant.dossier;
    const surCollage = (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const cible = e.target as HTMLElement | null;
      if (cible?.closest("input, textarea, select, [contenteditable]")) return;
      if (document.querySelector('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]')) return;
      const fichiers = fichiersDuPressePapiers(e.clipboardData);
      if (fichiers.length === 0) return;
      e.preventDefault();
      onDeposer(dossier, fichiers);
    };
    document.addEventListener("paste", surCollage);
    return () => document.removeEventListener("paste", surCollage);
  }, [onDeposer, tiroirCourant]);

  function choisir(id: string) {
    setOuvertId(id);
    setSousId(null);
  }

  const boutonClair = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-white px-3 text-[12.5px] font-semibold text-[#0D2142] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5 [&_svg]:shrink-0";
  const enTete = "px-4 py-2.5 text-left text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#64748B]";

  return (
    <div
      onDragOver={(e) => {
        if (!onDeposer || e.defaultPrevented || !tiroirCourant || !aDesFichiers(e.dataTransfer)) return;
        e.preventDefault();
        setSurvol("depot");
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(null);
      }}
      onDrop={(e) => {
        if (!onDeposer || e.defaultPrevented || !tiroirCourant || !aDesFichiers(e.dataTransfer)) return;
        e.preventDefault();
        setSurvol(null);
        onDeposer(tiroirCourant.dossier, Array.from(e.dataTransfer.files));
      }}
    >
      <div className={cn("struct-vue", className)}>
      {emplacementSelecteurs ? (
        createPortal(<SelecteursSocieteAnnee groupes={groupes} groupe={groupe} onGroupe={setChoix} annees={annees} annee={annee} onAnnee={setAnneeChoix} droite={actions} contexte={contexteDe(groupe, getSocieteById)} />, emplacementSelecteurs)
      ) : (
        <div className="struct-bande border-b border-border">
          <SelecteursSocieteAnnee groupes={groupes} groupe={groupe} onGroupe={setChoix} annees={annees} annee={annee} onAnnee={setAnneeChoix} droite={actions} />
        </div>
      )}

      {armoires.length > 0 && (
        <div className="struct-armoires">
          <div role="tablist" aria-label="Armoires de la société" className="flex min-w-0 flex-wrap gap-2.5">
            {armoires.map(({ annuel, tiroirs }) => {
              const n = tiroirs.reduce((t, x) => t + x.fichiers.length, 0);
              const actif = armoireVisible?.annuel.id === annuel.id;
              return (
                <button
                  key={annuel.id}
                  type="button"
                  role="tab"
                  aria-selected={actif}
                  title="Double-clic : ouvrir l'armoire dans Documents"
                  onClick={() => {
                    setArmoireId(annuel.id);
                    setOuvertId(null);
                    setSousId(null);
                  }}
                  onDoubleClick={() => onOpenNode(annuel)}
                  className={cn("struct-armoire-onglet", actif && "is-actif")}
                >
                  <Folder className="size-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{annuel.libelle}</span>
                  <span className="struct-armoire-onglet__nb">{n}</span>
                </button>
              );
            })}
          </div>
          {onAddFolder && armoireVisible && (
            <button type="button" onClick={() => onAddFolder(armoireVisible.annuel)} className={cn(boutonClair, "ml-auto")}>
              <Plus className="text-[#B8862F]" aria-hidden="true" /> Nouveau tiroir
            </button>
          )}
        </div>
      )}

      {(armoireVisible ? [armoireVisible] : []).map(({ annuel, tiroirs }) => {
        const total = tiroirs.reduce((t, x) => t + x.fichiers.length, 0);
        const remplis = tiroirs.filter((t) => t.fichiers.length > 0).length;
        const max = Math.max(1, ...tiroirs.map((x) => x.fichiers.length));
        // Le tiroir choisi reste celui de l'utilisateur ; sinon le premier rempli, ou le premier de la liste.
        const choisi = tiroirs.find((t) => t.dossier.id === ouvertId) ?? tiroirs.find((t) => t.fichiers.length > 0) ?? tiroirs[0] ?? null;
        return (
          <section key={annuel.id} aria-label={`Armoire ${annuel.libelle}`} className="struct-armoire">
            <div className="struct-armoire__gauche">
              <div className="struct-armoire-carte">
                <p className="flex items-center justify-between gap-2">
                  <span className="text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#64748B]">Armoire active</span>
                  {(anneeDuLibelle(annuel.libelle) ?? annee) !== null && <span className="text-[11.5px] font-semibold text-[#B8862F]">Exercice {anneeDuLibelle(annuel.libelle) ?? annee}</span>}
                </p>
                <h2 className="mt-1.5 flex min-w-0 items-center gap-2 text-[16px] font-bold leading-tight text-[#0D2142]" title={annuel.libelle}>
                  <Folder className="size-4 shrink-0 text-[#B8862F]" aria-hidden="true" />
                  <span className="truncate">{annuel.libelle}</span>
                </h2>
                <p className="mt-2 flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-[#64748B]">{remplis}/{tiroirs.length} tiroirs remplis</span>
                  <b className="font-semibold text-[#0D2142]">{pluriel(total, "fichier")}</b>
                </p>
                <i className="struct-armoire-carte__jauge" aria-hidden="true"><b style={{ width: `${tiroirs.length ? Math.round((remplis / tiroirs.length) * 100) : 0}%` }} /></i>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
                <Input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Filtrer un tiroir ou un document…" aria-label="Chercher un tiroir ou fichier" className="h-9 rounded-xl border-[#E2E8F0] bg-white pl-9 text-[12.5px] shadow-none" />
              </div>
              <p className="flex items-center justify-between px-1 text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#64748B]">
                Tiroirs de classement <span className="font-semibold tabular-nums text-[#94A3B8]">{tiroirs.length}</span>
              </p>
              {tiroirs.length === 0 ? (
                <p className="py-4 text-sm text-muted-foreground">Aucun tiroir : ajoutez des dossiers à ce dossier d'année.</p>
              ) : (
                <div role="tablist" aria-orientation="vertical" aria-label={`Tiroirs de ${annuel.libelle}`} className="struct-tiroirs" data-testid="structuration-onglets">
                  {tiroirs.map(({ dossier, fichiers }) => {
                    const k = fichiers.length;
                    const trouve = q !== "" && (dossier.libelle.toLowerCase().includes(q) || fichiers.some((f) => f.fichier.libelle.toLowerCase().includes(q)));
                    const actif = choisi?.dossier.id === dossier.id;
                    return (
                      <button
                        key={dossier.id}
                        type="button"
                        role="tab"
                        aria-selected={actif}
                        aria-label={`Tiroir ${dossier.libelle}, ${pluriel(k, "fichier")}`}
                        data-etat={trouve ? "trouve" : q !== "" ? "estompe" : undefined}
                        onClick={() => choisir(dossier.id)}
                        onDoubleClick={() => onOpenNode(dossier)}
                        onDragOver={(e) => {
                          if (!onDeposer || !aDesFichiers(e.dataTransfer)) return;
                          e.preventDefault();
                          setSurvol(dossier.id);
                        }}
                        onDragLeave={() => setSurvol(null)}
                        onDrop={(e) => {
                          if (!onDeposer || !aDesFichiers(e.dataTransfer)) return;
                          e.preventDefault();
                          setSurvol(null);
                          onDeposer(dossier, Array.from(e.dataTransfer.files));
                        }}
                        className={cn(
                          "struct-tiroir focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          actif && "is-actif",
                          trouve && "is-trouve",
                          q !== "" && !trouve && "opacity-40",
                          survol === dossier.id && "is-survol",
                        )}
                      >
                        <span className="struct-tiroir__sigle">{sigleTiroir(dossier.libelle)}</span>
                        <span className="struct-tiroir__nom">{dossier.libelle}</span>
                        <em className={cn("struct-tiroir__nb", k === 0 && "is-zero")}>{pluriel(k, "fichier")}</em>
                        {dossier.description && <span className="struct-tiroir__desc">{dossier.description}</span>}
                        <i className="struct-tiroir__jauge" aria-hidden="true"><b style={{ width: `${Math.round((k / max) * 100)}%` }} /></i>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            {tiroirs.length > 0 && (
              <div className="struct-armoire__droite">
                {choisi && (() => {
                  const { dossier, fichiers } = choisi;
                  const sousDossiers = nodes.filter((n) => n.parentId === dossier.id && n.type === "dossier").sort((a, b) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true }));
                  const aLaRacine = fichiers.filter((f) => f.sous === null).length;
                  // Le dossier suspendu choisi appartient à un autre tiroir : on revient à « Tous ».
                  const sousActif = sousId === RACINE && aLaRacine > 0 && sousDossiers.length > 0 ? RACINE : sousDossiers.some((x) => x.id === sousId) ? sousId : null;
                  const liste = fichiers
                    .filter((f) => (sousActif === null || (sousActif === RACINE ? f.sous === null : f.sous?.id === sousActif)) && (q === "" || f.fichier.libelle.toLowerCase().includes(q)))
                    .sort((a, b) => tri.sens * (tri.cle === "nom" ? a.fichier.libelle.localeCompare(b.fichier.libelle, "fr", { numeric: true }) : a.fichier.majLe.localeCompare(b.fichier.majLe)));
                  const cleListe = `${dossier.id}|${sousActif ?? ""}|${q}|${tri.cle}${tri.sens}`;
                  const page = pageEtat.cle === cleListe ? pageEtat.n : 0;
                  const debut = page * PAGE;
                  const visibles = liste.slice(debut, debut + PAGE);
                  const triable = (cle: Tri["cle"], titre: string, classe = "") => (
                    <th aria-sort={tri.cle === cle ? (tri.sens === 1 ? "ascending" : "descending") : "none"} className={cn(enTete, classe)}>
                      <button type="button" onClick={() => setTri((t) => (t.cle === cle ? { cle, sens: t.sens === 1 ? -1 : 1 } : { cle, sens: cle === "nom" ? 1 : -1 }))} className="inline-flex items-center gap-1 uppercase tracking-[0.08em] hover:text-[#0D2142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {titre}
                        {tri.cle === cle && <span aria-hidden="true">{tri.sens === 1 ? "▴" : "▾"}</span>}
                      </button>
                    </th>
                  );
                  const filtres = [
                    { id: null as string | null, libelle: "Tous", n: fichiers.length, dossier: false },
                    ...(aLaRacine > 0 && sousDossiers.length > 0 ? [{ id: RACINE as string | null, libelle: "Racine", n: aLaRacine, dossier: false }] : []),
                    ...sousDossiers.map((x) => ({ id: x.id as string | null, libelle: x.libelle, n: fichiers.filter((f) => f.sous?.id === x.id).length, dossier: true })),
                  ];
                  return (
                    <section
                      aria-label={`Contenu du tiroir ${dossier.libelle}`}
                      className={cn("struct-tiroir-contenu", survol === "depot" && "is-survol")}
                      onDragOver={(e) => {
                        if (!onDeposer || !aDesFichiers(e.dataTransfer)) return;
                        e.preventDefault();
                        setSurvol("depot");
                      }}
                      onDragLeave={(e) => {
                        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSurvol(null);
                      }}
                      onDrop={(e) => {
                        if (!onDeposer || !aDesFichiers(e.dataTransfer)) return;
                        e.preventDefault();
                        setSurvol(null);
                        onDeposer(dossier, Array.from(e.dataTransfer.files));
                      }}
                    >
                      <div className="struct-tiroir-tete">
                        <span className="struct-tiroir-tete__icone" aria-hidden="true"><FolderOpen /></span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <h3 className="min-w-0 truncate text-[18px] font-bold leading-tight tracking-[-0.01em] text-[#0D2142]">Tiroir {dossier.libelle}</h3>
                            <span className="struct-pastille struct-pastille--sigle" aria-hidden="true">{sigleTiroir(dossier.libelle)}</span>
                            <span className="struct-pastille">{pluriel(fichiers.length, "fichier")}</span>
                          </div>
                          {dossier.description && <p className="mt-1 text-[12.5px] text-[#475569]">{dossier.description}</p>}
                          <p className="struct-tiroir-tete__meta">
                            <span>{annuel.libelle}</span>
                            {fichiers.length > 0 && <span>Dernier dépôt le {formatDate(fichiers[0].fichier.majLe)}</span>}
                            <span>{remplis}/{tiroirs.length} tiroirs remplis</span>
                          </p>
                        </div>
                        <div className="struct-tiroir-tete__actions">
                          {onDeposer && (
                            <button type="button" aria-label={`Déposer dans ${dossier.libelle}`} onClick={() => onDeposer(dossier)} className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0D2142] px-3 text-[12.5px] font-semibold text-white shadow-[0_6px_14px_-8px_rgba(13,33,66,0.6)] transition-colors hover:bg-[#16305A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-3.5">
                              <Upload aria-hidden="true" /> Déposer un fichier
                            </button>
                          )}
                          <span className="struct-groupe-btn">
                            {onAddFolder && (
                              <button type="button" onClick={() => onAddFolder(dossier)} aria-label={`Nouveau sous-dossier dans ${dossier.libelle}`}>
                                <FolderPlus className="text-[#B8862F]" aria-hidden="true" /> Sous-dossier
                              </button>
                            )}
                            <button type="button" onClick={() => onOpenNode(dossier)}>
                              <FileText aria-hidden="true" /> Ouvrir dans Documents
                            </button>
                          </span>
                        </div>
                      </div>

                      {fichiers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-3" role="group" aria-label="Dossiers suspendus">
                          {filtres.map((x) => (
                            <button
                              key={x.id ?? "tous"}
                              type="button"
                              aria-pressed={sousActif === x.id}
                              onClick={() => setSousId(x.id)}
                              title={x.libelle}
                              className={cn("struct-filtre", sousActif === x.id && "is-actif")}
                            >
                              {x.dossier && <Folder className="size-3.5 shrink-0" aria-hidden="true" />}
                              <span className="truncate">{x.libelle}</span>
                              <span className="tabular-nums">({x.n})</span>
                            </button>
                          ))}
                        </div>
                      )}

                      {onDeposer && (
                        <ZoneDepot tiroir={dossier.libelle} actif={survol === "depot"} onFichiers={(f) => onDeposer(dossier, f)} onParcourir={() => onDeposer(dossier)} />
                      )}
                      {liste.length === 0 ? (
                        <p className="pt-3 text-[13px] text-muted-foreground">
                          {q !== "" ? "Aucun fichier ne correspond à la recherche." : `Ce tiroir est vide${sousActif ? " pour ce dossier" : ""}.${onDeposer ? " Déposez un fichier pour commencer le classement." : ""}`}
                        </p>
                      ) : (
                        <div className="mt-3 overflow-hidden rounded-xl border border-[#E6EBF1]">
                          <div className="overflow-x-auto">
                            <table className="w-full border-collapse text-[13px]">
                              <thead>
                                <tr className="border-b border-[#EEF2F6] bg-[#F8FAFC]">
                                  {triable("nom", "Nom du document")}
                                  <th className={cn(enTete, "hidden md:table-cell")}>Sous-dossier</th>
                                  <th className={cn(enTete, "hidden text-right sm:table-cell")}>Taille</th>
                                  {triable("date", "Déposé le", "whitespace-nowrap")}
                                  <th className={cn(enTete, "text-right")}>Actions</th>
                                </tr>
                              </thead>
                              <tbody>
                                {visibles.map(({ fichier, sous }) => {
                                  const nom = (
                                    <span className="flex min-w-0 items-center gap-2.5">
                                      <span aria-hidden="true" className="struct-format">{(fichier.format ?? "").slice(0, 4) || "—"}</span>
                                      <span className="min-w-0 truncate font-semibold text-[#0D2142]" title={fichier.libelle}>{fichier.libelle}</span>
                                    </span>
                                  );
                                  return (
                                    <tr key={fichier.id} className="border-t border-[#EEF2F6] first:border-t-0 hover:bg-[#F8FAFC]">
                                      <td className="max-w-0 px-4 py-2 sm:max-w-[28rem]">
                                        {onPreview ? (
                                          <button type="button" className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onPreview(fichier)} aria-label={`Aperçu de ${fichier.libelle}`}>{nom}</button>
                                        ) : (
                                          nom
                                        )}
                                      </td>
                                      <td className="hidden max-w-[14rem] truncate px-4 py-2 text-[#64748B] md:table-cell" title={sous?.libelle}>
                                        {sous ? (
                                          <span className="inline-flex max-w-full items-center gap-1.5"><Folder className="size-3.5 shrink-0 text-[#94A3B8]" aria-hidden="true" /><span className="truncate">{sous.libelle}</span></span>
                                        ) : (
                                          <span className="text-[#94A3B8]">—</span>
                                        )}
                                      </td>
                                      <td className="hidden whitespace-nowrap px-4 py-2 text-right tabular-nums text-[#334155] sm:table-cell">{fichier.taille ?? "—"}</td>
                                      <td className="whitespace-nowrap px-4 py-2 tabular-nums text-[#334155]">{formatDate(fichier.majLe)}</td>
                                      <td className="whitespace-nowrap px-3 py-1.5">
                                        <span className="flex items-center justify-end gap-1">
                                          {onPreview && (
                                            <button type="button" onClick={() => onPreview(fichier)} aria-label={`Ouvrir l'aperçu de ${fichier.libelle}`} className="mr-1 inline-flex h-7 items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 text-[12px] font-semibold text-[#0D2142] transition-colors hover:border-[#CBD5E1] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                              <Eye className="size-3.5 text-[#B8862F]" aria-hidden="true" /> Aperçu
                                            </button>
                                          )}
                                          <button type="button" onClick={() => telecharger(fichier)} aria-label={`Télécharger ${fichier.libelle}`} title="Télécharger" className="grid size-7 place-items-center rounded-md text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#0D2142] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                            <Download className="size-3.5" aria-hidden="true" />
                                          </button>
                                          {onDelete && (
                                            <button type="button" onClick={() => onDelete(fichier)} aria-label={`Supprimer ${fichier.libelle}`} title="Supprimer" className="grid size-7 place-items-center rounded-md text-[#94A3B8] transition-colors hover:bg-[#FEF2F2] hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                                              <Trash2 className="size-3.5" aria-hidden="true" />
                                            </button>
                                          )}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 border-t border-[#EEF2F6] px-4 py-2 text-xs text-muted-foreground">
                            <span aria-live="polite">{debut + 1}–{Math.min(debut + PAGE, liste.length)} sur {liste.length}</span>
                            {liste.length > PAGE && (
                              <span className="flex items-center gap-1.5">
                                <Button type="button" variant="outline" size="sm" className="rounded-full border-primary/30 font-bold" disabled={page === 0} onClick={() => setPageEtat({ cle: cleListe, n: page - 1 })}>
                                  <ChevronLeft className="size-4" aria-hidden="true" /> Précédent
                                </Button>
                                <Button type="button" variant="outline" size="sm" className="rounded-full border-primary/30 font-bold" disabled={debut + PAGE >= liste.length} onClick={() => setPageEtat({ cle: cleListe, n: page + 1 })}>
                                  Suivant <ChevronRight className="size-4" aria-hidden="true" />
                                </Button>
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </section>
                  );
                })()}
              </div>
            )}
          </section>
        );
      })}
      {armoires.length === 0 && (
        <p className="px-4 py-6 text-sm text-muted-foreground">
          {sansArborescence ? "La société active n'a pas encore d'arborescence : choisissez une autre société ou créez-en une." : "Aucun dossier pour cette année."}
        </p>
      )}
      </div>
    </div>
  );
}
