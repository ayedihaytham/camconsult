import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowUpRight, ChevronDown, CircleAlert, CircleCheck, Download, Filter, Receipt, Search, Users, Wallet } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SignatureLedgerBanner } from "@/components/ledger/SignatureLedgerBanner";
import { Checkbox } from "@/components/ui/checkbox";
import { totauxClients, trierParSolde } from "@/lib/honoraires/recap";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import { useHonoraires } from "@/store/honoraires";
import { exportToCsv, type ExportColumn } from "@/lib/export";
import type { HonoraireRecapClient } from "@/types";

const th = "overflow-hidden text-ellipsis whitespace-nowrap px-4 py-4 text-[0.72rem] font-bold uppercase tracking-[0.12em] text-muted-foreground first:pl-7";
const td = "overflow-hidden text-ellipsis whitespace-nowrap px-4 py-[1.15rem] align-middle text-[0.95rem] first:pl-7";

/** Filtre sur le solde : tous les clients, seulement ceux qui doivent quelque chose, ou seulement ceux qui ne doivent rien (soldés ou en avoir). */
type FiltreSolde = "tous" | "avec" | "sans";

/** Montant pour le CSV : virgule décimale, 3 décimales, sans séparateur de milliers (lu comme un nombre par Excel en français). */
const montantCsv = (n: number) => n.toFixed(3).replace(".", ",");

const COLONNES_CSV: ExportColumn<HonoraireRecapClient>[] = [
  { header: "Client", value: (r) => r.raisonSociale },
  { header: "Code", value: (r) => r.code },
  { header: "Lignes", value: (r) => r.nbLignes },
  { header: "Déclaré", value: (r) => montantCsv(r.declare) },
  { header: "Honoraires", value: (r) => montantCsv(r.honoraires) },
  { header: "Total dû", value: (r) => montantCsv(r.total) },
  { header: "Règlements", value: (r) => montantCsv(r.reglements) },
  { header: "Solde", value: (r) => montantCsv(r.solde) },
  { header: "Dernier règlement", value: (r) => (r.dernierReglement ? formatDate(r.dernierReglement) : "") },
];

/** Récapitulatif de tous les clients : une ligne par société avec ce qu'elle doit au cabinet,
 * les plus gros soldes d'abord. Un clic ouvre le compte détaillé de la société. */
