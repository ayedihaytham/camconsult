import { useState } from "react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { formatTnd } from "@/lib/facturation";
import { COMPTE_VOLET, LIB_EFFET, totalBordereau, TYPE_UN } from "@/lib/bordereauxLiasse";
import { cn } from "@/lib/utils";
import type { BordereauInput } from "@/store/bordereaux";
import { BORDEREAU_VOLET_LABELS, type Bordereau, type BordereauType, type BordereauVolet } from "@/types";

interface LigneBrouillon {
  cle: number;
  cheque: string;
  tiers: string;
  montant: string;
  facture: string;
  remarque: string;
}
let cle = 0;
const ligneVide = (): LigneBrouillon => ({ cle: ++cle, cheque: "", tiers: "", montant: "", facture: "", remarque: "" });
const versSaisie = (n: number) => (Math.abs(n) < 0.0005 ? "" : String(n).replace(".", ","));

/** La feuille de remise ouverte sous son bordereau : lignes et total. La colonne Remarque ne paraît que si elle est remplie. */
export function FeuilleLecture({ b }: { b: Bordereau }) {
  const remarques = b.lignes.some((l) => l.remarque);
  return (
    <article className="bo-feuille" aria-label={`${TYPE_UN[b.type]} ${b.numero}`}>
      <table className={cn("bo-table", remarques && "a-remarques")}>
        <caption className="sr-only">Lignes du bordereau {b.numero}</caption>
        <thead>
          <tr>
            <th scope="col">N°</th>
            <th scope="col">{LIB_EFFET[b.type]}</th>
            <th scope="col">Tiers</th>
            <th scope="col" className="is-mt">Montant</th>
            <th scope="col">Réf. facture</th>
            {remarques && <th scope="col">Remarque</th>}
          </tr>
        </thead>
        <tbody>
          {b.lignes.map((l, i) => (
            <tr key={l.id ?? i}>
              <td className="bo-ordre">{i + 1}</td>
              <td className="bo-effet">{l.cheque || "–"}</td>
              <th scope="row">{l.tiers || "–"}</th>
              <td className="is-mt">{formatTnd(Number(l.montant) || 0)}</td>
              <td className="bo-facture">{l.facture || "–"}</td>
              {remarques && <td className="bo-remarque">{l.remarque}</td>}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>
              Total, {b.lignes.length} ligne{b.lignes.length > 1 ? "s" : ""}
            </th>
            <td className="is-mt">{formatTnd(totalBordereau(b))}</td>
            <td className="bo-devise" colSpan={remarques ? 2 : 1}>
              TND
            </td>
          </tr>
        </tfoot>
      </table>
      {b.note && <p className="bo-note">{b.note}</p>}
    </article>
  );
}

/** La même feuille en saisie : chaque case devient un champ ; Entrée sur le dernier montant ajoute une ligne. */
export function FeuilleSaisie({
  source,
  typeParDefaut,
  voletParDefaut,
  numeros,
  onEnregistrer,
  onFermer,
}: {
  source: Bordereau | null;
  typeParDefaut: BordereauType;
  voletParDefaut: BordereauVolet;
  /** Les n° des autres bordereaux : un n° déjà pris est signalé, sans bloquer (deux banques peuvent numéroter pareil). */
  numeros: string[];
  onEnregistrer: (data: BordereauInput) => Promise<unknown>;
  onFermer: () => void;
}) {
  const [type, setType] = useState<BordereauType>(source?.type ?? typeParDefaut);
  const [volet, setVolet] = useState<BordereauVolet>(source?.volet ?? voletParDefaut);
  const [numero, setNumero] = useState(source?.numero ?? "");
  const [dateOperation, setDate] = useState(source?.dateOperation ?? new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(source?.note ?? "");
  const [lignes, setLignes] = useState<LigneBrouillon[]>(() =>
    source?.lignes.length ? source.lignes.map((l) => ({ cle: ++cle, cheque: l.cheque, tiers: l.tiers, montant: versSaisie(Number(l.montant) || 0), facture: l.facture, remarque: l.remarque })) : [ligneVide()],
  );
  const [occupe, setOccupe] = useState(false);
  const lus = lignes.map((l) => lireMontant(l.montant));
  const fautif = lus.findIndex((n) => n === null);
  const total = lus.reduce<number>((s, n) => s + (n ?? 0), 0);
  const gardees = lignes.map((l, i) => ({ ...l, n: lus[i] ?? 0 })).filter((l) => l.tiers.trim() || l.cheque.trim() || Math.abs(l.n) > 0.0005);
  const pret = numero.trim() !== "" && fautif === -1 && gardees.length > 0;
  const setL = (i: number, patch: Partial<LigneBrouillon>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const titre = source ? `Modifier le bordereau ${source.numero}` : "Nouveau bordereau";
  const doublon = numero.trim() !== "" && numeros.some((n) => n.trim().toLocaleLowerCase("fr") === numero.trim().toLocaleLowerCase("fr"));

  const enregistrer = async () => {
    if (!pret || occupe) return;
    setOccupe(true);
    try {
      await onEnregistrer({
        type,
        volet,
        numero: numero.trim(),
        dateOperation: dateOperation || null,
        pointe: source?.pointe ?? false,
        note: note.trim(),
        lignes: gardees.map((l, i) => ({ ordre: i, cheque: l.cheque.trim(), tiers: l.tiers.trim(), montant: l.n, facture: l.facture.trim(), remarque: l.remarque.trim() })),
      });
      onFermer();
    } catch {
      setOccupe(false);
    }
  };

  return (
    <form
      className="bo-form"
      aria-label={titre}
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <div className="bo-form__titre">
        <h1>{titre}</h1>
        <p>
          Total {formatTnd(total)} TND · {gardees.length} ligne{gardees.length > 1 ? "s" : ""}
        </p>
      </div>
      <div className="bo-form__corps">
        <div className="bo-rang">
          <div>
            <span className="bo-lib">Type</span>
            <span className="bo-segment" role="group" aria-label="Type de bordereau">
              {(Object.keys(TYPE_UN) as BordereauType[]).map((k) => (
                <button key={k} type="button" className="bo-b" aria-pressed={type === k} onClick={() => setType(k)}>
                  {TYPE_UN[k]}
                </button>
              ))}
            </span>
          </div>
          <div>
            <span className="bo-lib">Volet</span>
            <span className="bo-segment" role="group" aria-label="Volet">
              {(Object.keys(COMPTE_VOLET) as BordereauVolet[]).map((k) => (
                <button key={k} type="button" className="bo-b" aria-pressed={volet === k} onClick={() => setVolet(k)}>
                  {BORDEREAU_VOLET_LABELS[k]}
                </button>
              ))}
            </span>
          </div>
        </div>
        <div className="bo-rang">
          <div className="bo-numero">
            <label className="bo-case">
              <span className="bo-lib">N° du bordereau</span>
              <input className={cn(doublon && "is-double")} value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="RC-119" autoFocus required aria-describedby={doublon ? "bo-doublon" : undefined} />
            </label>
            {doublon && (
              <p id="bo-doublon" className="bo-alerte" role="status">
                Ce numéro existe déjà.
              </p>
            )}
          </div>
          <label className="bo-case bo-datee">
            <span className="bo-lib">Date d'opération</span>
            <input type="date" value={dateOperation ?? ""} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        {lignes.map((l, i) => (
          <div key={l.cle} className="bo-saisie" role="group" aria-label={`Ligne ${i + 1}`}>
            <span className="bo-saisie__n">
              <span>Ligne </span>
              {i + 1}
            </span>
            <label className="bo-case bo-c-effet">
              <span className="bo-lib">{LIB_EFFET[type]}</span>
              <input aria-label={`${LIB_EFFET[type]}, ligne ${i + 1}`} value={l.cheque} onChange={(e) => setL(i, { cheque: e.target.value })} />
            </label>
            <label className="bo-case bo-c-tiers">
              <span className="bo-lib">Tiers</span>
              <input aria-label={`Tiers, ligne ${i + 1}`} value={l.tiers} onChange={(e) => setL(i, { tiers: e.target.value })} />
            </label>
            <label className="bo-case">
              <span className="bo-lib">Montant</span>
              <input
                aria-label={`Montant, ligne ${i + 1}`}
                aria-invalid={lus[i] === null}
                className={cn(lus[i] === null && "is-erreur")}
                inputMode="decimal"
                placeholder="0,000"
                value={l.montant}
                onChange={(e) => setL(i, { montant: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && i === lignes.length - 1) {
                    e.preventDefault();
                    setLignes((ls) => [...ls, ligneVide()]);
                  }
                }}
              />
            </label>
            <label className="bo-case">
              <span className="bo-lib">Réf. facture</span>
              <input aria-label={`Réf. facture, ligne ${i + 1}`} value={l.facture} onChange={(e) => setL(i, { facture: e.target.value })} />
            </label>
            <label className="bo-case bo-c-remarque">
              <span className="bo-lib">Remarque</span>
              <input aria-label={`Remarque, ligne ${i + 1}`} value={l.remarque} onChange={(e) => setL(i, { remarque: e.target.value })} />
            </label>
            <button type="button" className="bo-b is-rouge bo-retirer" aria-label={`Retirer la ligne ${i + 1}`} disabled={lignes.length === 1} onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))}>
              Retirer
            </button>
          </div>
        ))}
        <div className="bo-ajout">
          <button type="button" className="bo-b" onClick={() => setLignes((ls) => [...ls, ligneVide()])}>
            Ajouter une ligne
          </button>
          {fautif >= 0 && (
            <p className="bo-erreur" role="alert">
              Montant illisible à la ligne {fautif + 1}.
            </p>
          )}
        </div>
        <label className="bo-case">
          <span className="bo-lib">Note</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      <div className="bo-form__gestes">
        <button type="button" className="bo-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="bo-b is-plein" disabled={!pret || occupe}>
          {source ? "Enregistrer" : "Créer le bordereau"}
        </button>
      </div>
    </form>
  );
}
