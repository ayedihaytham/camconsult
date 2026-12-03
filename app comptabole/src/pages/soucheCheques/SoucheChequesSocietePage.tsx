import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import {
  BookText,
  Building2,
  Check,
  CheckCircle2,
  CircleAlert,
  CircleCheck,
  Clock3,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { AmountInput } from "@/components/common/AmountInput";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { exportSoucheChequesStyled } from "@/lib/soucheCheques/exportStyled";
import {
  chequesEnAttente,
  DEVISES,
  fmtDate,
  fmtMontant,
  joursDepuis,
  SEUIL_ATTENTE_JOURS,
  totauxParBanque,
  totauxParDevise,
} from "@/lib/soucheCheques/model";
import { buildSouchePdf } from "@/lib/soucheCheques/pdf";
import { cn } from "@/lib/utils";
import { useSocieteById } from "@/store/data";
import { useSoucheCheques, type SoucheChequeInput } from "@/store/soucheCheques";
import type { SoucheCheque, SoucheChequeDevise } from "@/types";
import { SoucheChequeImportDialog } from "./SoucheChequeImportDialog";
import "../stock/stock-page.css";
import "../coursChange/cours-change.css";
import "./souche-cheques.css";

type Vue = "tous" | "a_debiter" | "debites";

const todayIso = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const emptyDraft = (): SoucheChequeInput => ({
  banque: "",
  numCheque: "",
  dateEmission: todayIso(),
  beneficiaire: "",
  motif: "",
  montant: 0,
  devise: "TND",
  debite: false,
  dateDebit: null,
});

const draftFrom = (l: SoucheCheque): SoucheChequeInput => ({
  banque: l.banque,
  numCheque: l.numCheque,
  dateEmission: l.dateEmission,
  beneficiaire: l.beneficiaire,
  motif: l.motif,
  montant: l.montant,
  devise: l.devise,
  debite: l.debite,
  dateDebit: l.dateDebit,
});

const inputCls = "h-8 px-2 text-[13px]";

/** Ligne éditable en place — nouveau chèque (sous la dernière ligne) ou
 * modification d'une ligne existante, comme le tableau de Collecte de pièces
 * (pas de fiche à droite). */
function EditableRow({
  draft,
  banques,
  saving,
  onChange,
  onSave,
  onCancel,
}: {
  draft: SoucheChequeInput;
  banques: string[];
  saving: boolean;
  onChange: <K extends keyof SoucheChequeInput>(key: K, value: SoucheChequeInput[K]) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <TableRow className="!bg-primary/[0.04] hover:!bg-primary/[0.04]">
      <TableCell className="px-1 py-1.5">
        <Input
          list="souche-banques-inline"
          className={inputCls}
          value={draft.banque}
          onChange={(e) => onChange("banque", e.target.value)}
          placeholder="Banque"
        />
        <datalist id="souche-banques-inline">
          {banques.map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Input
          className={cn(inputCls, "font-mono")}
          value={draft.numCheque}
          onChange={(e) => onChange("numCheque", e.target.value)}
          placeholder="N°"
          autoFocus
        />
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Input
          type="date"
          className={inputCls}
          value={draft.dateEmission ?? ""}
          onChange={(e) => onChange("dateEmission", e.target.value || null)}
        />
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Input
          className={inputCls}
          value={draft.beneficiaire}
          onChange={(e) => onChange("beneficiaire", e.target.value)}
          placeholder="Bénéficiaire"
        />
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Input
          className={inputCls}
          value={draft.motif}
          onChange={(e) => onChange("motif", e.target.value)}
          placeholder="Motif / description"
        />
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <div className="flex items-center gap-1">
          <AmountInput
            value={draft.montant}
            onValueChange={(n) => onChange("montant", n)}
            allowNegative={false}
            className={cn(inputCls, "w-20 text-right tabular-nums")}
          />
          <Select value={draft.devise} onValueChange={(d) => onChange("devise", d as SoucheChequeDevise)}>
            <SelectTrigger className={cn(inputCls, "w-[4.2rem] shrink-0")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEVISES.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Select
          value={draft.debite ? "oui" : "non"}
          onValueChange={(v) => onChange("debite", v === "oui")}
        >
          <SelectTrigger className={cn(inputCls, "w-20")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="non">Non</SelectItem>
            <SelectItem value="oui">Oui</SelectItem>
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <Input
          type="date"
          className={inputCls}
          disabled={!draft.debite}
          value={draft.dateDebit ?? ""}
          onChange={(e) => onChange("dateDebit", e.target.value || null)}
        />
      </TableCell>
      <TableCell className="px-1 py-1.5">
        <div className="flex gap-0.5">
          <button
            aria-label="Enregistrer"
            disabled={saving}
            onClick={onSave}
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[5px] text-success transition-colors hover:bg-success/10 disabled:opacity-50"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            aria-label="Annuler"
            disabled={saving}
            onClick={onCancel}
            className="flex h-[26px] w-[26px] items-center justify-center rounded-[5px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </TableCell>
    </TableRow>
  );
}

export function SoucheChequesSocietePage() {
  const { societeId = "" } = useParams();
  const societe = useSocieteById(societeId);
  const societeNom = societe?.raisonSociale ?? "Société";

  const list = useSoucheCheques((s) => s.list);
  const loading = useSoucheCheques((s) => s.loading);
  const fetchList = useSoucheCheques((s) => s.fetchList);
  const clear = useSoucheCheques((s) => s.clear);
  const create = useSoucheCheques((s) => s.create);
  const update = useSoucheCheques((s) => s.update);
  const remove = useSoucheCheques((s) => s.remove);

  const [vue, setVue] = useState<Vue>("tous");
  const [recherche, setRecherche] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [toDelete, setToDelete] = useState<SoucheCheque | null>(null);
  const [busy, setBusy] = useState<"pdf" | "print" | "xlsx" | null>(null);

  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<SoucheChequeInput>(emptyDraft());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetchList(societeId).catch(() => {});
    return () => clear();
  }, [societeId, fetchList, clear]);

  const totaux = useMemo(() => totauxParDevise(list), [list]);
  const parBanque = useMemo(() => totauxParBanque(list), [list]);
  const nbBanques = useMemo(
    () => new Set(list.map((l) => l.banque || "Sans banque")).size,
    [list],
  );
  const enAttente = useMemo(() => chequesEnAttente(list), [list]);
  const banques = useMemo(
    () => [...new Set(list.map((l) => l.banque).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr")),
    [list],
  );
  const nbADebiter = list.filter((l) => !l.debite).length;

  const visibles = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return list.filter((l) => {
      if (vue === "a_debiter" && l.debite) return false;
      if (vue === "debites" && !l.debite) return false;
      if (!q) return true;
      return [l.banque, l.numCheque, l.beneficiaire, l.motif].some((t) => t.toLowerCase().includes(q));
    });
  }, [list, vue, recherche]);

  async function exportPdf() {
    setBusy("pdf");
    try {
      // On exporte ce qui est affiché (filtres compris) : totaux cohérents avec le tableau.
      const { doc, fileName } = await buildSouchePdf(visibles, societeNom);
      doc.save(fileName);
    } catch {
      toast.error("PDF impossible");
    } finally {
      setBusy(null);
    }
  }

  // Ouvre le PDF dans un onglet avec la boîte d'impression. La fenêtre est
  // ouverte tout de suite (avant la génération, asynchrone) pour ne pas être
  // bloquée comme popup ; si elle l'est quand même, on enregistre le PDF.
  async function imprimer() {
    setBusy("print");
    const w = window.open("", "_blank");
    try {
      const { doc, fileName } = await buildSouchePdf(visibles, societeNom);
      if (!w) {
        doc.save(fileName);
        toast.info("Fenêtre d'impression bloquée : le PDF a été téléchargé.");
        return;
      }
      doc.autoPrint();
      // jsPDF type `output("bloburl")` en URL mais renvoie bien une chaîne
      w.location.href = doc.output("bloburl") as unknown as string;
    } catch {
      w?.close();
      toast.error("Impression impossible");
    } finally {
      setBusy(null);
    }
  }

  async function exportExcel() {
    setBusy("xlsx");
    try {
      await exportSoucheChequesStyled(visibles, societeNom);
    } catch {
      toast.error("Export Excel impossible");
    } finally {
      setBusy(null);
    }
  }

  function startNew() {
    setDraft(emptyDraft());
    setEditingId("new");
  }
  function startEdit(l: SoucheCheque) {
    setDraft(draftFrom(l));
    setEditingId(l.id);
  }
  function cancelEdit() {
    setEditingId(null);
  }
  function changeDraft<K extends keyof SoucheChequeInput>(key: K, value: SoucheChequeInput[K]) {
    setDraft((d) => {
      if (key === "debite") {
        const debite = value as boolean;
        return { ...d, debite, dateDebit: debite ? d.dateDebit || todayIso() : null };
      }
      return { ...d, [key]: value };
    });
  }

  async function saveDraft() {
    if (!draft.numCheque.trim()) {
      toast.error("Le n° de chèque est obligatoire.");
      return;
    }
    if (!(draft.montant > 0)) {
      toast.error("Saisissez le montant du chèque.");
      return;
    }
    setSaving(true);
    try {
      if (editingId === "new") {
        await create(societeId, draft);
        toast.success("Chèque ajouté");
      } else if (editingId) {
        await update(editingId, draft);
        toast.success("Chèque modifié");
      }
      setEditingId(null);
    } catch {
      // erreur déjà affichée par le store — on garde la saisie
    } finally {
      setSaving(false);
    }
  }

  async function marquerDebite(l: SoucheCheque) {
    try {
      await update(l.id, { ...draftFrom(l), debite: true, dateDebit: todayIso() });
      toast.success(`Chèque ${l.numCheque} marqué débité`);
    } catch {
      // erreur déjà affichée par le store
    }
  }

  const isEditing = editingId !== null;
  const showTable = visibles.length > 0 || editingId === "new";
  const busyAny = busy !== null;

  return (
    <div className="stock-page entete-module souche-page min-w-0">
      <h1 className="sr-only">{`Souche de chèques — ${societeNom}`}</h1>

      <PageHeaderBar
        presentation="cartes"
        className="cours-entete"
        title={societeNom}
        eyebrow="Souche de chèques"
        eyebrowSuite="Comptabilité · banque"
        description="Chèques émis, montants et statut de débit — le reste à débiter est calculé par devise (TND, EUR, USD)."
        metrics={[
          { label: "Chèques", value: list.length, icon: BookText },
          { label: "À débiter", value: nbADebiter, icon: Clock3, tone: nbADebiter > 0 ? "warning" : "default" },
          { label: `En attente (> ${SEUIL_ATTENTE_JOURS} j)`, value: enAttente.length, icon: CircleAlert, tone: enAttente.length > 0 ? "destructive" : "default" },
        ]}
        actions={
          <div className="cours-entete__actions">
            <button type="button" className="cours-entete__coller" onClick={() => setImportOpen(true)}>
              <Upload aria-hidden="true" />
              Importer
            </button>
            <button type="button" className="cours-entete__ajouter" onClick={startNew} disabled={isEditing}>
              <Plus aria-hidden="true" />
              Nouveau chèque
            </button>
          </div>
        }
        exerciceSocieteId={societeId}
      />

      {totaux.length > 0 && (
        <section className="souche-cartes" aria-label="Reste à débiter">
          {totaux.map((t) => (
            <div key={t.devise} className="stock-carte-kpi souche-carte">
              <span className={cn("stock-carte-kpi__icone", t.restant > 0.0005 ? "is-or" : "is-ok")} aria-hidden="true">
                {t.restant > 0.0005 ? <Clock3 /> : <CircleCheck />}
              </span>
              <p>Reste à débiter ({t.devise})</p>
              <b className={t.restant > 0.0005 ? "souche-carte__reste" : undefined}>
                {fmtMontant(t.restant)} <small>{t.devise}</small>
              </b>
              <span className="stock-carte-kpi__pied">{t.nb} chèque{t.nb > 1 ? "s" : ""} · moyenne {fmtMontant(t.moyenEmis)}</span>
            </div>
          ))}
          <div className={cn("stock-carte-kpi souche-carte", enAttente.length > 0 && "is-alerte")}>
            <span className={cn("stock-carte-kpi__icone", enAttente.length > 0 ? "is-alerte" : "is-ok")} aria-hidden="true">
              {enAttente.length > 0 ? <CircleAlert /> : <CircleCheck />}
            </span>
            <p>Chèques en attente</p>
            <b>{enAttente.length}</b>
            <span className="stock-carte-kpi__pied">Émis depuis plus de {SEUIL_ATTENTE_JOURS} jours</span>
          </div>
        </section>
      )}

      {nbBanques > 1 && (
        <section className="cours-carte souche-banques" aria-label="Reste à débiter par banque">
          <div className="souche-carte-titre">
            <Building2 aria-hidden="true" />
            <h2>Reste à débiter par banque</h2>
            <span>{nbBanques} banques</span>
          </div>
          <div className="overflow-x-auto">
            <Table className="souche-table">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Banque</TableHead>
                  <TableHead>Devise</TableHead>
                  <TableHead className="text-right">Émis</TableHead>
                  <TableHead className="text-right">Débité</TableHead>
                  <TableHead className="text-right">Reste à débiter</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {parBanque.map((t) => (
                  <TableRow key={`${t.banque}-${t.devise}`}>
                    <TableCell><span className="souche-banque">{t.banque}</span></TableCell>
                    <TableCell className="text-muted-foreground">{t.devise}</TableCell>
                    <TableCell className="souche-num whitespace-nowrap text-right text-muted-foreground">{fmtMontant(t.emis)}</TableCell>
                    <TableCell className="souche-num whitespace-nowrap text-right text-muted-foreground">{fmtMontant(t.debite)}</TableCell>
                    <TableCell className={cn("souche-num whitespace-nowrap text-right font-bold", t.restant > 0.0005 ? "text-[#B8862F]" : "text-[#0D2142]")}>
                      {fmtMontant(t.restant)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </section>
      )}

      <section className="cours-carte souche-registre" aria-label="Registre des chèques">
        <div className="cours-barre souche-barre">
          <div data-tour="cheques-filters" className="souche-barre__filtres">
            <div role="group" aria-label="Filtrer par statut" className="cours-seg cours-seg--base">
              {([
                ["tous", `Tous · ${list.length}`],
                ["a_debiter", `À débiter · ${nbADebiter}`],
                ["debites", `Débités · ${list.length - nbADebiter}`],
              ] as const).map(([v, libelle]) => (
                <button key={v} type="button" aria-pressed={vue === v} onClick={() => setVue(v)}>{libelle}</button>
              ))}
            </div>
            <label className="souche-recherche">
              <span className="sr-only">Recherche des chèques</span>
              <Search aria-hidden="true" />
              <input
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Rechercher (n°, bénéficiaire, banque, motif)…"
              />
              {recherche && (
                <button type="button" aria-label="Effacer la recherche" onClick={() => setRecherche("")}>
                  <X aria-hidden="true" />
                </button>
              )}
            </label>
          </div>
          <div className="cours-exports souche-exports">
            <button type="button" disabled={busyAny || list.length === 0} onClick={() => void exportExcel()}>
              <FileSpreadsheet aria-hidden="true" />
              Excel
            </button>
            <button type="button" disabled={busyAny || list.length === 0} onClick={() => void exportPdf()}>
              <FileText aria-hidden="true" />
              PDF
            </button>
            <button type="button" disabled={busyAny || list.length === 0} onClick={() => void imprimer()}>
              <Printer aria-hidden="true" />
              Imprimer
            </button>
          </div>
        </div>

        {!showTable ? (
          <div className="souche-vide">
            <span aria-hidden="true"><BookText /></span>
            <p>{loading ? "Chargement…" : list.length === 0 ? "Aucun chèque." : "Aucun chèque ne correspond à ce filtre."}</p>
            {!loading && list.length === 0 && (
              <button type="button" className="cours-entete__ajouter" onClick={startNew}>
                <Plus aria-hidden="true" />
                Nouveau chèque
              </button>
            )}
          </div>
        ) : (
          <div data-tour="cheques-register" className="overflow-x-auto">
            <Table className="souche-table souche-table--registre">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Banque</TableHead>
                  <TableHead>N° chèque</TableHead>
                  <TableHead>Émission</TableHead>
                  <TableHead>Bénéficiaire</TableHead>
                  <TableHead>Motif / Description</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead>Débité</TableHead>
                  <TableHead>Date de débit</TableHead>
                  <TableHead className="w-[1%]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.map((l) => {
                  const jours = joursDepuis(l.dateEmission);
                  const attente = !l.debite && jours !== null && jours > SEUIL_ATTENTE_JOURS;
                  return l.id === editingId ? (
                    <EditableRow
                      key={l.id}
                      draft={draft}
                      banques={banques}
                      saving={saving}
                      onChange={changeDraft}
                      onSave={saveDraft}
                      onCancel={cancelEdit}
                    />
                  ) : (
                    <TableRow key={l.id} className={cn(isEditing && "opacity-60")}>
                      <TableCell>{l.banque ? <span className="souche-banque">{l.banque}</span> : "—"}</TableCell>
                      <TableCell className="souche-num font-semibold text-[#0D2142]">{l.numCheque || "—"}</TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {fmtDate(l.dateEmission) || "—"}
                        {!l.debite && jours !== null && (
                          <span className={cn("souche-jours", attente && "is-attente")}>{jours} j</span>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold text-[#0D2142]">{l.beneficiaire || "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{l.motif || "—"}</TableCell>
                      <TableCell className="souche-num whitespace-nowrap text-right font-bold text-[#0D2142]">
                        {fmtMontant(l.montant)} <span className="text-xs font-medium text-muted-foreground">{l.devise}</span>
                      </TableCell>
                      <TableCell>
                        {l.debite ? (
                          <span className="souche-statut is-debite">
                            <CheckCircle2 aria-hidden="true" />
                            Débité
                          </span>
                        ) : (
                          <button
                            type="button"
                            title={
                              attente
                                ? `Émis il y a ${jours} jours, toujours non débité — marquer comme débité aujourd'hui`
                                : "Marquer comme débité aujourd'hui"
                            }
                            disabled={isEditing}
                            onClick={() => marquerDebite(l)}
                            className={cn("souche-statut is-bouton", attente && "is-attente")}
                          >
                            Non · marquer débité
                          </button>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground">{fmtDate(l.dateDebit) || "—"}</TableCell>
                      <TableCell>
                        <div className="souche-actions">
                          <button aria-label="Modifier" disabled={isEditing} onClick={() => startEdit(l)}>
                            <Pencil aria-hidden="true" />
                          </button>
                          <button aria-label="Supprimer" className="is-suppr" disabled={isEditing} onClick={() => setToDelete(l)}>
                            <Trash2 aria-hidden="true" />
                          </button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {editingId === "new" && (
                  <EditableRow
                    draft={draft}
                    banques={banques}
                    saving={saving}
                    onChange={changeDraft}
                    onSave={saveDraft}
                    onCancel={cancelEdit}
                  />
                )}
              </TableBody>
            </Table>
          </div>
        )}
        {showTable && (
          <div className="cours-pied souche-pied">
            <p>
              <Clock3 aria-hidden="true" />
              {visibles.length} chèque{visibles.length === 1 ? "" : "s"} visible{visibles.length === 1 ? "" : "s"} · les exports reprennent ce qui est affiché (filtres compris).
            </p>
            {!isEditing && (
              <button type="button" className="souche-ajout-ligne" onClick={startNew}>
                <Plus aria-hidden="true" />
                Ajouter un chèque
              </button>
            )}
          </div>
        )}
      </section>

      <SoucheChequeImportDialog open={importOpen} onOpenChange={setImportOpen} societeId={societeId} />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer ce chèque ?"
        description={
          toDelete
            ? `Le chèque n° ${toDelete.numCheque || "—"} (${toDelete.beneficiaire || "sans bénéficiaire"}) sera définitivement supprimé de la souche.`
            : ""
        }
        confirmLabel="Supprimer"
        onConfirm={() => {
          if (toDelete) remove(toDelete.id).catch(() => {});
          setToDelete(null);
        }}
      />
    </div>
  );
}
