import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TableEnAttente } from "@/components/layout/tapis/Attente";
import { usePermissions } from "@/hooks/usePermissions";
import { totaliser } from "@/lib/paie/bulletin";
import { declarationMensuelle } from "@/lib/paie/declarations";
import { paieApi, PARAMETRES_DEFAUT, useBaremes, type DossierPaie, type Salarie } from "@/lib/paie/donnees";
import { calculerMois, controlerMois, decalerMois, libelleMois, majuscule, type LignePaie } from "@/lib/paie/mois";
import { telechargerJournalPdf, telechargerOrdreVirement } from "@/lib/paie/pdf";
import { enDinars } from "@/lib/paie/saisie";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useSocietes } from "@/store/data";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import type { ContextePaie } from "./contexte";
import { DialogueJournal, DialogueParametresSociete, DialogueSalarie } from "./Dialogues";
import { MaPaie } from "./MaPaie";
import { VueBulletin } from "./VueBulletin";
import { VueDeclarations } from "./VueDeclarations";
import { VuePrimes } from "./VuePrimes";
import { VueVariables } from "./VueVariables";
import { VueCalcul, VueCloture, VueControle, VueDeclarationMois } from "./VuesEtapes";
import { etatParcours, ParcoursMois } from "./Parcours";
import "@/components/layout/tapis/tapis.css";
import "./paie.css";

export type VuePaie = "mois" | "variables" | "calcul" | "controle" | "cloture" | "declaration" | "bulletin" | "declarations" | "primes";

const MOIS_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const moisCourant = () => new Date().toISOString().slice(0, 7);
const pct = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;

/** Fil d'Ariane du module : Paie › société › vue. */
export function FilPaie({ ctx, ici }: { ctx: Pick<ContextePaie, "societe" | "lien">; ici?: string }) {
  return (
    <nav className="pa-fil" aria-label="Fil d'Ariane">
      <Link to="/paie">Paie</Link>
      <span aria-hidden="true">›</span>
      {ici ? <Link to={ctx.lien()}>{ctx.societe.raisonSociale}</Link> : <span aria-current="page">{ctx.societe.raisonSociale}</span>}
      {ici ? (
        <>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{ici}</span>
        </>
      ) : null}
    </nav>
  );
}

/** Mois précédent, mois choisi, mois suivant. */
export function SelecteurMois({ mois, onMois }: { mois: string; onMois: (m: string) => void }) {
  return (
    <div className="pa-mois">
      <button type="button" className="pa-b is-nu is-carre" aria-label="Mois précédent" onClick={() => onMois(decalerMois(mois, -1))}>
        ‹
      </button>
      <label className="pa-mois__libelle">
        <span className="sr-only">Mois de paie</span>
        <input type="month" value={mois} onChange={(e) => MOIS_RE.test(e.target.value) && onMois(e.target.value)} />
      </label>
      <button type="button" className="pa-b is-nu is-carre" aria-label="Mois suivant" onClick={() => onMois(decalerMois(mois, 1))}>
        ›
      </button>
    </div>
  );
}

/**
 * La paie d'une société pour un mois (docs/paie/README.md) : salariés et bulletins, contrôles, clôture, documents et déclarations.
 * Un compte de société n'y voit que les mois clôturés et mis à sa disposition, en lecture seule (MaPaie).
 */
