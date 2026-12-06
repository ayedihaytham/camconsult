import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowUp,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  FilePlus,
  Folder,
  FolderPlus,
  Home,
  MoreHorizontal,
  MoveRight,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSocietes } from "@/store/data";
import type { Noeud } from "@/types";
import { sigleTiroir } from "./useGroupeAnnee";

interface FileTreeProps {
  nodes: Noeud[];
  currentId: string | null;
  canCreate: boolean;
  /** Ajout de fichiers dans un dossier, sans pouvoir créer de dossier (responsable ou délégué de société) ; par défaut, comme `canCreate`. */
  canAddFile?: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onNavigate: (id: string | null) => void;
  onAddFolder: (parentId: string | null) => void;
  onAddFile: (parentId: string) => void;
  onRename: (node: Noeud) => void;
  onMove: (node: Noeud) => void;
  onPreview: (node: Noeud) => void;
  onReparent: (nodeId: string, targetParentId: string | null) => void;
  onDelete: (node: Noeud) => void;
  /** Éléments à lister à la place des enfants du dossier courant (résultats d'une recherche ou d'un filtre). */
  items?: Noeud[];
  /** `items` est un résultat de recherche : chaque ligne indique le dossier où elle se trouve. */
  resultats?: boolean;
  /** Sélection de plusieurs éléments (suppression groupée, copie, export). */
  selectedIds?: string[];
  onSelectedIdsChange?: (ids: string[]) => void;
  /** Duplication d'une arborescence (dossiers racine). */
  onDuplicate?: (node: Noeud) => void;
  /** Afficher la société de chaque arborescence racine. */
  afficherSociete?: boolean;
  /** Barre affichée en tête de la carte (recherche, filtres, actions). */
  barre?: ReactNode;
  /** Fichiers glissés sur la zone de dépôt du dossier ouvert. */
  onDropFiles?: (parentId: string, fichiers: File[]) => void;
  /** Suppression des éléments sélectionnés (avec confirmation, côté page). */
  onBulkDelete?: () => void;
  /** Presse-papiers : copier des éléments, puis les coller dans le dossier ouvert. */
  presse?: { nb: number; enCours: boolean; onCopier: (ids: string[]) => void; onColler: () => void; onVider: () => void };
}

type Contenu = { dossiers: number; fichiers: number; dernier: string | null };

