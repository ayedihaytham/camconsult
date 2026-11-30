import { useId, type ReactNode } from "react";
import {
  CheckCircle2,
  ClipboardList,
  FileText,
  History,
  Paperclip,
  Table2,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { COLLECTE_TABS, etatDeTableau, TAB_BY_KEY } from "@/lib/collecte/tabs";
import { SECTION_STATUT_LABELS, sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { sectionRecapStatut } from "@/lib/collecte/recap";
import type { CollecteFull, SectionStatut } from "@/types";

interface Props {
  collecte: CollecteFull;
  active: string;
  isClient: boolean;
  canSeeRecap?: boolean;
  canVerify?: boolean;
  canSeeHistory: boolean;
  missingByTable: Map<string, number>;
  visibleMissing: (key: string) => boolean;
  recapCount: number;
  /** Nombre d'évènements de l'historique, quand il est déjà chargé. */
  historyCount?: number;
  onSelect: (key: string) => void;
  /** Boutons posés à droite du sélecteur de tableau (exports de la section ouverte). */
  outils?: ReactNode;
}

const DOT: Record<SectionStatut, string> = {
  brouillon: "bg-muted-foreground/50",
  transmis: "bg-primary",
  a_corriger: "bg-warning",
  valide: "bg-success",
  archive: "bg-muted-foreground/30",
};

function tableHint(collecte: CollecteFull, key: string, isClient: boolean): string {
  const recap = sectionRecapStatut(collecte, key);
  const status = sectionStatut(collecte, key);
  if (isClient && TAB_BY_KEY[key]?.cabinetSeul) return "Tenu par le cabinet";
  if (recap === "envoye") return isClient ? "À préciser" : "Récap envoyé";
  if (isClient && status === "a_corriger") return "À reprendre";
  if (isClient && status === "brouillon") return "À compléter";
  if (!isClient && status === "transmis") return "À examiner";
  return SECTION_STATUT_LABELS[status];
}

export function CollecteWorkNavigation({
  collecte,
  active,
  isClient,
  canSeeRecap = !isClient,
  canVerify = false,
  canSeeHistory,
  missingByTable,
  visibleMissing,
  recapCount,
  historyCount,
  onSelect,
  outils,
}: Props) {
  const selectedStatusId = useId();
  // Le client ne voit que les tableaux que le cabinet lui a envoyés (récap) ou renvoyés, et ceux déjà transmis ou validés.
  const requested = new Set(isClient ? tableauxVisiblesClient(collecte) : collecte.onglets);
  const groups = [
    { label: "Chèques", keys: COLLECTE_TABS.filter((item) => etatDeTableau(item.key)?.key === "cheques" && requested.has(item.key) && sectionStatut(collecte, item.key) !== "archive") },
    { label: "Virements", keys: COLLECTE_TABS.filter((item) => etatDeTableau(item.key)?.key === "virements" && requested.has(item.key) && sectionStatut(collecte, item.key) !== "archive") },
    { label: "Traites", keys: COLLECTE_TABS.filter((item) => etatDeTableau(item.key)?.key === "traites" && requested.has(item.key) && sectionStatut(collecte, item.key) !== "archive") },
    { label: "Autres tableaux", keys: COLLECTE_TABS.filter((item) => !etatDeTableau(item.key) && requested.has(item.key) && sectionStatut(collecte, item.key) !== "archive") },
    { label: "Archives", keys: COLLECTE_TABS.filter((item) => requested.has(item.key) && sectionStatut(collecte, item.key) === "archive") },
  ].filter((group) => group.keys.length > 0);
  const selectedTable = requested.has(active) ? TAB_BY_KEY[active] : undefined;
  const tableActive = Boolean(selectedTable);
  const tableMissing = selectedTable && visibleMissing(active) ? missingByTable.get(active) ?? 0 : 0;
  const selectedHint = selectedTable
    ? tableMissing > 0
      ? `${tableMissing} ${tableMissing === 1 ? "case" : "cases"} à compléter`
      : tableHint(collecte, active, isClient)
    : "";
  const selectedStatus = selectedTable ? sectionStatut(collecte, active) : undefined;

  // Onglets en segments (maquette) : l'effectif entre parenthèses est visuel ; le nom accessible reste celui de la section.
  const navButton = (key: string, label: string, Icon: typeof ClipboardList, compte?: number) => (
    <button
      key={key}
      type="button"
      aria-current={active === key ? "page" : undefined}
      onClick={() => onSelect(key)}
      className={cn(
        "inline-flex h-9 min-w-0 flex-auto items-center justify-center gap-2 whitespace-nowrap rounded-lg px-2.5 text-[13.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:flex-none lg:px-3.5",
        active === key
          ? "bg-white text-[#0D2142] shadow-[0_1px_3px_rgba(13,33,66,0.14)]"
          : "text-[#475569] hover:bg-white hover:text-[#0D2142]",
      )}
    >
      <Icon className={cn("hidden size-4 shrink-0 sm:block", active === key ? "text-[#B8862F]" : "text-[#94A3B8]")} aria-hidden="true" />
      <span>{label}</span>
      {compte !== undefined && <span aria-hidden="true" className={cn("tabular-nums", active === key ? "text-[#0D2142]" : "text-[#64748B]")}>({compte})</span>}
    </button>
  );

  return (
    <nav
      data-tour="collecte-navigation"
      aria-label="Sections du dossier"
      className="flex min-w-0 flex-col gap-3 border-b border-[#EEF2F6] bg-card px-4 py-3.5 lg:flex-row lg:items-center lg:px-6"
    >
      {isClient && (collecte.demandesPieces ?? []).length > 0 && (
        <div className="flex min-w-0 items-center gap-1 rounded-xl bg-[#F1F5F9] p-1">
          {navButton("documents", "Documents", Paperclip, (collecte.demandesPieces ?? []).filter((d) => d.statut === "en_attente").length || undefined)}
        </div>
      )}
      {!isClient && (
        <div className="flex min-w-0 items-center gap-1 rounded-xl bg-[#F1F5F9] p-1">
          {navButton("checklist", "Checklist", ClipboardList)}
          {canSeeRecap && navButton("recap", "Récap", FileText, recapCount || undefined)}
          {navButton("documents", "Documents", Paperclip, collecte.fichiers.length)}
          {canVerify && navButton("verification", "Vérification", CheckCircle2)}
          {canSeeHistory && navButton("historique", "Historique", History, historyCount)}
        </div>
      )}
      <div className={cn("flex min-w-0 w-full items-center gap-2", !isClient && "lg:ml-auto lg:w-auto")}>
      <div className={cn("min-w-0 flex-1", !isClient && "lg:w-[290px] lg:flex-none")}>
        {groups.length > 0 ? (
          <Select value={tableActive ? active : ""} onValueChange={onSelect}>
            <SelectTrigger className="h-10 min-w-0 gap-2.5 rounded-xl border-[#E2E8F0] px-3.5 text-left text-[13.5px] font-semibold text-[#0D2142] [&>span:first-of-type]:min-w-0 [&>span:first-of-type]:flex-1 [&>span:first-of-type]:line-clamp-none" aria-label="Choisir un tableau" aria-current={tableActive ? "page" : undefined} aria-describedby={tableActive ? selectedStatusId : undefined}>
              <Table2 className="size-4 shrink-0 text-[#B8862F]" aria-hidden="true" />
              <SelectValue placeholder="Choisir un tableau…">
                {selectedTable && (
                  <span className="grid min-w-0 gap-0.5 leading-tight">
                    <span className="truncate font-medium">{selectedTable.label}</span>
                    <span id={selectedStatusId} className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <span className={cn("size-1.5 shrink-0 rounded-full", selectedStatus && DOT[selectedStatus])} title={selectedStatus && SECTION_STATUT_LABELS[selectedStatus]} aria-hidden="true" />
                      {selectedStatus && selectedHint !== SECTION_STATUT_LABELS[selectedStatus] && (
                        <span className="sr-only">{SECTION_STATUT_LABELS[selectedStatus]} : </span>
                      )}
                      <span className="truncate">{selectedHint}</span>
                    </span>
                  </span>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent align="end" className="max-h-[70dvh] w-[max(var(--radix-select-trigger-width),22rem)] max-w-[calc(100vw-1.5rem)] rounded-2xl border-[#E6EBF1] bg-white p-1.5 shadow-[0_18px_40px_-18px_rgba(13,33,66,0.32)]">
              {groups.map((group) => (
                <SelectGroup key={group.label}>
                  <SelectLabel className="px-3.5 pb-1.5 pt-3 text-[11.5px] font-bold tracking-[0.07em] text-[#94A3B8]">{group.label}</SelectLabel>
                  {group.keys.map((item) => {
                    const status = sectionStatut(collecte, item.key);
                    const hint = tableHint(collecte, item.key, isClient);
                    const missing = visibleMissing(item.key) ? missingByTable.get(item.key) ?? 0 : 0;
                    const attention = hint === "À examiner" || hint === "À reprendre" || hint === "À préciser" || hint === "À compléter";
                    return (
                      <SelectItem key={item.key} value={item.key} aria-current={active === item.key ? "page" : undefined} className="rounded-xl py-2.5 pl-3.5 pr-3 text-[14.5px] text-[#0D2142] focus:bg-[#F5F7FA] data-[state=checked]:bg-[#F5F7FA] data-[state=checked]:font-semibold [&>span:first-child]:hidden [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1">
                        <span className="flex min-w-0 items-center gap-3.5">
                          <span className={cn("size-2 shrink-0 rounded-full", DOT[status])} title={SECTION_STATUT_LABELS[status]} aria-hidden="true" />
                          <span className="min-w-0 flex-1 whitespace-normal">{item.label}</span>
                          {(missing > 0 || hint !== SECTION_STATUT_LABELS[status]) && (
                            <span className="sr-only">{SECTION_STATUT_LABELS[status]} : </span>
                          )}
                          <span className={cn("max-w-32 shrink-0 whitespace-normal pl-2 text-right text-[13px] font-normal", attention ? "font-semibold text-warning" : "text-[#94A3B8]")}>{missing > 0 ? `${missing} à compléter` : hint}</span>
                        </span>
                      </SelectItem>
                    );
                  })}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <p className="flex min-h-11 items-center gap-2 text-sm text-muted-foreground">
            <Table2 className="size-4 shrink-0" aria-hidden="true" />
            {isClient ? "Aucun tableau demandé pour le moment." : "Aucun tableau dans cette collecte."}
          </p>
        )}
      </div>
      {outils && <div className="hidden shrink-0 items-center gap-2 lg:flex">{outils}</div>}
      </div>
    </nav>
  );
}
