import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { paieApi, type PrimeCatalogue } from "@/lib/paie/donnees";

const messageErreur = (e: unknown) => (e instanceof Error ? e.message : "Enregistrement impossible");

const TYPES: { type: PrimeCatalogue["type"]; titre: string; texte: string }[] = [
  { type: "individuelle", titre: "Indemnités individuelles", texte: "Montant propre à chaque salarié, saisi sur sa fiche." },
  { type: "groupe", titre: "Indemnités de groupe", texte: "Montant commun à un groupe de salariés (Mensuels, Horaires…), fixé par la société." },
];

/**
 * Catalogue des primes et indemnités (maquette validée) : les deux listes parmi lesquelles chaque société choisit ses primes. Le cabinet
 * règle ici le calcul de chaque prime et sa soumission à la CNSS et à l'IRPP ; la société ne voit que le nom. Administrateur seul.
 */
export function CataloguePrimes() {
  const [primes, setPrimes] = useState<PrimeCatalogue[] | null>(null);
  const [nouvelle, setNouvelle] = useState<{ type: PrimeCatalogue["type"]; libelle: string } | null>(null);

  const charger = useCallback(async () => {
    try {
      setPrimes(await paieApi.catalogue());
    } catch (e) {
      toast.error(messageErreur(e));
      setPrimes([]);
    }
  }, []);
  useEffect(() => {
    void charger();
  }, [charger]);

  async function modifier(p: PrimeCatalogue, patch: Partial<Pick<PrimeCatalogue, "calcul" | "cnss" | "irpp" | "actif">>) {
    setPrimes((l) => l?.map((x) => (x.id === p.id ? { ...x, ...patch } : x)) ?? l);
    try {
      await paieApi.modifierPrime(p.id, patch);
    } catch (e) {
      toast.error(messageErreur(e));
      await charger();
    }
  }

  async function creer() {
    if (!nouvelle?.libelle.trim()) return;
    try {
      await paieApi.creerPrime({ libelle: nouvelle.libelle.trim(), type: nouvelle.type, calcul: "mensuel", cnss: true, irpp: true });
      toast.success(`${nouvelle.libelle.trim()} ajoutée au catalogue`);
      setNouvelle(null);
      await charger();
    } catch (e) {
      toast.error(messageErreur(e));
    }
  }

  return (
    <section className="pr-catalogue pa-verre-cartes" aria-label="Catalogue des primes et indemnités">
      <header className="pa-tete">
        <div>
          <h2 className="pr-catalogue__titre">Catalogue des primes et indemnités</h2>
          <p>
            Les deux listes parmi lesquelles chaque société choisit ses primes. Réglez ici le calcul de chaque prime et si elle est soumise à la CNSS et à l'IRPP ; la
            société ne voit que le nom. Une prime retirée reste sur les bulletins déjà clôturés.
          </p>
        </div>
      </header>
      <div className="pa-corps">
        {TYPES.map(({ type, titre, texte }) => {
          const liste = (primes ?? []).filter((p) => p.type === type);
          return (
            <section key={type} className="pr-catalogue__liste pa-carte is-pad" aria-label={titre}>
              <span className="pr-titre">
                <h2>{titre}</h2>
                <span className="pa-note">{texte}</span>
              </span>
              <div className="pr-defile is-plat">
                <table className="pr-table">
                  <thead>
                    <tr>
                      <th scope="col">Prime</th>
                      <th scope="col">Calcul</th>
                      <th scope="col" className="is-c">CNSS</th>
                      <th scope="col" className="is-c">IRPP</th>
                      <th scope="col" className="is-c">Proposée</th>
                    </tr>
                  </thead>
                  <tbody>
                    {liste.map((p) => (
                      <tr key={p.id} className={p.actif ? undefined : "is-retiree"}>
                        <th scope="row">{p.libelle}</th>
                        <td>
                          <select className="pr-select" aria-label={`Calcul de ${p.libelle}`} value={p.calcul} onChange={(e) => void modifier(p, { calcul: e.target.value === "jour" ? "jour" : "mensuel" })}>
                            <option value="mensuel">Mensuel</option>
                            <option value="jour">Par jour</option>
                          </select>
                        </td>
                        <td className="is-c">
                          <input type="checkbox" className="pr-case" aria-label={`${p.libelle} soumise à la CNSS`} checked={p.cnss} onChange={(e) => void modifier(p, { cnss: e.target.checked })} />
                        </td>
                        <td className="is-c">
                          <input type="checkbox" className="pr-case" aria-label={`${p.libelle} imposable à l'IRPP`} checked={p.irpp} onChange={(e) => void modifier(p, { irpp: e.target.checked })} />
                        </td>
                        <td className="is-c">
                          <input type="checkbox" className="pr-case" aria-label={`${p.libelle} proposée aux sociétés`} checked={p.actif} onChange={(e) => void modifier(p, { actif: e.target.checked })} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {nouvelle?.type === type ? (
                <form
                  className="pr-nouveau is-plat"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void creer();
                  }}
                >
                  <label className="pa-champ">
                    Nom de la prime
                    <input autoFocus maxLength={80} value={nouvelle.libelle} onChange={(e) => setNouvelle({ type, libelle: e.target.value })} />
                  </label>
                  <button type="submit" className="pa-cb is-plein" disabled={!nouvelle.libelle.trim()}>
                    Ajouter
                  </button>
                  <button type="button" className="pa-cb" onClick={() => setNouvelle(null)}>
                    Annuler
                  </button>
                </form>
              ) : (
                <button type="button" className="pa-cb pr-catalogue__ajout" onClick={() => setNouvelle({ type, libelle: "" })}>
                  + Ajouter une prime
                </button>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
