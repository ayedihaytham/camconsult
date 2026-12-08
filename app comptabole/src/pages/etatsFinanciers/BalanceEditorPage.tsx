import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Calculator, ChevronDown, Download, FileText, MoreHorizontal, Plus, Printer, Trash2, Upload, ListOrdered, Scale, Tag } from "lucide-react";
import { LedgerTable } from "@/components/ledger/LedgerTable";
import type { DataTableColumn } from "@/components/common/DataTable";
import { EmptyState } from "@/components/common/EmptyState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useSocieteById } from "@/store/data";
import { useBalances, type BalanceLigneInput } from "@/store/balances";
import type { BalanceLigne } from "@/types";
import { BalanceLigneFormSheet } from "./BalanceLigneFormSheet";
import { ImportBalanceDialog } from "./ImportBalanceDialog";
import { exportToXlsx, type ExportColumn } from "@/lib/export";
import { printTable, type PrintColumn } from "@/lib/print";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { AppBreadcrumbs } from "@/components/layout/AppBreadcrumbs";
import { initiales } from "./initiales";
import { ATTRIBUTS_BALANCE } from "@/lib/etatsFinanciers/importBalance";
import "./etats-financiers.css";

/** Soldes de la ligne, côté débit ou crédit (modèle « Balance des comptes »). */
const soldeDebit = (l: BalanceLigne) => Math.max(l.debit - l.credit, 0);
const soldeCredit = (l: BalanceLigne) => Math.max(l.credit - l.debit, 0);

const fmt = (n: number) =>
  n.toLocaleString("fr-FR", {
    minimumFractionDigits: 3,
    maximumFractionDigits: 3,
  });

