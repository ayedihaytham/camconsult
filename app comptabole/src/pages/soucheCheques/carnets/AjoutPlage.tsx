import { useState } from "react";
import { plageNumeros } from "@/lib/collecte/souche";
import { CarteSaisie, Champ } from "@/pages/etatsFinanciers/cloture/pieces";

/** « Ajouter une souche » : la banque, puis le premier et le dernier chèque du carnet ; un talon vierge par chèque, à remplir ensuite. */
export function AjoutPlage({
  occupe = false,
  onAjouter,
  onFermer,
}: {
  occupe?: boolean;
  onAjouter: (numeros: string[], banque: string) => void;
  onFermer: () => void;
}) {
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [banque, setBanque] = useState("");
  const p = du.trim() && au.trim() ? plageNumeros(du, au) : null;
  const ok = Boolean(p?.ok && banque.trim()) && !occupe;
  const nb = p?.ok ? p.numeros.length : 0;
  return (
    <CarteSaisie
      className="sc-fen"
      titre="Ajouter une souche"
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={!ok} onClick={() => p?.ok && onAjouter(p.numeros, banque.trim())}>
            {occupe ? "Création…" : "Créer la souche"}
          </button>
        </>
      }
    >
      <div className="sc-plage">
        <Champ libelle="Banque">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} autoFocus />
        </Champ>
        <Champ libelle="Premier chèque n°" erreur={p && !p.ok ? p.erreur : null}>
          <input value={du} onChange={(e) => setDu(e.target.value)} inputMode="numeric" />
        </Champ>
        <Champ libelle="Dernier chèque n°">
          <input value={au} onChange={(e) => setAu(e.target.value)} inputMode="numeric" />
        </Champ>
      </div>
      {p?.ok && (
        <p className="sc-apercu" aria-live="polite">
          <span>
            <b>{nb}</b> chèque{nb > 1 ? "s" : ""}
          </span>
          <span>
            {p.numeros[0]} → {p.numeros[nb - 1]}
          </span>
        </p>
      )}
    </CarteSaisie>
  );
}
