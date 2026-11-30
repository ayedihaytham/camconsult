import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import type { Collecte, Societe } from "@/types";
import { cn, initials } from "@/lib/utils";
import { aExaminer, grouperParSociete, titreCollecte } from "./CollectesRegistre";

/** Tableaux reçus (transmis ou validés) sur tableaux demandés, pour un ensemble de collectes. */
export function tableauxRecus(collectes: Collecte[]): { recus: number; total: number; pourcent: number } {
  const total = collectes.reduce((n, c) => n + (c.onglets?.length ?? 0), 0);
  const recus = collectes.reduce((n, c) => n + (c.tableauxTransmis ?? 0) + (c.tableauxValides ?? 0), 0);
  return { recus, total, pourcent: total > 0 ? Math.min(100, Math.round((recus / total) * 100)) : 0 };
}

/** Présentation « Sociétés » des collectes (maquette) : une carte par société, avec ses collectes, l'avancement des tableaux et les actions. */
export function CollectesSocietes({
  collectes,
  socNom,
  societes,
  onOuvrirSociete,
}: {
  collectes: Collecte[];
  socNom: (societeId: string) => string;
  societes: Map<string, Societe>;
  onOuvrirSociete: (societeId: string) => void;
}) {
  const navigate = useNavigate();
  const now = useMemo(() => new Date(), []);
  const groupes = useMemo(() => grouperParSociete(collectes, socNom, now), [collectes, socNom, now]);

  return (
    <ul className="flex flex-col gap-3 px-5 pb-5 pt-4" aria-label="Sociétés" data-testid="collectes-societes">
      {groupes.map((g) => {
        const societe = societes.get(g.societeId);
        const { recus, total, pourcent } = tableauxRecus(g.collectes);
        const aVerifier = g.collectes.find((c) => aExaminer(c) > 0);
        const details = [societe?.email, societe?.telephone].filter(Boolean);
        return (
          <li key={g.societeId}>
            <article
              aria-label={g.nom}
              className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-[#DCE3EC] bg-card px-5 py-3 shadow-[0_1px_2px_rgba(13,33,66,0.04)] transition-shadow hover:shadow-[0_10px_24px_-18px_rgba(13,33,66,0.45)] lg:grid-cols-[2.75rem_minmax(0,1fr)_minmax(14rem,19rem)_11rem]"
            >
              <span aria-hidden="true" className="relative grid size-11 place-items-center rounded-xl bg-[#0D2142] text-[14px] font-bold text-white">
                {initials(g.nom)}
                {(g.enRetard > 0 || g.aExaminer > 0) && (
                  <i className={cn("absolute -right-1 -top-1 size-3 rounded-full border-2 border-card", g.enRetard > 0 ? "bg-[#EF4444]" : "bg-[#0EA5E9]")} />
                )}
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-[16px] font-bold leading-tight text-[#0D2142]">{g.nom}</h3>
                <p className="mt-0.5 truncate text-[12.5px] text-[#64748B]">
                  {societe?.code && <span className="font-mono text-[#94A3B8]">{societe.code}</span>}
                  {details.map((d, i) => (
                    <span key={d}>
                      {(societe?.code || i > 0) && <span className="mx-1.5 text-[#94A3B8]" aria-hidden="true">·</span>}
                      {d}
                    </span>
                  ))}
                </p>
              </div>
              <div className="col-span-2 min-w-0 lg:col-span-1">
                <div className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="min-w-0 truncate text-[#64748B]">
                    <b className="font-bold text-[#0D2142]">{g.collectes.length} collecte{g.collectes.length > 1 ? "s" : ""}</b>
                    <span className="mx-1" aria-hidden="true">·</span>
                    {titreCollecte(g.collectes[0])}
                  </span>
                  <b className="shrink-0 font-bold tabular-nums text-[#0D2142]">
                    {recus}/{total} ({pourcent}%)
                  </b>
                </div>
                <span
                  className="mt-1.5 block h-1.5 overflow-hidden rounded-full border border-[#E2E8F0] bg-[#F8FAFC]"
                  role="progressbar"
                  aria-label={`Tableaux reçus pour ${g.nom}`}
                  aria-valuenow={pourcent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <span className={cn("block h-full rounded-full", pourcent >= 100 ? "bg-[#10B981]" : "bg-accent")} style={{ width: `${pourcent}%` }} />
                </span>
              </div>
              <div className="col-span-2 flex items-center justify-end gap-2 lg:col-span-1">
                {aVerifier && (
                  <button
                    type="button"
                    onClick={() => navigate(`/collectes/${aVerifier.id}`)}
                    aria-label={`Vérifier la collecte ${g.nom} — ${titreCollecte(aVerifier)}`}
                    className="inline-flex h-8 items-center rounded-lg bg-[#0B84D9] px-3 text-[13px] font-bold text-white transition-[filter] hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    Vérifier
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOuvrirSociete(g.societeId)}
                  aria-label={`Ouvrir les collectes de ${g.nom}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-card px-3 text-[13px] font-bold text-[#0D2142] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  Ouvrir
                  <ArrowRight className="size-3.5 text-accent" aria-hidden="true" />
                </button>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