export function BalanceEditorPage() {
  const { societeId = "", balanceId = "" } = useParams();
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);

  const current = useBalances((s) => s.current);
  const loading = useBalances((s) => s.loadingCurrent);
  const currentError = useBalances((s) => s.currentError);
  const fetchOne = useBalances((s) => s.fetchOne);
  const clearCurrent = useBalances((s) => s.clearCurrent);
  const fetchGrille = useBalances((s) => s.fetchGrille);
  const grilleError = useBalances((s) => s.grilleError);
  const addLigne = useBalances((s) => s.addLigne);
  const updateLigne = useBalances((s) => s.updateLigne);
  const removeLigne = useBalances((s) => s.removeLigne);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<BalanceLigne | null>(null);
  const [toDelete, setToDelete] = useState<BalanceLigne | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    void fetchOne(balanceId).catch(() => {});
    void fetchGrille(societeId).catch(() => {});
    return () => clearCurrent();
  }, [balanceId, societeId, fetchOne, fetchGrille, clearCurrent]);

  const lignes = current?.lignes ?? [];

  const ecartTotal = useMemo(
    () => Math.round(lignes.reduce((s, l) => s + l.solde, 0) * 1000) / 1000,
    [lignes],
  );
  const sansCode = lignes.filter((l) => !l.affectat).length;
  const hasEcart = Math.abs(ecartTotal) > 0.01;

  function openLine(ligne: BalanceLigne | null) {
    setEditing(ligne);
    setFormOpen(true);
  }

  async function handleSubmit(data: BalanceLigneInput) {
    if (editing) {
      await updateLigne(balanceId, editing.id, data);
      toast.success("Ligne modifiée");
    } else {
      await addLigne(balanceId, data);
      toast.success("Ligne ajoutée");
    }
    setEditing(null);
  }

  const exportColumns: ExportColumn<BalanceLigne>[] = [
    { header: "Numéro de compte", value: (l) => l.compte },
    { header: "Intitulé des comptes", value: (l) => l.libelle },
    { header: "Mouvements Débit", value: (l) => l.debit || "" },
    { header: "Mouvements Crédit", value: (l) => l.credit || "" },
    { header: "Soldes Débit", value: (l) => soldeDebit(l) || "" },
    { header: "Soldes Crédit", value: (l) => soldeCredit(l) || "" },
    { header: "Affectat", value: (l) => l.affectat || "" },
  ];

  const printColumns: PrintColumn<BalanceLigne>[] = [
    { header: "Numéro de compte", value: (l) => l.compte },
    { header: "Intitulé des comptes", value: (l) => l.libelle },
    {
      header: "Mouvements Débit",
      value: (l) => (l.debit ? fmt(l.debit) : ""),
      align: "right",
    },
    {
      header: "Mouvements Crédit",
      value: (l) => (l.credit ? fmt(l.credit) : ""),
      align: "right",
    },
    { header: "Soldes Débit", value: (l) => (soldeDebit(l) ? fmt(soldeDebit(l)) : ""), align: "right" },
    { header: "Soldes Crédit", value: (l) => (soldeCredit(l) ? fmt(soldeCredit(l)) : ""), align: "right" },
    { header: "Affectat", value: (l) => l.affectat || "" },
  ];

  const balanceLabel = `Balance ${current?.exercice ?? ""} — ${societe?.raisonSociale ?? "Société"}`;
  const balanceFilename = balanceLabel.replace(/[\\/:*?"<>|]/g, "").trim();

  function handleExportExcel() {
    void exportToXlsx(balanceFilename, lignes, exportColumns, "Balance");
  }

  async function handleSavePdf() {
    const tri = [...lignes].sort((a, b) => a.compte.localeCompare(b.compte));
    const somme = (f: (l: BalanceLigne) => number) => Math.round(tri.reduce((s, l) => s + (f(l) || 0), 0) * 1000) / 1000;
    try {
      const { downloadTablesPdf } = await import("@/lib/pdfTables");
      await downloadTablesPdf({
        title: `BALANCE ${current?.exercice ?? ""}`.trim(),
        subtitle: `${societe?.raisonSociale ?? "Société"} · ${tri.length} comptes · Écart : ${fmt(ecartTotal)}`,
        sheets: [
          {
            name: "Balance",
            headerRow: true,
            rows: [
              [...ATTRIBUTS_BALANCE, "Affectat"],
              ...tri.map((l) => [l.compte, l.libelle, l.debit || "", l.credit || "", soldeDebit(l) || "", soldeCredit(l) || "", l.affectat || ""]),
              ["TOTAL", "", somme((l) => l.debit), somme((l) => l.credit), somme(soldeDebit), somme(soldeCredit), ""],
            ],
          },
        ],
        fileName: balanceFilename,
      });
    } catch {
      toast.error("PDF impossible");
    }
  }

  function handlePrint() {
    printTable({
      title: balanceLabel,
      subtitle: `Écart : ${fmt(ecartTotal)}`,
      columns: printColumns,
      rows: lignes,
    });
  }

  const columns: DataTableColumn<BalanceLigne>[] = [
    {
      id: "compte",
      header: "Numéro de compte",
      headerClassName: "sticky left-0 top-0 z-40 min-w-[112px] bg-secondary",
      className: "sticky left-0 z-20 min-w-[112px] bg-background group-hover:bg-secondary/50 group-focus-within:bg-secondary/50",
      sortable: true,
      sortAccessor: (l) => l.compte,
      cell: (l) => (
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openLine(l);
          }}
          aria-label={`Modifier la ligne du compte ${l.compte}`}
          className="rounded-sm font-mono text-xs text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {l.compte}
        </button>
      ),
    },
    {
      id: "libelle",
      header: "Intitulé des comptes",
      headerClassName: "sticky top-0 z-30 min-w-[220px] bg-secondary lg:left-[112px] lg:z-40",
      className:
        "min-w-[220px] bg-background group-hover:bg-secondary/50 group-focus-within:bg-secondary/50 lg:sticky lg:left-[112px] lg:z-20",
      sortable: true,
      sortAccessor: (l) => l.libelle.toLowerCase(),
      cell: (l) => <span className="text-foreground">{l.libelle || "—"}</span>,
    },
    {
      id: "debit",
      header: "Mouvements Débit",
      align: "right",
      headerClassName: "sticky top-0 z-30 min-w-[132px] bg-secondary",
      className: "min-w-[132px]",
      cell: (l) => (
        <span className="tabular-nums">{l.debit ? fmt(l.debit) : ""}</span>
      ),
    },
    {
      id: "credit",
      header: "Mouvements Crédit",
      align: "right",
      headerClassName: "sticky top-0 z-30 min-w-[132px] bg-secondary",
      className: "min-w-[132px]",
      cell: (l) => (
        <span className="tabular-nums">{l.credit ? fmt(l.credit) : ""}</span>
      ),
    },
    {
      id: "solde-debit",
      header: "Soldes Débit",
      align: "right",
      headerClassName: "sticky top-0 z-30 min-w-[132px] bg-secondary",
      className: "min-w-[132px]",
      cell: (l) => (
        <span className="font-semibold tabular-nums text-primary" title="Solde calculé : mouvements débit moins crédit">
          {soldeDebit(l) ? fmt(soldeDebit(l)) : ""}
        </span>
      ),
    },
    {
      id: "solde-credit",
      header: "Soldes Crédit",
      align: "right",
      headerClassName: "sticky top-0 z-30 min-w-[132px] bg-secondary",
      className: "min-w-[132px]",
      cell: (l) => (
        <span className="font-semibold tabular-nums text-primary" title="Solde calculé : mouvements crédit moins débit">
          {soldeCredit(l) ? fmt(soldeCredit(l)) : ""}
        </span>
      ),
    },
    {
      id: "affectat",
      header: "Affectat",
      sortable: true,
      headerClassName: "sticky top-0 z-30 min-w-[100px] bg-secondary",
      className: "min-w-[100px]",
      sortAccessor: (l) => l.affectat,
      cell: (l) =>
        l.affectat ? (
          <span className="font-mono text-xs font-semibold text-foreground">
            {l.affectat}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
    {
      id: "actions",
      header: "",
      align: "right",
      headerClassName: "sticky top-0 z-30 w-[1%] bg-secondary",
      className: "min-w-[56px]",
      cell: (l) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions pour le compte ${l.compte}`}
              className="size-10 text-muted-foreground sm:size-8"
              onClick={(event) => event.stopPropagation()}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onClick={(event) => event.stopPropagation()}>
            <DropdownMenuItem variant="destructive" onSelect={() => setToDelete(l)}>
              <Trash2 className="h-4 w-4" />
              Supprimer
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="ef-page ef-balance entete-module min-w-0">
      <PageHeaderBar
        presentation="cartes"
        tourTarget="balance-identity"
        title={balanceLabel}
        visibleTitle={current ? `Exercice ${current.exercice}` : "Balance"}
        haut={<AppBreadcrumbs />}
        avatar={initiales(societe?.raisonSociale)}
        eyebrow="Balance · Dossier financier"
        eyebrowSuite={`Code ${societe?.code || "—"} · RNE ${societe?.rne || "Non renseigné"}`}
        description={societe?.raisonSociale ?? "Dossier société"}
        exerciceSocieteId={societeId}
        actions={
        <div data-tour="balance-actions" className="ef-actions">
          <Button
            variant="accent"
            size="sm"
            disabled={!current}
            onClick={() => openLine(null)}
            className="order-3"
          >
            <Plus className="h-4 w-4" />
            Nouvelle ligne
          </Button>
          <Button variant="outline" size="sm" disabled={!current} onClick={() => setImportOpen(true)} className="order-1">
            <Upload className="h-4 w-4" />
            Importer une balance
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button data-tour="balance-tools" variant="outline" size="sm" disabled={!current || lignes.length === 0} className="order-2">
                Outils
                <ChevronDown className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => void handleSavePdf()}>
                <FileText className="h-4 w-4" /> Enregistrer PDF
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleExportExcel}>
                <Download className="h-4 w-4" /> Excel
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handlePrint}>
                <Printer className="h-4 w-4" /> Imprimer
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        }
      />

      {grilleError && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs">
          <p role="alert" className="text-foreground">
            La grille AFFECTAT n’a pas pu être chargée; les suggestions de code
            à l’import peuvent être indisponibles.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchGrille(societeId).catch(() => {})}
          >
            Réessayer
          </Button>
        </div>
      )}

      {current && !currentError && !loading && (
        <dl data-tour="balance-indicators" className="ef-kpis">
          <div className="ef-kpi">
            <span className="ef-kpi__icone" aria-hidden="true"><Scale /></span>
            <dt>
              Écart de balance
              <span className="block text-[0.7rem]">Cible : 0</span>
            </dt>
            <dd className={hasEcart ? "text-warning" : "text-primary"}>
              {fmt(ecartTotal)}
              {hasEcart && <span className="sr-only"> — écart à vérifier</span>}
            </dd>
          </div>
          <div className="ef-kpi">
            <span className="ef-kpi__icone" aria-hidden="true"><ListOrdered /></span>
            <dt>Nombre de comptes</dt>
            <dd className="text-primary">{lignes.length}</dd>
          </div>
          <div className="ef-kpi">
            <span className="ef-kpi__icone" aria-hidden="true"><Tag /></span>
            <dt>Sans code AFFECTAT</dt>
            <dd className={sansCode > 0 ? "text-warning" : "text-primary"}>{sansCode}</dd>
          </div>
        </dl>
      )}

      <section className="ef-carte-bloc">
        <div className="ef-carte-bloc__tete">
          <h2>Balance comptable</h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Une ligne par compte ; le code AFFECTAT sert à la synthèse du dossier.
          </p>
        </div>
      {loading ? (
        <div
          aria-label="Chargement de la balance"
          className="space-y-2 px-4 py-3"
        >
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-7 w-full" />
          ))}
        </div>
      ) : currentError ? (
        <div className="px-3 py-4">
          <EmptyState
            icon={Calculator}
            title="Balance indisponible"
            description={currentError}
            action={
              <Button
                variant="outline"
                size="sm"
                onClick={() => void fetchOne(balanceId).catch(() => {})}
              >
                Réessayer
              </Button>
            }
          />
        </div>
      ) : lignes.length === 0 ? (
        <div className="px-3 py-3">
          <EmptyState
            icon={Calculator}
            title="Balance vide"
            description="Importez un fichier Excel/CSV ou ajoutez les lignes une à une."
          />
        </div>
      ) : (
        <div data-tour="balance-grid" className="min-w-0 overflow-hidden bg-background">
          <LedgerTable
            columns={columns}
            data={lignes}
            getRowId={(l) => l.id}
            onRowClick={(l) => openLine(l)}
            scrollAreaClassName="max-h-[65dvh] overflow-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            scrollAreaLabel="Tableau de la balance, défilement horizontal et vertical"
            rowInteractionClassName="hover:bg-secondary/50 focus-within:bg-secondary/50"
            pageSize={20}
            initialSort={{ columnId: "compte", direction: "asc" }}
          />
        </div>
      )}

      </section>

      <div className="ef-carte-bloc mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="text-xs text-muted-foreground">
          La synthèse par code AFFECTAT est disponible dans l’espace du dossier.
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate(`/etats-financiers/${societeId}`)}
        >
          Voir la synthèse AFFECTAT
        </Button>
      </div>

      <BalanceLigneFormSheet
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o);
          if (!o) setEditing(null);
        }}
        ligne={editing}
        onSubmit={handleSubmit}
      />

      <ImportBalanceDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        balanceId={balanceId}
        societeId={societeId}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer cette ligne ?"
        description={
          <>
            Le compte{" "}
            <span className="font-medium text-foreground">
              {toDelete?.compte}
            </span>{" "}
            sera retiré de la balance.
          </>
        }
        confirmLabel="Supprimer"
        onConfirm={async () => {
          if (toDelete) await removeLigne(balanceId, toDelete.id);
        }}
      />
    </div>
  );
}
