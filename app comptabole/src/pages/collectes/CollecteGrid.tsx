import { Fragment, forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from "react";
import "./collecte-grille.css";
import { BellRing, Check, ChevronRight, FilePlus, FileUp, LoaderCircle, MoreHorizontal, Paperclip, Plus, Save, Send, Trash2, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { CollecteLigne } from "@/types";
import { cellNumber, estColonneMontant, repartitionGroupes, saisieNombre, type TabDef, type TabRow } from "@/lib/collecte/tabs";
import { montantAffiche } from "@/lib/amount";
import { ecrireBrouillon, effacerBrouillon, lireBrouillon } from "@/lib/brouillons";
import { TABLEAUX_GRAND_LIVRE } from "@/lib/collecte/grandLivre";
import { plageNumeros } from "@/lib/collecte/souche";
import { ligneComplete } from "@/lib/collecte/manques";
import { ImportDocumentDialog } from "./ImportDocumentDialog";
import { useApercuCellule } from "./ApercuCellule";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";

interface Props {
  def: TabDef;
  lignes: CollecteLigne[];
  readOnly: boolean;
  /** Clé du brouillon : sans elle, les modifications non enregistrées ne survivent pas à un changement de page. */
  brouillonCle?: string;
  devise: string;
  onSave: (rows: { id?: string; data: TabRow; ordre: number; envoyee?: boolean }[]) => Promise<void>;
  /** mode « complétion récap » : seules les cases marquées ci-dessous sont modifiables */
  recapClient?: boolean;
  /** clés « ordre:col » des cases à compléter */
  highlight?: Set<string>;
  /** le tableau entier est à remplir (manque « tableau non rempli ») */
  wholeEditable?: boolean;
  /** clés « ordre:col » à signaler « ? » sans verrouiller le reste (vue admin) */
  flagged?: Set<string>;
  onDirtyChange?: (dirty: boolean) => void;
  /** Côté client : la ligne d'un bordereau envoyée par le cabinet (n°, montant, banque, sans chèque) reste telle quelle, et une
   * ligne vierge du même bordereau est proposée dessous pour y saisir les chèques jusqu'au montant. */
  ligneBordereauFigee?: boolean;
  /** Côté cabinet, tableau à bordereaux : le cabinet ajoute les bordereaux (date, n°, montant, banque) ; les lignes qui les composent (chèques) sont saisies par le client,
   * donc ni bouton d'ajout de ligne dans un bordereau, ni saisie des colonnes de ces lignes. */
  bordereauSeul?: boolean;
  /** Côté client : on modifie les cases et on ajoute des lignes, mais une ligne déjà enregistrée ne se supprime pas. */
  sansSuppression?: boolean;
  /** Envoie un fichier joint à une case « pièce jointe » et renvoie son id et son nom. */
  onJoindre?: (file: File) => Promise<{ id: string; nom: string }>;
  /** Ouvre l'aperçu d'une pièce jointe. */
  onVoirPiece?: (fichierId: string) => void;
  /** Collecte en « envoi par lignes » : côté société, chaque ligne complète part au cabinet à l'enregistrement et quitte le tableau. */
  envoiParLignes?: boolean;
  /** Le tableau est vu par la société : une ligne envoyée au cabinet y est figée (listée à part, à reprendre en cas d'erreur) ; pour le cabinet elle est en vert. */
  parSociete?: boolean;
  /** La société reprend une ligne envoyée par erreur (identifiant de la ligne). */
  onReprendre?: (ligneId: string) => Promise<void>;
  /** Cabinet : demande à la société la pièce jointe d'une ligne enregistrée, même complète (identifiant de la ligne). */
  onDemanderPiece?: (ligneId: string) => Promise<void>;
  /** Case précise à reprendre depuis le récap; un tableau vide ouvre sa première ligne de saisie. */
  focusTarget?: { ordre: number | null; col: string | null; revision: number };
  /** Enregistrement explicite du cabinet suivi du récap ; l'auto-enregistrement conserve sa destination. */
  saveAndContinue?: () => Promise<void>;
  continueLabel?: string;
  /** Circuit du tableau, conservé à portée de main dans la même barre fixe. */
  workflowActions?: ReactNode;
  /** Collecte archivée : « Enregistrer » reste visible à sa place, inactif (rien n'est modifiable). */
  enregistrementFige?: boolean;
  /** Exports de ce tableau fournis par la page (aucune logique de téléchargement dupliquée ici). */
  exportActions?: ReactNode;
  /** Mêmes exports sous forme de boutons, visibles sur ordinateur sans barre de progression. */
  exportButtons?: ReactNode;
}

export interface CollecteGridHandle {
  isDirty: () => boolean;
  save: () => Promise<void>;
  discard: () => void;
  /** Faux tant qu'un groupe de lignes (ex. un bordereau) n'a pas atteint son montant annoncé. */
  isComplete: () => boolean;
  /** Ce qu'il reste à compléter, pour prévenir avant de quitter la section. */
  incompleteMessage: () => string;
  /** Nature de l'écart : montant pas encore atteint (`manque`) et/ou dépassé (`depasse`, souvent une faute de frappe). */
  ecart: () => { manque: boolean; depasse: boolean };
  /** Ajoute des lignes au tableau (à enregistrer ensuite), comme si on les avait saisies. */
  ajouterLignes: (lignes: TabRow[]) => void;
}

/** Largeur minimale d'une colonne : réduite par rapport à la largeur « confortable »
 * du modèle pour que le tableau tienne à l'écran sans défilement horizontal
 * (les colonnes se répartissent ensuite l'espace disponible). Une date garde
 * la place de « jj/mm/aaaa » + icône. */
const minColWidth = (c: { width?: number; type?: string }) =>
  Math.max(c.type === "date" ? 112 : 84, Math.round((c.width ?? 140) * 0.62));

/** Clés internes d'une ligne du tableau (identifiant enregistré, date d'envoi au cabinet) : jamais saisies, jamais envoyées comme données. */
const estMeta = (k: string) => k.startsWith("__");
const donnees = (r: TabRow): TabRow => Object.fromEntries(Object.entries(r).filter(([k]) => !estMeta(k)));
const metaDe = (r: TabRow): TabRow => Object.fromEntries(Object.entries(r).filter(([k]) => estMeta(k)));
/** Pièce jointe facultative de la ligne, pour les tableaux qui n'ont pas déjà leur propre colonne de pièce. */
const CLE_PIECE = "_piece";

/** Clés d'une pièce jointe de ligne (`<colonne>_fichier`, `<colonne>_fichier_nom`) : la seule chose qui reste modifiable sur une ligne déjà envoyée au cabinet. */
const estClePiece = (k: string) => /_fichier(_nom)?$/.test(k);

/** Une ligne dont aucune case saisissable n'est remplie : ajoutée pour écrire dessus, ignorée tant qu'elle reste vide. */
function ligneVide(def: TabDef, row: TabRow) {
  return def.columns
    .filter((c) => !c.computed)
    .every((c) => {
      const v = String(row[c.key] ?? "").trim();
      return (v === "" || v === c.defaut) && !(c.piece && row[`${c.key}_fichier`]);
    }) && !row[`${CLE_PIECE}_fichier`];
}

export const CollecteGrid = forwardRef<CollecteGridHandle, Props>(function CollecteGrid({
  def,
  lignes,
  readOnly,
  devise,
  brouillonCle,
  onSave,
  recapClient = false,
  highlight,
  wholeEditable = false,
  flagged,
  onDirtyChange,
  ligneBordereauFigee = false,
  bordereauSeul = false,
  sansSuppression = false,
  onJoindre,
  onVoirPiece,
  envoiParLignes = false,
  parSociete = false,
  onReprendre,
  onDemanderPiece,
  focusTarget,
  saveAndContinue,
  continueLabel = "Enregistrer et vérifier",
  workflowActions,
  enregistrementFige = false,
  exportActions,
  exportButtons,
}, ref) {
  /** Colonne propre aux lignes d'un bordereau (n° de chèque, client, montant du chèque, échéance, pièce) par opposition à celles du bordereau lui-même. */
  const colonneDeLigne = (key: string) => {
    const g = def.groupe;
    return Boolean(g) && ![g!.cle, g!.totalCol, ...g!.prefill].includes(key);
  };
  const cellRO = (i: number, key: string) => {
    if (readOnly) return true;
    if (figeeParSociete(i)) return true;
    if (estEntete(i)) return true;
    if (bordereauSeul && colonneDeLigne(key)) return true;
    if (!recapClient || wholeEditable) return false;
    return !highlight?.has(`${i}:${key}`);
  };
  const cellHi = (i: number, key: string) =>
    (recapClient && !wholeEditable && highlight?.has(`${i}:${key}`)) ||
    flagged?.has(`${i}:${key}`);
  const structureLocked = recapClient && !wholeEditable; // pas d'ajout/suppression de lignes
  const sansLignesVides = (liste: TabRow[]) => JSON.stringify(liste.filter((r) => !ligneVide(def, r)).map(donnees));
  const initial = useMemo(
    () =>
      [...lignes]
        .sort((a, b) => a.ordre - b.ordre)
        .map((l) => ({ ...l.data, __id: l.id, ...(l.envoyeeLe ? { __envoyeeLe: l.envoyeeLe } : {}) }) as TabRow),
    [lignes],
  );
  // Brouillon retrouvé : des modifications non enregistrées, laissées en quittant la page (retour/suivant, lien), reviennent telles quelles.
  // Il n'est repris que si le tableau enregistré n'a pas changé depuis : sinon il écraserait le travail de quelqu'un d'autre.
  const restaure = useRef<TabRow[] | null | undefined>(undefined);
  if (restaure.current === undefined) {
    const b = brouillonCle ? lireBrouillon<{ rows: TabRow[]; base: string }>(brouillonCle) : null;
    // Le brouillon ne garde que les cases : l'identifiant et l'état d'envoi viennent du tableau enregistré (ils ont pu changer entre-temps).
    restaure.current =
      b && b.base === sansLignesVides(initial)
        ? b.rows.map((r, i) => (initial[i] && JSON.stringify(donnees(initial[i])) === JSON.stringify(donnees(r)) ? { ...donnees(r), ...metaDe(initial[i]) } : donnees(r)))
        : null;
  }
  const [rows, setRows] = useState<TabRow[]>(() => restaure.current ?? initial);
  useEffect(() => {
    if (restaure.current) toast.info("Modifications non enregistrées retrouvées : enregistrez-les ou annulez-les.");
  }, []);
  const [saving, setSaving] = useState(false);
  /** Vrai juste après un enregistrement de la société : les lignes qui partent alors au cabinet sont annoncées (avec « Annuler »). */
  const envoiRecent = useRef(false);
  const [reprise, setReprise] = useState<string | null>(null);
  /** Lignes parties au cabinet lors du dernier enregistrement : « Annuler l'envoi » (ou Ctrl+Z hors d'un champ) les reprend. */
  const [dernierEnvoi, setDernierEnvoi] = useState<string[]>([]);
  const reprendreIdsRef = useRef<(ids: string[]) => Promise<void>>(async () => {});
  /** Côté société, une ligne envoyée au cabinet reste dans le tableau (en vert) : ses cases sont figées, seule sa pièce jointe se modifie. */
  const figeeParSociete = (i: number) => parSociete && Boolean(rows[i]?.__envoyeeLe);
  const envoyees = rows.map((_, i) => i).filter((i) => Boolean(rows[i].__envoyeeLe));
  const dernierVisible = rows.length - 1;
  /** Case de montant en cours de saisie (texte tapé gardé tel quel) ; les autres montants s'affichent à 3 décimales. */
  const [enSaisie, setEnSaisie] = useState<string | null>(null);
  // Survol d'une cellule au texte coupé : fond flou et valeur complète.
  const apercuCellule = useApercuCellule();
  /** Valeur d'une case modifiable : celle de la ligne ; quand elle est vide, celle que le tableau en déduit (ex. équivalent en dinars d'une facture SWIFT). */
  const valeurAffichee = (i: number, cle: string) => {
    const v = rows[i]?.[cle];
    return v === undefined || v === null || String(v).trim() === "" ? (derived[i]?.[cle] ?? v) : v;
  };
  const valeurCellule = (c: { key: string; type: string }, i: number, brut: unknown) =>
    c.type === "number" && estColonneMontant(c.key) && enSaisie !== `${i}:${c.key}` ? montantAffiche(brut) : String(brut ?? "");
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);
  // Ligne à qui donner le curseur après l'avoir ajoutée.
  const [focusRow, setFocusRow] = useState<number | null>(null);
  const [focusCol, setFocusCol] = useState<string | null>(null);
  const tbodyRef = useRef<HTMLTableSectionElement>(null);
  const baseline = useRef(initial);
  const latestInitial = useRef(initial);

  useEffect(() => {
    latestInitial.current = initial;
    // Store updates from comments/notes must not overwrite an unsaved grid draft.
    if (sansLignesVides(rows) !== sansLignesVides(baseline.current)) return;
    annoncerEnvoi(new Set(baseline.current.filter((r) => r.__envoyeeLe).map((r) => String(r.__id))), initial);
    baseline.current = initial;
    setRows(initial);
  }, [initial]);

  const dirty = sansLignesVides(rows) !== sansLignesVides(baseline.current);
  useEffect(() => onDirtyChange?.(dirty), [dirty, onDirtyChange]);
  // Le brouillon suit la saisie : gardé tant que le tableau diffère de l'enregistré, effacé dès l'enregistrement ou l'annulation.
  useEffect(() => {
    if (!brouillonCle || readOnly) return;
    if (dirty) ecrireBrouillon(brouillonCle, { rows, base: sansLignesVides(baseline.current) });
    else effacerBrouillon(brouillonCle);
  }, [brouillonCle, readOnly, dirty, rows]);
  const derived = useMemo(
    () => (def.derive ? def.derive(rows) : rows),
    [rows, def],
  );

  function setCell(i: number, key: string, value: unknown) {
    setSaved(false);
    setSaveError(false);
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, [key]: value } : r)));
  }
  /** Ajoute une ligne à la suite, directement dans le tableau, et y place le curseur. Dans un groupe qui n'a pas
   * encore atteint son montant (un bordereau), la ligne reprend la date, le n° et la banque du groupe.
   * Un nouveau bordereau, indépendant, se crée par `addBordereau`. */
  function addRow(groupeId?: string) {
    // Une ligne vierge est déjà en bas du tableau : on y place le curseur au lieu d'en empiler d'autres.
    const derniere = rows[rows.length - 1];
    if (!groupeId && derniere && ligneVide(def, derniere)) {
      setFocusRow(rows.length - 1);
      setFocusCol(null);
      return;
    }
    // Même chose dans un bordereau : sa dernière ligne attend encore son chèque, c'est elle qu'on remplit.
    const gr = def.groupe;
    if (gr && groupeId) {
      const idx = rows.map((r) => idLigne(r)).lastIndexOf(groupeId);
      const r = idx >= 0 ? rows[idx] : null;
      const attend =
        r !== null &&
        !estEnteteBordereau(idx) &&
        // La première ligne d'un bordereau porte son numéro : Entrée y ajoute le chèque suivant au lieu de la rouvrir.
        rows.findIndex((x) => idLigne(x) === groupeId) !== idx &&
        def.columns
          .filter((c) => !c.computed && !gr.prefill.includes(c.key) && c.key !== gr.totalCol)
          .every((c) => String(r[c.key] ?? "").trim() === "" && !(c.piece && r[`${c.key}_fichier`]));
      if (attend) {
        setOuverts((o) => new Set(o).add(groupeId));
        setFocusRow(idx);
        setFocusCol(def.columns.find((c) => !c.computed && !gr.prefill.includes(c.key) && c.key !== gr.totalCol)?.key ?? null);
        return;
      }
    }
    setSaved(false);
    setSaveError(false);
    const vide = Object.fromEntries(def.columns.map((c) => [c.key, c.defaut ?? ""]));
    const g = def.groupe;
    const cible =
      g &&
      (groupeId
        ? groupes.find((x) => x.id === groupeId)
        : (() => {
            const derniere = rows[rows.length - 1];
            const id = derniere ? String(derniere[g.cle] ?? "").trim().toLowerCase() : "";
            const trouve = groupes.find((x) => x.id === id);
            return trouve;
          })());
    const idDuBordereau = groupeId || cible?.id;
    if (g && idDuBordereau) {
      // Même sans montant annoncé, Entrée continue le groupe saisi et ne crée pas de bordereau vide.
      // Une ligne ajoutée à un bordereau terminé (replié) le déplie.
      if (cible?.complet) setOuverts((o) => new Set(o).add(cible.id));
      const modele = [...rows].reverse().find((r) => String(r[g.cle] ?? "").trim().toLowerCase() === idDuBordereau);
      for (const k of g.prefill) vide[k] = String(modele?.[k] ?? "");
    }
    setRows((current) => [...current, vide]);
    setFocusRow(rows.length);
    // Ligne d'un groupe en cours : le curseur va à la première case propre au chèque / à la traite.
    setFocusCol(g && idDuBordereau ? (def.columns.find((c) => !c.computed && !g.prefill.includes(c.key) && c.key !== g.totalCol)?.key ?? null) : null);
  }

  /** Nouveau bordereau (ou nouvelle traite groupée) : une ligne vierge, indépendante du bordereau précédent, qui ne reprend ni son n°, ni sa date, ni sa banque. */
  function addBordereau() {
    const derniere = rows[rows.length - 1];
    const premiere = def.columns.find((c) => !c.computed)?.key ?? null;
    if (derniere && ligneVide(def, derniere)) {
      setFocusRow(rows.length - 1);
      setFocusCol(premiere);
      return;
    }
    setSaved(false);
    setSaveError(false);
    const vide = Object.fromEntries(def.columns.map((c) => [c.key, c.defaut ?? ""]));
    setRows((current) => [...current, vide]);
    setFocusRow(rows.length);
    setFocusCol(premiere);
  }

  useEffect(() => {
    if (focusRow === null) return;
    const champs = Array.from(
      tbodyRef.current?.querySelectorAll<HTMLElement>(
        `tr[data-row="${focusRow}"] input:not([readonly]), tr[data-row="${focusRow}"] button[role="combobox"]:not([disabled])`,
      ) ?? [],
    );
    const voulue = focusCol ? champs.find((el) => el.dataset.col === focusCol) : undefined;
    const premiere = voulue ?? champs.find((el) => el instanceof HTMLInputElement && el.value === "") ?? champs[0];
    premiere?.focus();
    setFocusRow(null);
    setFocusCol(null);
  }, [focusRow, rows.length]);
  /** Modifie plusieurs cases d'une ligne d'un coup (ex. le fichier joint et son nom). */
  function setCells(i: number, patch: Record<string, unknown>) {
    setSaved(false);
    setSaveError(false);
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }
  const [importOpen, setImportOpen] = useState(false);
  // Bordereaux terminés dont les lignes sont dépliées par l'utilisateur (les autres sont repliés sur une seule ligne).
  const [ouverts, setOuverts] = useState<Set<string>>(new Set());
  const [plageDebut, setPlageDebut] = useState("");
  const [plageFin, setPlageFin] = useState("");
  const [plageCommun, setPlageCommun] = useState("");
  const [envoi, setEnvoi] = useState<string | null>(null);
  async function joindre(i: number, key: string, file: File) {
    if (!onJoindre) return;
    setEnvoi(`${i}:${key}`);
    try {
      const { id, nom } = await onJoindre(file);
      setCells(i, { [`${key}_fichier`]: id, [`${key}_fichier_nom`]: nom });
    } catch {
      // l'erreur est déjà affichée par l'appelant : la case reste inchangée
    } finally {
      setEnvoi(null);
    }
  }
  /** La société reprend une ligne envoyée par erreur : elle redevient une ligne ordinaire du tableau. */
  async function reprendreIds(ids: string[]) {
    if (!onReprendre || reprise || ids.length === 0) return;
    for (const id of ids) {
      setReprise(id);
      try {
        await onReprendre(id);
        setDernierEnvoi((d) => d.filter((x) => x !== id));
        const lever = (r: TabRow) => (r.__id === id ? Object.fromEntries(Object.entries(r).filter(([k]) => k !== "__envoyeeLe")) : r);
        baseline.current = baseline.current.map(lever);
        latestInitial.current = latestInitial.current.map(lever);
        setRows((rs) => rs.map(lever));
      } catch {
        // l'erreur est déjà affichée par le magasin : la ligne reste envoyée
        break;
      }
    }
    setReprise(null);
  }
  function annoncerEnvoi(dejaEnvoyees: Set<string>, nouvelles: TabRow[]) {
    if (!envoiRecent.current || !parSociete || !onReprendre) return;
    const parties = nouvelles.filter((r) => r.__envoyeeLe && r.__id && !dejaEnvoyees.has(String(r.__id))).map((r) => String(r.__id));
    if (parties.length === 0) return;
    envoiRecent.current = false;
    const n = parties.length;
    toast.success(`${n} ligne${n > 1 ? "s" : ""} complète${n > 1 ? "s" : ""} envoyée${n > 1 ? "s" : ""} au cabinet`, {
      description: "Elles restent visibles en vert ; vous pouvez y joindre une pièce.",
      duration: 12000,
      action: { label: "Annuler", onClick: () => void reprendreIds(parties) },
    });
    setDernierEnvoi(parties);
  }
  reprendreIdsRef.current = reprendreIds;
  const reprendre = (i: number) => reprendreIds([String(rows[i]?.__id ?? "")].filter(Boolean));
  /** Pièce jointe : une ligne envoyée au cabinet a ses cases figées, mais sa pièce reste modifiable tant que le tableau n'est pas verrouillé. */
  const roPiece = (i: number, ro: boolean) => readOnly || (ro && !figeeParSociete(i));
  const [demande, setDemande] = useState<string | null>(null);
  /** Pièce demandée par le cabinet : un repère pour la société ; pour le cabinet, le bouton qui la demande (ou la redemande). */
  function pieceDemandee(i: number, cle: string) {
    const quand = rows[i]?._piece_demandee ? new Date(String(rows[i]._piece_demandee)).toLocaleDateString("fr-FR") : null;
    const id = typeof rows[i]?.__id === "string" ? String(rows[i].__id) : null;
    if (rows[i]?.[`${cle}_fichier`]) return null;
    if (parSociete)
      return quand ? (
        <span className="rounded p-1 text-warning" title={`Le cabinet demande la pièce jointe de cette ligne (le ${quand})`}>
          <BellRing className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only">Pièce demandée par le cabinet</span>
        </span>
      ) : null;
    if (!onDemanderPiece || !id || readOnly) return null;
    return (
      <button
        type="button"
        disabled={demande !== null}
        onClick={() => {
          setDemande(id);
          void onDemanderPiece(id).finally(() => setDemande(null));
        }}
        className={cn("rounded p-1 hover:bg-warning/10", quand ? "text-warning" : "text-muted-foreground hover:text-foreground")}
        title={quand ? `Pièce demandée le ${quand} : la redemander à la société` : "Demander la pièce jointe de cette ligne à la société"}
        aria-label={`Demander la pièce de la ligne ${i + 1} à la société`}
      >
        {demande === id ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
      </button>
    );
  }
  /** Pièce jointe d'une ligne : voir / retirer si un fichier est joint, sinon un trombone pour en joindre un (si la saisie est permise). */
  function boutonsPiece(i: number, cle: string, ro: boolean) {
    return (
      <>
            {rows[i]?.[`${cle}_fichier`] ? (
              <>
                <button
                  type="button"
                  onClick={() => onVoirPiece?.(String(rows[i]?.[`${cle}_fichier`]))}
                  className="rounded p-1 text-success hover:bg-success/10"
                  title={`Voir la pièce jointe : ${String(rows[i]?.[`${cle}_fichier_nom`] ?? "")}`}
                  aria-label={`Voir la pièce jointe de la ligne ${i + 1}`}
                >
                  <Paperclip className="h-4 w-4" />
                </button>
                {!ro && (
                  <button
                    type="button"
                    onClick={() => setCells(i, { [`${cle}_fichier`]: "", [`${cle}_fichier_nom`]: "" })}
                    className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    title="Retirer la pièce jointe de cette ligne"
                    aria-label={`Retirer la pièce jointe de la ligne ${i + 1}`}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </>
            ) : (
              !ro &&
              onJoindre && (
                <label
                  className="cursor-pointer rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground focus-within:ring-2 focus-within:ring-ring"
                  title="Joindre un fichier (scan, PDF)"
                >
                  {envoi === `${i}:${cle}` ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                  <input
                    type="file"
                    accept="image/*,.pdf,application/pdf"
                    aria-label={`Joindre un fichier à la ligne ${i + 1}`}
                    className="sr-only"
                    disabled={envoi !== null}
                    onChange={(e) => {
                      const fichier = e.target.files?.[0];
                      e.target.value = "";
                      if (fichier) void joindre(i, cle, fichier);
                    }}
                  />
                </label>
              )
            )}
            {pieceDemandee(i, cle)}
      </>
    );
  }

  /** Ajoute à la suite les lignes d'un document importé ; les lignes restées vides sont remplacées. */
  function addRows(nouvelles: TabRow[]) {
    if (nouvelles.length === 0) return;
    setSaved(false);
    setSaveError(false);
    const vide = Object.fromEntries(def.columns.map((c) => [c.key, c.defaut ?? ""]));
    setRows((courantes) => [...courantes.filter((r) => !ligneVide(def, r)), ...nouvelles.map((r) => ({ ...vide, ...r }))]);
  }
  function removeRow(i: number) {
    setSaved(false);
    setSaveError(false);
    setRows((rs) => rs.filter((_, idx) => idx !== i));
  }

  async function save(force = false) {
    if (saving) throw new Error("Enregistrement déjà en cours");
    if (!dirty && !force) return;
    envoiRecent.current = true;
    setSaving(true);
    setSaveError(false);
    try {
      // Les lignes restées vides ne sont pas enregistrées.
      const kept = rows.filter((r) => !ligneVide(def, r));
      // Les montants se tapent comme du texte (« 20.030 ») ; ils sont enregistrés comme des nombres.
      const nombres = def.columns.filter((c) => c.type === "number" && !c.computed).map((c) => c.key);
      const normalises = kept.map((r) => {
        const copie = donnees(r);
        for (const k of nombres) if (typeof copie[k] === "string" && String(copie[k]).trim() !== "") copie[k] = cellNumber(copie[k]);
        return copie;
      });
      const out = def.derive ? def.derive(normalises) : normalises;
      const g = def.groupe;
      const dejaVus = new Set<string>();
      const enregistrees = lignes.reduce((m, l) => m.set(l.id, l), new Map<string, CollecteLigne>());
      const avant = latestInitial.current;
      await onSave(
        out.map((data, ordre) => {
          const meta = metaDe(kept[ordre]);
          const id = typeof meta.__id === "string" ? meta.__id : undefined;
          // Une ligne déjà envoyée au cabinet repart telle qu'enregistrée (le serveur la refuse si elle a changé).
          const figee = parSociete && Boolean(meta.__envoyeeLe) && id ? enregistrees.get(id) : undefined;
          // Dans un bordereau, le montant annoncé n'est demandé que sur la première ligne.
          const nom = g ? String(data[g.cle] ?? "").trim().toLowerCase() : "";
          const suite = Boolean(nom) && dejaVus.has(nom);
          if (nom) dejaVus.add(nom);
          const complete = envoiParLignes && parSociete && !meta.__envoyeeLe && ligneComplete(def, data, suite);
          // Une ligne envoyée repart telle qu'enregistrée, avec seulement la pièce jointe que la société vient d'y mettre ou d'en retirer.
          const figeeAvecPiece = figee
            ? { ...Object.fromEntries(Object.entries(figee.data).filter(([k]) => !estClePiece(k))), ...Object.fromEntries(Object.entries(data).filter(([k]) => estClePiece(k))) }
            : undefined;
          return { ...(id ? { id } : {}), data: figeeAvecPiece ?? data, ordre, ...(complete ? { envoyee: true } : {}) };
        }),
      );
      // L'enregistrement a rendu les identifiants et l'état d'envoi des lignes : on repart de ce que le serveur a gardé.
      const apres = latestInitial.current !== avant ? latestInitial.current : kept;
      baseline.current = apres;
      latestInitial.current = apres;
      setRows([...apres]);
      setSaved(true);
      annoncerEnvoi(new Set(kept.filter((r) => r.__envoyeeLe).map((r) => String(r.__id))), apres);
    } catch (error) {
      setSaveError(true);
      throw error;
    } finally {
      setSaving(false);
      window.setTimeout(() => { envoiRecent.current = false; }, 4000);
    }
  }

  // Calculé sur les lignes dérivées : l'équivalent en dinars proposé pour une facture compte dans la répartition du virement.
  const groupes = useMemo(() => repartitionGroupes(def, derived), [def, derived]);

  /** Ligne d'en-tête d'un bordereau : n° et montant du bordereau, sans montant de chèque. Elle n'a pas de n° de ligne. */
  function estEnteteBordereau(i: number): boolean {
    const g = def.groupe;
    const r = rows[i];
    if (!g || !r) return false;
    return (
      String(r[g.cle] ?? "").trim() !== "" &&
      cellNumber(r[g.totalCol]) > 0 &&
      String(r[g.montantCol] ?? "").trim() === ""
    );
  }

  /** Cette même ligne, telle que le cabinet l'a envoyée au client : enregistrée, donc figée côté client. */
  function estEntete(i: number): boolean {
    const r = rows[i];
    return ligneBordereauFigee && Boolean(r) && baseline.current.includes(r) && estEnteteBordereau(i);
  }

  /** Bordereaux terminés : repliés sur une seule ligne dès qu'on passe à un autre bordereau (ou qu'il y en a plusieurs), dépliables en détail. */
  const idLigne = (r: TabRow) => (def.groupe ? String(r[def.groupe.cle] ?? "").trim().toLowerCase() : "");
  const terminesIds = new Set(groupes.filter((x) => x.complet).map((x) => x.id));
  const repliables = groupes.length >= 2 || rows.some((r) => !terminesIds.has(idLigne(r))) ? terminesIds : new Set<string>();
  function replie(i: number): { id: string; premier: boolean; ouvert: boolean } | null {
    const id = idLigne(rows[i]);
    if (!id || !repliables.has(id)) return null;
    return { id, premier: rows.findIndex((r) => idLigne(r) === id) === i, ouvert: ouverts.has(id) };
  }
  /** Lignes d'un bordereau que la société a envoyées au cabinet (pour le repère vert d'un bordereau replié). */
  const nbEnvoyeesGroupe = (id: string) => rows.filter((r) => idLigne(r) === id && r.__envoyeeLe).length;
  function basculer(id: string) {
    setOuverts((s) => {
      const suite = new Set(s);
      if (!suite.delete(id)) suite.add(id);
      return suite;
    });
  }

  useEffect(() => {
    if (!focusTarget) return;
    if (focusTarget.ordre === null) {
      if (!readOnly && !structureLocked && rows.length === 0) addRow();
      return;
    }
    const groupId = rows[focusTarget.ordre] ? idLigne(rows[focusTarget.ordre]) : "";
    if (groupId && repliables.has(groupId)) {
      setOuverts((current) => current.has(groupId) ? current : new Set(current).add(groupId));
    }
  // A revision allows the same requested cell to be focused again after the user returns to the recap.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTarget?.revision]);

  useEffect(() => {
    if (!focusTarget) return;
    const timer = window.setTimeout(() => {
      const row = focusTarget.ordre ?? 0;
      const column = focusTarget.col?.replace(/["\\]/g, "\\$&");
      const selector = column
        ? `tr[data-row="${row}"] [data-col="${column}"]`
        : `tr[data-row="${row}"] input:not([readonly]), tr[data-row="${row}"] button[role="combobox"]`;
      const field = tbodyRef.current?.querySelector<HTMLElement>(selector) ??
        tbodyRef.current?.querySelector<HTMLElement>("input:not([readonly]), button[role=combobox]:not([disabled])");
      if (!field) return;
      field.focus();
      field.scrollIntoView?.({ block: "center", inline: "nearest" });
    });
    return () => window.clearTimeout(timer);
  }, [focusTarget, ouverts, rows.length]);

  /** N° affiché d'une ligne : la ligne d'en-tête d'un bordereau n'en a pas, les chèques sont numérotés 1, 2, 3… */
  function numeroLigne(i: number): number | string {
    if (!def.groupe) return i + 1;
    if (estEnteteBordereau(i)) return "";
    let n = 0;
    for (let k = 0; k <= i; k++) if (!estEnteteBordereau(k)) n += 1;
    return n;
  }

  // À l'ouverture, un bordereau dont seule l'en-tête existe reçoit une ligne vierge (date, n° et banque repris) pour saisir ses chèques.
  useEffect(() => {
    const g = def.groupe;
    if (!ligneBordereauFigee || !g || readOnly) return;
    if (sansLignesVides(rows) !== sansLignesVides(baseline.current)) return;
    const manquantes = repartitionGroupes(def, rows).filter((x) => x.reparti === 0 && x.reste > 0 && x.nbLignes === 1);
    if (manquantes.length === 0) return;
    const ajoutees = manquantes.map((x) => {
      const modele = rows.find((r) => String(r[g.cle] ?? "").trim().toLowerCase() === x.id);
      const vide: TabRow = Object.fromEntries(def.columns.map((c) => [c.key, c.defaut ?? ""]));
      for (const k of g.prefill) vide[k] = String(modele?.[k] ?? "");
      return vide;
    });
    // Ces lignes font partie de l'état de départ : ouvrir le tableau ne le rend pas « modifié ».
    baseline.current = [...baseline.current, ...ajoutees];
    setRows((r) => [...r, ...ajoutees]);
  }, [rows, def, ligneBordereauFigee, readOnly]);
  const symboleGroupe = devise === "EUR" ? "€" : devise === "USD" ? "$" : devise;
  const montantFr = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

  useImperativeHandle(ref, () => ({
    isComplete: () => groupes.every((g) => g.complet),
    incompleteMessage: () =>
      groupes
        .filter((g) => !g.complet)
        .map((g) =>
          g.reste > 0
            ? `${def.groupe?.libelle ?? "Groupe"} ${g.nom} : il reste ${montantFr(g.reste)} ${symboleGroupe} à répartir`
            : `${def.groupe?.libelle ?? "Groupe"} ${g.nom} : dépassé de ${montantFr(-g.reste)} ${symboleGroupe}`,
        )
        .join(" · "),
    ecart: () => ({ manque: groupes.some((g) => g.reste > 0), depasse: groupes.some((g) => g.reste < 0) }),
    isDirty: () => dirty,
    ajouterLignes: addRows,
    save: () => save(),
    discard: () => {
      baseline.current = latestInitial.current;
      setRows(latestInitial.current);
      setSaved(false);
      setSaveError(false);
      onDirtyChange?.(false);
    },
  }));

  const canAdd = !readOnly && !structureLocked;
  /** Lignes déjà complètes qui n'ont pas encore été envoyées au cabinet (collecte en envoi par lignes, vue société). */
  const nbCompletesAEnvoyer = (() => {
    if (!envoiParLignes || !parSociete || readOnly) return 0;
    const g = def.groupe;
    const vus = new Set<string>();
    let n = 0;
    for (const r of derived) {
      const nom = g ? String(r[g.cle] ?? "").trim().toLowerCase() : "";
      const suite = Boolean(nom) && vus.has(nom);
      if (nom) vus.add(nom);
      if (!r.__envoyeeLe && !ligneVide(def, r) && ligneComplete(def, donnees(r), suite)) n += 1;
    }
    return n;
  })();
  // Colonne « Pièce » facultative sur chaque ligne, sauf dans les tableaux qui ont déjà leur propre colonne de pièce.
  const colPiece = !def.columns.some((c) => c.piece) && (Boolean(onJoindre) || rows.some((r) => Boolean(r[`${CLE_PIECE}_fichier`])));
  const nbCols = def.columns.length + (readOnly ? 1 : 2) + (colPiece ? 1 : 0);
  const largeurModele = def.columns.reduce((s, c) => s + (c.width ?? 140), 0) || 1;
  const derniereColonne = [...def.columns].reverse().find((c) => !c.computed)?.key;
  const symbol = devise === "EUR" ? "€" : devise === "USD" ? "$" : devise;
  // Boutons de la barre (maquette) : blancs encadrés, libellé visible sur grand écran.
  const commandButtonClass = "size-10 shrink-0 gap-1.5 rounded-lg border-transparent bg-transparent font-medium text-[#475569] shadow-none hover:bg-[#F1F5F9] hover:text-[#0D2142] sm:size-8 lg:w-auto lg:px-2.5 lg:text-[13px] [&_svg]:size-3.5 [&_svg]:text-[#64748B]";

  /** Dans les tableaux groupés, l'action générale sert uniquement au premier bordereau ;
   * les chèques/traites suivants sont ajoutés dans le groupe concerné depuis la barre de suivi. */
  function ajoutLigne() {
    return (
      <>
        <Button type="button" size="icon" aria-label="Ajouter une ligne" title="Ajouter une ligne" className="size-10 shrink-0 gap-1.5 rounded-lg bg-[#0D2142] font-bold text-white hover:bg-[#0D2142]/90 sm:size-8 lg:w-auto lg:px-3.5 lg:text-[13px] [&_svg]:size-3.5 [&_svg]:text-accent" onClick={() => addRow()}>
          <Plus className="size-4" aria-hidden="true" />
          <span className="hidden lg:inline">Ajouter une ligne</span>
        </Button>
        <span aria-hidden="true" className="mx-1 hidden h-5 w-px shrink-0 bg-[#E2E8F0] lg:block" />
      </>
    );
  }

  const total: number | null = def.checklistTotal
    ? def.checklistTotal(derived)
    : def.totalKey
      ? derived.reduce((s, r) => s + cellNumber(r[def.totalKey as string]), 0)
      : null;
  const totalLabel = def.totalLabel ?? "Total";
  // Colonnes calculées du tableau, rappelées au-dessus de la grille.
  const calculAuto = def.columns.some((c) => c.key === "montant_ttc")
    ? "Calcul automatique du TTC (HT + TVA + Timbre)"
    : def.columns.some((c) => c.key === "net_credite")
      ? "Calcul automatique du net crédité (montant − agios)"
      : def.columns.some((c) => c.key === "solde_final")
        ? "Calcul automatique du solde final et de l'ancienneté"
        : def.key === "etat_caisse"
          ? "Calcul automatique du solde (solde précédent + entrée − sortie)"
          : null;
  // Ventes et achats : le total HT (colonne totalisée) est complété par le total TTC.
  const totalTtc: number | null = def.columns.some((c) => c.key === "montant_ttc") ? derived.reduce((t, r) => t + cellNumber(r.montant_ttc), 0) : null;

  const commands = (
    (!readOnly || exportActions) && <div aria-label="Commandes du tableau" className={cn("flex min-w-0 shrink-0 items-center gap-2", groupes.length === 0 && "lg:w-full lg:flex-wrap")}>
              {canAdd && (def.plageNumeros && rows.length === 0 ? null : groupes.length === 0 ? ajoutLigne() : null)}
              {canAdd && def.groupe && groupes.length >= 1 && (
                <Button type="button" variant="outline" size="icon" className={commandButtonClass}
                  aria-label={`Nouveau ${def.groupe.libelle.toLowerCase()}`}
                  title={`Nouveau ${def.groupe.libelle.toLowerCase()} (indépendant du précédent)`}
                  onClick={addBordereau}>
                  <FilePlus className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">Nouveau {def.groupe.libelle.toLowerCase()}</span>
                </Button>
              )}
              {canAdd && !bordereauSeul && groupes.length === 1 && (
                <Button type="button" variant="outline" size="icon" className={commandButtonClass}
                  aria-label={`${def.groupe?.ajout} à ce ${def.groupe?.libelle.toLowerCase()} ${groupes[0].nom}`}
                  title={`${def.groupe?.ajout} à ce ${def.groupe?.libelle.toLowerCase()} ${groupes[0].nom}`}
                  onClick={() => addRow(groupes[0].id)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">{def.groupe?.ajout}</span>
                </Button>
              )}
              {canAdd && TABLEAUX_GRAND_LIVRE[def.key] && (
                <Button type="button" variant="outline" size="icon" aria-label="Importer un document" title="Importer un document" className={commandButtonClass} onClick={() => setImportOpen(true)}>
                  <FileUp className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">Importer</span>
                </Button>
              )}
              {exportActions && (
                <div data-tour="collecte-export-sticky" className="shrink-0">
                  {groupes.length === 0 && exportButtons && (
                    <div className="hidden items-center gap-2 lg:flex">
                      {exportButtons}
                    </div>
                  )}
                  <div className={cn(groupes.length === 0 && exportButtons && "lg:hidden")}>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button type="button" variant="outline" size="icon" className={commandButtonClass} aria-label="Exporter le tableau" title="Excel, PDF et impression" disabled={saving}>
                          <MoreHorizontal className="size-4" aria-hidden="true" />
                          <span className="hidden lg:inline">Plus</span>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="min-w-40 rounded-md">
                        {exportActions}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )}
              {!readOnly && (
                  <Button
                    data-tour="collecte-save"
                    variant="ledger"
                    size="icon"
                    aria-label={saving ? "Enregistrement…" : saveAndContinue ? continueLabel : "Enregistrer"}
                    title={saveError ? "Enregistrement impossible : réessayez" : saving ? "Enregistrement…" : saveAndContinue ? continueLabel : "Enregistrer"}
                    className={cn(
                      "size-10 shrink-0 gap-1.5 rounded-lg border border-[#CBD5E1] bg-white font-bold text-[#0D2142] shadow-[0_1px_2px_rgba(13,33,66,0.06)] hover:bg-[#F8FAFC] sm:size-8 lg:ml-auto lg:w-auto lg:px-3.5 lg:text-[13px] [&_svg]:size-3.5",
                      saveError && "border border-destructive bg-none bg-destructive/10 text-destructive hover:bg-destructive/15",
                      !dirty && !saveAndContinue && "disabled:border disabled:border-success/30 disabled:bg-none disabled:bg-success/10 disabled:text-success disabled:opacity-100",
                    )}
                    onClick={() => { void (saveAndContinue ? saveAndContinue() : save()).catch(() => {}); }}
                    disabled={saving || (!dirty && !saveAndContinue)}
                  >
                    {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Save className="size-4" aria-hidden="true" />}
                    <span className="hidden lg:inline">{saving ? "Enregistrement…" : saveAndContinue ? continueLabel : "Enregistrer"}</span>
                  </Button>
              )}
              {readOnly && enregistrementFige && (
                <Button
                  type="button"
                  variant="ledger"
                  size="icon"
                  disabled
                  aria-label={continueLabel}
                  title="Collecte archivée : lecture seule jusqu'au désarchivage"
                  className="size-10 shrink-0 gap-1.5 rounded-lg border border-[#CBD5E1] bg-white font-bold text-[#0D2142] shadow-[0_1px_2px_rgba(13,33,66,0.06)] disabled:cursor-not-allowed disabled:opacity-100 sm:size-8 lg:ml-auto lg:w-auto lg:px-3.5 lg:text-[13px] [&_svg]:size-3.5"
                >
                  <Save className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">{continueLabel}</span>
                </Button>
              )}
              {nbCompletesAEnvoyer > 0 && !dirty && (
                <Button type="button" variant="outline" size="icon" className={commandButtonClass} disabled={saving} onClick={() => void save(true).catch(() => {})}
                  aria-label={`Envoyer les lignes complètes (${nbCompletesAEnvoyer})`} title="Envoyer au cabinet les lignes déjà complètes">
                  <Send className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">Envoyer les lignes complètes ({nbCompletesAEnvoyer})</span>
                </Button>
              )}
              {dernierEnvoi.length > 0 && !dirty && (
                <Button type="button" variant="outline" size="icon" className={commandButtonClass} disabled={saving || reprise !== null} onClick={() => void reprendreIds(dernierEnvoi)}
                  aria-label={`Annuler l'envoi (${dernierEnvoi.length})`} title="Reprendre les lignes qui viennent d'être envoyées au cabinet (Ctrl+Z)">
                  <Undo2 className="size-4" aria-hidden="true" />
                  <span className="hidden lg:inline">Annuler l'envoi ({dernierEnvoi.length})</span>
                </Button>
              )}
              {saveError && <span role="alert" className="sr-only min-w-0 text-xs font-medium text-destructive sm:not-sr-only sm:truncate">Échec de l'enregistrement</span>}
              {!saveError && dirty && <span role="status" className="sr-only min-w-0 text-xs font-medium text-warning sm:not-sr-only sm:truncate">Non enregistré</span>}
              {!dirty && saved && !saveError && <span role="status" className="sr-only min-w-0 text-xs text-success sm:not-sr-only sm:truncate">Enregistré</span>}
          </div>
  );

  return (
    <fieldset disabled={saving} className="min-w-0 space-y-3" aria-label={`Saisie de ${def.label}`}>
      {apercuCellule.rendu}
      {def.provisional && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Colonnes provisoires — elles seront ajustées aux colonnes exactes de ce
          tableau.
        </p>
      )}

      {/* Le suivi et les actions sont réunis dans une seule barre sticky. La création
          d'un nouveau bordereau passe par le bouton « Nouveau bordereau » ; « Ajouter un chèque » continue le bordereau existant. */}
      {(groupes.length > 0 || !readOnly || exportActions || workflowActions) && (
        <section
          data-tour="collecte-sticky-tools"
          aria-label="Suivi et actions du tableau"
          className="sticky top-0 z-30 overflow-hidden rounded-2xl border border-[#E6EBF1] bg-white [&_button.bg-background]:border-[#E2E8F0] [&_button.bg-background]:bg-white [&_button.bg-background]:font-semibold [&_button.bg-background]:text-[#0D2142]"
        >
          {groupes.length > 0 && (
            <div className="flex min-w-0 items-center gap-3 bg-muted/30 px-3 py-2 md:px-4">
            <div
              data-tour="collecte-repartition"
              aria-label="Avancement des bordereaux"
              className="flex min-w-0 flex-1 gap-2 overflow-x-auto"
            >
              {groupes.map((g) => {
                const pourcentage = g.total > 0 ? Math.min(100, Math.max(0, (g.reparti / g.total) * 100)) : 0;
                return (
                  <div
                    key={g.id}
                    className={cn(
                      "flex items-center gap-3",
                      groupes.length === 1
                        ? "min-w-0 w-full flex-1 px-0.5 py-0.5"
                        : "min-w-[280px] flex-1 rounded-md border border-border/80 bg-card px-3 py-2 lg:max-w-[420px]",
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                        <span className="min-w-0 truncate text-sm font-semibold text-foreground" title={`${def.groupe?.libelle} ${g.nom}`}>
                          {def.groupe?.libelle} {g.nom}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 text-xs font-semibold",
                            g.complet ? "text-success" : g.reste < 0 ? "text-destructive" : "text-warning",
                          )}
                        >
                          {g.complet ? "Complet" : g.reste < 0 ? `Dépassé de ${montantFr(-g.reste)} ${symboleGroupe}` : `Reste ${montantFr(g.reste)} ${symboleGroupe}`}
                        </span>
                      </div>
                      <div className={cn(
                        "min-w-0 gap-x-3 gap-y-1.5",
                        groupes.length === 1 ? "grid grid-cols-[minmax(64px,1fr)_auto] items-center sm:grid-cols-[auto_minmax(64px,1fr)_auto] lg:grid-cols-[minmax(64px,1fr)_auto] xl:grid-cols-[auto_minmax(64px,1fr)_auto]" : "flex flex-wrap items-center",
                      )}>
                        <span className={cn("min-w-0 text-xs tabular-nums text-muted-foreground", groupes.length === 1 && "col-span-2 sm:col-span-1 lg:col-span-2 xl:col-span-1")}>
                          {montantFr(g.reparti)} / {montantFr(g.total)} {symboleGroupe}
                          <span className="ml-2 text-muted-foreground/70"> · {g.nbLignes} ligne{g.nbLignes > 1 ? "s" : ""}</span>
                        </span>
                        <div
                          role="progressbar"
                          aria-label={`Montant réparti : ${def.groupe?.libelle} ${g.nom}`}
                          aria-valuemin={0}
                          aria-valuemax={Math.max(0, g.total)}
                          aria-valuenow={Math.min(Math.max(0, g.reparti), Math.max(0, g.total))}
                          className="h-1.5 min-w-[64px] flex-1 overflow-hidden rounded-full bg-border"
                        >
                          <div
                            className={cn("h-full rounded-full transition-[width] duration-200", g.complet ? "bg-success" : g.reste < 0 ? "bg-destructive" : "bg-warning")}
                            style={{ width: `${pourcentage}%` }}
                          />
                        </div>
                        {groupes.length === 1 && commands}
                      </div>
                    </div>
                    {canAdd && !bordereauSeul && groupes.length > 1 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="size-9 shrink-0 border-primary/20 bg-card p-0 text-primary hover:bg-secondary lg:w-auto lg:px-2"
                        onClick={() => addRow(g.id)}
                        aria-label={`${def.groupe?.ajout} à ce ${def.groupe?.libelle.toLowerCase()} ${g.nom}`}
                        title={`${def.groupe?.ajout}${g.complet ? " — vérifiez le montant après l'ajout" : ""}`}
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        <span className="hidden lg:inline">{def.groupe?.ajout}</span>
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
            {groupes.length > 1 && commands}
            </div>
          )}
          {groupes.length === 0 && commands && <div className="px-3.5 py-2.5">{commands}</div>}
          {workflowActions && <div>{workflowActions}</div>}
        </section>
      )}
      {canAdd && def.plageNumeros && rows.length === 0 && (() => {
        const plage = plageNumeros(plageDebut, plageFin);
        const saisi = plageDebut.trim() !== "" && plageFin.trim() !== "";
        const nom = def.plageNumeros.libelle;
        const commun = def.plageNumeros.commun;
        return (
          <div data-tour="collecte-plage" className="space-y-2 rounded-lg border border-primary/15 bg-accent/5 px-3 py-3">
            <p className="text-sm font-semibold text-foreground">Avant de saisir : les numéros de votre souche</p>
            <p className="text-xs text-muted-foreground">
              Indiquez le premier et le dernier numéro de {nom} à remplir{commun ? ` et ${commun.label.toLowerCase() === "banque" ? "la banque" : `le champ « ${commun.label} »`}` : ""} : une ligne est créée pour chaque numéro, vous n'avez plus qu'à compléter les autres cases.
            </p>
            <div className="flex flex-wrap items-end gap-3">
              <label className="space-y-1 text-xs font-medium text-foreground">
                N° du premier {nom}
                <Input className="h-10 w-44" value={plageDebut} onChange={(e) => setPlageDebut(e.target.value)} placeholder="ex. 4001001" inputMode="text" />
              </label>
              <label className="space-y-1 text-xs font-medium text-foreground">
                N° du dernier {nom}
                <Input className="h-10 w-44" value={plageFin} onChange={(e) => setPlageFin(e.target.value)} placeholder="ex. 4001025" inputMode="text" />
              </label>
              {commun && (
                <label className="space-y-1 text-xs font-medium text-foreground">
                  {commun.label}
                  <Input className="h-10 w-52" value={plageCommun} onChange={(e) => setPlageCommun(e.target.value)} placeholder={commun.placeholder} inputMode="text" />
                </label>
              )}
              <Button
                type="button"
                variant="ledger"
                className="min-h-10"
                disabled={!plage.ok}
                onClick={() => {
                  if (!plage.ok) return;
                  const col = def.plageNumeros!.col;
                  addRows(plage.numeros.map((n) => ({ [col]: n, ...(commun && plageCommun.trim() ? { [commun.col]: plageCommun.trim() } : {}) })));
                  setFocusRow(0);
                }}
              >
                {plage.ok ? `Créer ${plage.numeros.length} ligne${plage.numeros.length > 1 ? "s" : ""}` : "Créer les lignes"}
              </Button>
            </div>
            {saisi && !plage.ok && (
              <p role="alert" className="text-xs text-destructive">
                {plage.erreur}
              </p>
            )}
          </div>
        );
      })()}

      {canAdd && bordereauSeul && (
        <p className="text-xs text-muted-foreground">
          Ajoutez les bordereaux à remplir (date de remise, n°, montant, banque) : le client saisit ensuite les chèques de chaque bordereau, ce sont les cases « ? ».
        </p>
      )}
      {((canAdd && !bordereauSeul) || calculAuto) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[12.5px] text-[#64748B]">
          {canAdd && !bordereauSeul ? (
            <p>
              Saisissez directement dans les cellules · <kbd className="mx-0.5 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-1 py-px font-mono text-[11.5px] text-[#0D2142]">Entrée</kbd> en fin de ligne ajoute la ligne suivante.
            </p>
          ) : <span />}
          {calculAuto && <p>{calculAuto}</p>}
        </div>
      )}

      {parSociete && envoiParLignes && !readOnly && (
        <p className="text-xs text-muted-foreground">
          Envoi par lignes : chaque ligne complète part au cabinet à l'enregistrement et reste visible en vert ; ses cases sont figées, mais vous pouvez encore y joindre sa pièce. « Reprendre » la remet en saisie en cas d'erreur.
        </p>
      )}
      {!parSociete && envoyees.length > 0 && (
        <p className="flex items-center gap-1.5 text-xs text-success" data-testid="legende-envoyees">
          <Check className="size-3.5" aria-hidden="true" />
          {envoyees.length} ligne{envoyees.length > 1 ? "s" : ""} envoyée{envoyees.length > 1 ? "s" : ""} par la société (en vert).
        </p>
      )}

      {def.key === "etat_caisse" && !readOnly && (
        <p className="text-xs text-muted-foreground">
          1ʳᵉ ligne = solde initial : renseignez seulement la colonne « Solde ».
          Les lignes suivantes calculent le solde automatiquement.
        </p>
      )}

      {recapClient && !wholeEditable && (
        <p className="text-xs text-amber-700">
          Le cabinet vous demande de compléter uniquement les cases marquées{" "}
          <span className="font-semibold">?</span>. Les autres sont verrouillées.
        </p>
      )}



      {/* Sur grand écran le tableau occupe exactement la largeur disponible, sans défilement horizontal : les colonnes
          se répartissent selon leur largeur de modèle. Sous 1024 px, il garde un défilement de secours. */}
      <div className="mt-1 overflow-hidden rounded-2xl border border-[#E6EBF1] bg-card">
      <div className="collecte-grille collecte-grille--cadre overflow-x-auto lg:overflow-x-visible">
        <table className="w-full text-sm lg:table-fixed">
          <colgroup className="hidden lg:table-column-group">
            <col style={{ width: 40 }} />
            {def.columns.map((c) => (
              <col key={c.key} style={{ width: `calc((100% - ${(readOnly ? 40 : 80) + (colPiece ? 56 : 0)}px) * ${(c.width ?? 140) / largeurModele})` }} />
            ))}
            {colPiece && <col style={{ width: 56 }} />}
            {!readOnly && <col style={{ width: 40 }} />}
          </colgroup>
          <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10.5px] uppercase tracking-[0.08em] text-[#64748B]">
            <tr>
              <th className="w-10 px-3 py-2.5 text-left font-bold">#</th>
              {def.columns.map((c) => (
                <th
                  key={c.key}
                  className="px-1.5 py-2.5 text-left font-bold"
                  style={{ minWidth: minColWidth(c) }}
                >
                  {c.label}
                  {c.type === "number" && !c.label.includes("%") && !/\(.+\)$/.test(c.label)
                    ? ` (${symbol})`
                    : ""}
                </th>
              ))}
              {colPiece && (
                <th className="w-14 px-1.5 py-2 text-center font-medium" title="Pièce jointe facultative de la ligne (scan, PDF)">
                  <Paperclip className="mx-auto size-3.5" aria-hidden="true" />
                  <span className="sr-only">Pièce jointe</span>
                </th>
              )}
              {!readOnly && <th className="w-10 px-2 py-2" />}
            </tr>
          </thead>
          <tbody ref={tbodyRef} className="divide-y divide-border [&_input:not([readonly]):not(.ring-1)]:bg-transparent [&_button[role=combobox]]:bg-transparent">
            {rows.map((row, i) => {
              const repli = replie(i);
              if (repli && !repli.ouvert && !repli.premier) return null;
              const resume = repli?.premier ? groupes.find((x) => x.id === repli.id) : undefined;
              return (
              <Fragment key={i}>
              {repli?.premier && resume && true && (
                <tr data-bordereau={repli.id} data-envoyee={!parSociete && nbEnvoyeesGroupe(repli.id) > 0 ? "" : undefined} className={cn("bg-secondary/40", !parSociete && nbEnvoyeesGroupe(repli.id) > 0 && "bg-success/10")}>
                  <td colSpan={nbCols} className="px-2 py-1.5">
                    <button
                      type="button"
                      onClick={() => basculer(repli.id)}
                      aria-expanded={repli.ouvert}
                      aria-label={`${repli.ouvert ? "Replier" : "Détail du"} ${def.groupe?.libelle.toLowerCase()} ${resume.nom}`}
                      className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 rounded-md px-1 py-1 text-left text-sm hover:bg-secondary/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <ChevronRight className={cn("size-4 shrink-0 text-muted-foreground transition-transform", repli.ouvert && "rotate-90")} aria-hidden="true" />
                      <span className="min-w-[8rem] font-semibold text-foreground">
                        {def.groupe?.libelle} {resume.nom}
                      </span>
                      <span className="tabular-nums text-muted-foreground">
                        {resume.nbLignes} ligne{resume.nbLignes > 1 ? "s" : ""} · {montantFr(resume.reparti)} {symboleGroupe}
                      </span>
                      <span className="text-xs font-semibold text-success">Complet</span>
                      {!parSociete && nbEnvoyeesGroupe(repli.id) > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
                          <Check className="size-3.5" aria-hidden="true" />
                          {nbEnvoyeesGroupe(repli.id)} ligne{nbEnvoyeesGroupe(repli.id) > 1 ? "s" : ""} envoyée{nbEnvoyeesGroupe(repli.id) > 1 ? "s" : ""} par la société
                        </span>
                      )}
                      <span className="ml-auto text-xs font-medium text-primary underline underline-offset-2">{repli.ouvert ? "Replier" : "Voir le détail"}</span>
                    </button>
                  </td>
                </tr>
              )}
              {(!repli || repli.ouvert) && (
              <tr
                data-row={i}
                data-envoyee={row.__envoyeeLe ? "" : undefined}
                className={cn("focus-within:bg-[#F8FAFC] hover:bg-[#F8FAFC]", Boolean(row.__envoyeeLe) && "bg-success/10 hover:bg-success/15")}
              >
                <td className="px-2 py-1.5 text-xs text-muted-foreground">
                  {numeroLigne(i)}
                  {row.__envoyeeLe ? (
                    <span className="mt-0.5 flex items-center text-success" title={`Envoyée par la société le ${new Date(String(row.__envoyeeLe)).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}`}>
                      <Check className="size-3.5" aria-hidden="true" />
                      <span className="sr-only">Ligne envoyée par la société</span>
                    </span>
                  ) : null}
                </td>
                {def.columns.map((c) => {
                  const shown = String(derived[i]?.[c.key] ?? "");
                  if (c.computed || (def.key === "etat_caisse" && c.key === "solde" && i > 0)) {
                    return (
                      <td key={c.key} className="px-1 py-1">
                        <Input
                          className="h-8 border-border bg-[repeating-linear-gradient(45deg,hsl(var(--muted)),hsl(var(--muted))_3px,hsl(var(--background))_3px,hsl(var(--background))_6px)] px-2 text-[13px] font-semibold text-primary"
                          value={shown}
                          readOnly
                          tabIndex={-1}
                          {...apercuCellule.proprietes}
                        />
                      </td>
                    );
                  }
                  const ro = cellRO(i, c.key);
                  const hi = cellHi(i, c.key);
                  return (
                    <td key={c.key} className="px-1 py-1">
                      {c.type === "select" ? (
                        <Select
                          value={String(row[c.key] ?? "")}
                          onValueChange={(v) => setCell(i, c.key, v)}
                          disabled={ro}
                        >
                          <SelectTrigger
                            data-col={c.key}
                            className={cn(
                              "h-8 px-2 text-[13px]",
                              hi && "ring-1 ring-amber-400 bg-amber-50",
                            )}
                          >
                            <SelectValue placeholder={hi ? "?" : "—"} />
                          </SelectTrigger>
                          <SelectContent>
                            {(c.options ?? []).map((o) => (
                              <SelectItem key={o} value={o}>
                                {o}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : c.piece ? (
                        <div className="relative">
                          <Input
                            data-col={c.key}
                            className={cn(
                              "h-8 min-w-0 px-2 pr-14 text-[13px]",
                              hi && "ring-1 ring-amber-400 bg-amber-50",
                              ro && !hi && "bg-muted/30",
                            )}
                            type={c.type === "date" ? "date" : "text"}
                            inputMode={c.type === "number" ? "decimal" : undefined}
                            placeholder={hi ? "?" : undefined}
                            value={valeurCellule(c, i, valeurAffichee(i, c.key))}
                            onFocus={() => setEnSaisie(`${i}:${c.key}`)}
                            onBlur={() => setEnSaisie(null)}
                          {...apercuCellule.proprietes}
                            onChange={(e) =>
                              setCell(i, c.key, c.type === "number" ? saisieNombre(e.target.value, String(row[c.key] ?? "")) : e.target.value)
                            }
                            readOnly={ro}
                            onKeyDown={(e) => {
                              // Entrée dans la dernière case de la dernière ligne remplie : ligne suivante.
                              if (e.key === "Enter" && canAdd && i === dernierVisible && c.key === derniereColonne && !ligneVide(def, row)) {
                                e.preventDefault();
                                addRow(def.groupe ? idLigne(row) || undefined : undefined);
                              }
                            }}
                          />
                          <span className="absolute inset-y-0 right-1 flex items-center gap-0.5">
                            {boutonsPiece(i, c.key, roPiece(i, ro))}
                          </span>
                        </div>
                      ) : (
                        <Input
                          data-col={c.key}
                          className={cn(
                            "h-8 min-w-0 px-2 text-[13px]",
                            hi && "ring-1 ring-amber-400 bg-amber-50",
                            ro && !hi && "bg-muted/30",
                          )}
                          type={c.type === "date" ? "date" : "text"}
                          inputMode={c.type === "number" ? "decimal" : undefined}
                          placeholder={hi ? "?" : undefined}
                          value={valeurCellule(c, i, valeurAffichee(i, c.key))}
                          onFocus={() => setEnSaisie(`${i}:${c.key}`)}
                          onBlur={() => setEnSaisie(null)}
                          {...apercuCellule.proprietes}
                          onChange={(e) =>
                            setCell(i, c.key, c.type === "number" ? saisieNombre(e.target.value, String(row[c.key] ?? "")) : e.target.value)
                          }
                          readOnly={ro}
                          onKeyDown={(e) => {
                            // Entrée dans la dernière case de la dernière ligne remplie : ligne suivante.
                            if (e.key === "Enter" && canAdd && i === dernierVisible && c.key === derniereColonne && !ligneVide(def, row)) {
                              e.preventDefault();
                              addRow(def.groupe ? idLigne(row) || undefined : undefined);
                            }
                          }}
                        />
                      )}
                    </td>
                  );
                })}
                {colPiece && (
                  <td className="px-1 py-1 text-center">
                    <span className="inline-flex items-center justify-center gap-0.5">{boutonsPiece(i, CLE_PIECE, roPiece(i, cellRO(i, CLE_PIECE)))}</span>
                  </td>
                )}
                {!readOnly && (
                  <td className="px-1.5 py-1">
                    {figeeParSociete(i) && onReprendre && (
                      <button
                        type="button"
                        disabled={reprise !== null}
                        onClick={() => void reprendre(i)}
                        className="rounded p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                        title="Reprendre la ligne : elle redevient modifiable (par exemple en cas d'erreur)"
                        aria-label={`Reprendre la ligne ${numeroLigne(i)}`}
                      >
                        <Undo2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {!figeeParSociete(i) && !structureLocked && !estEntete(i) && !(sansSuppression && i < baseline.current.length) && (
                      <button
                        onClick={() => void demanderConfirmation({ titre: "Supprimer cette ligne ?", message: "La ligne et ce qu'elle contient seront retirées du tableau." }).then((ok) => { if (ok) removeRow(i); })}
                        className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        title="Supprimer la ligne"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </td>
                )}
              </tr>
              )}
              </Fragment>
              );
            })}
            {rows.length > 0 && dernierVisible < 0 && (
              <tr>
                <td colSpan={nbCols} className="px-3 py-3 text-center text-sm text-muted-foreground">
                  Toutes les lignes ont été envoyées au cabinet. Ajoutez-en si besoin.
                </td>
              </tr>
            )}
            {rows.length === 0 && (
              <tr>
                <td
                  colSpan={nbCols}
                  className="px-3 py-9 text-center text-[13px] text-[#64748B]"
                >
                  <p>
                    {readOnly
                      ? "Aucune ligne saisie."
                      : def.plageNumeros && canAdd
                        ? `Indiquez ci-dessus les numéros de la souche : une ligne sera créée par ${def.plageNumeros.libelle}.`
                        : "Aucune ligne. Cliquez sur « Ajouter une ligne »."}
                  </p>
                  {canAdd && !def.plageNumeros && groupes.length === 0 && (
                    <button
                      type="button"
                      aria-label="Ajouter la première ligne"
                      onClick={() => addRow()}
                      className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#0D2142] px-4 text-[12.5px] font-bold text-white transition-colors hover:bg-[#0D2142]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    >
                      <Plus className="size-4 text-accent" aria-hidden="true" /> Ajouter une ligne
                    </button>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {(total !== null || rows.length > 0) && (
        <div className="flex flex-wrap items-baseline justify-end gap-x-6 gap-y-1 border-t border-[#E6EBF1] bg-[#F8FAFC] px-4 py-3">
          <span className="mr-auto flex flex-wrap items-baseline gap-x-5 gap-y-1">
            {canAdd && !def.plageNumeros && groupes.length === 0 && rows.length > 0 && (
              <button
                type="button"
                aria-label="Ajouter une ligne en bas du tableau"
                onClick={() => addRow()}
                className="inline-flex items-center gap-1.5 rounded-sm text-[13px] font-semibold text-[#0D2142] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Plus className="size-3.5" aria-hidden="true" /> Ajouter une ligne
              </button>
            )}
            <span className="text-[13px] text-[#64748B]">{rows.length} ligne{rows.length > 1 ? "s" : ""}</span>
          </span>
          {total !== null && (
            <span className={cn("whitespace-nowrap tabular-nums", totalTtc !== null ? "text-[14px] text-[#64748B]" : "text-[15.5px] font-bold text-[#0D2142]")}>
              {totalTtc !== null ? `${totalLabel} HT` : totalLabel} :{" "}
              <b className={cn("font-bold", totalTtc !== null ? "text-[14.5px] text-[#0D2142]" : "")}>{total.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}</b>{" "}
              <span className="text-[11px] font-bold uppercase text-[#64748B]">{symbol}</span>
            </span>
          )}
          {totalTtc !== null && (
            <span className="whitespace-nowrap text-[15.5px] font-bold tabular-nums text-[#0D2142]">
              Total TTC : {totalTtc.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}{" "}
              <span className="text-[11px] font-bold uppercase text-[#64748B]">{symbol}</span>
            </span>
          )}
        </div>
      )}
      </div>



      {canAdd && TABLEAUX_GRAND_LIVRE[def.key] && (
        <ImportDocumentDialog open={importOpen} onOpenChange={setImportOpen} def={def} devise={devise} existantes={rows} onAjouter={addRows} />
      )}
    </fieldset>
  );
});
