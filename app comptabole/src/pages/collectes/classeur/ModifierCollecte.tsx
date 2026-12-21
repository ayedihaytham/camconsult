import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { useCollectes } from "@/store/collectes";
import type { CollecteFull } from "@/types";
import { DEVISES } from "../enveloppes/NouvelleEnveloppe";

/**
 * Modifier la période ou la devise d'une collecte déjà créée (parité avec « Modifier la collecte » d'app comptabole, 2026-12-21).
 * Les tableaux, l'échéance, la relance et l'envoi par lignes se règlent déjà sur la page de garde.
 */
export function ModifierCollecte({ c, onFermer }: { c: CollecteFull; onFermer: () => void }) {
  const update = useCollectes((s) => s.update);
  const list = useCollectes((s) => s.list);
  const [periode, setPeriode] = useState(c.periode);
  const [devise, setDevise] = useState(c.devise || "TND");
  const [occupe, setOccupe] = useState(false);
  const p = periode.trim();
  const enDouble = Boolean(p) && list.some((x) => x.id !== c.id && x.societeId === c.societeId && x.periode.trim().toLowerCase() === p.toLowerCase());
  const change = p !== c.periode.trim() || devise !== (c.devise || "TND");

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!p || enDouble || !change || occupe) return;
    setOccupe(true);
    try {
      await update(c.id, { periode: p, devise });
      toast.success("Collecte mise à jour");
      onFermer();
    } catch {
      // Le magasin affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="cl-modifier" onSubmit={(e) => void enregistrer(e)}>
      <header className="ev-grande__tete">
        <div>
          <h2>Période et devise</h2>
          <p>Les tableaux, l'échéance et la relance se règlent sur la page de garde.</p>
        </div>
        <ReposerCarte libelle="Fermer" />
      </header>
      <div className="ev-grande__corps">
        <label className="ev-champ">
          Période
          <input type="text" value={periode} onChange={(e) => setPeriode(e.target.value)} placeholder="Ex. : décembre 2026, 4e trimestre 2026" aria-invalid={enDouble || !p} />
        </label>
        {!p && <p className="ct-erreur" role="alert">Indiquez la période de la collecte.</p>}
        {enDouble && <p className="ct-erreur" role="alert">Ce client a déjà une collecte pour « {p} ».</p>}
        <div className="cl-modifier__devises">
          <span className="nv-label" id="cl-devise">Devise</span>
          <div className="nv-ligne" role="radiogroup" aria-labelledby="cl-devise">
            {DEVISES.map((d) => (
              <button key={d.valeur} type="button" role="radio" aria-checked={devise === d.valeur} className="nv-devise" onClick={() => setDevise(d.valeur)}>
                <b>{d.code}</b>
                <small>{d.libelle}</small>
              </button>
            ))}
          </div>
        </div>
        <div className="cl-modifier__pied">
          <button type="button" className="tt-b" onClick={onFermer}>Annuler</button>
          <button type="submit" className="tt-b is-plein" disabled={!p || enDouble || !change || occupe}>{occupe ? "Enregistrement…" : "Enregistrer"}</button>
        </div>
      </div>
    </form>
  );
}
