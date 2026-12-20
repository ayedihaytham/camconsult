import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { paieApi, type GroupePaie, type PrimeCatalogue } from "@/lib/paie/donnees";
import { versMillimes } from "@/lib/paie/saisie";
import type { ContextePaie } from "./contexte";
import { versSaisie } from "./Dialogues";
import { FilPaie } from "./PaieSociete";

const messageErreur = (e: unknown) => (e instanceof Error ? e.message : "Enregistrement impossible");
const uniteDe = (p: PrimeCatalogue) => (p.calcul === "jour" ? "TND par jour" : "TND");

/** Montant d'une prime de groupe, enregistré quand on quitte la case. */
function CaseMontant({ groupe, prime, lecture, onEnregistre }: { groupe: GroupePaie; prime: PrimeCatalogue; lecture: boolean; onEnregistre: () => Promise<void> }) {
  const initial = groupe.montants[prime.id] ? versSaisie(groupe.montants[prime.id]) : "";
  const [v, setV] = useState(initial);
  useEffect(() => setV(initial), [initial]);
  return (
    <input
      className="pr-montant"
      inputMode="decimal"
      placeholder="0,000"
      aria-label={`${prime.libelle}, groupe ${groupe.nom}`}
      value={v}
      readOnly={lecture}
      onChange={(e) => setV(e.target.value)}
      onBlur={async () => {
        if (lecture || v === initial) return;
        try {
          await paieApi.modifierGroupe(groupe.id, { montants: { [prime.id]: versMillimes(v) } });
          await onEnregistre();
        } catch (e) {
          toast.error(messageErreur(e));
          setV(initial);
        }
      }}
    />
  );
}

/**
 * Primes de la société (maquette validée « Paie : primes et indemnités ») : la société choisit dans le catalogue du cabinet les primes
 * qu'elle verse, crée ses groupes de salariés et fixe le montant de chaque prime de groupe par groupe. Le cabinet a réglé le calcul,
 * la CNSS et l'IRPP de chaque prime ; il peut tout faire à la place de la société.
 */
