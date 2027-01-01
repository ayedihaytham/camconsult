import { useState } from "react";
import { FileText, Pencil, Plus } from "lucide-react";
import type { StatutFacture } from "@/lib/fournisseurs";
import { coteRenseigne } from "@/lib/stockLot";
import { changeDe, fmtMontant, fmtQuantiteUnite, totauxCote } from "@/lib/stockRecap";
import { bilanLot, sansCoursUsd } from "@/lib/stock/fiches";
import { cn, formatDate } from "@/lib/utils";
import type { StockMouvement } from "@/types";
import { Document } from "./pieces";

/* Un lot à plusieurs factures d'achat : la vente en tête, puis une ligne par facture (docs/stock-fiches.md). */

const nombre = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 5 });
const coursDit = (devise: string, cours: number, base: "TND" | "USD", coursUsd: number | undefined) => {
  if (base === "USD") return sansCoursUsd(devise, coursUsd) ? "Manquant" : devise === "USD" ? "Facture en dollars" : nombre(coursUsd!);
  return devise === "TND" ? "Facture en dinars" : cours ? nombre(cours) : "Manquant";
};
const prix = (m: StockMouvement, cote: "achat" | "vente", unite: string) => {
  const a = cote === "achat";
  const lignes = a ? m.achatLignes : m.venteLignes;
  const devise = (a ? m.achatDevise : m.venteDevise) || "TND";
  return lignes.map((l, i) => (
    <span className="sk-achats__ligne" key={l.id ?? i}>
      {fmtQuantiteUnite(l.quantite, l.unite || unite) || "0"}
      <small>× {l.prixUnitaire ? `${nombre(l.prixUnitaire)} ${devise}` : "prix non saisi"}</small>
    </span>
  ));
};

export function VenteResume({ m, base, onModifier, onSupprimer, onVoirPiece }: { m: StockMouvement; base: "TND" | "USD"; onModifier: () => void; onSupprimer?: () => void; onVoirPiece: () => void }) {
  const present = coteRenseigne(m, "vente");
  const devise = m.venteDevise || "TND";
  const t = totauxCote(m.venteLignes, undefined, changeDe(m, "vente"));
  const champ = (titre: string, valeur: React.ReactNode) => (
    <div>
      <dt>{titre}</dt>
      <dd>{valeur}</dd>
    </div>
  );
  return (
    <section className="sk-vente" aria-label="Facture de vente">
      <div className="sk-achats__titre">
        <h4>Vente</h4>
        <button type="button" className="efq-b is-petit" onClick={onModifier}>
          {present ? "Modifier" : "Saisir la vente"}
        </button>
        {onSupprimer && (
          <button type="button" className="efq-b is-petit sk-rouge" onClick={onSupprimer}>
            Supprimer la vente
          </button>
        )}
      </div>
      {present ? (
        <dl>
          {champ("Client", m.client || "non saisi")}
          {champ("N° de facture", m.venteNumFacture || "sans numéro")}
          {champ("Date", m.venteDate ? formatDate(m.venteDate) : "non saisie")}
          {champ("Quantité × prix", prix(m, "vente", "u."))}
          {champ("Montant total", <strong>{t.montantDevise ? `${fmtMontant(t.montantDevise)} ${devise}` : "–"}</strong>)}
          {champ("Total en dinars", t.montantTnd ? `${fmtMontant(t.montantTnd)} TND` : "–")}
          {champ("Cours de change", coursDit(devise, m.venteCours, base, m.venteCoursUsd))}
          {champ("Document", m.venteDocDataUrl ? <button type="button" className="sk-piece-etat" onClick={onVoirPiece}><FileText aria-hidden="true" />Pièce jointe</button> : <button type="button" className="sk-piece-etat is-manque" onClick={onModifier}><FileText aria-hidden="true" />Pièce à joindre</button>)}
        </dl>
      ) : (
        <p className="sk-doux">Pas encore vendu.</p>
      )}
    </section>
  );
}

