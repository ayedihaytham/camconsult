import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { totaliser } from "@/lib/paie/bulletin";
import { declarationMensuelle } from "@/lib/paie/declarations";
import { nomComplet, paieApi, PARAMETRES_DEFAUT, type BulletinFige, type DossierPaie, type EtatMois, type ParametresSociete } from "@/lib/paie/donnees";
import { actifDansMois, decalerMois, libelleMois, majuscule } from "@/lib/paie/mois";
import { telechargerBulletins, telechargerJournalPdf, telechargerOrdreVirement, telechargerRecapMensuelle } from "@/lib/paie/pdf";
import { enDinars } from "@/lib/paie/saisie";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import type { Societe } from "@/types";
import { DialogueSalarie } from "./Dialogues";
import { SelecteurMois } from "./PaieSociete";
import "@/components/layout/tapis/tapis.css";
import "./paie.css";

const pct = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const ABREGES = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
/** « Déc. 2026 ». */
const court = (mois: string) => `${ABREGES[Number(mois.slice(5, 7)) - 1] ?? majuscule(libelleMois(mois, false))} ${mois.slice(0, 4)}`;

/**
 * Les salariés de la société (responsable de la société) : il ne fait qu'en ajouter (décision du 18/12/2026). Le cabinet complète les
 * fiches, saisit les variables, calcule, clôture et déclare.
 */