export function VuePrimes({ ctx }: { ctx: ContextePaie }) {
  const { dossier, societe } = ctx;
  const lecture = !ctx.cabinet && !dossier.saisieSociete;
  const catalogue = dossier.catalogue ?? [];
  const choisies = new Set(dossier.primesChoisies ?? []);
  const groupes = dossier.groupes ?? [];
  const [nouveauGroupe, setNouveauGroupe] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const deType = (t: PrimeCatalogue["type"]) => catalogue.filter((p) => p.type === t);
  const primesGroupe = deType("groupe").filter((p) => choisies.has(p.id));
  const primesIndiv = deType("individuelle").filter((p) => choisies.has(p.id));
  const resteGroupe = deType("groupe").filter((p) => !choisies.has(p.id));
  const resteIndiv = deType("individuelle").filter((p) => !choisies.has(p.id));
  const effectif = (g: GroupePaie) => dossier.salaries.filter((s) => s.groupeId === g.id && !s.dateSortie).length;

  async function action(f: () => Promise<unknown>, succes?: string) {
    setOccupe(true);
    try {
      await f();
      if (succes) toast.success(succes);
      await ctx.recharger();
    } catch (e) {
      toast.error(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }
  const choisir = (ids: string[]) => action(() => paieApi.choisirPrimes(societe.id, ids));
  const ajouter = (id: string) => id && void choisir([...choisies, id]);
  const retirer = (id: string) => void choisir([...choisies].filter((x) => x !== id));

  return (
    <>
      <FilPaie ctx={ctx} ici="Primes de la société" />
      <header className="em is-fixe pa-capsule">
        <span className="em__icone" aria-hidden="true">
          <Gift />
        </span>
        <div className="em__texte">
          <h1>Primes de la société</h1>
          <p className="em__surtitre">
            Choisissez dans le catalogue du cabinet les primes que la société verse, puis fixez le montant de chaque prime de groupe pour chaque groupe de salariés. Le
            cabinet a réglé leur calcul, la CNSS et l'IRPP.
          </p>
        </div>
      </header>

      <div className="pa-corps pa-verre-cartes">
        <section className="pa-principal pa-carte" aria-label="Indemnités de groupe">
          <header className="pa-carte__tete">
            <span className="pr-titre">
              <h2>Indemnités de groupe</h2>
              <span className="pa-note">Un montant par groupe ; chaque salarié reçoit ceux de son groupe.</span>
            </span>
            {!lecture ? (
              <div className="pa-actions">
                <button type="button" className="pa-cb is-plein" disabled={occupe} onClick={() => setNouveauGroupe("")}>
                  + Nouveau groupe
                </button>
              </div>
            ) : null}
          </header>
          {nouveauGroupe !== null ? (
            <form
              className="pr-nouveau"
              onSubmit={(e) => {
                e.preventDefault();
                const nom = nouveauGroupe.trim();
                if (!nom) return;
                void action(() => paieApi.creerGroupe(societe.id, nom), `Groupe ${nom} créé`).then(() => setNouveauGroupe(null));
              }}
            >
              <label className="pa-champ">
                Nom du groupe
                <input autoFocus value={nouveauGroupe} maxLength={60} placeholder="Mensuels, Horaires, Cadres…" onChange={(e) => setNouveauGroupe(e.target.value)} />
              </label>
              <button type="submit" className="pa-cb is-plein" disabled={occupe || !nouveauGroupe.trim()}>
                Créer
              </button>
              <button type="button" className="pa-cb" onClick={() => setNouveauGroupe(null)}>
                Annuler
              </button>
            </form>
          ) : null}
          {groupes.length === 0 ? (
            <p className="pa-note is-pied">Aucun groupe. Créez-en un (Mensuels, Horaires…) pour fixer les montants des primes de groupe.</p>
          ) : primesGroupe.length === 0 ? (
            <p className="pa-note is-pied">Aucune prime de groupe choisie : ajoutez-en une ci-dessous.</p>
          ) : (
            <div className="pr-defile">
              <table className="pr-table">
                <thead>
                  <tr>
                    <th scope="col">Prime</th>
                    {groupes.map((g) => (
                      <th key={g.id} scope="col" className="is-n">
                        <span className="pr-groupe">
                          <b>{g.nom}</b>
                          <small>
                            {effectif(g)} salarié{effectif(g) > 1 ? "s" : ""}
                          </small>
                          {!lecture ? (
                            <button
                              type="button"
                              className="pr-retirer"
                              aria-label={`Supprimer le groupe ${g.nom}`}
                              disabled={occupe}
                              onClick={() => {
                                if (window.confirm(`Supprimer le groupe ${g.nom} ? Ses salariés n'auront plus de groupe ; les mois clôturés ne changent pas.`))
                                  void action(() => paieApi.supprimerGroupe(g.id), `Groupe ${g.nom} supprimé`);
                              }}
                            >
                              ×
                            </button>
                          ) : null}
                        </span>
                      </th>
                    ))}
                    {!lecture ? <th aria-label="Retirer" /> : null}
                  </tr>
                </thead>
                <tbody>
                  {primesGroupe.map((p) => (
                    <tr key={p.id}>
                      <th scope="row">
                        <span className="pr-prime">
                          <b>{p.libelle}</b>
                          <small>{uniteDe(p)}</small>
                        </span>
                      </th>
                      {groupes.map((g) => (
                        <td key={g.id}>
                          <CaseMontant groupe={g} prime={p} lecture={lecture} onEnregistre={ctx.recharger} />
                        </td>
                      ))}
                      {!lecture ? (
                        <td>
                          <button type="button" className="pr-retirer" aria-label={`Retirer ${p.libelle}`} disabled={occupe} onClick={() => retirer(p.id)}>
                            ×
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!lecture && resteGroupe.length ? (
            <div className="pr-ajout">
              <label className="pa-champ">
                Ajouter une prime de groupe
                <select value="" disabled={occupe} onChange={(e) => ajouter(e.target.value)}>
                  <option value="">Choisir dans le catalogue…</option>
                  {resteGroupe.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.libelle}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : null}
        </section>

        <section className="pr-cote pa-carte is-pad" aria-label="Indemnités individuelles">
          <span className="pr-titre">
            <h2>Indemnités individuelles</h2>
            <span className="pa-note">Proposées sur la fiche de chaque salarié, avec son propre montant.</span>
          </span>
          {primesIndiv.length ? (
            <ul className="pr-etiquettes">
              {primesIndiv.map((p) => (
                <li key={p.id}>
                  {p.libelle}
                  {p.calcul === "jour" ? <small> par jour</small> : null}
                  {!lecture ? (
                    <button type="button" aria-label={`Retirer ${p.libelle}`} disabled={occupe} onClick={() => retirer(p.id)}>
                      ×
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="pa-note">Aucune indemnité individuelle choisie.</p>
          )}
          {!lecture && resteIndiv.length ? (
            <label className="pa-champ">
              Ajouter une indemnité individuelle
              <select value="" disabled={occupe} onChange={(e) => ajouter(e.target.value)}>
                <option value="">Choisir dans le catalogue…</option>
                {resteIndiv.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.libelle}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <p className="pr-rappel">Retirer une prime ne touche pas les mois déjà clôturés : leurs bulletins restent figés.</p>
        </section>
      </div>
    </>
  );
}