export function PaieSociete({ vue = "mois" }: { vue?: VuePaie }) {
  const { societeId = "", salarieId } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  const { canSeeSociete } = usePermissions();
  const societe = useSocietes().find((s) => s.id === societeId);
  const baremes = useBaremes();
  const moisParam = params.get("mois") ?? "";
  const mois = MOIS_RE.test(moisParam) ? moisParam : moisCourant();
  const [dossier, setDossier] = useState<DossierPaie | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const espaceSociete = session?.poste === "societe_employe";
  // Le responsable de la société saisit les variables (le délégué ne fait que lire) ; le reste de son espace est « Ma paie ».
  const saisieSociete = espaceSociete && !session?.delegue;
  const chargeDossier = !espaceSociete || (saisieSociete && (vue === "variables" || vue === "primes"));

  const charger = useCallback(async () => {
    if (!chargeDossier) return;
    try {
      setErreur(null);
      setDossier(await paieApi.dossier(societeId, mois));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Chargement impossible");
    }
  }, [societeId, mois, chargeDossier]);

  useEffect(() => {
    setDossier(null);
    void charger();
  }, [charger]);

  const lien = useCallback((v?: string, m: string = mois) => `/paie/${societeId}${v ? `/${v}` : ""}?mois=${m}`, [societeId, mois]);

  const calcul = useMemo(() => (dossier ? calculerMois(dossier, mois, baremes) : null), [dossier, mois, baremes]);
  const controle = useMemo(
    () => (dossier && calcul ? controlerMois(calcul, dossier.bulletinsPrecedent, dossier.mois.confirmations, decalerMois(mois, -1)) : null),
    [dossier, calcul, mois],
  );

  if (!societe) return canSeeSociete(societeId) ? <TableEnAttente /> : <Navigate to="/paie" replace />;
  if (espaceSociete && !chargeDossier) return vue === "mois" ? <MaPaie societe={societe} saisie={saisieSociete} /> : <Navigate to="/paie" replace />;
  if (erreur)
    return (
      <div className="tt pa">
        <div className="tt__large">
          <CoinEtats retour={{ libelle: "Paie", to: "/paie" }} />
          <p className="pa-vide" role="alert">
            {erreur}
          </p>
        </div>
      </div>
    );
  if (!dossier || !calcul || !controle) return <TableEnAttente />;

  const p = dossier.parametres ?? PARAMETRES_DEFAUT;
  const allerMois = (m: string) => {
    const suivant = new URLSearchParams(params);
    suivant.set("mois", m);
    setParams(suivant);
  };
  const ctx: ContextePaie = {
    societe,
    mois,
    dossier,
    calcul,
    controle,
    baremes,
    entete: { raisonSociale: societe.raisonSociale, adresse: societe.adresse, tva: societe.tva, cnss: p.cnssMatricule ? `${p.cnssMatricule}-${p.cnssCle}` : undefined },
    recharger: charger,
    lien,
    cabinet: !espaceSociete,
    allerMois,
  };

  let contenu: ReactNode;
  if (vue === "variables") contenu = <VueVariables ctx={ctx} />;
  else if (vue === "bulletin") contenu = <VueBulletin ctx={ctx} salarieId={salarieId ?? ""} onSalarie={(id) => navigate(lien(`bulletins/${id}`))} />;
  else if (vue === "declarations") contenu = <VueDeclarations ctx={ctx} />;
  else if (vue === "primes") contenu = <VuePrimes ctx={ctx} />;
  else if (vue === "calcul") contenu = <VueCalcul ctx={ctx} />;
  else if (vue === "controle") contenu = <VueControle ctx={ctx} />;
  else if (vue === "cloture") contenu = <VueCloture ctx={ctx} />;
  else if (vue === "declaration") contenu = <VueDeclarationMois ctx={ctx} />;
  else contenu = <VueMois ctx={ctx} onMois={allerMois} />;

  return (
    <div className="tt pa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Paie", to: "/paie" }} />
        {contenu}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

function sousTitre(l: LignePaie, smig: number | null): string {
  const d = l.donnees;
  const morceaux = [d.fonction];
  if (smig !== null && d.fiche.base === smig) morceaux.push("au SMIG");
  else if (d.fiche.enfants) morceaux.push(`${d.fiche.enfants} enfant${d.fiche.enfants > 1 ? "s" : ""}`);
  return morceaux.filter(Boolean).join(" · ");
}

