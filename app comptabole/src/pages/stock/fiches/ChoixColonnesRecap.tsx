import { useEffect, useId, useRef, useState } from "react";
import { Columns3, X } from "lucide-react";

/**
 * Le choix des colonnes du Récapitulatif (menu « Colonnes » d'app comptabole, maquette validée le 15/12/2026) : cours, montants en
 * devise, montants en dinars et douane se masquent ; la densité du tableau se choisit au même endroit. Tout est gardé dans ce
 * navigateur. N°, dates, factures, nature, tiers, quantités et écart restent toujours visibles. Sur mobile, le menu s'ouvre en
 * panneau depuis le bas de l'écran.
 */
export type ColonneMasquable = "cours" | "devise" | "tnd";
export type ColonnesRecap = Record<ColonneMasquable, boolean>;
export const COLONNES_RECAP_PAR_DEFAUT: ColonnesRecap = { cours: true, devise: true, tnd: true };

const CLE = "camconsult:stock:recap-colonnes";

export function lireColonnesRecap(): ColonnesRecap {
  try {
    const brut = JSON.parse(localStorage.getItem(CLE) ?? "null") as Partial<ColonnesRecap> | null;
    if (!brut || typeof brut !== "object") return COLONNES_RECAP_PAR_DEFAUT;
    return {
      cours: brut.cours !== false,
      devise: brut.devise !== false,
      tnd: brut.tnd !== false,
    };
  } catch {
    return COLONNES_RECAP_PAR_DEFAUT;
  }
}

export function ecrireColonnesRecap(c: ColonnesRecap) {
  try {
    localStorage.setItem(CLE, JSON.stringify(c));
  } catch {
    // Préférence non gardée : sans effet sur l'affichage.
  }
}

/** Identifiants des colonnes du tableau (COLONNES_RECAP) à masquer pour ce choix. */
export function colonnesMasquees(c: ColonnesRecap): ReadonlySet<string> {
  const ids: string[] = [];
  if (!c.cours) ids.push("achat.cours");
  if (!c.devise) ids.push("vente.devise-montant", "vente.devise", "achat.devise-montant", "achat.devise");
  if (!c.tnd) ids.push("vente.mt-tnd", "achat.mt-tnd");
  return new Set(ids);
}

const OPTIONS: Array<{ cle: ColonneMasquable | "douane"; nom: string; note?: string }> = [
  { cle: "cours", nom: "Cours", note: "achat" },
  { cle: "devise", nom: "En devise et devise" },
  { cle: "tnd", nom: "Montant TND" },
  { cle: "douane", nom: "Douane", note: "5 colonnes" },
];

export function ChoixColonnesRecap({
  colonnes,
  onColonnes,
  douane,
  onDouane,
  densite,
  onDensite,
  onRetablir,
}: {
  colonnes: ColonnesRecap;
  onColonnes: (c: ColonnesRecap) => void;
  douane: boolean;
  onDouane: (v: boolean) => void;
  densite: "compact" | "aere";
  onDensite: (d: "compact" | "aere") => void;
  onRetablir: () => void;
}) {
  const [ouvert, setOuvert] = useState(false);
  const titreId = useId();
  const racine = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const visible = (cle: ColonneMasquable | "douane") => (cle === "douane" ? douane : colonnes[cle]);
  const nbMasquees = OPTIONS.filter((o) => !visible(o.cle)).length;

  const fermer = (rendreFocus = true) => {
    setOuvert(false);
    if (rendreFocus) bouton.current?.focus();
  };

  useEffect(() => {
    if (!ouvert) return;
    panneau.current?.querySelector<HTMLInputElement>("input")?.focus();
    const dehors = (e: PointerEvent) => {
      if (racine.current && !racine.current.contains(e.target as Node)) fermer(false);
    };
    const echap = (e: KeyboardEvent) => {
      if (e.key === "Escape") fermer();
    };
    document.addEventListener("pointerdown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("pointerdown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  const basculer = (cle: ColonneMasquable | "douane", v: boolean) => {
    if (cle === "douane") onDouane(v);
    else onColonnes({ ...colonnes, [cle]: v });
  };

  return (
    <div ref={racine} className="sk-colonnes">
      <button ref={bouton} type="button" className="sk-colonnes__bouton" aria-expanded={ouvert} aria-haspopup="dialog" onClick={() => setOuvert((o) => !o)}>
        <Columns3 aria-hidden="true" />
        Colonnes
        {nbMasquees > 0 && <span className="sk-colonnes__compte">{nbMasquees} masquée{nbMasquees > 1 ? "s" : ""}</span>}
      </button>
      {ouvert && (
        <>
          <div className="sk-colonnes__voile" aria-hidden="true" onClick={() => fermer()} />
          <div ref={panneau} className="sk-colonnes__panneau" role="dialog" aria-labelledby={titreId}>
            <div className="sk-colonnes__tete">
              <h2 id={titreId}>Colonnes affichées</h2>
              <button type="button" className="sk-colonnes__fermer" aria-label="Fermer" onClick={() => fermer()}>
                <X aria-hidden="true" />
              </button>
            </div>
            <ul className="sk-colonnes__liste">
              {OPTIONS.map((o) => (
                <li key={o.cle}>
                  <label>
                    <input type="checkbox" checked={visible(o.cle)} onChange={(e) => basculer(o.cle, e.target.checked)} />
                    {o.nom}
                    {o.note && <small>{o.note}</small>}
                  </label>
                </li>
              ))}
            </ul>
            <p className="sk-colonnes__titre">Densité</p>
            <div className="sk-colonnes__densite" role="group" aria-label="Densité du tableau">
              <button type="button" aria-pressed={densite === "compact"} onClick={() => onDensite("compact")}>Compact</button>
              <button type="button" aria-pressed={densite === "aere"} onClick={() => onDensite("aere")}>Aéré</button>
            </div>
            <div className="sk-colonnes__pied">
              <button type="button" className="sk-colonnes__retablir" onClick={onRetablir}>Rétablir l'affichage par défaut</button>
              <button type="button" className="sk-colonnes__termine" onClick={() => fermer()}>Terminé</button>
            </div>
            <p className="sk-colonnes__note">Gardé sur cet appareil. N°, dates, factures, nature, tiers, quantités et écart restent toujours visibles.</p>
          </div>
        </>
      )}
    </div>
  );
}