export function TableAchats({ m, base, reglements, onAjouter, onModifier, onRetirer }: { m: StockMouvement; base: "TND" | "USD"; reglements: ReadonlyMap<string, StatutFacture>; onAjouter: () => void; onModifier: (a: StockMouvement) => void; onRetirer: (a: StockMouvement) => void }) {
  const achats = m.achats ?? [];
  const b = bilanLot(m);
  const u = b.unite || "u.";
  const [vu, setVu] = useState<string | null>(null);
  const document = achats.find((a) => a.id === vu)?.achatDocDataUrl;
  const devises = new Set(achats.map((a) => a.achatDevise || "TND"));
  const totaux = achats.map((a) => totauxCote(a.achatLignes, undefined, changeDe(a, "achat")));
  const enDevise = devises.size === 1 ? `${fmtMontant(totaux.reduce((s, t) => s + t.montantDevise, 0))} ${[...devises][0]}` : "Devises différentes";
  const manque = b.ecart !== null && b.ecart < -0.0005 ? -b.ecart : 0;
  return (
    <section className="sk-achats" aria-label="Factures d'achat">
      <div className="sk-achats__titre">
        <h4>Achats ({achats.length} facture{achats.length > 1 ? "s" : ""})</h4>
        <button type="button" className="efq-b is-petit is-plein" onClick={onAjouter}>
          <Plus aria-hidden="true" />
          Ajouter une facture d'achat
        </button>
      </div>
      <table>
        <thead>
          <tr>
            <th scope="col">Fournisseur</th>
            <th scope="col">Facture</th>
            <th scope="col" className="is-n">Quantité × prix</th>
            <th scope="col" className="is-n">Montant</th>
            <th scope="col" className="is-n">Cours</th>
            <th scope="col">Document</th>
            <th scope="col">Paiement</th>
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody>
          {achats.map((a, i) => {
            const r = reglements.get(a.id);
            const nom = a.achatNumFacture || a.fournisseur || `${i + 1}`;
            return (
              <tr key={a.id}>
                <td data-l="Fournisseur"><b>{a.fournisseur || "non saisi"}</b></td>
                <td data-l="Facture">
                  {a.achatNumFacture || "sans numéro"}
                  <small>{a.achatDate ? formatDate(a.achatDate) : "sans date"}</small>
                </td>
                <td data-l="Quantité × prix" className="is-n">{prix(a, "achat", u)}</td>
                <td data-l="Montant" className="is-n">
                  <b>{totaux[i].montantDevise ? `${fmtMontant(totaux[i].montantDevise)} ${a.achatDevise || "TND"}` : "–"}</b>
                  {a.achatDevise !== "TND" && totaux[i].montantTnd ? <small>{fmtMontant(totaux[i].montantTnd)} TND</small> : null}
                </td>
                <td data-l="Cours" className="is-n">{coursDit(a.achatDevise || "TND", a.achatCours, base, a.achatCoursUsd)}</td>
                <td data-l="Document">
                  {a.achatDocDataUrl ? (
                    <button type="button" className="sk-piece-etat" aria-pressed={vu === a.id} aria-label={`Voir la pièce de la facture ${nom}`} onClick={() => setVu(vu === a.id ? null : a.id)}>
                      <FileText aria-hidden="true" />{vu === a.id ? "Masquer" : "Voir"}
                    </button>
                  ) : (
                    <button type="button" className="sk-piece-etat is-manque" onClick={() => onModifier(a)}>
                      <FileText aria-hidden="true" />À joindre
                    </button>
                  )}
                </td>
                <td data-l="Paiement">{r ? <span className={cn("efq-ton", r === "reglee" ? "sk-ton-vert" : "is-ambre")}>{r === "reglee" ? "Payée" : r === "partielle" ? "Payée en partie" : "À payer"}</span> : "–"}</td>
                <td className="sk-achats__gestes">
                  <button type="button" className="efq-b is-petit" aria-label={`Modifier la facture ${nom}`} onClick={() => onModifier(a)}>
                    <Pencil aria-hidden="true" />Modifier
                  </button>
                  <button type="button" className="efq-b is-petit sk-rouge" aria-label={`Retirer la facture ${nom}`} onClick={() => onRetirer(a)}>
                    Retirer
                  </button>
                </td>
              </tr>
            );
          })}
          {manque > 0 && (
            <tr className="sk-achats__manque">
              <td colSpan={2}>Quantité vendue sans achat</td>
              <td className="is-n">{fmtQuantiteUnite(manque, u)}</td>
              <td colSpan={5} />
            </tr>
          )}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>Total des achats</th>
            <td data-l="Quantité achetée" className="is-n">{b.achat ? fmtQuantiteUnite(b.achat.quantite, u) : "–"}</td>
            <td data-l="Montant des achats" className="is-n">
              {enDevise}
              {b.achat?.montantTnd && !(devises.size === 1 && devises.has("TND")) ? <small>{fmtMontant(b.achat.montantTnd)} TND</small> : null}
            </td>
            <td colSpan={4} />
          </tr>
        </tfoot>
      </table>
      {document && <Document dataUrl={document} titre="Facture d'achat" />}
    </section>
  );
}

/** « Tout modifier » d'un lot à plusieurs achats : chaque facture reste repliée, on n'en ouvre qu'une. */
export function Replis({ m, onLot, onVente, onAchat, onRetirer, onAjouter, onDouane, onFermer }: { m: StockMouvement; onLot: () => void; onVente: () => void; onAchat: (a: StockMouvement) => void; onRetirer: (a: StockMouvement) => void; onAjouter: () => void; onDouane: () => void; onFermer: () => void }) {
  const repli = (titre: string, resume: string, onModifier: () => void, retirer?: () => void, cle?: string) => (
    <div className="sk-repli" key={cle ?? titre}>
      <p><b>{titre}</b> {resume}</p>
      <button type="button" className="efq-b is-petit" aria-label={`Modifier : ${titre}`} onClick={onModifier}>Modifier</button>
      {retirer && <button type="button" className="efq-b is-petit" aria-label={`Retirer : ${titre}`} onClick={retirer}>Retirer</button>}
    </div>
  );
  const dit = (...x: (string | undefined)[]) => x.filter(Boolean).join(", ");
  return (
    <section className="sk-editeur" aria-label="Modifier le lot">
      <header className="sk-editeur__tete">
        <h4>Modifier le lot</h4>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>Fermer</button>
      </header>
      {repli("Marchandise", m.natureMarchandise || "à nommer", onLot)}
      {repli("Vente", dit(m.venteNumFacture, m.client) || "pas encore vendu", onVente)}
      {(m.achats ?? []).map((a, i) => repli(`Achat ${i + 1}`, dit(a.achatNumFacture, a.fournisseur, fmtQuantiteUnite(totauxCote(a.achatLignes).quantite, m.ecartUnite || "u.")), () => onAchat(a), () => onRetirer(a), a.id))}
      <button type="button" className="sk-ajout" onClick={onAjouter}><Plus aria-hidden="true" />Ajouter une autre facture d'achat</button>
      {repli("Douane", m.douaneNumDeclaration || "aucune déclaration", onDouane)}
    </section>
  );
}
