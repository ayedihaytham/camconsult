import { useEffect, useId, useState, type ReactNode } from "react";
import { montantFixe } from "@/lib/amount";
import { ArrowUpRight, CheckCircle2, LoaderCircle, Lock, MoreHorizontal, Paperclip, Table2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ChecklistRow } from "@/lib/collecte/checklist";
import { COLLECTE_ETATS } from "@/lib/collecte/tabs";

export interface SuiviPatch {
  recuManuel?: boolean;
  dateSuivi?: string | null;
  totalSaisi?: number | null;
}

interface Props {
  rows: ChecklistRow[];
  devise: string;
  editable: boolean;
  onSelectTab: (key: string) => void;
  onSaveComment: (key: string, value: string) => Promise<void>;
  /** Pièce cochée « reçue », date de suivi ou total saisi : enregistré tout de suite. */
  onSaveSuivi?: (key: string, patch: SuiviPatch) => Promise<void>;
  /** « Tout marquer comme reçu » : les pièces encore en attente passent toutes à reçues. */
  onMarkAll?: (keys: string[]) => Promise<void>;
  /** Exports (Excel, PDF, Imprimer) placés à côté des actions. */
  exports?: ReactNode;
  /** Les mêmes exports dans le menu compact sur mobile. */
  exportMenu?: ReactNode;
  /** Ajout de tableau fourni par la page avec ses droits existants. */
  actions?: ReactNode;
  /** Retire un tableau de la collecte : il retourne dans « Ajouter des tableaux ». Absent = aucune suppression proposée. */
  onRemove?: (key: string) => Promise<void>;
  /** Tableaux que l'on peut retirer (pas ceux déjà validés ou archivés). */
  removable?: (key: string) => boolean;
  /** Message affiché quand la liste n'est pas modifiable (collecte validée, archivée…). */
  notice?: string;
  /** Bouton posé à droite du message (ex. « Désarchiver pour modifier »). */
  noticeAction?: ReactNode;
  /** « Joindre » d'une ligne : ajoute des pièces à la collecte. Absent = bouton inactif. */
  onJoindre?: () => void;
  /** Ajout rapide d'un tableau, posé sous la liste (avant le total). */
  ajoutRapide?: ReactNode;
  /** Documents liés à la collecte, rappelés dans le total. */
  nbDocuments?: number;
}