function SalariesSociete({ societe }: { societe: Societe }) {
  const [mois, setMois] = useState(() => new Date().toISOString().slice(0, 7));
  const [dossier, setDossier] = useState<DossierPaie | null>(null);
  const [ajout, setAjout] = useState(false);

  const charger = useCallback(async () => {
    try {
      setDossier(await paieApi.dossier(societe.id, mois));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Chargement impossible");
    }
  }, [societe.id, mois]);

  useEffect(() => {
    setDossier(null);
    void charger();
  }, [charger]);

  const salaries = (dossier?.salaries ?? []).filter((s) => actifDansMois(s, mois));

  return (
    <section className="pa-corps" aria-label="Salariés de la société">
      <div className="pa-principal pa-carte">
        <header className="pa-carte__tete">
          <h2>Salariés en {libelleMois(mois)}</h2>
          <div className="pa-actions">
            <button type="button" className="pa-cb is-plein" onClick={() => setAjout(true)}>
              + Salarié
            </button>
          </div>
        </header>
        {!dossier ? null : salaries.length === 0 ? (
          <p className="pa-note is-pied">Aucun salarié pour ce mois.</p>
        ) : (
          <div className="pa-defile">
            <table className="pa-table">
              <thead>
                <tr>
                  <th scope="col" className="is-g">
                    Salarié
                  </th>
                  <th scope="col" className="is-g pa-large-cellule">
                    Fonction
                  </th>
                  <th scope="col">Salaire de base</th>
                </tr>
              </thead>
              <tbody>
                {salaries.map((s) => (
                  <tr key={s.id}>
                    <th scope="row" className="is-g">
                      {nomComplet(s)}
                      {s.fonction ? <small className="pa-mobile">{s.fonction}</small> : null}
                    </th>
                    <td className="is-g pa-large-cellule">{s.fonction || "—"}</td>
                    <td>{enDinars(s.base)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <aside className="pa-cote">
        <SelecteurMois mois={mois} onMois={setMois} />
      </aside>
      <DialogueSalarie societeId={societe.id} salarie={null} primes={dossier ?? undefined} ouvert={ajout} onOuvert={setAjout} onEnregistre={charger} />
    </section>
  );
}

/** « Ma paie » : le compte de la société voit, en lecture seule, les mois clôturés et mis à sa disposition par le cabinet ; son
 * responsable y ajoute aussi les salariés. */
export function MaPaie({ societe, saisie = false }: { societe: Societe; saisie?: boolean }) {
  const aujourdhui = new Date().toISOString().slice(0, 7);
  const [donnees, setDonnees] = useState<{ mois: EtatMois[]; bulletins: BulletinFige[] } | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [salarieId, setSalarieId] = useState<string | null>(null);
  const [parametres, setParametres] = useState<ParametresSociete>(PARAMETRES_DEFAUT);

  useEffect(() => {
    let actif = true;
    paieApi
      .periode(societe.id, decalerMois(aujourdhui, -23), aujourdhui)
      .then((r) => actif && setDonnees(r))
      .catch((e) => toast.error(e instanceof Error ? e.message : "Chargement impossible"));
    return () => {
      actif = false;
    };
  }, [societe.id, aujourdhui]);

  const moisDispo = useMemo(() => (donnees?.mois ?? []).map((m) => m.mois).sort().reverse(), [donnees]);
  const mois = choisi ?? moisDispo[0] ?? null;

  useEffect(() => {
    if (!mois) return;
    let actif = true;
    paieApi
      .dossier(societe.id, mois)
      .then((d) => actif && d.parametres && setParametres(d.parametres))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [societe.id, mois]);

  const bulletins = useMemo(
    () => (donnees?.bulletins ?? []).filter((b) => b.mois === mois).sort((a, b) => a.donnees.nom.localeCompare(b.donnees.nom, "fr")),
    [donnees, mois],
  );
  const courant = bulletins.find((b) => b.salarieId === salarieId) ?? bulletins[0];
  const t = totaliser(bulletins.map((b) => b.donnees.bulletin));
  const entete = { raisonSociale: societe.raisonSociale, adresse: societe.adresse, tva: societe.tva, cnss: parametres.cnssMatricule ? `${parametres.cnssMatricule}-${parametres.cnssCle}` : undefined };
  const toutes = bulletins.map((b) => b.donnees);

  return (
    <div className="tt pa">
      <div className="tt__large pa-verre-cartes">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <p className="pa-surtitre">{saisie ? "Compte de la société · vous ajoutez les salariés" : "Compte de la société · lecture seule"}</p>
        <header className="pa-tete">
          <div>
            <h1>Ma paie</h1>
            <p>{societe.raisonSociale} · préparée par le cabinet</p>
          </div>
        </header>

        {saisie ? <SalariesSociete societe={societe} /> : null}
        {saisie ? <h2 className="m-0 text-[28px] text-[color:var(--tt-fort)]">Bulletins mis à disposition</h2> : null}

        {!donnees ? null : moisDispo.length === 0 ? (
          <p className="pa-vide">Aucune paie n'est encore à votre disposition. Le cabinet la publie ici une fois le mois clôturé.</p>
        ) : (
          <>
            <div className="pa-puces" role="group" aria-label="Mois">
              {moisDispo.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={m === mois}
                  onClick={() => {
                    setChoisi(m);
                    setSalarieId(null);
                  }}
                >
                  {court(m)}
                </button>
              ))}
            </div>

            <div className="pa-corps">
              {courant ? (
                <section className="pa-carte is-pad pa-principal" aria-label={`Bulletin de ${courant.donnees.nom}`}>
                  <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="m-0">{courant.donnees.nom}</h2>
                    <span className="pa-note">{courant.donnees.fonction}</span>
                  </div>
                  <dl className="pa-detail">
                    {courant.donnees.bulletin.lignes
                      .filter((l) => l.cle !== "imposable")
                      .map((l) => {
                        const taux = l.tauxBp !== undefined && l.retenue !== undefined && l.cle !== "css" ? ` ${pct(l.tauxBp)}` : l.cle === "css" && l.tauxBp ? ` ${pct(l.tauxBp)}` : "";
                        const libelle = l.cle === "cnss" ? "CNSS" : l.cle === "irpp" ? "IRPP" : l.cle === "css" ? "CSS" : l.cle === "fonds" ? "Fonds perte d'emploi" : l.libelle;
                        return (
                          <div key={l.cle} className="contents">
                            <dt className={l.total ? "is-total" : undefined}>
                              {libelle}
                              {taux}
                            </dt>
                            <dd className={l.total ? "is-total" : undefined}>{l.retenue !== undefined ? `− ${enDinars(l.retenue)}` : enDinars(l.gain ?? 0)}</dd>
                          </div>
                        );
                      })}
                  </dl>
                  <div className="pa-net">
                    <b>Net à payer</b>
                    <b>{enDinars(courant.donnees.bulletin.netAPayer)}</b>
                  </div>
                  <button type="button" className="pa-cb is-plein mt-4 w-full" onClick={() => mois && void telechargerBulletins(entete, mois, [courant.donnees])}>
                    Télécharger le bulletin A4
                  </button>
                </section>
              ) : null}

              <aside className="pa-cote">
                {bulletins.length > 1 ? (
                  <>
                    <h2 className="m-0 text-[20px] text-[color:var(--tt-fort)]">Les autres bulletins</h2>
                    <ul className="pa-liste">
                      {bulletins
                        .filter((b) => b !== courant)
                        .map((b) => (
                          <li key={b.salarieId}>
                            <button type="button" onClick={() => setSalarieId(b.salarieId)}>
                              <span className="pa-liste__l1">
                                <span>{b.donnees.nom}</span>
                                <b>{enDinars(b.donnees.bulletin.netAPayer)}</b>
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                  </>
                ) : null}
                <h2 className="m-0 text-[20px] text-[color:var(--tt-fort)]">Documents du mois</h2>
                <div className="pa-liens">
                  <button type="button" className="pa-liens__lien" onClick={() => mois && void telechargerBulletins(entete, mois, toutes)}>
                    Tous les bulletins <small>{toutes.length} · A4</small>
                  </button>
                  <button type="button" className="pa-liens__lien" onClick={() => mois && void telechargerOrdreVirement(entete, mois, toutes)}>
                    Ordre de virement <small>{enDinars(t.netAPayer)}</small>
                  </button>
                  <button type="button" className="pa-liens__lien" onClick={() => mois && void telechargerJournalPdf(entete, mois, toutes)}>
                    Journal de paie
                  </button>
                  <button type="button" className="pa-liens__lien" onClick={() => mois && void telechargerRecapMensuelle(entete, mois, t, parametres)}>
                    Déclarations <small>à payer {enDinars(declarationMensuelle(t).total)}</small>
                  </button>
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
