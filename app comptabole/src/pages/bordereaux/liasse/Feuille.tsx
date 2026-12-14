import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { formatTnd } from "@/lib/facturation";
import { COMPTE_VOLET, LIB_EFFET, TYPE_UN } from "@/lib/bordereauxLiasse";
import { cn, formatDate } from "@/lib/utils";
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

/** La feuille de remise telle qu'elle part à la banque : en-tête, lignes, total. Sans `edition`, elle se lit seulement. */
export function FeuilleLecture({ b }: { b: Bordereau }) {
  return (
    <article className="bo-feuille" aria-label={`${TYPE_UN[b.type]} ${b.numero}`}>
      <header>
        <div>
          <small>{TYPE_UN[b.type]}</small>
          <b>{b.numero || "Sans n°"}</b>
        </div>
        <dl>
          <div>
            <dt>Date d'opération</dt>
            <dd>{b.dateOperation ? formatDate(b.dateOperation) : "–"}</dd>
          </div>
          <div>
            <dt>Volet</dt>
            <dd>{BORDEREAU_VOLET_LABELS[b.volet]}</dd>
          </div>
        </dl>
      </header>
      <div className="ef-defile">
        <table className="bq-table bo-lignes">
          <caption className="sr-only">Lignes du bordereau {b.numero}</caption>
          <thead>
            <tr>
              <th scope="col" className="is-n">N°</th>
              <th scope="col">{LIB_EFFET[b.type]}</th>
              <th scope="col">Tiers</th>
              <th scope="col" className="is-n">Montant</th>
              <th scope="col">Réf. facture</th>
              <th scope="col">Remarque</th>
            </tr>
          </thead>
          <tbody>
            {b.lignes.map((l, i) => (
              <tr key={l.id ?? i}>
                <td className="is-n bo-ordre">{i + 1}</td>
                <td className="bo-effet">{l.cheque || "–"}</td>
                <th scope="row">{l.tiers || "–"}</th>
                <td className="is-n">{formatTnd(Number(l.montant) || 0)}</td>
                <td>{l.facture || "–"}</td>
                <td className="bo-remarque">{l.remarque}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Total, {b.lignes.length} ligne{b.lignes.length > 1 ? "s" : ""}
              </th>
              <td className="is-n">{formatTnd(b.lignes.reduce((s, l) => s + (Number(l.montant) || 0), 0))}</td>
              <td colSpan={2}>TND</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {b.note && <p className="bo-note">{b.note}</p>}
    </article>
  );
}

/** La même feuille en saisie : chaque case devient un champ ; Entrée sur le dernier montant ajoute une ligne. */
export function FeuilleSaisie({
  source,
  typeParDefaut,
  voletParDefaut,
  onEnregistrer,
  onFermer,
}: {
  source: Bordereau | null;
  typeParDefaut: BordereauType;
  voletParDefaut: BordereauVolet;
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
      className="bo-feuille is-saisie"
      aria-label={titre}
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <header>
        <h3 className="sr-only">{titre}</h3>
        <span className="bo-choix" role="group" aria-label="Type de bordereau">
          {(Object.keys(TYPE_UN) as BordereauType[]).map((k) => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
              {TYPE_UN[k]}
            </button>
          ))}
        </span>
        <span className="bo-choix" role="group" aria-label="Volet">
          {(Object.keys(COMPTE_VOLET) as BordereauVolet[]).map((k) => (
            <button key={k} type="button" aria-pressed={volet === k} onClick={() => setVolet(k)}>
              {BORDEREAU_VOLET_LABELS[k]}
            </button>
          ))}
        </span>
        <label className="bo-case">
          <span>N° du bordereau</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="RC-119" autoFocus required />
        </label>
        <label className="bo-case">
          <span>Date d'opération</span>
          <input type="date" value={dateOperation ?? ""} onChange={(e) => setDate(e.target.value)} />
        </label>
      </header>
      <div className="ef-defile">
        <table className="bq-table bo-lignes">
          <caption className="sr-only">Lignes du bordereau en saisie</caption>
          <thead>
            <tr>
              <th scope="col" className="is-n">N°</th>
              <th scope="col">{LIB_EFFET[type]}</th>
              <th scope="col">Tiers</th>
              <th scope="col" className="is-n">Montant</th>
              <th scope="col">Réf. facture</th>
              <th scope="col">Remarque</th>
              <th scope="col">
                <span className="sr-only">Retirer</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, i) => (
              <tr key={l.cle}>
                <td className="is-n bo-ordre">{i + 1}</td>
                <td>
                  <input aria-label={`${LIB_EFFET[type]}, ligne ${i + 1}`} value={l.cheque} onChange={(e) => setL(i, { cheque: e.target.value })} />
                </td>
                <td>
                  <input aria-label={`Tiers, ligne ${i + 1}`} value={l.tiers} onChange={(e) => setL(i, { tiers: e.target.value })} />
                </td>
                <td>
                  <input
                    aria-label={`Montant, ligne ${i + 1}`}
                    aria-invalid={lus[i] === null}
                    className={cn("is-n", lus[i] === null && "is-erreur")}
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
                </td>
                <td>
                  <input aria-label={`Réf. facture, ligne ${i + 1}`} value={l.facture} onChange={(e) => setL(i, { facture: e.target.value })} />
                </td>
                <td>
                  <input aria-label={`Remarque, ligne ${i + 1}`} value={l.remarque} onChange={(e) => setL(i, { remarque: e.target.value })} />
                </td>
                <td>
                  <button type="button" className="efq-menu__bouton" aria-label={`Retirer la ligne ${i + 1}`} disabled={lignes.length === 1} onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))}>
                    <Trash2 aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Total, {gardees.length} ligne{gardees.length > 1 ? "s" : ""}
              </th>
              <td className="is-n">{formatTnd(total)}</td>
              <td colSpan={3}>TND</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <label className="bo-case is-large">
        <span>Note</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Facultatif" />
      </label>
      <footer>
        <button type="button" className="efq-lien" onClick={() => setLignes((ls) => [...ls, ligneVide()])}>
          <Plus aria-hidden="true" />
          Ajouter une ligne
        </button>
        <small className="efq-doux">{fautif >= 0 ? <span className="bo-erreur">Montant illisible à la ligne {fautif + 1}.</span> : "Entrée sur le dernier montant ajoute une ligne."}</small>
        <span className="bo-pied__droite">
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="submit" className="efq-b is-plein" disabled={!pret || occupe}>
            {source ? "Enregistrer" : "Créer le bordereau"}
          </button>
        </span>
      </footer>
    </form>
  );
}
