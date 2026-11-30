import { useMemo, useState, type ReactNode } from "react";
import { fmtMontant } from "@/lib/stockRecap";
import { recapSociete } from "@/lib/honoraires/recap";
import { cn, formatDate } from "@/lib/utils";
import type { HonoraireLigne } from "@/types";

type Vue = "type" | "annee";

const etiquette = "text-[11px] font-bold uppercase leading-snug tracking-[0.12em]";
const th = "whitespace-nowrap px-4 py-3 text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-muted-foreground first:pl-5 last:pr-5";
const td = "px-4 py-3 tabular-nums first:pl-5 last:pr-5";

/** Couleur d'un solde : vert s'il est soldé (ou en avoir), ambre s'il reste dû. */
const couleurSolde = (solde: number) => (solde > 0 ? "text-[#B7791F]" : "text-[#15803D]");

function Chiffre({
  label,
  children,
  unite,
  tone,
  surligne,
}: {
  label: string;
  children: ReactNode;
  unite?: string;
  tone?: "succes" | "du";
  surligne?: boolean;
}) {
  return (
    <div className={cn("min-w-0 border-primary/[0.08] px-5 py-3.5", surligne && "bg-[#FBF6EC]")}>
      <dt className={cn(etiquette, surligne ? "text-[#B7791F]" : "text-muted-foreground")}>{label}</dt>
      <dd className={cn("mt-1.5 truncate text-[1.3rem] font-bold leading-none tabular-nums tracking-[-0.01em]", tone === "succes" ? "text-[#15803D]" : tone === "du" ? "text-[#B7791F]" : "text-primary")}>
        {children}
        {unite && <span className="ml-1 text-[11.5px] font-semibold tracking-normal text-muted-foreground/80">{unite}</span>}
      </dd>
    </div>
  );
}

/** Synthèse du compte d'une société : chiffres clés, taux de recouvrement, puis détail par type de déclaration ou par année. */
export function HonoraireRecapCard({ list }: { list: HonoraireLigne[] }) {
  const [vue, setVue] = useState<Vue>("type");
  const recap = useMemo(() => recapSociete(list), [list]);
  const groupes = vue === "type" ? recap.parType : recap.parAnnee;
  // Part du total dû déjà réglée (bornée à 100 %).
  const recouvrement = recap.total > 0 ? Math.min(100, Math.max(0, Math.round((recap.reglements / recap.total) * 100))) : 0;

  return (
    <section data-tour="honoraires-summary" aria-label="Récapitulatif du compte client" className="mt-3 overflow-hidden rounded-2xl border border-primary/10 bg-card shadow-[0_1px_2px_hsl(var(--primary)/0.04)]">
      <dl className="grid grid-cols-2 border-b border-primary/[0.08] sm:grid-cols-3 lg:grid-cols-6 [&>div]:border-b sm:[&>div]:border-r lg:[&>div]:border-b-0 lg:[&>div:last-child]:border-r-0">
        <Chiffre label="Déclarations à reverser" unite="DT">{fmtMontant(recap.declare)}</Chiffre>
        <Chiffre label="Honoraires" unite="DT">{fmtMontant(recap.honoraires)}</Chiffre>
        <Chiffre label="Total dû" unite="DT">{fmtMontant(recap.total)}</Chiffre>
        <Chiffre label="Règlements reçus" unite="DT" tone="succes">{fmtMontant(recap.reglements)}</Chiffre>
        <Chiffre label="Solde dû" unite="DT" tone={recap.solde > 0 ? "du" : undefined} surligne>
          {fmtMontant(recap.solde)}
        </Chiffre>
        <Chiffre label="Dernier règlement">{recap.dernierReglement ? formatDate(recap.dernierReglement) : "—"}</Chiffre>
      </dl>

      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-5">
        <div className="flex gap-6" role="group" aria-label="Détail du récapitulatif">
          {([
            ["type", "Par type de déclaration"],
            ["annee", "Par année"],
          ] as const).map(([valeur, libelle]) => (
            <button
              key={valeur}
              type="button"
              aria-pressed={vue === valeur}
              onClick={() => setVue(valeur)}
              className={cn(
                "-mb-px border-b-2 pb-3 pt-3.5 text-[14px] font-semibold transition-colors",
                vue === valeur ? "border-accent text-primary" : "border-transparent text-muted-foreground hover:text-primary",
              )}
            >
              {libelle}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2.5 pb-3.5 text-[12.5px] text-muted-foreground">
          <span>
            Recouvrement <b className="font-bold text-primary">{recouvrement}%</b>
          </span>
          <span className="h-1.5 w-[6.5rem] overflow-hidden rounded-full bg-[#EEF2F6]" role="progressbar" aria-label="Taux de recouvrement" aria-valuenow={recouvrement} aria-valuemin={0} aria-valuemax={100}>
            <span className="block h-full rounded-full bg-[#10B981]" style={{ width: `${recouvrement}%` }} />
          </span>
        </div>
      </div>

      {groupes.length === 0 ? (
        <p className="border-t border-primary/[0.08] px-5 py-5 text-sm text-muted-foreground">Aucune ligne à récapituler.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] table-fixed text-[13.5px]">
            <colgroup>
              <col style={{ width: "18%" }} />
              <col style={{ width: "10%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "14%" }} />
              <col style={{ width: "15%" }} />
              <col style={{ width: "14%" }} />
            </colgroup>
            <thead>
              <tr className="border-y border-primary/[0.08] bg-[#FAF6EC]">
                <th className={`${th} text-left`}>{vue === "type" ? "Type" : "Année"}</th>
                <th className={`${th} text-right`}>Lignes</th>
                <th className={`${th} text-right`}>Déclaré</th>
                <th className={`${th} text-right`}>Honoraires</th>
                <th className={`${th} text-right`}>Total</th>
                <th className={`${th} text-right`}>Règlements</th>
                <th className={`${th} text-right`}>Solde</th>
              </tr>
            </thead>
            <tbody>
              {groupes.map((g) => (
                <tr key={g.cle} className="border-b border-primary/[0.07]">
                  <td className={cn(td, "truncate font-bold text-primary")}>{g.libelle}</td>
                  <td className={cn(td, "text-right text-muted-foreground")}>{g.nbLignes}</td>
                  <td className={cn(td, "text-right text-foreground")}>{fmtMontant(g.declare)}</td>
                  <td className={cn(td, "text-right text-foreground")}>{fmtMontant(g.honoraires)}</td>
                  <td className={cn(td, "text-right text-foreground")}>{fmtMontant(g.total)}</td>
                  <td className={cn(td, "text-right text-foreground")}>{fmtMontant(g.reglements)}</td>
                  <td className={cn(td, "text-right font-bold", couleurSolde(g.solde))}>{fmtMontant(g.solde)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-[#FAF6EC] font-bold text-primary">
                <td className={td}>Total</td>
                <td className={cn(td, "text-right")}>{recap.nbLignes}</td>
                <td className={cn(td, "text-right")}>{fmtMontant(recap.declare)}</td>
                <td className={cn(td, "text-right")}>{fmtMontant(recap.honoraires)}</td>
                <td className={cn(td, "text-right")}>{fmtMontant(recap.total)}</td>
                <td className={cn(td, "text-right")}>{fmtMontant(recap.reglements)}</td>
                <td className={cn(td, "text-right", couleurSolde(recap.solde))}>{fmtMontant(recap.solde)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}
