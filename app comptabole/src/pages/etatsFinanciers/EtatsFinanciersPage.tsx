import { useMemo, useState, type ReactNode } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { ArrowUpRight, Building2, Calculator } from "lucide-react";
import type { ColumnDef } from "@tanstack/react-table";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LedgerSearchFilter } from "@/components/ledger/LedgerSearchFilter";
import {
  LedgerWorkSurface,
  OperationalContentHeader,
  OperationalLedgerFooter,
  OperationalLedgerToolbar,
  OperationalMobilePagination,
  OperationalMobileUtility,
} from "@/components/ledger/OperationalLedgerLayout";
import { SignatureLedgerBanner } from "@/components/ledger/SignatureLedgerBanner";
import { DataTable } from "@/components/data-table/DataTable";
import { useDataTable } from "@/components/data-table/useDataTable";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { filterFinancialSocietes } from "@/lib/etatsFinanciers/societeSearch";
import { useData, useSocietes } from "@/store/data";
import type { Societe, Statut } from "@/types";
import "../societes/societes-registre.css";
import "./etats-financiers.css";

const PAGE_SIZE = 5;

const STATUS: Record<Statut, { label: string }> = {
  actif: { label: "Actif" },
  en_attente: { label: "En attente" },
  inactif: { label: "Inactif" },
};

function SocietyStatus({ statut }: { statut: Societe["statut"] }) {
  return <span className="reg-pastille" data-statut={statut}>{STATUS[statut].label}</span>;
}

function SocietyMonogram({ name }: { name: string }) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

const FINANCIAL_SOCIETY_COLUMNS: ColumnDef<Societe, unknown>[] = [
  {
    accessorKey: "raisonSociale",
    meta: {
      label: "Société",
      headerClassName: "w-[33%]",
      cellClassName: "max-w-[360px]",
    },
    cell: ({ row }) => (
      <span className="reg-nom">
        {row.original.raisonSociale}
      </span>
    ),
  },
  {
    id: "codeRne",
    accessorFn: (row) => `${row.code ?? ""} ${row.rne ?? ""}`,
    meta: {
      label: "Code · RNE",
      headerClassName: "w-[22%]",
      cellClassName: "text-[11px]",
    },
    cell: ({ row }) => (
      <>
        <span className="block truncate font-mono font-semibold text-foreground/85">
          {row.original.code || "—"}
        </span>
        <span className="block truncate text-muted-foreground">
          {row.original.rne || "RNE non renseigné"}
        </span>
      </>
    ),
  },
  {
    accessorKey: "theme",
    meta: {
      label: "Type de structure",
      headerClassName: "w-[22%]",
      cellClassName: "text-muted-foreground",
    },
    cell: ({ row }) => <span className="block truncate">{row.original.theme}</span>,
  },
  {
    accessorKey: "statut",
    meta: { label: "Statut", headerClassName: "w-[13%]" },
    cell: ({ row }) => <SocietyStatus statut={row.original.statut} />,
  },
  {
    id: "access",
    meta: {
      label: "Accès",
      headerClassName: "w-[10%] text-right",
      cellClassName: "text-right text-xs font-semibold text-primary",
    },
    cell: () => (
      <span className="reg-ouvrir">
        Ouvrir <ArrowUpRight className="size-3.5" aria-hidden="true" />
      </span>
    ),
  },
];

