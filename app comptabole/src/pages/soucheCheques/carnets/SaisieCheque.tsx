import { useState, type FormEvent } from "react";
import { Check } from "lucide-react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { doublon } from "@/lib/soucheCarnets";
import { DEVISES, fmtMontant } from "@/lib/soucheCheques/model";
import type { SoucheChequeInput } from "@/store/soucheCheques";
import type { SoucheCheque } from "@/types";

const aujourdhui = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

/** La saisie d'un chèque, ouverte à la place du talon (ou au bout de son carnet pour un nouveau). Elle reste ouverte si l'enregistrement échoue. */
export function SaisieCheque({
  source,
  banqueParDefaut = "",
  banques,
  liste,
  onEnregistrer,
  onFermer,
}: {
  source: SoucheCheque | null;
  banqueParDefaut?: string;
  banques: string[];
  liste: SoucheCheque[];
  onEnregistrer: (data: SoucheChequeInput) => Promise<void>;
  onFermer: () => void;
}) {
  const [b, setB] = useState({
    banque: source?.banque ?? banqueParDefaut,
    numCheque: source?.numCheque ?? "",
    dateEmission: source?.dateEmission ?? aujourdhui(),
    beneficiaire: source?.beneficiaire ?? "",
    motif: source?.motif ?? "",
    montant: source?.montant ? fmtMontant(source.montant) : "",
    devise: source?.devise ?? "TND",
    debite: source?.debite ?? false,
    dateDebit: source?.dateDebit ?? null,
  });
  const [erreur, setErreur] = useState<{ num?: string; montant?: string } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const libelle = source ? `Modifier le chèque ${source.numCheque}` : "Nouveau chèque";
  const id = source?.id ?? "nouveau";

  const valider = async (e: FormEvent) => {
    e.preventDefault();
    const montant = lireMontant(b.montant);
    if (!b.numCheque.trim()) return setErreur({ num: "Le n° du chèque est obligatoire." });
    if (montant == null || !(montant > 0)) return setErreur({ montant: "Saisissez le montant, par exemple 1 250,500." });
    if (doublon(liste, b.banque, b.numCheque, source?.id)) return setErreur({ num: `Le chèque n° ${b.numCheque.trim()} existe déjà pour ${b.banque.trim() || "cette banque"}.` });
    setErreur(null);
    setOccupe(true);
    try {
      await onEnregistrer({
        banque: b.banque.trim(),
        numCheque: b.numCheque.trim(),
        dateEmission: b.dateEmission || null,
        beneficiaire: b.beneficiaire.trim(),
        motif: b.motif.trim(),
        montant,
        devise: b.devise,
        debite: b.debite,
        dateDebit: b.debite ? b.dateDebit || aujourdhui() : null,
      });
      onFermer();
    } catch {
      // Message déjà affiché par le store : la saisie reste ouverte.
    } finally {
      setOccupe(false);
    }
  };

  const champ = (cle: keyof typeof b) => ({ value: String(b[cle] ?? ""), onChange: (e: { target: { value: string } }) => setB((v) => ({ ...v, [cle]: e.target.value })) });

  return (
    <form className="sc-saisie" aria-label={libelle} onSubmit={(e) => void valider(e)} onKeyDown={(e) => e.key === "Escape" && onFermer()}>
      <div className="sc-saisie__grille">
        <label className="ef5-champ">
          <span>Banque</span>
          <input list={`sc-banques-${id}`} {...champ("banque")} placeholder="ex. BIAT" />
        </label>
        <label className="ef5-champ">
          <span>N° du chèque</span>
          <input {...champ("numCheque")} autoFocus inputMode="numeric" aria-invalid={Boolean(erreur?.num)} aria-describedby={erreur?.num ? `sc-err-num-${id}` : undefined} />
          {erreur?.num && <small id={`sc-err-num-${id}`} className="is-erreur">{erreur.num}</small>}
        </label>
        <label className="ef5-champ">
          <span>Émis le</span>
          <input type="date" {...champ("dateEmission")} />
        </label>
        <label className="ef5-champ">
          <span>Bénéficiaire</span>
          <input {...champ("beneficiaire")} />
        </label>
        <label className="ef5-champ sc-saisie__large">
          <span>Motif</span>
          <input {...champ("motif")} placeholder="Facture, objet du paiement" />
        </label>
        <label className="ef5-champ">
          <span>Montant</span>
          <input className="is-n" {...champ("montant")} inputMode="decimal" aria-invalid={Boolean(erreur?.montant)} aria-describedby={erreur?.montant ? `sc-err-mt-${id}` : undefined} />
          {erreur?.montant && <small id={`sc-err-mt-${id}`} className="is-erreur">{erreur.montant}</small>}
        </label>
        <div className="ef5-champ">
          <span id={`sc-devise-${id}`}>Devise</span>
          <div className="ef2-choix" role="group" aria-labelledby={`sc-devise-${id}`}>
            {DEVISES.map((d) => (
              <button key={d} type="button" aria-pressed={b.devise === d} onClick={() => setB((v) => ({ ...v, devise: d }))}>
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="ef5-champ">
          <span id={`sc-debit-${id}`}>Débit sur le compte</span>
          <div className="ef2-choix" role="group" aria-labelledby={`sc-debit-${id}`}>
            <button type="button" aria-pressed={!b.debite} onClick={() => setB((v) => ({ ...v, debite: false, dateDebit: null }))}>
              Pas encore
            </button>
            <button type="button" aria-pressed={b.debite} onClick={() => setB((v) => ({ ...v, debite: true, dateDebit: v.dateDebit ?? aujourdhui() }))}>
              Débité
            </button>
          </div>
        </div>
        {b.debite && (
          <label className="ef5-champ">
            <span>Débité le</span>
            <input type="date" {...champ("dateDebit")} />
          </label>
        )}
      </div>
      <datalist id={`sc-banques-${id}`}>
        {banques.map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <footer>
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-plein" disabled={occupe}>
          <Check aria-hidden="true" />
          {occupe ? "Enregistrement…" : source ? "Enregistrer" : "Ajouter le chèque"}
        </button>
      </footer>
    </form>
  );
}
