import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { DT, type Bareme } from "@/lib/paie/baremes";
import type { DonneesBulletin } from "@/lib/paie/donnees";
import { paieApi } from "@/lib/paie/donnees";
import { modeleBulletin } from "@/lib/paie/modeleBulletin";
import { libelleMois, majuscule } from "@/lib/paie/mois";
import { telechargerBulletins } from "@/lib/paie/pdf";
import { enDinars } from "@/lib/paie/saisie";
import type { ContextePaie } from "./contexte";
import { DialogueSalarie } from "./Dialogues";
import { FilPaie } from "./PaieSociete";

const pctCourt = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/** La feuille A4 d'un bulletin, telle qu'imprimée. */
export function FeuilleBulletin({ entete, mois, d }: { entete: ContextePaie["entete"]; mois: string; d: DonneesBulletin }) {
  const m = modeleBulletin(d);
  const employeur = [entete.cnss ? `Affiliation CNSS ${entete.cnss}` : "", entete.tva ? `MF ${entete.tva}` : ""].filter(Boolean).join(" · ");
  return (
    <article className="pa-feuille" aria-label="Bulletin de paie A4">
      <header className="pa-feuille__tete">
        <div className="pa-feuille__societe">
          <b>{entete.raisonSociale}</b>
          {entete.adresse ? <span>{entete.adresse}</span> : null}
          {employeur ? <span>{employeur}</span> : null}
        </div>
        <div className="pa-feuille__titre">
          <span>Bulletin de paie</span>
          <b>{majuscule(libelleMois(mois))}</b>
        </div>
      </header>
      <dl className="pa-feuille__id">
        {m.identite.map((c) => (
          <div key={c.cle}>
            <dt>{c.cle}</dt>
            <dd className={c.fort ? "is-fort" : undefined}>{c.valeur}</dd>
          </div>
        ))}
      </dl>
      <div className="pa-large">
        <table className="pa-feuille__table">
          <thead>
            <tr>
              <th scope="col">N°</th>
              <th scope="col" className="is-g">
                Libellé
              </th>
              <th scope="col">Nombre</th>
              <th scope="col">Taux</th>
              <th scope="col">Valeur</th>
              <th scope="col">Déduction</th>
            </tr>
          </thead>
          <tbody>
            {m.lignes.map((l) => (
              <tr key={l.n} className={l.total ? "is-total" : undefined}>
                <td className="pa-feuille__n">{l.n}</td>
                <th scope="row">{l.libelle}</th>
                <td className="is-doux">{l.nombre}</td>
                <td className="is-doux">{l.taux}</td>
                <td>{l.valeur}</td>
                <td className="is-doux">{l.deduction}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="pa-mobile pa-feuille__liste" aria-label="Lignes du bulletin">
        {m.lignes.map((l) => (
          <li key={l.n} className={l.total ? "is-total" : undefined}>
            <span>
              {l.libelle}
              {l.nombre || l.taux ? <small>{[l.nombre ? `${l.nombre} j` : "", l.taux].filter(Boolean).join(" × ")}</small> : null}
            </span>
            <span className={l.deduction ? "is-doux" : undefined}>{l.valeur || `− ${l.deduction}`}</span>
          </li>
        ))}
      </ul>
      <div className="pa-feuille__net">
        <span>
          <b>Net à payer</b>
          <small>Virement du mois</small>
        </span>
        <strong>{m.netAPayer}</strong>
      </div>
      <div className="pa-feuille__signatures">
        <div>
          <span>L'employeur</span>
          <small>Signature</small>
        </div>
        <div>
          <span>L'employé</span>
          <small>Signature</small>
        </div>
      </div>
      {d.variables.congesPris || d.rib ? (
        <p className="pa-feuille__pied">
          {d.variables.congesPris ? `Congés pris ce mois : ${d.variables.congesPris} j. ` : ""}
          {d.rib ? `Virement · ${d.banque || "banque"} · RIB ${d.rib}.` : ""}
        </p>
      ) : null}
    </article>
  );
}

/** « Comment l'impôt est calculé » : les étapes du calcul annualisé, avec les montants du bulletin. */
export function EtapesImpot({ d, bareme }: { d: DonneesBulletin; bareme: Bareme | undefined }) {
  const b = d.bulletin;
  const f = d.fiche;
  const enfants = bareme ? Math.min(f.enfants, bareme.enfantsMax) : f.enfants;
  const deduction = [f.chefFamille && bareme ? `Chef de famille ${bareme.deductionChefFamille / DT}` : "", enfants && bareme ? `${enfants} enfant${enfants > 1 ? "s" : ""} × ${bareme.deductionParEnfant / DT}` : ""]
    .filter(Boolean)
    .join(" + ");
  return (
    <ol className="pa-etapes-impot">
      <li>
        Salaire imposable × 12 = <b>{enDinars(b.annuel)}</b>
      </li>
      <li>
        Frais professionnels {bareme ? pctCourt(bareme.fraisProBp) : ""} = <b>{enDinars(b.fraisPro)}</b>
      </li>
      <li>
        {deduction || "Déductions familiales"} = <b>{enDinars(b.deductions)}</b>
      </li>
      <li>
        Revenu imposable annuel = <b>{enDinars(b.revenuImposable)}</b>
      </li>
      <li>
        Barème : impôt annuel {enDinars(b.impotAnnuel)} ÷ 12 = <b>{enDinars(b.irpp)}</b>
      </li>
      <li>
        CSS {bareme ? pctCourt(bareme.cssBp) : ""} du revenu imposable ÷ 12 = <b>{enDinars(b.css)}</b>
      </li>
    </ol>
  );
}

/** Le bulletin d'un salarié : la feuille A4, le calcul de l'impôt, les règles appliquées et les documents. */
export function VueBulletin({ ctx, salarieId, onSalarie }: { ctx: ContextePaie; salarieId: string; onSalarie: (id: string) => void }) {
  const { calcul, mois, dossier, societe } = ctx;
  const [ficheOuverte, setFicheOuverte] = useState(false);
  const lignes = calcul.lignes;
  const i = lignes.findIndex((l) => l.salarieId === salarieId);
  const ligne = lignes[i];
  const bareme = calcul.bareme;

  if (!ligne)
    return (
      <>
        <FilPaie ctx={ctx} ici="Bulletin" />
        <p className="pa-vide">
          Aucun bulletin pour ce salarié en {libelleMois(mois)}. <Link to={ctx.lien()}>Revenir à la paie du mois</Link>
        </p>
      </>
    );

  const d = ligne.donnees;
  async function publier() {
    try {
      await paieApi.publier(societe.id, mois, !dossier.mois.publie);
      toast.success(dossier.mois.publie ? "Paie retirée de l'espace de la société" : "Paie mise à disposition de la société");
      await ctx.recharger();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action impossible");
    }
  }

  return (
    <>
      <FilPaie ctx={ctx} ici={`Bulletin de ${d.nom}`} />
      <header className="pa-tete">
        <h1>Bulletin de {libelleMois(mois)}</h1>
        <div className="pa-actions">
          <button type="button" className="pa-b is-nu" disabled={i <= 0} onClick={() => onSalarie(lignes[i - 1].salarieId)}>
            ‹ Salarié précédent
          </button>
          <button type="button" className="pa-b is-nu" disabled={i >= lignes.length - 1} onClick={() => onSalarie(lignes[i + 1].salarieId)}>
            Salarié suivant ›
          </button>
          <button type="button" className="pa-b is-clair" onClick={() => void telechargerBulletins(ctx.entete, mois, [d])}>
            Télécharger le PDF
          </button>
        </div>
      </header>

      <div className="pa-corps">
        <FeuilleBulletin entete={ctx.entete} mois={mois} d={d} />
        <aside className="pa-cote" aria-label="Comment ce net est calculé">
          <section className="pa-sombre">
            <h2>Comment l'impôt est calculé</h2>
            <EtapesImpot d={d} bareme={bareme} />
          </section>
          <section className="pa-carte is-pad">
            <h2>Règles appliquées</h2>
            <p className="m-0 text-sm">
              {bareme ? (
                <>
                  Barème {d.bareme} : CNSS {pctCourt(bareme.cnssSalarieBp - bareme.fondsPerteEmploiBp)}
                  {bareme.fondsPerteEmploiBp ? ` + fonds ${pctCourt(bareme.fondsPerteEmploiBp)}` : ""}, IRPP en {bareme.tranches.length} tranches, CSS {pctCourt(bareme.cssBp)}
                  {bareme.cssSeuilExoneration !== null ? ` au-delà de ${enDinars(bareme.cssSeuilExoneration)} DT` : ""}.{" "}
                </>
              ) : null}
              {calcul.fige ? "Bulletin figé à la clôture. " : ""}
              <Link to="/paie/parametres">Voir les paramètres</Link>
            </p>
          </section>
          <section className="pa-liens">
            <button type="button" className="pa-liens__lien" onClick={() => void telechargerBulletins(ctx.entete, mois, lignes.map((l) => l.donnees))}>
              Imprimer les {lignes.length} bulletins (A4, un par page)
            </button>
            {calcul.fige ? (
              <button type="button" className="pa-liens__lien" onClick={() => void publier()}>
                {dossier.mois.publie ? "Retirer de l'espace de la société" : "Mettre à disposition de la société"}
              </button>
            ) : (
              <p className="pa-doux m-0">La mise à disposition de la société se fait après la clôture du mois.</p>
            )}
            {ligne.salarie ? (
              <button type="button" className="pa-liens__lien" onClick={() => setFicheOuverte(true)}>
                Fiche du salarié <small>{calcul.fige ? "changements au mois suivant" : "base, enfants, RIB"}</small>
              </button>
            ) : null}
          </section>
        </aside>
      </div>
      <DialogueSalarie societeId={societe.id} salarie={ligne.salarie} primes={ctx.dossier} ouvert={ficheOuverte} onOuvert={setFicheOuverte} onEnregistre={ctx.recharger} />
    </>
  );
}