function VueMois({ ctx, onMois }: { ctx: ContextePaie; onMois: (m: string) => void }) {
  const { isAdmin } = usePermissions();
  const { societe, mois, dossier, calcul, controle } = ctx;
  const [fiche, setFiche] = useState<{ ouvert: boolean; salarie: Salarie | null }>({ ouvert: false, salarie: null });
  const [parametresOuverts, setParametresOuverts] = useState(false);
  const [journalOuvert, setJournalOuvert] = useState(false);
  const [confirmation, setConfirmation] = useState<"cloture" | "reouverture" | null>(null);
  const lignes = calcul.lignes;
  const donnees = lignes.map((l) => l.donnees);
  const t = totaliser(donnees.map((d) => d.bulletin));
  const fige = calcul.fige;
  const nomMois = libelleMois(mois, false);
  const p = dossier.parametres ?? PARAMETRES_DEFAUT;
  const bareme = calcul.bareme;
  const pointsParSalarie = new Map(controle.points.map((pt) => [pt.salarieId, pt]));
  const parcours = etatParcours(ctx);
  const { etapes, courante } = parcours;
  const rangCourant = etapes.findIndex((e) => e.cle === courante);

  async function confirmer(salarieId: string) {
    try {
      await paieApi.confirmer(societe.id, mois, salarieId);
      await ctx.recharger();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confirmation impossible");
    }
  }

  async function publier(publie: boolean) {
    try {
      await paieApi.publier(societe.id, mois, publie);
      toast.success(publie ? "Paie mise à disposition de la société" : "Paie retirée de l'espace de la société");
      await ctx.recharger();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action impossible");
    }
  }

  const etatLigne = (l: LignePaie) => {
    if (fige) return <span className="pa-pastille is-vert">Clôturé</span>;
    const pt = pointsParSalarie.get(l.salarieId);
    if (pt && !pt.confirme) return <span className="pa-pastille is-ambre">{pt.type === "smig" ? "Sous le SMIG" : pt.type === "complement" ? "Complément à 0" : majuscule(pt.texte.split(" sur ")[0])}</span>;
    if (pt?.confirme) return <span className="pa-pastille is-vert">Confirmé</span>;
    return <span className="pa-pastille is-vert">Calculé</span>;
  };

  const peutCloturer = !fige && lignes.length > 0 && controle.aVoir === 0 && Boolean(bareme);
  const sansBareme = !bareme;

  // Ce qu'il reste à faire pour passer à l'étape suivante, et le bouton qui mène à sa page.
  const sansVariables = lignes.filter((l) => !l.variablesSaisies).length;
  let consigne: ReactNode = null;
  let action: ReactNode = null;
  if (courante === "variables" || courante === "calcul") {
    if (!lignes.length) {
      consigne = sansBareme ? "Aucun barème ne couvre ce mois." : `Ajoutez les salariés actifs en ${nomMois} pour commencer.`;
      action = sansBareme ? null : (
        <button type="button" className="pa-cb is-plein" onClick={() => setFiche({ ouvert: true, salarie: null })}>
          + Salarié
        </button>
      );
    } else {
      consigne = `Saisissez les variables de ${sansVariables} salarié${sansVariables > 1 ? "s" : ""} sur ${lignes.length} : jours, heures supplémentaires, primes et avances. Le calcul suit aussitôt.`;
      action = (
        <Link className="pa-cb is-plein" to={ctx.lien("variables")}>
          Saisir les variables
        </Link>
      );
    }
  } else if (courante === "controle") {
    consigne = `${controle.aVoir} point${controle.aVoir > 1 ? "s" : ""} à corriger ou confirmer avant de clôturer.`;
    action = (
      <Link className="pa-cb is-plein" to={ctx.lien("controle")}>
        Voir les points
      </Link>
    );
  } else if (courante === "cloture") {
    consigne = sansBareme
      ? "Aucun barème ne couvre ce mois : la clôture attend qu'un barème soit défini."
      : `Contrôle terminé. Clôturez pour figer les ${lignes.length} bulletins (net à virer ${enDinars(t.netAPayer)} DT).`;
    action = (
      <Link className="pa-cb is-plein" to={ctx.lien("cloture")}>
        Aller à la clôture
      </Link>
    );
  } else if (courante === "declaration") {
    consigne = `Mois clôturé. Déposez la déclaration mensuelle : ${enDinars(declarationMensuelle(t).total)} DT à payer.`;
    action = (
      <Link className="pa-cb is-plein" to={ctx.lien("declaration")}>
        Ouvrir la déclaration
      </Link>
    );
  }

  return (
    <>
      <FilPaie ctx={ctx} />
      <header className="pa-tete">
        <div>
          <h1>Paie de {libelleMois(mois)}</h1>
          <p>
            {societe.raisonSociale} · {lignes.length} salarié{lignes.length > 1 ? "s" : ""}
            {bareme ? ` · barème ${bareme.annee} appliqué` : " · aucun barème pour ce mois"}
            {fige ? ` · clôturé${dossier.mois.cloturePar ? ` par ${dossier.mois.cloturePar}` : ""}` : ""}
          </p>
        </div>
        <SelecteurMois mois={mois} onMois={onMois} />
      </header>

      <ParcoursMois ctx={ctx} parcours={parcours}>
        <div className="pa-parcours__suite" aria-live="polite">
          {courante ? (
            <>
              <p>
                <small>
                  Étape {rangCourant + 1} sur {etapes.length} · {etapes[rangCourant].titre}
                </small>
                {consigne}
              </p>
              {action}
            </>
          ) : (
            <>
              <p>
                <small>Les {etapes.length} étapes sont faites</small>
                Paie de {libelleMois(mois)} terminée : bulletins figés et déclaration mensuelle déposée.
                {dossier.mois.publie ? " La société voit ses bulletins." : ""}
              </p>
              {!dossier.mois.publie ? (
                <button type="button" className="pa-cb is-plein" onClick={() => void publier(true)}>
                  Mettre à disposition de la société
                </button>
              ) : null}
            </>
          )}
        </div>
      </ParcoursMois>

      <div className="pa-corps">
        <section className="pa-principal pa-carte pa-large" aria-label="Salariés du mois">
          <header className="pa-carte__tete">
            <h2>Salariés</h2>
            <div className="pa-actions">
              <button type="button" className="pa-cb" onClick={() => setParametresOuverts(true)}>
                Paramètres employeur
              </button>
              <Link className="pa-cb" to={ctx.lien("primes")}>
                Primes de la société
              </Link>
              <button type="button" className="pa-cb" onClick={() => setFiche({ ouvert: true, salarie: null })}>
                + Salarié
              </button>
              {!fige ? (
                <Link className="pa-cb is-plein" to={ctx.lien("variables")}>
                  Saisir les variables
                </Link>
              ) : null}
            </div>
          </header>
          {lignes.length === 0 ? (
            <p className="pa-note is-pied">{sansBareme ? "Aucun barème n'est disponible pour ce mois (les barèmes commencent en 2022)." : fige ? "Aucun bulletin pour ce mois." : "Aucun salarié pour ce mois. Ajoutez la fiche du premier salarié."}</p>
          ) : (
            <>
              <div className="pa-defile">
                <table className="pa-table">
                  <thead>
                    <tr>
                      <th scope="col" className="is-g" style={{ width: "26%" }}>
                        Salarié
                      </th>
                      <th scope="col">Brut</th>
                      <th scope="col">{bareme?.fondsPerteEmploiBp ? "CNSS + fonds" : "CNSS"}</th>
                      <th scope="col">IRPP</th>
                      <th scope="col">CSS</th>
                      <th scope="col">Retenues</th>
                      <th scope="col">Net à payer</th>
                      <th scope="col" className="is-g">
                        État
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((l) => {
                      const b = l.donnees.bulletin;
                      return (
                        <tr key={l.salarieId}>
                          <th scope="row" className="is-g">
                            <Link to={ctx.lien(`bulletins/${l.salarieId}`)}>{l.donnees.nom}</Link>
                            <small>{sousTitre(l, controle.smig) || " "}</small>
                          </th>
                          <td>{enDinars(b.brut)}</td>
                          <td>{enDinars(b.cnss + b.fonds)}</td>
                          <td>{enDinars(b.irpp)}</td>
                          <td>{enDinars(b.css)}</td>
                          <td>{enDinars(b.avance)}</td>
                          <td className="is-fort">{enDinars(b.netAPayer)}</td>
                          <td className="is-g">{etatLigne(l)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" className="is-g">
                        Total
                      </th>
                      <td>{enDinars(t.brut)}</td>
                      <td>{enDinars(t.cnss + t.fonds)}</td>
                      <td>{enDinars(t.irpp)}</td>
                      <td>{enDinars(t.css)}</td>
                      <td>{enDinars(t.avance)}</td>
                      <td>{enDinars(t.netAPayer)}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
              {bareme ? (
                <p className="pa-note is-pied">
                  Montants en dinars. CNSS salarié {pct(bareme.cnssSalarieBp)}
                  {bareme.fondsPerteEmploiBp
                    ? `, dont fonds d'assurance perte d'emploi ${pct(bareme.fondsPerteEmploiBp)} sur une ligne à part dans le bulletin`
                    : ", fonds d'assurance perte d'emploi compris"}
                  .
                </p>
              ) : null}
            </>
          )}
        </section>

        <aside className="pa-cote" aria-label="Synthèse du mois">
          <section className="pa-sombre">
            <h2>Ce mois</h2>
            <dl className="pa-dl">
              <dt>Masse salariale brute</dt>
              <dd>{enDinars(t.brut)}</dd>
              <dt>Net à virer</dt>
              <dd>{enDinars(t.netAPayer)}</dd>
              <dt className="pa-large">Charges patronales</dt>
              <dd className="pa-large">{enDinars(t.chargesPatronales)}</dd>
              <dt className="is-fort">Coût employeur</dt>
              <dd className="is-fort">{enDinars(t.coutEmployeur)}</dd>
            </dl>
            {bareme ? (
              <p className="pa-note pa-large mt-2.5">
                CNSS {pct(bareme.cnssPatronaleBp - bareme.fondsPerteEmploiBp)}
                {bareme.fondsPerteEmploiBp ? `, fonds ${pct(bareme.fondsPerteEmploiBp)}` : ""}, accident du travail {pct(p.tauxAtBp)}, TFP {pct(p.tauxTfpBp)}, FOPROLOS {pct(p.tauxFoprolosBp)}.
              </p>
            ) : null}
          </section>

          {!fige && lignes.length > 0 ? (
            <section id="pa-controle" className="pa-carte is-pad" aria-label="Contrôle">
              <h2>Contrôle</h2>
              <ul className="pa-controle">
                {controle.sousSmig === 0 ? (
                  <li>
                    <span aria-hidden="true" className="pa-controle__signe is-ok">
                      ✓
                    </span>
                    <span>{controle.smig !== null ? `Aucun salaire sous le SMIG (${enDinars(controle.smig)} DT, régime 48 h)` : "SMIG non connu pour ce barème : contrôle sauté"}</span>
                  </li>
                ) : null}
                <li>
                  <span aria-hidden="true" className={cn("pa-controle__signe", controle.identifiantsManquants.length ? "is-alerte" : "is-ok")}>
                    {controle.identifiantsManquants.length ? "!" : "✓"}
                  </span>
                  <span>
                    {controle.identifiantsManquants.length
                      ? `N° CNSS ou CIN à compléter : ${controle.identifiantsManquants.join(", ")} (nécessaire au fichier CNSS)`
                      : `N° CNSS et CIN renseignés pour ${lignes.length === 1 ? "le salarié" : `les ${lignes.length} salariés`}`}
                  </span>
                </li>
                {controle.points.map((pt) => (
                  <li key={pt.salarieId + pt.type}>
                    <span aria-hidden="true" className={cn("pa-controle__signe", pt.confirme ? "is-ok" : "is-alerte")}>
                      {pt.confirme ? "✓" : "!"}
                    </span>
                    <span>
                      <b>{pt.nom}</b> : {pt.texte}.{" "}
                      {pt.confirme ? (
                        "Confirmé."
                      ) : (
                        <button type="button" className="pa-lien" onClick={() => void confirmer(pt.salarieId)}>
                          Confirmer
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <h2 className="pa-mobile m-0 text-[22px] text-[color:var(--tt-fort)]">Salariés</h2>
          <ul className="pa-liste pa-mobile" aria-label="Salariés du mois">
            {lignes.map((l) => {
              const pt = pointsParSalarie.get(l.salarieId);
              const b = l.donnees.bulletin;
              return (
                <li key={l.salarieId}>
                  <Link to={ctx.lien(`bulletins/${l.salarieId}`)}>
                    <span className="pa-liste__l1">
                      <b>{l.donnees.nom}</b>
                      <b>{enDinars(b.netAPayer)}</b>
                    </span>
                    <small className="pa-liste__l2">
                      <span>
                        {[l.donnees.fonction, pt && !pt.confirme ? `${pt.texte.split(" (")[0]} à confirmer` : b.avance ? `avance ${enDinars(b.avance)}` : `brut ${enDinars(b.brut)}`].filter(Boolean).join(" · ")}
                      </span>
                      <span>net à payer</span>
                    </small>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="pa-actions pa-mobile">
            <button type="button" className="pa-b" onClick={() => setFiche({ ouvert: true, salarie: null })}>
              + Salarié
            </button>
            {!fige ? (
              <Link className="pa-b" to={ctx.lien("variables")}>
                Saisir les variables
              </Link>
            ) : null}
            <button type="button" className="pa-b" onClick={() => setParametresOuverts(true)}>
              Paramètres employeur
            </button>
          </div>

          <section className="pa-liens" aria-label="Documents du mois">
            {lignes.length ? (
              <Link to={ctx.lien(`bulletins/${lignes[0].salarieId}`)}>
                Bulletins A4 <small>{lignes.length} PDF</small>
              </Link>
            ) : null}
            <button type="button" className="pa-liens__lien" disabled={!lignes.length} onClick={() => setJournalOuvert(true)}>
              Journal de paie <small>écriture équilibrée</small>
            </button>
            <button type="button" className="pa-liens__lien" disabled={!lignes.length} onClick={() => void telechargerOrdreVirement(ctx.entete, mois, donnees)}>
              Ordre de virement{" "}
              <small>
                {donnees.filter((d) => d.rib).length} RIB · {enDinars(t.netAPayer)}
              </small>
            </button>
            {fige ? (
              <>
                <Link to={ctx.lien("declarations")}>
                  Déclarations <small>à payer {enDinars(declarationMensuelle(t).total)}</small>
                </Link>
                <button type="button" className="pa-gros" onClick={() => void publier(!dossier.mois.publie)}>
                  {dossier.mois.publie ? "Retirer de l'espace de la société" : "Mettre à disposition de la société"}
                </button>
                {isAdmin ? (
                  <button type="button" className="pa-b is-nu" onClick={() => setConfirmation("reouverture")}>
                    Rouvrir {nomMois}
                  </button>
                ) : null}
                <p className="pa-doux m-0">
                  {dossier.mois.publie ? "Visible par la société, en lecture seule." : "La société ne voit pas encore ce mois."} Un mois clôturé n'est plus recalculé, même si un paramètre
                  change.
                </p>
              </>
            ) : (
              <>
                <button type="button" className="pa-gros" disabled={!peutCloturer} onClick={() => setConfirmation("cloture")}>
                  Clôturer {nomMois}
                </button>
                <p className="pa-doux m-0">
                  {controle.aVoir ? "Confirmez les points du contrôle avant de clôturer. " : ""}Un mois clôturé n'est plus recalculé, même si un paramètre change.
                </p>
              </>
            )}
          </section>
        </aside>
      </div>

      <DialogueSalarie societeId={societe.id} salarie={fiche.salarie} primes={ctx.dossier} ouvert={fiche.ouvert} onOuvert={(o) => setFiche((f) => ({ ...f, ouvert: o }))} onEnregistre={ctx.recharger} />
      <DialogueParametresSociete societeId={societe.id} parametres={p} ouvert={parametresOuverts} onOuvert={setParametresOuverts} onEnregistre={ctx.recharger} />
      <DialogueJournal
        titre={libelleMois(mois)}
        bulletins={donnees}
        ouvert={journalOuvert}
        onOuvert={setJournalOuvert}
        onPdf={() => void telechargerJournalPdf(ctx.entete, mois, donnees)}
        nomFichier={`journal_paie_${mois}`}
      />
      <ConfirmDialog
        open={confirmation === "cloture"}
        onOpenChange={(o) => !o && setConfirmation(null)}
        title={`Clôturer la paie de ${libelleMois(mois)} ?`}
        description={`Les ${lignes.length} bulletins sont figés tels qu'affichés (net à virer ${enDinars(t.netAPayer)} DT). Ils ne seront plus recalculés, même si un paramètre change.`}
        confirmLabel="Clôturer"
        onConfirm={async () => {
          await paieApi.cloturer(
            societe.id,
            mois,
            lignes.map((l) => ({ salarieId: l.salarieId, donnees: l.donnees })),
          );
          toast.success(`Paie de ${libelleMois(mois)} clôturée`);
          await ctx.recharger();
        }}
      />
      <ConfirmDialog
        open={confirmation === "reouverture"}
        onOpenChange={(o) => !o && setConfirmation(null)}
        title={`Rouvrir la paie de ${libelleMois(mois)} ?`}
        description="Les bulletins figés sont retirés et le mois est recalculé avec les paramètres actuels. La société ne le voit plus jusqu'à la prochaine mise à disposition."
        confirmLabel="Rouvrir"
        destructive
        onConfirm={async () => {
          await paieApi.rouvrir(societe.id, mois);
          toast.success(`Paie de ${libelleMois(mois)} rouverte`);
          await ctx.recharger();
        }}
      />
    </>
  );
}