export function FileTree({
  nodes,
  currentId,
  canCreate,
  canAddFile = canCreate,
  canEdit,
  canDelete,
  onNavigate,
  onAddFolder,
  onAddFile,
  onRename,
  onMove,
  onPreview,
  onReparent,
  onDelete,
  items,
  resultats = false,
  selectedIds,
  onSelectedIdsChange,
  onDuplicate,
  afficherSociete = false,
  barre,
  onDropFiles,
  onBulkDelete,
  presse,
}: FileTreeProps) {
  const societes = useSocietes();
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | "root" | null>(null);
  const [depotSurvol, setDepotSurvol] = useState(false);
  /** Filtre du tiroir ouvert : « tous », « racine » (fichiers posés directement) ou l'id d'un sous-dossier. */
  const [sousFiltre, setSousFiltre] = useState<string>("tous");
  useEffect(() => setSousFiltre("tous"), [currentId]);

  const byParent = useMemo(() => {
    const map = new Map<string | null, Noeud[]>();
    for (const n of nodes) {
      const key = n.parentId;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(n);
    }
    return map;
  }, [nodes]);

  const trier = (a: Noeud, b: Noeud) =>
    a.type !== b.type ? (a.type === "dossier" ? -1 : 1) : a.libelle.localeCompare(b.libelle, "fr", { numeric: true });
  const childrenOf = (id: string | null) => [...(byParent.get(id) ?? [])].sort(trier);

  const nodeById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  const breadcrumb = useMemo(() => {
    const chain: Noeud[] = [];
    let cur = currentId ? nodeById.get(currentId) : undefined;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
    return chain;
  }, [currentId, nodeById]);
  const cheminActif = useMemo(() => new Set(breadcrumb.map((n) => n.id)), [breadcrumb]);
  const courant = currentId ? nodeById.get(currentId) : undefined;

  /** Dossiers, fichiers et dernier dépôt (tous niveaux) de chaque dossier. */
  const contenus = useMemo(() => {
    const map = new Map<string, Contenu>();
    const compter = (id: string): Contenu => {
      const deja = map.get(id);
      if (deja) return deja;
      const c: Contenu = { dossiers: 0, fichiers: 0, dernier: null };
      for (const n of byParent.get(id) ?? []) {
        if (n.type === "dossier") {
          const sous = compter(n.id);
          c.dossiers += 1 + sous.dossiers;
          c.fichiers += sous.fichiers;
          if (sous.dernier && (!c.dernier || sous.dernier > c.dernier)) c.dernier = sous.dernier;
        } else {
          c.fichiers += 1;
          if (!c.dernier || n.creeLe > c.dernier) c.dernier = n.creeLe;
        }
      }
      map.set(id, c);
      return c;
    };
    for (const n of nodes) if (n.type === "dossier") compter(n.id);
    return map;
  }, [nodes, byParent]);

  const fichiersSous = (id: string): Noeud[] =>
    childrenOf(id).flatMap((n) => (n.type === "fichier" ? [n] : fichiersSous(n.id)));

  const sousDossiers = courant && !resultats ? childrenOf(courant.id).filter((n) => n.type === "dossier") : [];
  // Filtre du dossier ouvert (pastilles Racine / sous-dossier) : prioritaire, sauf pendant une recherche.
  const filtreSousDossier = Boolean(courant) && !resultats && sousFiltre !== "tous";
  const currentChildren = filtreSousDossier && courant
    ? sousFiltre === "racine"
      ? childrenOf(courant.id).filter((n) => n.type === "fichier")
      : fichiersSous(sousFiltre)
    : items
      ? [...items].sort(trier)
      : childrenOf(currentId);

  const cheminDe = (n: Noeud) => {
    const chaine: string[] = [];
    let cur = n.parentId ? nodeById.get(n.parentId) : undefined;
    while (cur) {
      chaine.unshift(cur.libelle);
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
    return chaine.join(" · ");
  };
  // Une seule société : la racine porte son nom ; plusieurs : « Toutes les sociétés ».
  const societesDesNoeuds = new Set(nodes.map((n) => n.societeId).filter(Boolean));
  const nomRacine =
    societesDesNoeuds.size === 1
      ? societes.find((s) => s.id === [...societesDesNoeuds][0])?.raisonSociale ?? "Documents"
      : "Toutes les sociétés";
  const totalFichiers = useMemo(() => nodes.filter((n) => n.type === "fichier").length, [nodes]);
  const selection = new Set(selectedIds ?? []);
  const nbSelection = selectedIds?.length ?? 0;
  const basculerSelection = (id: string) => {
    if (!onSelectedIdsChange) return;
    onSelectedIdsChange(selection.has(id) ? (selectedIds ?? []).filter((x) => x !== id) : [...(selectedIds ?? []), id]);
  };
  const avecSelection = Boolean(onSelectedIdsChange) && (canDelete || (canCreate && Boolean(presse)));

  /** Un nœud peut-il être déposé dans `targetId` ? (pas dans lui-même ni ses descendants) */
  function canDrop(nodeId: string, targetId: string | null): boolean {
    if (nodeId === targetId) return false;
    const dragged = nodeById.get(nodeId);
    if (!dragged) return false;
    if (dragged.parentId === targetId) return false;
    let cur = targetId ? nodeById.get(targetId) : undefined;
    while (cur) {
      if (cur.id === nodeId) return false;
      cur = cur.parentId ? nodeById.get(cur.parentId) : undefined;
    }
    return true;
  }

  function handleDrop(targetId: string | null) {
    if (dragId && canDrop(dragId, targetId)) onReparent(dragId, targetId);
    setDragId(null);
    setDropTarget(null);
  }

  const dragProps = (node: Noeud) =>
    canEdit
      ? {
          draggable: true,
          onDragStart: (e: React.DragEvent) => {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", node.id);
            setDragId(node.id);
          },
          onDragEnd: () => {
            setDragId(null);
            setDropTarget(null);
          },
        }
      : {};

  const dropProps = (targetId: string | null, key: string | "root") =>
    canEdit
      ? {
          onDragOver: (e: React.DragEvent) => {
            if (dragId && canDrop(dragId, targetId)) {
              e.preventDefault();
              setDropTarget(key);
            }
          },
          onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            handleDrop(targetId);
          },
        }
      : {};


  const contenuCourant = courant ? contenus.get(courant.id) : undefined;
  const avecDepot = Boolean(canAddFile && courant && !resultats);

  return (
    <div className="struct-explorateur">
      {barre}
      <div className="grid lg:grid-cols-[300px_1fr]">
        {/* Colonne arbre */}
        <aside className="struct-arbre hidden min-w-0 lg:block" aria-label="Dossiers">
          <div className="struct-arbre__tete">
            <span>Dossiers</span>
            {canCreate && (
              <button type="button" onClick={() => onAddFolder(null)} aria-label="Nouveau dossier racine" className="struct-icone-btn">
                <FolderPlus aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate(null)}
            {...dropProps(null, "root")}
            className={cn("struct-arbre__racine", currentId === null && "is-actif", dropTarget === "root" && "ring-2 ring-accent")}
          >
            <Home aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">{nomRacine}</span>
            <span className="struct-arbre__nb">{totalFichiers}</span>
          </button>
          <div className="struct-arbre__liste">
            {childrenOf(null)
              .filter((n) => n.type === "dossier")
              .map((n) => (
                <TreeBranch
                  key={n.id}
                  node={n}
                  depth={0}
                  currentId={currentId}
                  cheminActif={cheminActif}
                  childrenOf={childrenOf}
                  onNavigate={onNavigate}
                  dragProps={dragProps}
                  dropProps={dropProps}
                  dropTarget={dropTarget}
                  compteur={(id) => contenus.get(id)?.fichiers ?? 0}
                />
              ))}
          </div>
        </aside>

        {/* Colonne contenu */}
        <div className="struct-contenu min-w-0">
          {/* Fil d'Ariane */}
          <nav className="struct-ariane" aria-label="Emplacement">
            {courant && (
              <button type="button" className="struct-ariane__retour" onClick={() => onNavigate(courant.parentId)}>
                <ArrowUp aria-hidden="true" />
                Retour
              </button>
            )}
            <button type="button" onClick={() => onNavigate(null)} className={cn("struct-ariane__pas", !courant && "is-courant")}>
              <Home aria-hidden="true" className="text-accent-ink" />
              {nomRacine}
            </button>
            {breadcrumb.map((n) => (
              <Fragment key={n.id}>
                <span className="struct-ariane__sep" aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={() => onNavigate(n.id)}
                  aria-current={n.id === currentId ? "page" : undefined}
                  className={cn("struct-ariane__pas", n.id === currentId && "is-courant")}
                >
                  {n.libelle}
                </button>
              </Fragment>
            ))}
          </nav>

          {/* Barre d'actions */}
          {(canCreate || canAddFile || canDelete) && (
            <div className="struct-actions-barre">
              {canAddFile && (
                <button
                  type="button"
                  className="struct-btn struct-btn--nuit"
                  disabled={!currentId}
                  title={currentId ? undefined : "Ouvrez un dossier pour y ajouter un fichier"}
                  onClick={() => currentId && onAddFile(currentId)}
                >
                  <FilePlus aria-hidden="true" />
                  Nouveau fichier
                </button>
              )}
              {canCreate && (
                <button type="button" className="struct-btn struct-btn--or" onClick={() => onAddFolder(currentId)}>
                  <FolderPlus aria-hidden="true" />
                  Nouveau dossier
                </button>
              )}
              {(presse && canCreate) || (canDelete && onBulkDelete) ? <span className="struct-actions-barre__sep" aria-hidden="true" /> : null}
              {presse && canCreate && (
                <>
                  <button type="button" className="struct-btn" disabled={nbSelection === 0} onClick={() => presse.onCopier(selectedIds ?? [])}>
                    <Copy aria-hidden="true" />
                    Copier{nbSelection > 0 && ` (${nbSelection})`}
                  </button>
                  <button
                    type="button"
                    className={cn("struct-btn", presse.nb > 0 && currentId && "is-pret")}
                    disabled={presse.nb === 0 || !currentId || presse.enCours}
                    title={presse.nb > 0 && !currentId ? "Ouvrez un dossier pour y coller" : undefined}
                    onClick={presse.onColler}
                  >
                    <ClipboardPaste aria-hidden="true" />
                    {presse.enCours ? "Collage…" : "Coller"}{presse.nb > 0 && !presse.enCours && ` (${presse.nb})`}
                  </button>
                </>
              )}
              {canDelete && onBulkDelete && (
                <button type="button" className={cn("struct-btn", nbSelection > 0 && "struct-btn--danger")} disabled={nbSelection === 0} onClick={onBulkDelete}>
                  <Trash2 aria-hidden="true" />
                  Supprimer{nbSelection > 0 && ` (${nbSelection})`}
                </button>
              )}
              {presse && presse.nb > 0 && (
                <span className="struct-actions-barre__presse">
                  Presse-papiers : <b>{presse.nb}</b> prêt{presse.nb > 1 ? "s" : ""}
                  <button type="button" onClick={presse.onVider}>Vider</button>
                </span>
              )}
            </div>
          )}

          {/* Carte du dossier ouvert */}
          {courant && !resultats && (
            <div className="struct-tiroir">
              <span className="struct-tiroir__sigle" aria-hidden="true">{sigleTiroir(courant.libelle)}</span>
              <div className="struct-tiroir__texte">
                <p className="struct-tiroir__titre">
                  <b>{breadcrumb.length >= 3 ? `Tiroir ${courant.libelle}` : courant.libelle}</b>
                  <span>
                    · {contenuCourant?.fichiers ?? 0} fichier{(contenuCourant?.fichiers ?? 0) > 1 ? "s" : ""}
                    {contenuCourant?.dernier && ` · Dernier dépôt le ${formatDate(contenuCourant.dernier)}`}
                  </span>
                </p>
                {courant.description && <p className="struct-tiroir__desc">{courant.description}</p>}
              </div>
              {sousDossiers.length > 0 && (
                <div role="group" aria-label="Filtrer le dossier" className="struct-tiroir__filtres">
                  {[
                    { cle: "tous", label: "Tous", n: contenuCourant?.fichiers ?? 0, dossier: false },
                    { cle: "racine", label: "Racine", n: childrenOf(courant.id).filter((x) => x.type === "fichier").length, dossier: false },
                    ...sousDossiers.map((d) => ({ cle: d.id, label: d.libelle, n: contenus.get(d.id)?.fichiers ?? 0, dossier: true })),
                  ].map((f) => (
                    <button key={f.cle} type="button" aria-pressed={sousFiltre === f.cle} onClick={() => setSousFiltre(f.cle)}>
                      {f.dossier && <Folder aria-hidden="true" />}
                      {f.label} ({f.n})
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Zone de dépôt */}
          {avecDepot && courant && (
            <div
              className={cn("struct-depot", depotSurvol && "is-survol")}
              onDragOver={(e) => {
                if (!onDropFiles || !e.dataTransfer.types.includes("Files")) return;
                e.preventDefault();
                setDepotSurvol(true);
              }}
              onDragLeave={() => setDepotSurvol(false)}
              onDrop={(e) => {
                if (!onDropFiles || e.dataTransfer.files.length === 0) return;
                e.preventDefault();
                setDepotSurvol(false);
                onDropFiles(courant.id, Array.from(e.dataTransfer.files));
              }}
            >
              <Upload aria-hidden="true" />
              <p>
                <b>Glissez des fichiers ici</b>, cliquez sur « Nouveau fichier », ou utilisez <kbd>Ctrl</kbd> + <kbd>V</kbd>.
              </p>
              <button type="button" onClick={() => onAddFile(courant.id)}>Parcourir →</button>
            </div>
          )}

          {resultats && (
            <p className="struct-resultats" role="status">
              {currentChildren.length} résultat{currentChildren.length > 1 ? "s" : ""} dans toute l'arborescence
            </p>
          )}

          {/* Liste des enfants */}
          {currentChildren.length === 0 ? (
            <div
              {...dropProps(currentId, currentId ?? "root")}
              className={cn("struct-vide", dropTarget === (currentId ?? "root") && "bg-accent/5")}
            >
              <Folder className="h-8 w-8 text-muted-foreground/50" aria-hidden="true" />
              <p className="text-sm text-muted-foreground">
                {resultats ? "Aucun résultat pour cette recherche." : currentId ? "Ce dossier est vide." : "Aucune arborescence."}
              </p>
              {canCreate && !resultats && (
                <button type="button" className="struct-btn struct-btn--or" onClick={() => onAddFolder(currentId)}>
                  <FolderPlus aria-hidden="true" />
                  {currentId ? "Sous-dossier" : "Nouvelle arborescence"}
                </button>
              )}
            </div>
          ) : (
            <>
              {avecSelection && onSelectedIdsChange && (() => {
                const ids = currentChildren.map((n) => n.id);
                const nbChoisis = ids.filter((id) => selection.has(id)).length;
                const tous = nbChoisis === ids.length;
                return (
                  <div className="struct-selection">
                    <label className="flex items-center gap-2.5">
                      <Checkbox
                        checked={tous ? true : nbChoisis > 0 ? "indeterminate" : false}
                        onCheckedChange={() =>
                          onSelectedIdsChange(
                            tous
                              ? (selectedIds ?? []).filter((id) => !ids.includes(id))
                              : [...(selectedIds ?? []).filter((id) => !ids.includes(id)), ...ids],
                          )
                        }
                        aria-label="Tout sélectionner"
                        className="shrink-0"
                      />
                      <span>Tout sélectionner ({ids.length})</span>
                    </label>
                    {nbSelection > 0 && (
                      <span className="struct-selection__droite">
                        <b>{nbSelection} sélectionné{nbSelection > 1 ? "s" : ""}</b>
                        <button type="button" onClick={() => onSelectedIdsChange([])}>Tout désélectionner</button>
                      </span>
                    )}
                  </div>
                );
              })()}
              <div className="struct-table">
                <div className="struct-table__tete" aria-hidden="true">
                  {avecSelection && <span className="w-4 shrink-0" />}
                  <span className="min-w-0 flex-1 pl-[52px]">Nom</span>
                  <span className="struct-col-type">Type / Dossier</span>
                  <span className="struct-col-taille">Taille</span>
                  <span className="struct-col-date">Modifié</span>
                  <span className="struct-col-actions">Actions</span>
                </div>
                <ul>
                  {currentChildren.map((n) => {
                    const isFolder = n.type === "dossier";
                    const isDropHere = isFolder && dropTarget === n.id && dragId !== n.id;
                    const contenu = isFolder ? contenus.get(n.id) : undefined;
                    const societe = n.parentId === null ? societes.find((x) => x.id === n.societeId) : undefined;
                    const sousTitre = isFolder
                      ? [
                          `${contenu?.fichiers ?? 0} fichier${(contenu?.fichiers ?? 0) > 1 ? "s" : ""}`,
                          ...(resultats && n.parentId ? [cheminDe(n)] : []),
                          ...(societe ? [societe.code, societe.theme] : afficherSociete && n.parentId === null ? ["Modèle générique"] : []),
                        ].filter(Boolean).join(" · ")
                      : cheminDe(n);
                    return (
                      <li
                        key={n.id}
                        {...dragProps(n)}
                        {...(isFolder ? dropProps(n.id, n.id) : {})}
                        className={cn(
                          "struct-ligne group",
                          selection.has(n.id) && "is-choisi",
                          canEdit && "cursor-grab active:cursor-grabbing",
                          dragId === n.id && "opacity-40",
                          isDropHere && "bg-accent/10 ring-1 ring-inset ring-accent",
                        )}
                      >
                        {avecSelection && (
                          <Checkbox
                            checked={selection.has(n.id)}
                            onCheckedChange={() => basculerSelection(n.id)}
                            aria-label={`Sélectionner ${n.libelle}`}
                            className="shrink-0"
                          />
                        )}
                        <button type="button" onClick={() => (isFolder ? onNavigate(n.id) : onPreview(n))} className="flex min-w-0 flex-1 items-center gap-3.5 text-left">
                          {isFolder ? (
                            <span className="struct-ligne__dossier" aria-hidden="true"><Folder /></span>
                          ) : (
                            <span className="struct-ligne__format" aria-hidden="true">{(n.format ?? "—").toUpperCase().slice(0, 4)}</span>
                          )}
                          <span className="min-w-0">
                            <span className="struct-ligne__nom">{n.libelle}</span>
                            {sousTitre && <span className="struct-ligne__sous">{sousTitre}</span>}
                            {n.description && isFolder && n.parentId !== null && <span className="struct-ligne__sous">{n.description}</span>}
                          </span>
                        </button>
                        <span className={cn("struct-col-type", isFolder && "is-dossier")}>{isFolder ? "Dossier" : (n.format ?? "—").toUpperCase()}</span>
                        <span className="struct-col-taille">{!isFolder && n.taille ? n.taille : "—"}</span>
                        <span className="struct-col-date">{formatDate(n.majLe)}</span>
                        <span className="struct-col-actions">
                          {/* Dossier : « Ouvrir → » ; fichier : « Aperçu ». Puis copier et supprimer pour toutes les lignes. Le téléchargement se fait depuis l'aperçu. */}
                          {isFolder ? (
                            <button type="button" className="struct-ouvrir" aria-label={`Ouvrir ${n.libelle}`} onClick={() => onNavigate(n.id)}>
                              Ouvrir →
                            </button>
                          ) : (
                            <button type="button" className="struct-apercu" aria-label={`Aperçu ${n.libelle}`} onClick={() => onPreview(n)}>
                              <Eye aria-hidden="true" />
                              Aperçu
                            </button>
                          )}
                          {presse && canCreate && (
                            <button type="button" className="struct-icone-btn" aria-label={`Copier ${n.libelle}`} title="Copier" onClick={() => presse.onCopier([n.id])}>
                              <Copy aria-hidden="true" />
                            </button>
                          )}
                          {canDelete && (
                            <button type="button" className="struct-icone-btn struct-icone-btn--danger" aria-label={`Supprimer ${n.libelle}`} title="Supprimer" onClick={() => onDelete(n)}>
                              <Trash2 aria-hidden="true" />
                            </button>
                          )}
                          {canEdit && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button type="button" className="struct-icone-btn struct-plus" aria-label={`Plus d'actions : ${n.libelle}`}>
                                  <MoreHorizontal aria-hidden="true" />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {canEdit && onDuplicate && n.parentId === null && (
                                  <DropdownMenuItem onClick={() => onDuplicate(n)}>
                                    <Copy className="h-4 w-4" />
                                    Dupliquer
                                  </DropdownMenuItem>
                                )}
                                {canEdit && (
                                  <>
                                    <DropdownMenuItem onClick={() => onRename(n)}>
                                      <Pencil className="h-4 w-4" />
                                      Renommer
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => onMove(n)}>
                                      <MoveRight className="h-4 w-4" />
                                      Déplacer…
                                    </DropdownMenuItem>
                                  </>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

type DragPropsFn = (node: Noeud) => Record<string, unknown>;
type DropPropsFn = (targetId: string | null, key: string | "root") => Record<string, unknown>;

function TreeBranch({
  node,
  depth,
  currentId,
  cheminActif,
  childrenOf,
  onNavigate,
  dragProps,
  dropProps,
  dropTarget,
  compteur,
}: {
  node: Noeud;
  depth: number;
  currentId: string | null;
  /** Dossier ouvert et ses parents : leurs branches s'ouvrent d'elles-mêmes. */
  cheminActif: Set<string>;
  childrenOf: (id: string | null) => Noeud[];
  onNavigate: (id: string | null) => void;
  dragProps: DragPropsFn;
  dropProps: DropPropsFn;
  dropTarget: string | "root" | null;
  /** Nombre de fichiers d'un dossier, affiché à droite de son nom. */
  compteur?: (id: string) => number;
}) {
  const subFolders = childrenOf(node.id).filter((n) => n.type === "dossier");
  const hasChildren = subFolders.length > 0;
  const surChemin = cheminActif.has(node.id) && node.id !== currentId;
  const [open, setOpen] = useState(surChemin);
  useEffect(() => {
    if (surChemin) setOpen(true);
  }, [surChemin]);
  const active = currentId === node.id;

  return (
    <div className={cn(depth >= 1 && "struct-arbre__enfants")}>
      <div
        {...dragProps(node)}
        {...dropProps(node.id, node.id)}
        className={cn("struct-branche", `is-niveau-${Math.min(depth, 2)}`, active && "is-actif", dropTarget === node.id && "ring-2 ring-inset ring-accent")}
      >
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="struct-branche__chevron"
          aria-label={open ? "Réduire" : "Développer"}
          tabIndex={hasChildren ? 0 : -1}
        >
          {hasChildren && <ChevronRight className={cn("transition-transform", open && "rotate-90")} aria-hidden="true" />}
        </button>
        <button type="button" onClick={() => onNavigate(node.id)} title={node.libelle} className="struct-branche__nom">
          {depth === 0 && <Folder className="struct-branche__icone" aria-hidden="true" />}
          {depth >= 2 && <span className="struct-branche__sigle" aria-hidden="true">{sigleTiroir(node.libelle)}</span>}
          <span className="min-w-0 flex-1 truncate">{node.libelle}</span>
          {compteur && <span className="struct-arbre__nb">{compteur(node.id)}</span>}
        </button>
      </div>
      {open &&
        subFolders.map((child) => (
          <TreeBranch
            key={child.id}
            node={child}
            depth={depth + 1}
            currentId={currentId}
            cheminActif={cheminActif}
            childrenOf={childrenOf}
            onNavigate={onNavigate}
            dragProps={dragProps}
            dropProps={dropProps}
            dropTarget={dropTarget}
            compteur={compteur}
          />
        ))}
    </div>
  );
}