export function HonorairesRecapPage() {
  const navigate = useNavigate();
  const recap = useHonoraires((s) => s.recap);
  const loading = useHonoraires((s) => s.loadingRecap);
  const fetchRecap = useHonoraires((s) => s.fetchRecap);
  const [recherche, setRecherche] = useState("");
  const [filtreSolde, setFiltreSolde] = useState<FiltreSolde>("tous");

  useEffect(() => {
    void fetchRecap().catch(() => {});
  }, [fetchRecap]);

  const triees = useMemo(() => trierParSolde(recap), [recap]);
  const visibles = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr");
    return triees.filter(
      (r) =>
        (filtreSolde === "tous" || (filtreSolde === "avec" ? r.solde > 0 : !(r.solde > 0))) &&
        (!q || `${r.raisonSociale} ${r.code}`.toLocaleLowerCase("fr").includes(q)),
    );
  }, [triees, recherche, filtreSolde]);
  const filtresActifs = recherche.trim() !== "" || filtreSolde !== "tous";

  function reinitialiser() {
    setRecherche("");
    setFiltreSolde("tous");
  }

  function exporterCsv() {
    const jour = new Date().toISOString().slice(0, 10);
    exportToCsv(`honoraires-recapitulatif-${jour}.csv`, visibles, COLONNES_CSV);
  }
  const total = totauxClients(visibles);
  const general = totauxClients(recap);

  return (
    <div className="honoraires-page entete-module flex flex-1 flex-col">
      <SignatureLedgerBanner
        icon={Receipt}
        eyebrow="Comptabilité · Financial Ledger"
        title="Honoraires"
        description="Récapitulatif des comptes clients : ce que chaque société doit au cabinet, les plus gros soldes d'abord."
        presentation="cartes"
        metrics={[
          { label: general.clients > 1 ? "Clients" : "Client", value: general.clients, icon: Users, loading },
          { label: "Avec solde dû", value: general.avecSolde, icon: CircleAlert, tone: "warning", loading },
          { label: "Solde total dû", value: fmtMontant(general.solde), unite: "DT", icon: Wallet, tone: "warning", loading },
          { label: "Règlements reçus", value: fmtMontant(general.reglements), unite: "DT", icon: CircleCheck, tone: "success", loading },
        ]}
      />

      <div className="mt-4 overflow-hidden rounded-2xl border border-border bg-card shadow-card" data-tour="honoraires-summary">
        <div className="hon-barre">
          <div className="hon-recherche">
            <span className="hon-recherche__icone" aria-hidden="true"><Search /></span>
            <input
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher une société ou un code…"
              aria-label="Rechercher une société"
            />
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" className={cn("hon-recherche__filtres", filtreSolde !== "tous" && "is-actif")} aria-label={`Filtres${filtreSolde !== "tous" ? " (1 actif)" : ""}`}>
                  <Filter aria-hidden="true" />
                  Filtres
                  <ChevronDown aria-hidden="true" />
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" sideOffset={10} className="w-64 rounded-xl border-border p-0 shadow-card">
                <p className="border-b border-secondary bg-muted px-4 py-2.5 text-[13.5px] font-bold text-primary">Filtrer par solde</p>
                <div role="group" aria-label="Solde" className="grid gap-1 p-2">
                  {([
                    ["tous", "Tous les clients"],
                    ["avec", "Avec solde dû"],
                    ["sans", "Sans solde dû (soldés ou en avoir)"],
                  ] as const).map(([valeur, libelle]) => (
                    <button
                      key={valeur}
                      type="button"
                      aria-pressed={filtreSolde === valeur}
                      onClick={() => setFiltreSolde(valeur)}
                      className={cn("rounded-lg px-3 py-2 text-left text-[13.5px] font-semibold transition-colors", filtreSolde === valeur ? "bg-primary text-primary-foreground" : "text-foreground-soft hover:bg-muted")}
                    >
                      {libelle}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <label className={cn("hon-case", filtreSolde === "avec" && "is-actif")}>
            <Checkbox checked={filtreSolde === "avec"} onCheckedChange={(c) => setFiltreSolde(c ? "avec" : "tous")} className="size-[18px] rounded-md" />
            Avec solde dû seulement
          </label>
          <div className="ml-auto flex items-center gap-3">
            <span className="hon-nb">{visibles.length} client{visibles.length > 1 ? "s" : ""}</span>
            <button type="button" onClick={exporterCsv} disabled={visibles.length === 0} className="hon-exporter">
              <Download aria-hidden="true" />
              Exporter CSV
            </button>
          </div>
        </div>

        {visibles.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-display text-2xl font-bold text-primary">
              {loading ? "Chargement…" : recap.length === 0 ? "Aucune société" : "Aucun client ne correspond"}
            </p>
            <p className="mt-1 text-base text-muted-foreground">
              {recap.length === 0 ? "Créez une société pour suivre son compte d'honoraires." : "Modifiez la recherche ou le filtre."}
            </p>
            {recap.length > 0 && filtresActifs && (
              <button
                type="button"
                onClick={reinitialiser}
                className="mt-5 inline-flex h-11 items-center rounded-lg border border-accent/45 bg-accent/10 px-5 text-sm font-semibold text-primary transition-colors hover:bg-accent/20"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          // relative : les textes masqués (sr-only, en position absolue) restent dans la zone qui défile au lieu d'élargir la page.
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[60rem] table-fixed border-collapse text-sm">
              <colgroup>
                <col style={{ width: "22%" }} />
                <col style={{ width: "6%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "12%" }} />
                <col style={{ width: "11%" }} />
                <col style={{ width: "5%" }} />
              </colgroup>
              <thead>
                <tr className="border-b border-accent/25 bg-accent/[0.09]">
                  <th className={`${th} text-left`}>Client</th>
                  <th className={`${th} text-right`}>Lignes</th>
                  <th className={`${th} text-right`}>Déclaré</th>
                  <th className={`${th} text-right`}>Honoraires</th>
                  <th className={`${th} text-right`}>Total dû</th>
                  <th className={`${th} text-right`}>Règlements</th>
                  <th className={`${th} text-right`}>Solde</th>
                  <th className={`${th} text-right`}>Dernier règl.</th>
                  <th className={th}>
                    <span className="sr-only">Ouvrir</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((r) => (
                  <tr
                    key={r.societeId}
                    onClick={() => navigate(`/honoraires/${r.societeId}`)}
                    className={cn(
                      "group cursor-pointer border-b border-primary/[0.07] transition-colors even:bg-muted hover:bg-accent/[0.06]",
                      r.statut !== "actif" && "text-muted-foreground",
                    )}
                  >
                    <td className={`${td} font-semibold text-primary`} title={r.raisonSociale}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/honoraires/${r.societeId}`);
                        }}
                        aria-label={`Ouvrir l'état client de ${r.raisonSociale}`}
                        className="block max-w-full truncate text-left hover:underline"
                      >
                        {r.raisonSociale}
                      </button>
                    </td>
                    <td className={`${td} text-right tabular-nums text-muted-foreground`}>{r.nbLignes}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtMontant(r.declare)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtMontant(r.honoraires)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtMontant(r.total)}</td>
                    <td className={`${td} text-right tabular-nums`}>{fmtMontant(r.reglements)}</td>
                    <td className={cn(td, "text-right font-bold tabular-nums", r.solde > 0 ? "text-warning" : "text-foreground")}>
                      {fmtMontant(r.solde)}
                    </td>
                    <td className={`${td} text-right text-muted-foreground`}>{r.dernierReglement ? formatDate(r.dernierReglement) : "—"}</td>
                    <td className={`${td} text-right`}>
                      <span className="ml-auto grid size-8 place-items-center rounded-md text-muted-foreground transition-colors group-hover:bg-primary/[0.06] group-hover:text-primary">
                        <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-primary/15 bg-accent/[0.07] font-bold text-primary">
                  <td className={td}>Total ({total.clients})</td>
                  <td className={td} />
                  <td className={`${td} text-right tabular-nums`}>{fmtMontant(total.declare)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtMontant(total.honoraires)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtMontant(total.total)}</td>
                  <td className={`${td} text-right tabular-nums`}>{fmtMontant(total.reglements)}</td>
                  <td className={cn(td, "text-right tabular-nums", total.solde > 0 && "text-warning")}>{fmtMontant(total.solde)}</td>
                  <td className={td} />
                  <td className={td} />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
