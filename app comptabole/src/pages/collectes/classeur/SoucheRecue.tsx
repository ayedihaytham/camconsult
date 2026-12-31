import { useState, type ReactNode } from "react";
import { cellNumber } from "@/lib/collecte/tabs";
import { fmtDate, fmtMontant } from "@/lib/soucheCheques/model";
import type { CollecteFull, CollecteLigne } from "@/types";
import "@/pages/soucheCheques/carnets/carnets.css";

const texte = (v: unknown) => (v == null ? "" : String(v));

/** Les lignes remplies du tableau « souche de chèques » (un talon vide n'est pas un chèque reçu). */
export const chequesDeCollecte = (c: CollecteFull): CollecteLigne[] =>
  c.lignes.filter((l) => l.onglet === "souche_cheques" && (texte(l.data.beneficiaire).trim() || cellNumber(l.data.montant) !== 0));

/** Le tableau « souche de chèques » vu par le cabinet : une banque à la fois, avec son total par devise et ses chèques. */
export function SoucheRecue({ c, outils }: { c: CollecteFull; outils?: ReactNode }) {
  const [banque, setBanque] = useState<string | null>(null);
  const banques = new Map<string, CollecteLigne[]>();
  for (const l of chequesDeCollecte(c)) {
    const nom = texte(l.data.banque).trim() || "Sans banque";
    banques.set(nom, [...(banques.get(nom) ?? []), l]);
  }
  const noms = [...banques.keys()].sort((a, b) => a.localeCompare(b, "fr"));
  const active = banque && banques.has(banque) ? banque : noms[0];
  const devise = (l: CollecteLigne) => texte(l.data.devise) || c.devise;
  const totaux = (ls: CollecteLigne[]) => {
    const t = new Map<string, number>();
    for (const l of ls) t.set(devise(l), (t.get(devise(l)) ?? 0) + cellNumber(l.data.montant));
    return [...t.entries()];
  };
  if (!active) return null;
  const cheques = [...banques.get(active)!].sort((a, b) => texte(a.data.num_cheque).localeCompare(texte(b.data.num_cheque), "fr", { numeric: true }));
  return (
    <div className="sc sc-recue">
      <section className="sc-carnet" aria-label={`Chèques ${active}`}>
        <div className="sc-onglets">
          <div role="group" aria-label="Banque">
            {noms.map((n) => {
              const nb = banques.get(n)!.length;
              return (
                <button key={n} type="button" className="sc-onglet" aria-pressed={n === active} onClick={() => setBanque(n)}>
                  <b>{n}</b>
                  <em>
                    {totaux(banques.get(n)!).map(([d, t]) => (
                      <span key={d}>
                        {fmtMontant(t)} <i>{d}</i>
                      </span>
                    ))}
                  </em>
                  <small>
                    {nb} chèque{nb > 1 ? "s" : ""}
                  </small>
                </button>
              );
            })}
          </div>
          <div className="sc-onglets__outils">{outils}</div>
        </div>
        <ol className="sc-talons">
          {cheques.map((l) => (
            <li key={l.id} className="sc-talon is-recu">
              <span className="sc-talon__num">{texte(l.data.num_cheque) || "–"}</span>
              <span className="sc-talon__date">{fmtDate(texte(l.data.date)) || "–"}</span>
              <span className="sc-talon__qui">
                <b>{texte(l.data.beneficiaire) || "Bénéficiaire non renseigné"}</b>
                {[l.data.motif, l.data.observations].map(texte).filter(Boolean).map((x) => (
                  <small key={x}>{x}</small>
                ))}
              </span>
              <b className="sc-talon__mt">
                {fmtMontant(cellNumber(l.data.montant))} <small>{devise(l)}</small>
              </b>
              <span className="sc-talon__date">{l.envoyeeLe ? `Reçu le ${fmtDate(l.envoyeeLe.slice(0, 10))}` : ""}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