function Comment({
  row,
  editable,
  onSave,
}: {
  row: ChecklistRow;
  editable: boolean;
  onSave: (value: string) => Promise<void>;
}) {
  const isMobile = useIsMobile();
  const textareaId = useId();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(row.commentaire);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const hasComment = Boolean(row.commentaire.trim());

  useEffect(() => {
    if (!open) setValue(row.commentaire);
  }, [row.commentaire, open]);

  function closeEditor() {
    if (saving) return;
    setValue(row.commentaire);
    setError(false);
    setOpen(false);
  }

  async function save() {
    if (saving) return;
    if (value === row.commentaire) {
      closeEditor();
      return;
    }
    setSaving(true);
    setError(false);
    try {
      await onSave(value);
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  if (!editable)
    return (
      <span className={cn(champBoite, "text-faint")} title={row.commentaire || undefined}>
        <span className="truncate">{row.commentaire || "Aucune note"}</span>
      </span>
    );

  const editorTitle = hasComment
    ? "Modifier le commentaire"
    : "Ajouter un commentaire";
  const editorContext = (
    <>
      <span className="block">{row.pieceLabel}</span>
      <span className="block">{row.tabLabel}</span>
    </>
  );
  const commentField = (
    <div className="space-y-2">
      <Label htmlFor={textareaId}>Commentaire</Label>
      <Textarea
        id={textareaId}
        className="min-h-28 resize-y"
        value={value}
        disabled={saving}
        onChange={(event) => {
          setValue(event.target.value);
          setError(false);
        }}
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          Commentaire non enregistré. Vérifiez votre connexion puis réessayez.
        </p>
      )}
    </div>
  );
  const actions = (
    <div
      className={
        "flex w-full items-center gap-2 " +
        (isMobile ? "justify-between" : "justify-end")
      }
    >
      <Button
        type="button"
        variant="ghost"
        className={isMobile ? "min-h-11 px-4" : "min-h-9"}
        disabled={saving}
        onClick={closeEditor}
      >
        Annuler
      </Button>
      <Button
        type="button"
        variant="ledger"
        className={isMobile ? "min-h-11 px-5" : "min-h-9"}
        disabled={saving}
        aria-busy={saving}
        onClick={() => void save()}
      >
        {saving && (
          <LoaderCircle
            className="mr-2 size-4 animate-spin"
            aria-hidden="true"
          />
        )}
        {saving ? "Enregistrement…" : "Enregistrer"}
      </Button>
    </div>
  );
  const handleOpenChange = (nextOpen: boolean) => {
    if (saving && !nextOpen) return;
    if (!nextOpen) {
      setValue(row.commentaire);
      setError(false);
    }
    setOpen(nextOpen);
  };
  const trigger = (
    <button
      type="button"
      className={cn(champBoite, "w-full text-left hover:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", hasComment ? "text-primary" : "text-faint")}
      aria-label={
        (hasComment ? "Modifier" : "Ajouter") +
        " le commentaire pour " +
        row.pieceLabel
      }
      title={hasComment ? row.commentaire : undefined}
    >
      <span className="truncate">
        {row.commentaire || "Ajouter une note…"}
      </span>
    </button>
  );

  return (
    <div className="min-w-0">
      {isMobile ? (
        <Sheet open={open} onOpenChange={handleOpenChange}>
          <SheetTrigger asChild>{trigger}</SheetTrigger>
          <SheetContent
            side="bottom"
            className="max-h-[90dvh] rounded-t-2xl border-x-0 px-4 pt-5 sm:px-6"
          >
            <div
              className="mx-auto mb-4 h-1 w-9 shrink-0 rounded-full bg-muted-foreground/30"
              aria-hidden="true"
            />
            <SheetHeader className="space-y-1 border-0 px-0 py-0 pr-9">
              <SheetTitle>{editorTitle}</SheetTitle>
              <SheetDescription className="text-xs leading-relaxed">
                {editorContext}
              </SheetDescription>
            </SheetHeader>
            <SheetBody className="min-h-0 space-y-5 px-0 py-5">
              {commentField}
            </SheetBody>
            <SheetFooter className="mt-auto flex-row items-center justify-between gap-2 px-0 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
              {actions}
            </SheetFooter>
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogTrigger asChild>{trigger}</DialogTrigger>
          <DialogContent className="w-[calc(100vw-2rem)] max-w-lg gap-5 rounded-xl p-5 sm:p-6">
            <DialogHeader className="pr-8">
              <DialogTitle>{editorTitle}</DialogTitle>
              <DialogDescription className="text-xs leading-relaxed">
                {editorContext}
              </DialogDescription>
            </DialogHeader>
            {commentField}
            {actions}
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

type Filtre = "toutes" | "attente" | "recues";

/** Cadre commun des champs d'une ligne (maquette) : date, total et note se lisent comme des cases encadrées. */
const champBoite =
  "flex h-8 min-w-0 items-center rounded-lg border border-border bg-white px-2.5 text-[12.5px] transition-colors";

/** Champs de suivi encadrés ; grisés tant que la pièce n'est pas reçue ou que la collecte est en lecture seule. */
const champSuivi =
  "h-8 rounded-lg border border-border bg-white px-2.5 text-[12.5px] font-medium tabular-nums text-primary transition-colors hover:border-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-faint disabled:hover:border-border";

interface ChampProps {
  row: ChecklistRow;
  editable: boolean;
  onSaveSuivi?: Props["onSaveSuivi"];
  compact?: boolean;
}

/** Date de suivi d'une pièce : enregistrée en quittant la case. */
function ChampDate({ row, editable, onSaveSuivi, compact = false }: ChampProps) {
  const [date, setDate] = useState(row.dateSuivi ?? "");
  useEffect(() => setDate(row.dateSuivi ?? ""), [row.dateSuivi]);
  return (
    <input
      type="date"
      aria-label={`Date de suivi pour ${row.pieceLabel}`}
      disabled={!(editable && row.recu && onSaveSuivi)}
      value={date}
      className={cn(champSuivi, "w-full min-w-0", compact && "w-40")}
      onChange={(e) => setDate(e.target.value)}
      onBlur={() => {
        if (date !== (row.dateSuivi ?? ""))
          void onSaveSuivi?.(row.onglet, { dateSuivi: date || null }).catch(() => setDate(row.dateSuivi ?? ""));
      }}
    />
  );
}

/** Total d'une pièce : calculé d'après les lignes du tableau quand il y en a, sinon saisi ici. */
function ChampTotal({ row, devise, editable, onSaveSuivi, compact = false }: ChampProps & { devise: string }) {
  const [total, setTotal] = useState(row.total == null ? "" : montantFixe(row.total));
  useEffect(() => setTotal(row.total == null ? "" : montantFixe(row.total)), [row.total]);
  const symbole = devise === "EUR" ? "€" : devise === "USD" ? "$" : devise;
  if (row.recuAuto)
    return (
      <span className={cn(champBoite, "justify-end gap-2 whitespace-nowrap bg-muted font-semibold tabular-nums text-primary")} title="Calculé d'après les lignes du tableau">
        {row.total == null ? "—" : row.total.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
        <span className="text-[11px] font-bold uppercase tracking-wide text-faint">{symbole}</span>
      </span>
    );
  return (
    <span className={cn(champBoite, "gap-2 focus-within:ring-2 focus-within:ring-ring", !(editable && row.recu && onSaveSuivi) && "bg-muted")}>
      <input
        type="number"
        inputMode="decimal"
        step="any"
        min="0"
        aria-label={`Total pour ${row.pieceLabel}`}
        disabled={!(editable && row.recu && onSaveSuivi)}
        placeholder="0,000"
        value={total}
        className={cn("h-full w-full min-w-0 border-0 bg-transparent p-0 text-right text-[12.5px] font-medium tabular-nums text-primary placeholder:text-faint focus-visible:outline-none disabled:cursor-not-allowed disabled:text-faint", compact && "w-32")}
        onChange={(e) => setTotal(e.target.value)}
        onBlur={() => {
          const nombre = total === "" ? null : Number(total);
          if (nombre !== row.total && (nombre === null || Number.isFinite(nombre)))
            void onSaveSuivi?.(row.onglet, { totalSaisi: nombre }).catch(() => setTotal(row.total == null ? "" : String(row.total)));
        }}
      />
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-wide text-faint">{symbole}</span>
    </span>
  );
}

/** Famille d'une pièce : l'état qui la regroupe (chèques, virements, traites), sinon « Autres tableaux ». */
function familleDe(row: ChecklistRow): { cle: string; label: string } {
  const etat = COLLECTE_ETATS.find((e) => e.code === row.etat);
  return etat ? { cle: etat.key, label: etat.label } : { cle: "autres", label: "Autres tableaux" };
}

function regrouper(rows: ChecklistRow[]): Array<{ cle: string; label: string; rows: ChecklistRow[] }> {
  const groupes: Array<{ cle: string; label: string; rows: ChecklistRow[] }> = [];
  for (const row of rows) {
    const f = familleDe(row);
    const existant = groupes.find((g) => g.cle === f.cle);
    if (existant) existant.rows.push(row);
    else groupes.push({ ...f, rows: [row] });
  }
  return groupes;
}

export function CollecteChecklist({ rows, devise, editable, onSelectTab, onSaveComment, onSaveSuivi, onMarkAll, exports, exportMenu, actions, onRemove, removable, notice, noticeAction, onJoindre, ajoutRapide, nbDocuments }: Props) {
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [aRetirer, setARetirer] = useState<ChecklistRow | null>(null);
  const [retrait, setRetrait] = useState(false);
  const peutRetirer = (row: ChecklistRow) => Boolean(editable && onRemove && (removable ? removable(row.onglet) : true));
  const boutonRetirer = (row: ChecklistRow) =>
    peutRetirer(row) ? (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-8 shrink-0 text-muted-foreground hover:text-destructive"
        aria-label={`Retirer « ${row.tabLabel} » de la collecte`}
        title="Retirer ce tableau de la collecte"
        onClick={() => setARetirer(row)}
      >
        <Trash2 className="size-4" aria-hidden="true" />
      </Button>
    ) : rows.some(peutRetirer) ? (
      // Garde la place de la corbeille pour que « Saisir » et « Joindre » restent alignés d'une ligne à l'autre.
      <span aria-hidden="true" className="size-8 shrink-0" />
    ) : null;
  async function confirmerRetrait() {
    if (!aRetirer || !onRemove) return;
    setRetrait(true);
    try {
      await onRemove(aRetirer.onglet);
      setARetirer(null);
    } catch {
      // le message d'erreur est affiché par l'appelant ; la fenêtre reste ouverte pour réessayer
    } finally {
      setRetrait(false);
    }
  }
  const [marquage, setMarquage] = useState(false);
  const recus = rows.filter((row) => row.recu).length;
  const enAttente = rows.filter((row) => !row.recu);
  const visibles = filtre === "toutes" ? rows : rows.filter((row) => (filtre === "recues" ? row.recu : !row.recu));
  const groupes = regrouper(visibles);
  const totalRecu = rows.reduce((somme, row) => somme + (row.recu && row.total != null ? row.total : 0), 0);
  const symboleDevise = devise === "EUR" ? "€" : devise === "USD" ? "$" : devise;

  const lien = (row: ChecklistRow) => (
    <button
      type="button"
      onClick={() => onSelectTab(row.onglet)}
      aria-label={`Ouvrir « ${row.tabLabel} »`}
      className="group inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-sm text-left text-[13.5px] font-semibold leading-snug text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>{row.tabLabel}</span><ArrowUpRight className="size-3.5 shrink-0 text-faint group-hover:text-primary" aria-hidden="true" />
    </button>
  );

  const coche = (row: ChecklistRow) => (
    <Checkbox
      checked={row.recu}
      disabled={!editable || row.recuAuto || !onSaveSuivi}
      aria-label={`Pièce reçue : ${row.pieceLabel}`}
      title={row.recuAuto ? "Des lignes sont saisies dans le tableau : pièce reçue d'office" : undefined}
      className="size-11 shrink-0 rounded-full border-[1.5px] border-dashed border-input bg-white shadow-none transition-shadow disabled:opacity-100 data-[state=checked]:border-solid data-[state=checked]:border-success data-[state=checked]:bg-success data-[state=checked]:text-white data-[state=checked]:shadow-[0_0_0_3px_rgba(16,185,129,0.18)] lg:size-[24px] [&_svg]:size-3 lg:[&_svg]:size-3"
      onCheckedChange={(valeur) => void onSaveSuivi?.(row.onglet, { recuManuel: valeur === true }).catch(() => undefined)}
    />
  );

  const boutonLigne = "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-border bg-white px-2.5 text-[12.5px] font-semibold text-primary transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-faint disabled:hover:border-border [&_svg]:size-3.5 [&_svg]:shrink-0";
  const actionsLigne = (row: ChecklistRow) => (
    <div className="flex flex-nowrap items-center justify-end gap-2">
      <button type="button" className={boutonLigne} onClick={() => onSelectTab(row.onglet)} aria-label={`Saisir « ${row.tabLabel} »`}>
        <Table2 className="text-primary" aria-hidden="true" /> Saisir
      </button>
      <button
        type="button"
        className={boutonLigne}
        disabled={!editable || !onJoindre}
        onClick={onJoindre}
        aria-label={`Joindre une pièce pour « ${row.tabLabel} »`}
        title="Ajouter un scan ou un PDF à la collecte"
      >
        <Paperclip className="text-accent-ink" aria-hidden="true" /> Joindre
      </button>
      {boutonRetirer(row)}
    </div>
  );

  const filtres: Array<{ cle: Filtre; label: string; n: number }> = [
    { cle: "toutes", label: "Toutes", n: rows.length },
    { cle: "attente", label: "À remplir", n: enAttente.length },
    { cle: "recues", label: "Reçues / Validées", n: recus },
  ];
  const pourcent = rows.length ? Math.round((recus / rows.length) * 100) : 0;

  return (
    <>
      {notice && (
        <div className="px-4 pt-4 lg:px-6 lg:pt-5">
          <div role="note" className="flex flex-wrap items-center gap-3 rounded-xl border border-[#F3D98B] bg-accent/10 px-4 py-2.5 text-[13px] text-[#7A4A0E]">
            <Lock className="size-[18px] shrink-0 text-warning" aria-hidden="true" />
            <p className="min-w-0 flex-1">{notice}</p>
            {noticeAction}
          </div>
        </div>
      )}

      <section aria-label="Actions de la checklist" data-tour="collecte-checklist-tools" className="sticky top-0 z-30 border-b border-secondary bg-muted/95 backdrop-blur">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3 lg:px-6">
          <span className="whitespace-nowrap text-[13.5px] text-primary"><strong className="font-bold tabular-nums">{recus} / {rows.length}</strong> <b className="font-semibold">pièces reçues</b></span>
          <span className="h-2 w-40 overflow-hidden rounded-full bg-border xl:w-[360px]" role="img" aria-label={`${recus} pièces reçues sur ${rows.length}`}><i className={cn("block h-full rounded-full", pourcent >= 100 ? "bg-success" : "bg-accent")} style={{ width: `${pourcent}%` }} /></span>
          <b className="text-[13px] font-bold tabular-nums text-primary">{pourcent}%</b>
          <div className="flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto">
            {actions}
            {editable && onMarkAll && (
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={marquage ? "Marquage…" : "Tout marquer comme reçu"}
                title="Tout marquer comme reçu"
                className="size-10 shrink-0 rounded-lg sm:size-8 lg:w-auto lg:px-2.5 lg:text-[12.5px]"
                disabled={enAttente.length === 0 || marquage}
                aria-busy={marquage}
                onClick={() => {
                  setMarquage(true);
                  void onMarkAll(enAttente.map((row) => row.onglet))
                    .catch(() => undefined)
                    .finally(() => setMarquage(false));
                }}
              >
                {marquage ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="size-4" aria-hidden="true" />}
                <span className="hidden lg:inline">{marquage ? "Marquage…" : "Tout marquer comme reçu"}</span>
              </Button>
            )}
            {exports && <div className={cn("flex items-center gap-1.5", exportMenu && "hidden lg:flex")}>{exports}</div>}
            {exportMenu && (
              <div className="lg:hidden">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="outline" size="icon" className="size-11 rounded-xl sm:size-10" aria-label="Exporter la checklist" title="Excel, PDF et impression">
                      <MoreHorizontal className="size-4" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">{exportMenu}</DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
            <div role="group" aria-label="Filtrer les pièces" className="flex min-w-0 flex-wrap items-center gap-2">
              {filtres.map((f) => (
                <button
                  key={f.cle}
                  type="button"
                  aria-pressed={filtre === f.cle}
                  onClick={() => setFiltre(f.cle)}
                  className={cn(
                    "inline-flex h-8 items-center whitespace-nowrap rounded-lg border px-3 text-[12.5px] font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    filtre === f.cle ? "border-primary bg-primary text-white" : "border-border bg-white text-foreground-soft hover:border-input",
                  )}
                >
                  {f.label} ({f.n})
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-secondary bg-white px-4 py-2.5 text-[12.5px] text-muted-foreground lg:px-6">
          <p>Cliquez sur un tableau pour ouvrir sa grille de saisie et compléter les informations.</p>
          {editable && <p className="text-[12px] text-faint">Mise à jour automatique de l'état</p>}
        </div>
      </section>

      <div className="hidden xl:block">
        <table className="w-full table-fixed text-[12.5px]">
          <thead className="border-b border-secondary bg-white text-[10.5px] font-bold uppercase tracking-[0.08em] text-faint">
            <tr>
              <th className="px-6 py-2.5 text-left">Tableau &amp; état</th>
              <th className="w-[160px] px-2 py-2.5 text-left">Mise à jour</th>
              <th className="w-[150px] px-2 py-2.5 text-right">Total saisi</th>
              <th className="px-3 py-2.5 text-left">Remarque</th>
              <th className="w-[262px] px-5 py-2.5 text-right">Accès rapide</th>
            </tr>
          </thead>
          <tbody>
            {groupes.flatMap((groupe) => [
              <tr key={`g-${groupe.cle}`} className="bg-muted">
                <td colSpan={5} className="border-b border-secondary px-6 py-2">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-foreground-soft">{groupe.label}</span>
                    <span className="text-[11.5px] text-muted-foreground">{groupe.rows.length} tableau{groupe.rows.length > 1 ? "x" : ""}</span>
                  </span>
                </td>
              </tr>,
              ...groupe.rows.map((row) => (
                <tr key={row.onglet} className="align-middle hover:bg-muted">
                  <td className="border-b border-secondary px-6 py-2.5">
                    <div className="flex items-center gap-3">
                      {coche(row)}
                      <div className="min-w-0">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5">
                          {lien(row)}
                          {row.etat && <span className="text-[11px] font-bold tracking-wide text-faint">{row.etat}</span>}
                        </div>
                        <RowStatus row={row} />
                      </div>
                    </div>
                  </td>
                  <td className="border-b border-secondary px-2 py-2.5"><ChampDate row={row} editable={editable} onSaveSuivi={onSaveSuivi} /></td>
                  <td className="border-b border-secondary px-2 py-2.5"><ChampTotal row={row} devise={devise} editable={editable} onSaveSuivi={onSaveSuivi} /></td>
                  <td className="border-b border-secondary px-3 py-2.5">
                    <Comment row={row} editable={editable} onSave={(value) => onSaveComment(row.onglet, value)} />
                  </td>
                  <td className="border-b border-secondary px-5 py-2.5">{actionsLigne(row)}</td>
                </tr>
              )),
            ])}
            {visibles.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-sm text-muted-foreground">
                  Aucune pièce dans ce filtre.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="divide-y divide-border border-t border-border xl:hidden">
        {visibles.map((row) => (
          <MobileChecklistRow
            key={row.onglet}
            row={row}
            devise={devise}
            editable={editable}
            coche={coche(row)}
            lien={lien(row)}
            retirer={actionsLigne(row)}
            onSaveSuivi={onSaveSuivi}
            onSaveComment={onSaveComment}
          />
        ))}
        {visibles.length === 0 && <p className="px-4 py-6 text-center text-sm text-muted-foreground">Aucune pièce dans ce filtre.</p>}
      </div>
      {ajoutRapide && <div className="border-t border-secondary">{ajoutRapide}</div>}
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t-2 border-border bg-muted px-4 py-5 lg:px-6">
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-primary">Total des pièces reçues</p>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {recus} pièce{recus > 1 ? "s" : ""} sur {rows.length}
              {nbDocuments !== undefined && <> · {nbDocuments} document{nbDocuments > 1 ? "s" : ""} lié{nbDocuments > 1 ? "s" : ""}</>}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-faint">Total cumulé saisi</p>
            <p className="mt-0.5 whitespace-nowrap text-[22px] font-bold tabular-nums leading-tight text-primary">
              {totalRecu.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })}
              <span className="ml-1.5 text-[12px] font-bold uppercase tracking-wide text-muted-foreground">{symboleDevise}</span>
            </p>
          </div>
        </div>
      )}
      <Dialog open={aRetirer !== null} onOpenChange={(ouvert) => !ouvert && !retrait && setARetirer(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Retirer ce tableau de la collecte ?</DialogTitle>
            <DialogDescription>
              « {aRetirer?.tabLabel} » retourne dans la liste « Ajouter des tableaux » : vous pourrez le demander de nouveau.
              {aRetirer && aRetirer.nbLignes > 0
                ? ` Ses ${aRetirer.nbLignes} ligne(s) déjà saisie(s) seront supprimées définitivement.`
                : " Aucune ligne n'est saisie dans ce tableau."}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={retrait} onClick={() => setARetirer(null)}>Annuler</Button>
            <Button type="button" variant="destructive" disabled={retrait} onClick={() => void confirmerRetrait()}>
              {retrait ? "Retrait…" : "Retirer le tableau"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

function MobileChecklistRow({
  row,
  devise,
  editable,
  coche,
  lien,
  retirer,
  onSaveSuivi,
  onSaveComment,
}: {
  row: ChecklistRow;
  devise: string;
  editable: boolean;
  coche: ReactNode;
  lien: ReactNode;
  retirer?: ReactNode;
  onSaveSuivi?: Props["onSaveSuivi"];
  onSaveComment: (key: string, value: string) => Promise<void>;
}) {
  return (
    <article className="px-3 py-3">
      <div className="flex items-center gap-3">
        {coche}
        <div className="min-w-0">
          {lien}
          <RowStatus row={row} />
        </div>
      </div>
      <div className="mt-2 grid min-w-0 grid-cols-2 items-center gap-3">
        <div className="min-w-0 space-y-1"><p className="text-[11px] text-muted-foreground">Date de suivi</p><ChampDate row={row} editable={editable} onSaveSuivi={onSaveSuivi} /></div>
        <div className="min-w-0 space-y-1 text-right"><p className="text-[11px] text-muted-foreground">Total</p><ChampTotal row={row} devise={devise} editable={editable} onSaveSuivi={onSaveSuivi} /></div>
      </div>
      <div className="mt-2 text-xs">
        <Comment row={row} editable={editable} onSave={(value) => onSaveComment(row.onglet, value)} />
      </div>
      {/* Saisir, Joindre et retrait : sous la carte, chacun à sa place. */}
      {retirer && <div className="mt-2.5">{retirer}</div>}
    </article>
  );
}

/** Réception de la pièce et circuit du tableau restent deux informations distinctes. */
function RowStatus({ row }: { row: ChecklistRow }) {
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11.5px] leading-relaxed text-foreground-soft">
      <span className="inline-flex items-center gap-1.5">
        <i className={cn("size-1.5 rounded-full", row.recu ? "bg-success" : "bg-faint")} aria-hidden="true" />
        {row.circuitLabel}
      </span>
      <span aria-hidden="true" className="text-input">·</span>
      <span className={row.recu ? "font-semibold text-success" : "text-muted-foreground"}>{row.statutLabel}</span>
    </p>
  );
}
