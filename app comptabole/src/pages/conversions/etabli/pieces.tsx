import { useId } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import type { PdfSheet } from "@/lib/pdfTables";
import { cn } from "@/lib/utils";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { pluriel } from "./useConversions";

/** Un réglage = une question et ses deux ou trois réponses, la réponse choisie expliquée dessous. Pas d'interrupteur. */
export function Reglage<T extends string | boolean>({ titre, valeur, reponses, onChange }: { titre: string; valeur: T; reponses: { v: T; texte: string; aide: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  const choisie = reponses.find((r) => r.v === valeur);
  return (
    <div className="cv-reglage">
      <span id={id}>{titre}</span>
      <div className="ef2-choix" role="group" aria-labelledby={id}>
        {reponses.map((r) => (
          <button key={String(r.v)} type="button" aria-pressed={r.v === valeur} onClick={() => onChange(r.v)}>
            {r.texte}
          </button>
        ))}
      </div>
      {choisie && <small>{choisie.aide}</small>}
    </div>
  );
}

/** Choisir la feuille ou le tableau affiché : boutons tant qu'il y en a peu, menu au-delà. */
export function ChoixFeuille({ feuilles, index, onChoisir, libelle = "Feuille affichée" }: { feuilles: { name: string }[]; index: number; onChoisir: (i: number) => void; libelle?: string }) {
  if (feuilles.length < 2) return null;
  if (feuilles.length > 5)
    return (
      <MenuEtats
        libelle={libelle}
        texte={feuilles[index]?.name}
        icone={ChevronDown}
        inverse
        choix={feuilles.map((f, i) => ({ libelle: f.name, icone: i === index ? Check : ArrowRight, onChoisir: () => onChoisir(i) }))}
      />
    );
  return (
    <div className="ef2-choix cv-feuilles" role="group" aria-label={libelle}>
      {feuilles.map((f, i) => (
        <button key={f.name} type="button" aria-pressed={i === index} onClick={() => onChoisir(i)}>
          {f.name}
        </button>
      ))}
    </div>
  );
}

/** Un nombre s'écrit comme le classeur l'affiche quand on le sait (`textes`), à défaut en format français. */
const cellule = (v: unknown, texte?: string) => (typeof v === "number" ? texte || v.toLocaleString("fr-FR", { maximumFractionDigits: 6 }) : String(v ?? ""));

/** Aperçu d'une feuille produite : en-têtes, lignes numérotées, montants à droite. */
export function ApercuFeuille({ feuille }: { feuille: PdfSheet | null }) {
  if (!feuille) return <p className="ef5-vide">Aucun tableau lu dans ce document.</p>;
  const entete = feuille.headerRow ? feuille.rows[0] ?? [] : null;
  const lignes = feuille.headerRow ? feuille.rows.slice(1) : feuille.rows;
  const n = Math.max(0, ...feuille.rows.map((r) => r.length));
  const nombre = (ci: number) => lignes.some((r) => typeof r[ci] === "number");
  return (
    <figure className="cv-apercu">
      <figcaption>
        <b>{feuille.name}</b>
        <span>{pluriel(lignes.length, "ligne")}, {pluriel(n, "colonne")}</span>
      </figcaption>
      <div className="cv-defile">
        <table className="cv-table is-tableur">
          {entete && (
            <thead>
              <tr>
                <th scope="col" className="is-rang"><span className="sr-only">Ligne</span></th>
                {Array.from({ length: n }, (_, ci) => (
                  <th key={ci} scope="col" className={cn(nombre(ci) && "is-n")}>{cellule(entete[ci], feuille.textes?.[0]?.[ci])}</th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {lignes.map((row, ri) => (
              <tr key={ri}>
                <td className="is-rang">{ri + 1}</td>
                {Array.from({ length: n }, (_, ci) => (
                  <td key={ci} className={cn(typeof row[ci] === "number" && "is-n")}>{cellule(row[ci], feuille.textes?.[ri + (feuille.headerRow ? 1 : 0)]?.[ci])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Ce que la fiche montre : le résultat, le document d'origine, ou les deux côte à côte. */
export type Vue = "resultat" | "origine" | "deux";

export function ChoixVue({ vue, onVue, resultat, origine }: { vue: Vue; onVue: (v: Vue) => void; resultat: string; origine: string }) {
  return (
    <div className="ef2-choix cv-vue" role="group" aria-label="Ce qui est affiché">
      {([["resultat", resultat], ["deux", "Les deux"], ["origine", origine]] as const).map(([v, t]) => (
        <button key={v} type="button" aria-pressed={vue === v} onClick={() => onVue(v)}>
          {t}
        </button>
      ))}
    </div>
  );
}