export function EtatsFinanciersPage() {
  const navigate = useNavigate();
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const allSocietes = useSocietes();
  const hydrated = useData((state) => state.hydrated);
  const [search, setSearch] = useState("");
  const [statut, setStatut] = useState<Statut | "all">("all");
  const [theme, setTheme] = useState<Societe["theme"] | "all">("all");

  const societes = useMemo(
    () => allSocietes.filter((societe) => canSeeSociete(societe.id)),
    [allSocietes, canSeeSociete],
  );
  const structureTypes = useMemo(
    () => [...new Set(societes.map((societe) => societe.theme).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, "fr-FR")),
    [societes],
  );
  const filtered = useMemo(
    () => filterFinancialSocietes(societes, { query: search, statut, theme }),
    [societes, search, statut, theme],
  );
  const resetFilters = () => {
    setStatut("all");
    setTheme("all");
    table.setPageIndex(0);
  };
  const activeFilterCount = Number(statut !== "all") + Number(theme !== "all");
  const table = useDataTable({
    columns: FINANCIAL_SOCIETY_COLUMNS,
    data: filtered,
    getRowId: (societe) => societe.id,
    pageSize: PAGE_SIZE,
    resetKey: [search, statut, theme].join("|"),
  });

  function openSociete(societeId: string) {
    navigate(`/etats-financiers/${societeId}`);
  }

  const filters = (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      <FilterSelect label="Statut" value={statut} onValueChange={(value) => {
        setStatut(value as Statut | "all");
        table.setPageIndex(0);
      }}>
        <SelectItem value="all">Tous</SelectItem>
        {Object.entries(STATUS).map(([value, option]) => (
          <SelectItem key={value} value={value}>{option.label}</SelectItem>
        ))}
      </FilterSelect>
      <FilterSelect label="Type de structure" value={theme} onValueChange={(value) => {
        setTheme(value as Societe["theme"] | "all");
        table.setPageIndex(0);
      }}>
        <SelectItem value="all">Tous les types</SelectItem>
        {structureTypes.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
      </FilterSelect>
    </div>
  );
  const searchControl = (placeholder: string) => (
    <LedgerSearchFilter
      variante="cartes"
      value={search}
      onValueChange={(value) => {
        setSearch(value);
        table.setPageIndex(0);
      }}
      onClearSearch={() => {
        setSearch("");
        table.setPageIndex(0);
      }}
      placeholder={placeholder}
      searchLabel="Rechercher une société, un code, un RNE, un type ou un statut"
      filterLabel="Filtrer les sociétés financières"
      activeFilterCount={activeFilterCount}
      onReset={resetFilters}
    >
      {filters}
    </LedgerSearchFilter>
  );

  // Une société choisie dans la barre du haut s'ouvre directement, comme dans les autres modules par société.
  if (societeActive) return <Navigate to={`/etats-financiers/${societeActive.id}`} replace />;

  return (
    <div className="ef-page ef-registre entete-module flex min-w-0 flex-col">
      <SignatureLedgerBanner
        icon={Calculator}
        presentation="cartes"
        className="max-lg:hidden"
        eyebrow="Comptabilité · Financial Ledger"
        title="États financiers"
        description="Classeurs comptables organisés par société et par exercice."
        metrics={[{ label: "Sociétés accessibles", value: societes.length, loading: !hydrated, icon: Building2 }]}
      />

      <LedgerWorkSurface>
        <OperationalLedgerToolbar
          label="Recherche des sociétés financières"
          search={searchControl("Rechercher une société, un code ou un RNE")}
        />
        <OperationalMobileUtility label="Recherche des sociétés financières">
          {searchControl("Société, code ou RNE…")}
        </OperationalMobileUtility>
        <OperationalContentHeader>
          <div className="flex min-w-0 flex-col items-start gap-0.5 sm:flex-row sm:items-baseline sm:gap-3">
            <h2 className="shrink-0 text-[10px] font-extrabold uppercase tracking-[0.11em] text-primary">
              Registre des sociétés
            </h2>
            <p className="min-w-0 truncate text-[11px] text-muted-foreground">
              Accès aux exercices et états financiers
            </p>
          </div>
          {hydrated && (
            <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground" aria-live="polite">
              {filtered.length} société{filtered.length === 1 ? "" : "s"} visible{filtered.length === 1 ? "" : "s"}
            </span>
          )}
        </OperationalContentHeader>

        {hydrated && societes.length === 0 ? (
          <div className="flex items-start gap-3 px-4 py-5 text-sm">
            <Calculator className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <div>
              <p className="font-medium text-foreground">Aucune société accessible</p>
              <p className="text-muted-foreground">Les dossiers financiers disponibles selon votre périmètre apparaîtront ici.</p>
            </div>
          </div>
        ) : (
          <DataTable
            className="ledger-work-table min-w-0 [&>div:last-child]:space-y-0"
            desktopDensity="ledger"
            desktopVariant="register"
            table={table}
            isLoading={!hydrated}
            emptyMessage="Aucune société correspondante"
            onRowClick={(row) => openSociete(row.original.id)}
            getRowAriaLabel={(row) => `Ouvrir le dossier financier de ${row.original.raisonSociale}`}
              mobileRow={(row) => {
              const societe = row.original;
              return (
                <button type="button" onClick={() => openSociete(societe.id)} className="ef-carte">
                  <span className="ef-carte__tete">
                    <span aria-hidden="true" className="ef-carte__initiales">
                      <SocietyMonogram name={societe.raisonSociale} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="ef-carte__nom">{societe.raisonSociale}</span>
                      <span className="ef-carte__type">{societe.theme}</span>
                    </span>
                    <SocietyStatus statut={societe.statut} />
                  </span>
                  <span className="ef-carte__infos">
                    <span><small>Code client</small><b className="font-mono">{societe.code || "—"}</b></span>
                    <span><small>RNE</small><b>{societe.rne || "RNE non renseigné"}</b></span>
                  </span>
                  <span className="ef-carte__pied">
                    <span className="ef-carte__ouvrir">
                      Ouvrir <ArrowUpRight className="size-4" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            }}
            footer={societes.length > 0 ? <OperationalLedgerFooter table={table} itemLabel="sociétés" /> : undefined}
            mobileFooter={societes.length > 0 ? <OperationalMobilePagination table={table} itemLabel="sociétés" /> : undefined}
          />
        )}
      </LedgerWorkSurface>
    </div>
  );
}

function FilterSelect({ label, value, onValueChange, children }: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
}) {
  const id = `financial-filter-${label.toLocaleLowerCase("fr-FR").replace(/\s+/g, "-")}`;

  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-xs">{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} className="min-h-11 lg:min-h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}
