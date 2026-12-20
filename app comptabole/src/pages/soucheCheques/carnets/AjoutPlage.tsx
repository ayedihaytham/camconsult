import { useState } from "react";
import { Plus } from "lucide-react";
import { plageNumeros } from "@/lib/collecte/souche";
import { CarteSaisie, Champ } from "@/pages/etatsFinanciers/cloture/pieces";

/** « Ajouter des n° de chèque » : du premier au dernier chèque du carnet et la banque ; un talon vierge par chèque, à remplir ensuite. */
export function AjoutPlage({
  banqueParDefaut,
  occupe = false,
  onAjouter,
  onFermer,
}: {
  banqueParDefaut: string;
  occupe?: boolean;
  onAjouter: (numeros: string[], banque: string) => void;
  onFermer: () => void;
}) {
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [banque, setBanque] = useState(banqueParDefaut);
  const p = du.trim() && au.trim() ? plageNumeros(du, au) : null;
  const ok = Boolean(p?.ok && banque.trim()) && !occupe;
  const nb = p?.ok ? p.numeros.length : 0;
  return (
    <CarteSaisie
      titre="Ajouter des n° de chèque"
      sous="Du premier au dernier chèque du carnet : un talon est créé par chèque, à remplir ensuite."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={!ok} onClick={() => p?.ok && onAjouter(p.numeros, banque.trim())}>
            <Plus aria-hidden="true" />
            {occupe ? "Ajout…" : p?.ok && banque.trim() ? `Ajouter ${nb} chèque${nb > 1 ? "s" : ""}` : "Ajouter"}
          </button>
        </>
      }
    >
      <div className="sc-plage">
        <Champ libelle="Du chèque n°" erreur={p && !p.ok ? p.erreur : null}>
          <input value={du} onChange={(e) => setDu(e.target.value)} inputMode="numeric" placeholder="ex. 4001015" autoFocus />
        </Champ>
        <Champ libelle="Au chèque n°">
          <input value={au} onChange={(e) => setAu(e.target.value)} inputMode="numeric" placeholder="ex. 4001025" />
        </Champ>
        <Champ libelle="Banque" aide="La même pour tous ces chèques.">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="ex. BIAT" />
        </Champ>
      </div>
    </CarteSaisie>
  );
}
