import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { usePermissions } from "@/hooks/usePermissions";
import { totaliser, variationNet } from "@/lib/paie/bulletin";
import { declarationMensuelle, echeanceAnnuelle, echeanceCnss, echeanceMensuelle, moisDuTrimestre, trimestreDuMois } from "@/lib/paie/declarations";
import { paieApi, PARAMETRES_DEFAUT, type Declaration, type EtatMois, type Salarie } from "@/lib/paie/donnees";
import { decalerMois, libelleMois, majuscule, type LignePaie } from "@/lib/paie/mois";
import { telechargerJournalPdf, telechargerOrdreVirement, telechargerRecapMensuelle } from "@/lib/paie/pdf";
import { enDinars } from "@/lib/paie/saisie";
import { cn } from "@/lib/utils";
import type { ContextePaie } from "./contexte";
import { DialogueDepot, DialogueJournal, DialogueSalarie } from "./Dialogues";
import { AideEtape, Continuer, etatParcours, PageEtape, PiedEtape } from "./Parcours";

const pct = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
const identifiantsIncomplets = (l: LignePaie) => l.donnees.cnssMatricule.length !== 8 || l.donnees.cnssCle.length !== 2 || l.donnees.cin.length !== 8;

// ---------------------------------------------------------------------------------------------------------------------------------
// Étape 2 · Calcul

export function VueCalcul({ ctx }: { ctx: ContextePaie }) {
  const parcours = etatParcours(ctx);
  const { calcul, controle, dossier, mois } = ctx;
  const lignes = calcul.lignes;
  const bareme = calcul.bareme;
  const t = totaliser(lignes.map((l) => l.donnees.bulletin));
  const avant = new Map(dossier.bulletinsPrecedent.map((b) => [b.salarieId, b.donnees.bulletin.netAPayer]));
  const precedent = libelleMois(decalerMois(mois, -1), false);
  const ecarts = controle.points.filter((p) => p.type === "variation").length;
  const statut = lignes.length
    ? `${pluriel(lignes.length, "bulletin")} ${calcul.fige ? "figés" : "calculés"}${controle.aVoir && !calcul.fige ? ` · ${pluriel(controle.aVoir, "point")} à vérifier` : ""}`
    : "Aucun bulletin : saisissez d'abord les variables";

  return (
    <PageEtape
      ctx={ctx}
      parcours={parcours}
      cle="calcul"
      titre="Calcul des bulletins"
      outils={<span className="pa-etape__compte">{calcul.fige ? "Bulletins figés à la clôture" : "Calculé avec les variables enregistrées"}</span>}
      aide={
        <>
          <section className="pa-sombre">
            <h2>Ce mois</h2>
            <dl className="pa-dl">
              <dt>Masse salariale brute</dt>
              <dd>{enDinars(t.brut)}</dd>
              <dt>Net à virer</dt>
              <dd>{enDinars(t.netAPayer)}</dd>
              <dt>Charges patronales</dt>
              <dd>{enDinars(t.chargesPatronales)}</dd>
              <dt className="is-fort">Coût employeur</dt>
              <dd className="is-fort">{enDinars(t.coutEmployeur)}</dd>
            </dl>
          </section>
          <section className="pa-sombre pa-aide">
            <h2>Comment c'est calculé</h2>
            <ol>
              <li>Brut = base + transport + primes + heures supplémentaires.</li>
              <li>CNSS salarié {bareme ? pct(bareme.cnssSalarieBp) : ""} du brut.</li>
              <li>IRPP : barème {bareme?.annee ?? ""} sur l'imposable annualisé, divisé par 12.</li>
              <li>CSS sur le revenu imposable.</li>
            </ol>
          </section>
        </>
      }
      pied={
        <PiedEtape retour={{ to: ctx.lien("variables"), libelle: "Retour : Variables" }} statut={statut}>
          <Continuer to={ctx.lien("controle")} libelle="Continuer : Contrôle" bloque={!lignes.length} />
        </PiedEtape>
      }
    >
      {lignes.length === 0 ? (
        <p className="pa-note is-pied">{bareme ? "Aucun salarié pour ce mois." : "Aucun barème n'est disponible pour ce mois (les barèmes commencent en 2022)."}</p>
      ) : (
        <>
          <div className="pa-defile pa-large">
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
                  <th scope="col">Vs {precedent}</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l) => {
                  const b = l.donnees.bulletin;
                  const v = variationNet(b.netAPayer, avant.get(l.salarieId));
                  return (
                    <tr key={l.salarieId}>
                      <th scope="row" className="is-g">
                        <Link to={ctx.lien(`bulletins/${l.salarieId}`)}>{l.donnees.nom}</Link>
                        <small>{l.donnees.fonction || " "}</small>
                      </th>
                      <td>{enDinars(b.brut)}</td>
                      <td>{enDinars(b.cnss + b.fonds)}</td>
                      <td>{enDinars(b.irpp)}</td>
                      <td>{enDinars(b.css)}</td>
                      <td>{enDinars(b.avance)}</td>
                      <td className="is-fort">{enDinars(b.netAPayer)}</td>
                      <td>
                        {v === null ? (
                          <span className="pa-doux">—</span>
                        ) : Math.abs(v) > 5 ? (
                          <span className="pa-pastille is-ambre">
                            {v > 0 ? "+" : "−"}
                            {Math.abs(v)} %
                          </span>
                        ) : (
                          <span className="pa-etape__compte">
                            {v > 0 ? "+" : v < 0 ? "−" : ""}
                            {Math.abs(v)} %
                          </span>
                        )}
                      </td>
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
          <ul className="pa-lignes pa-mobile">
            {lignes.map((l) => (
              <li key={l.salarieId}>
                <Link to={ctx.lien(`bulletins/${l.salarieId}`)}>
                  <span>
                    <b>{l.donnees.nom}</b>
                    <small>brut {enDinars(l.donnees.bulletin.brut)}</small>
                  </span>
                  <b>{enDinars(l.donnees.bulletin.netAPayer)}</b>
                </Link>
              </li>
            ))}
          </ul>
          <p className="pa-note is-pied">
            Montants en dinars. Cliquez sur un salarié pour ouvrir son bulletin et le détail de l'impôt.
            {ecarts ? ` ${pluriel(ecarts, "écart")} de plus de 5 % sur ${precedent}, à voir au contrôle.` : ""}
          </p>
        </>
      )}
    </PageEtape>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Étape 3 · Contrôle

export function VueControle({ ctx }: { ctx: ContextePaie }) {
  const parcours = etatParcours(ctx);
  const { calcul, controle, societe, mois } = ctx;
  const [fiche, setFiche] = useState<Salarie | null>(null);
  const lignes = calcul.lignes;
  const parId = new Map(lignes.map((l) => [l.salarieId, l]));
  const smig = controle.points.filter((p) => p.type === "smig");
  const ecarts = controle.points.filter((p) => p.type === "variation" || p.type === "complement");
  const incomplets = lignes.filter(identifiantsIncomplets);
  const traites = controle.points.filter((p) => p.confirme).length;
  const total = controle.points.length;

  async function confirmer(salarieId: string) {
    try {
      await paieApi.confirmer(societe.id, mois, salarieId);
      await ctx.recharger();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Confirmation impossible");
    }
  }

  const carte = (pt: (typeof controle.points)[number], grave: boolean) => {
    const salarie = parId.get(pt.salarieId)?.salarie ?? null;
    return (
      <li key={pt.salarieId + pt.type} className={cn("pa-point", pt.confirme ? "is-ok" : grave ? "is-grave" : "is-ecart")}>
        <span className="pa-point__signe" aria-hidden="true">
          {pt.confirme ? "✓" : "!"}
        </span>
        <div className="pa-point__texte">
          <b>
            {pt.nom} : {pt.texte}
          </b>
          <small>{pt.confirme ? "Confirmé : ce montant est voulu." : grave ? "Mettez la fiche à jour, ou confirmez si c'est voulu." : "Vérifiez le bulletin, puis confirmez."}</small>
        </div>
        <div className="pa-actions">
          {(pt.type === "smig" || pt.type === "complement") && salarie ? (
            <button type="button" className="pa-cb" onClick={() => setFiche(salarie)}>
              Ouvrir la fiche
            </button>
          ) : (
            <Link className="pa-cb" to={ctx.lien(`bulletins/${pt.salarieId}`)}>
              Voir le bulletin
            </Link>
          )}
          {pt.confirme ? (
            <span className="pa-pastille is-vert self-center">Confirmé</span>
          ) : (
            <button type="button" className="pa-cb is-plein" onClick={() => void confirmer(pt.salarieId)}>
              Confirmer
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <PageEtape
      ctx={ctx}
      parcours={parcours}
      cle="controle"
      titre="Contrôle avant clôture"
      outils={
        total && !calcul.fige ? (
          <div className="pa-avance">
            <span>
              {traites} sur {pluriel(total, "point")} traité{total > 1 ? "s" : ""}
            </span>
            <span className="pa-avance__barre" aria-hidden="true">
              <span style={{ width: `${(traites / total) * 100}%` }} />
            </span>
          </div>
        ) : null
      }
      aide={
        <AideEtape
          gestes={[
            "Lisez chaque point : ouvrez la fiche ou le bulletin au besoin.",
            "Corrigez la fiche ou les variables, ou confirmez que c'est voulu.",
            "Quand tous les points sont traités, la clôture s'ouvre.",
          ]}
        >
          Un écart est signalé quand le net varie de plus de 5 % sur le mois d'avant. Le SMIG est vérifié pour le régime de 48 heures. Les n° CNSS et CIN
          manquants ne bloquent pas la clôture, mais le fichier de la CNSS les exige.
        </AideEtape>
      }
      pied={
        <PiedEtape
          retour={{ to: ctx.lien("calcul"), libelle: "Retour : Calcul" }}
          statut={
            calcul.fige
              ? "Mois clôturé : le contrôle a été fait avant la clôture"
              : controle.aVoir
                ? `Encore ${pluriel(controle.aVoir, "point")} à traiter avant la clôture`
                : lignes.length
                  ? "Tous les points sont traités : la clôture est prête"
                  : "Aucun bulletin à contrôler"
          }
        >
          <Continuer to={ctx.lien("cloture")} libelle="Continuer : Clôture" bloque={!calcul.fige && (controle.aVoir > 0 || !lignes.length)} />
        </PiedEtape>
      }
    >
      <div className="pa-etape__corps">
        {calcul.fige ? <p className="pa-encart m-0">La paie de {libelleMois(mois)} est clôturée : ses bulletins ne changent plus.</p> : null}
        {!calcul.fige && smig.length ? (
          <>
            <h3 className="pa-groupe is-grave">À corriger ou confirmer</h3>
            <ul className="pa-points">{smig.map((p) => carte(p, true))}</ul>
          </>
        ) : null}
        {!calcul.fige && ecarts.length ? (
          <>
            <h3 className="pa-groupe is-ecart">Écarts de net sur {libelleMois(decalerMois(mois, -1), false)}</h3>
            <ul className="pa-points">{ecarts.map((p) => carte(p, false))}</ul>
          </>
        ) : null}
        {incomplets.length ? (
          <>
            <h3 className="pa-groupe is-ecart">À compléter pour le fichier CNSS</h3>
            <ul className="pa-points">
              {incomplets.map((l) => (
                <li key={l.salarieId} className="pa-point is-ecart">
                  <span className="pa-point__signe" aria-hidden="true">
                    !
                  </span>
                  <div className="pa-point__texte">
                    <b>{l.donnees.nom} : n° CNSS ou CIN incomplet</b>
                    <small>8 chiffres pour le CIN et le n° CNSS, 2 pour la clé. Ne bloque pas la clôture.</small>
                  </div>
                  {l.salarie ? (
                    <div className="pa-actions">
                      <button type="button" className="pa-cb" onClick={() => setFiche(l.salarie)}>
                        Ouvrir la fiche
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <h3 className="pa-groupe is-ok">Vérifié automatiquement</h3>
        <ul className="pa-verifie">
          {controle.smig !== null && smig.length === 0 ? <li>Aucun salaire sous le SMIG ({enDinars(controle.smig)} DT, régime 48 h)</li> : null}
          {incomplets.length === 0 && lignes.length ? <li>N° CNSS et CIN renseignés pour {lignes.length === 1 ? "le salarié" : `les ${lignes.length} salariés`}</li> : null}
          {calcul.bareme ? <li>Barème {calcul.bareme.annee} appliqué à tous les bulletins</li> : null}
          {ecarts.length === 0 && lignes.length ? <li>Aucun écart de net de plus de 5 % sur le mois d'avant</li> : null}
        </ul>
      </div>
      <DialogueSalarie societeId={societe.id} salarie={fiche} primes={ctx.dossier} ouvert={Boolean(fiche)} onOuvert={(o) => !o && setFiche(null)} onEnregistre={ctx.recharger} />
    </PageEtape>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Étape 4 · Clôture

export function VueCloture({ ctx }: { ctx: ContextePaie }) {
  const parcours = etatParcours(ctx);
  const { isAdmin } = usePermissions();
  const { calcul, controle, dossier, societe, mois } = ctx;
  const [confirmation, setConfirmation] = useState<"cloture" | "reouverture" | null>(null);
  const [journalOuvert, setJournalOuvert] = useState(false);
  const lignes = calcul.lignes;
  const donnees = lignes.map((l) => l.donnees);
  const t = totaliser(donnees.map((d) => d.bulletin));
  const fige = calcul.fige;
  const nomMois = libelleMois(mois, false);
  const saisis = lignes.filter((l) => l.variablesSaisies).length;
  const peutCloturer = !fige && lignes.length > 0 && controle.aVoir === 0 && Boolean(calcul.bareme) && saisis === lignes.length;

  async function publier(publie: boolean) {
    try {
      await paieApi.publier(societe.id, mois, publie);
      toast.success(publie ? "Paie mise à disposition de la société" : "Paie retirée de l'espace de la société");
      await ctx.recharger();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Action impossible");
    }
  }

  const verifs = [
    { ok: saisis === lignes.length && lignes.length > 0, texte: `Variables saisies pour ${lignes.length === 1 ? "le salarié" : `les ${lignes.length} salariés`}`, manque: `Variables à saisir : ${lignes.length - saisis} salarié(s)` },
    { ok: Boolean(calcul.bareme), texte: `Bulletins calculés avec le barème ${calcul.bareme?.annee ?? ""}`, manque: "Aucun barème ne couvre ce mois" },
    { ok: controle.aVoir === 0, texte: `${pluriel(controle.points.length, "point")} du contrôle traité${controle.points.length > 1 ? "s" : ""}`, manque: `${pluriel(controle.aVoir, "point")} du contrôle à traiter` },
  ];

  return (
    <PageEtape
      ctx={ctx}
      parcours={parcours}
      cle="cloture"
      titre={fige ? `${majuscule(libelleMois(mois))} clôturé` : "Clôturer le mois"}
      aide={
        <AideEtape
          gestes={["Relisez les montants du mois.", "Clôturez : les bulletins sont figés.", "Téléchargez les documents et mettez les bulletins à disposition de la société."]}
        />
      }
      pied={
        <PiedEtape
          retour={{ to: ctx.lien("controle"), libelle: "Retour : Contrôle" }}
          statut={fige ? "Bulletins figés · prochaine étape : déclarations" : peutCloturer ? "Tout est vérifié : la clôture est prête" : "La clôture attend les étapes d'avant"}
        >
          <Continuer to={ctx.lien("declaration")} libelle="Continuer : Déclarations" bloque={!fige} />
        </PiedEtape>
      }
    >
      <div className="pa-etape__corps">
        <div className="pa-chiffres">
          <div>
            <span>Bulletins</span>
            <b>{lignes.length}</b>
          </div>
          <div>
            <span>Net à virer (DT)</span>
            <b>{enDinars(t.netAPayer)}</b>
          </div>
          <div>
            <span>Coût employeur (DT)</span>
            <b>{enDinars(t.coutEmployeur)}</b>
          </div>
        </div>

        {fige ? (
          <>
            <p className="pa-bandeau is-ok">
              <b>Mois clôturé.</b> Les documents ci-dessous sont prêts. Il reste à mettre les bulletins à disposition de la société et à déposer les déclarations.
            </p>
            <div className="pa-documents">
              {lignes.length ? (
                <Link to={ctx.lien(`bulletins/${lignes[0].salarieId}`)}>
                  <b>Bulletins A4</b>
                  <small>{pluriel(lignes.length, "PDF")}, 2 par page A4</small>
                </Link>
              ) : null}
              <button type="button" onClick={() => setJournalOuvert(true)}>
                <b>Journal de paie</b>
                <small>écriture équilibrée</small>
              </button>
              <button type="button" onClick={() => void telechargerOrdreVirement(ctx.entete, mois, donnees)}>
                <b>Ordre de virement</b>
                <small>
                  {donnees.filter((d) => d.rib).length} RIB · {enDinars(t.netAPayer)}
                </small>
              </button>
            </div>
            <div className="pa-actions items-center">
              <button type="button" className={cn("pa-cb", !dossier.mois.publie && "is-plein")} onClick={() => void publier(!dossier.mois.publie)}>
                {dossier.mois.publie ? "Retirer de l'espace de la société" : "Mettre à disposition de la société"}
              </button>
              <span className="pa-etape__compte">{dossier.mois.publie ? "La société voit ses bulletins, en lecture seule." : "La société ne voit pas encore ce mois."}</span>
              {isAdmin ? (
                <button type="button" className="pa-cb ml-auto" onClick={() => setConfirmation("reouverture")}>
                  Rouvrir {nomMois}
                </button>
              ) : null}
            </div>
          </>
        ) : (
          <>
            <ul className="pa-verifie">
              {verifs.map((v) => (
                <li key={v.texte} className={cn(!v.ok && "is-manque")}>
                  {v.ok ? v.texte : v.manque}
                </li>
              ))}
            </ul>
            <p className="pa-bandeau is-attention">
              La clôture fige les {pluriel(lignes.length, "bulletin")} tels qu'affichés : ils ne sont plus recalculés, même si un paramètre change. Seul un administrateur peut
              rouvrir le mois.
            </p>
            <button type="button" className="pa-cb is-plein is-grand self-start" disabled={!peutCloturer} onClick={() => setConfirmation("cloture")}>
              Clôturer {nomMois}
            </button>
          </>
        )}
      </div>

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
    </PageEtape>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Étape 5 · Déclaration du mois

export function VueDeclarationMois({ ctx }: { ctx: ContextePaie }) {
  const parcours = etatParcours(ctx);
  const { calcul, dossier, societe, mois } = ctx;
  const p = dossier.parametres ?? PARAMETRES_DEFAUT;
  const [depotOuvert, setDepotOuvert] = useState(false);
  const [moisAnnee, setMoisAnnee] = useState<EtatMois[] | null>(null);
  const annee = Number(mois.slice(0, 4));
  const fige = calcul.fige;
  const t = totaliser(calcul.lignes.map((l) => l.donnees.bulletin));
  const mensuelle = declarationMensuelle(t);
  const depotDe = (type: Declaration["type"], periode: string) => dossier.declarations.find((d) => d.type === type && d.periode === periode);
  const depot = depotDe("mensuelle", mois);
  const fini = fige && Boolean(depot);
  const trimestre = trimestreDuMois(mois);
  const echeance = echeanceMensuelle(mois, p.echeanceMensuelle);

  useEffect(() => {
    let actif = true;
    paieApi
      .periode(societe.id, `${annee}-01`, `${annee}-12`)
      .then((r) => actif && setMoisAnnee(r.mois))
      .catch(() => actif && setMoisAnnee([]));
    return () => {
      actif = false;
    };
  }, [societe.id, annee, dossier]);

  const clos = new Set((moisAnnee ?? []).filter((m) => m.statut === "cloture").map((m) => m.mois));
  const closTrimestre = moisDuTrimestre(annee, trimestre).filter((m) => clos.has(m)).length;
  const closAnnee = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`).filter((m) => clos.has(m)).length;
  const depotCnss = depotDe("cnss", `${annee}-T${trimestre}`);
  const depotAnnuel = depotDe("annuelle", String(annee));
  const suivant = decalerMois(mois, 1);

  return (
    <PageEtape
      ctx={ctx}
      parcours={parcours}
      cle="declaration"
      titre={`Déclaration mensuelle de ${libelleMois(mois, false)}`}
      outils={
        depot ? (
          <span className="pa-pastille is-vert">Déposée le {dateFr(depot.deposeeLe)}</span>
        ) : fige ? (
          <span className="pa-pastille is-ambre">À déposer</span>
        ) : (
          <span className="pa-pastille is-gris">Après clôture</span>
        )
      }
      avant={
        fini ? (
          <div className="pa-fin" role="status">
            <span className="pa-fin__signe" aria-hidden="true">
              ✓
            </span>
            <p>
              <b>Paie de {libelleMois(mois)} terminée.</b> Bulletins figés{dossier.mois.publie ? " et mis à disposition" : ""}, déclaration mensuelle déposée.
            </p>
            <Link className="pa-cb" to={ctx.lien(undefined, suivant)}>
              Passer à {libelleMois(suivant)} →
            </Link>
          </div>
        ) : null
      }
      aide={
        <section className="pa-sombre pa-plustard">
          <h2>Plus tard dans l'année</h2>
          <div>
            <span>
              {dateFr(echeanceCnss(annee, trimestre))} · {depotCnss ? `déposée le ${dateFr(depotCnss.deposeeLe)}` : moisAnnee ? `${closTrimestre} mois sur 3 clôturé${closTrimestre > 1 ? "s" : ""}` : "…"}
            </span>
            <b>
              CNSS, {trimestre === 1 ? "1er" : `${trimestre}e`} trimestre {annee}
            </b>
            <small>{closTrimestre === 3 ? "Prête : fichier DS et état trimestriel dans les déclarations." : "S'ouvre au dépôt quand le trimestre est clôturé."}</small>
          </div>
          <div>
            <span>
              {dateFr(echeanceAnnuelle(annee))} · {depotAnnuel ? `déposée le ${dateFr(depotAnnuel.deposeeLe)}` : moisAnnee ? `${closAnnee} mois sur 12 clôturés` : "…"}
            </span>
            <b>Déclaration annuelle de l'employeur {annee}</b>
            <small>{closAnnee === 12 ? "Prête : récapitulatif et certificats de retenue dans les déclarations." : "S'ouvre quand les 12 mois sont clôturés."}</small>
          </div>
          <Link to={ctx.lien("declarations")}>Toutes les déclarations de l'année →</Link>
        </section>
      }
      pied={
        <PiedEtape
          retour={{ to: ctx.lien("cloture"), libelle: "Retour : Clôture" }}
          statut={fini ? "Les 5 étapes sont faites" : fige ? `Dernière étape : ${enDinars(mensuelle.total)} DT à déclarer avant le ${dateFr(echeance)}` : "La déclaration s'ouvre après la clôture"}
        >
          {fini ? (
            <span className="pa-pastille is-vert pa-pied__fin">✓ Mois terminé</span>
          ) : (
            <button type="button" className="pa-cb is-plein" disabled={!fige} onClick={() => setDepotOuvert(true)}>
              Marquer déposée et terminer
            </button>
          )}
        </PiedEtape>
      }
    >
      <div className="pa-etape__corps">
        <p className="pa-etape__compte m-0">À déposer avant le {dateFr(echeance)}</p>
        <table className="pa-table is-compact">
          <tbody>
            <tr>
              <th scope="row" className="is-g font-medium">
                Retenue à la source sur salaires
              </th>
              <td>{enDinars(mensuelle.retenue)}</td>
            </tr>
            <tr>
              <th scope="row" className="is-g font-medium">
                Contribution sociale de solidarité
              </th>
              <td>{enDinars(mensuelle.css)}</td>
            </tr>
            <tr>
              <th scope="row" className="is-g font-medium">
                TFP {pct(p.tauxTfpBp)}
              </th>
              <td>{enDinars(mensuelle.tfp)}</td>
            </tr>
            <tr>
              <th scope="row" className="is-g font-medium">
                FOPROLOS {pct(p.tauxFoprolosBp)}
              </th>
              <td>{enDinars(mensuelle.foprolos)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className="is-g">
                À payer
              </th>
              <td>{enDinars(mensuelle.total)}</td>
            </tr>
          </tfoot>
        </table>
        {!fige ? <p className="pa-note">Montants provisoires : le mois n'est pas clôturé.</p> : null}
        <ol className="pa-gestes">
          <li>
            <span>1 · Préparer</span>
            <button type="button" className="pa-cb" disabled={!calcul.lignes.length} onClick={() => void telechargerRecapMensuelle(ctx.entete, mois, t, p)}>
              Récapitulatif PDF
            </button>
          </li>
          <li>
            <span>2 · Déposer</span>
            <p>Sur le site des impôts, avec les montants ci-dessus.</p>
          </li>
          <li>
            <span>3 · Noter</span>
            <button type="button" className={cn("pa-cb", !depot && "is-plein")} disabled={!fige} onClick={() => setDepotOuvert(true)}>
              {depot ? "Dépôt" : "Marquer déposée"}
            </button>
          </li>
        </ol>
      </div>
      <DialogueDepot
        societeId={societe.id}
        type="mensuelle"
        periode={mois}
        titre={`Déclaration mensuelle de ${libelleMois(mois)}`}
        depot={depot}
        ouvert={depotOuvert}
        onOuvert={setDepotOuvert}
        onEnregistre={ctx.recharger}
      />
    </PageEtape>
  );
}
