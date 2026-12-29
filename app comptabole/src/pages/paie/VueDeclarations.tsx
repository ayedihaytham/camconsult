import { useEffect, useMemo, useState } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { baremeApplicable } from "@/lib/paie/baremes";
import { totaliser } from "@/lib/paie/bulletin";
import {
  cotisationsCnss,
  declarationMensuelle,
  echeanceAnnuelle,
  echeanceCnss,
  echeanceMensuelle,
  erreursDs,
  fichierDs,
  moisDuTrimestre,
  nomFichierDs,
  trimestreDuMois,
  type LigneDs,
} from "@/lib/paie/declarations";
import { paieApi, PARAMETRES_DEFAUT, type BulletinFige, type Declaration, type EtatMois } from "@/lib/paie/donnees";
import { libelleMois, majuscule } from "@/lib/paie/mois";
import { telechargerAnnuel, telechargerEtatCnss, telechargerRecapMensuelle, type CumulAnnuel } from "@/lib/paie/pdf";
import { enDinars } from "@/lib/paie/saisie";
import { download } from "@/lib/export";
import { cn } from "@/lib/utils";
import type { ContextePaie } from "./contexte";
import { DialogueDepot } from "./Dialogues";
import { FilPaie, SelecteurMois } from "./PaieSociete";

const pctCourt = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const dateFr = (iso: string) => iso.split("-").reverse().join("/");
const jours = (iso: string) => Math.round((Date.parse(`${iso}T00:00:00`) - Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00`)) / 86_400_000);
const dans = (iso: string) => {
  const n = jours(iso);
  return n > 0 ? ` · dans ${n} jour${n > 1 ? "s" : ""}` : n === 0 ? " · aujourd'hui" : ` · dépassée de ${-n} jour${n < -1 ? "s" : ""}`;
};
const ordinal = (t: number) => `${t}${t === 1 ? "er" : "e"}`;

function Pastille({ depot, prete, attente = "Après clôture" }: { depot: Declaration | undefined; prete: boolean; attente?: string }) {
  if (depot) return <span className="pa-pastille is-vert">Déposée le {dateFr(depot.deposeeLe)}</span>;
  return prete ? <span className="pa-pastille is-ambre">À déposer</span> : <span className="pa-pastille is-gris">{attente}</span>;
}

type Bloc = "cnss" | "mensuelle" | "annuelle" | "annee";

/** Déclarations de la paie : CNSS du trimestre (fichier DS), déclaration mensuelle, déclaration annuelle de l'employeur. */
export function VueDeclarations({ ctx }: { ctx: ContextePaie }) {
  const { societe, mois, dossier, calcul } = ctx;
  const p = dossier.parametres ?? PARAMETRES_DEFAUT;
  const annee = Number(mois.slice(0, 4));
  // Le trimestre détaillé : celui du mois choisi, ou celui cliqué dans le tableau de l'année.
  const [trimestre, setTrimestre] = useState(() => trimestreDuMois(mois));
  useEffect(() => setTrimestre(trimestreDuMois(mois)), [mois]);
  const moisT = moisDuTrimestre(annee, trimestre);
  const [annuel, setAnnuel] = useState<{ mois: EtatMois[]; bulletins: BulletinFige[] } | null>(null);
  // La déclaration ouverte ; par défaut, celle dont l'échéance est la plus proche.
  const [ouvert, setOuvert] = useState<Bloc | null>(null);
  useEffect(() => setOuvert(null), [mois]);
  const [depot, setDepot] = useState<{ type: Declaration["type"]; periode: string; titre: string } | null>(null);

  useEffect(() => {
    let actif = true;
    paieApi
      .periode(societe.id, `${annee}-01`, `${annee}-12`)
      .then((r) => actif && setAnnuel(r))
      .catch((e) => toast.error(e instanceof Error ? e.message : "Chargement impossible"));
    return () => {
      actif = false;
    };
  }, [societe.id, annee, dossier]);

  const clotures = useMemo(() => new Set((annuel?.mois ?? []).filter((m) => m.statut === "cloture").map((m) => m.mois)), [annuel]);
  const bulletinsT = useMemo(() => (annuel?.bulletins ?? []).filter((b) => moisT.includes(b.mois)), [annuel, moisT]);
  const tT = totaliser(bulletinsT.map((b) => b.donnees.bulletin));
  // Taux du formulaire CNSS : sécurité sociale (salarié + employeur, fonds compris) et accident du travail, sur le total du trimestre.
  const baremeT = baremeApplicable(moisT[2], ctx.baremes);
  const cnss = cotisationsCnss(tT, baremeT ? { securiteSocialeBp: baremeT.cnssSalarieBp + baremeT.cnssPatronaleBp, accidentTravailBp: p.tauxAtBp } : undefined);
  const trimestrePret = moisT.every((m) => clotures.has(m));
  const periodeCnss = `${annee}-T${trimestre}`;
  const depotDe = (type: Declaration["type"], periode: string) => dossier.declarations.find((d) => d.type === type && d.periode === periode);

  // Une ligne par salarié sur le trimestre : identité du dernier bulletin, bruts par mois.
  const parSalarie = useMemo(() => {
    const m = new Map<string, { nom: string; cnss: string; cle: string; cin: string; bruts: number[] }>();
    for (const b of [...bulletinsT].sort((x, y) => x.mois.localeCompare(y.mois))) {
      const d = b.donnees;
      const l = m.get(b.salarieId) ?? { nom: d.nom, cnss: d.cnssMatricule, cle: d.cnssCle, cin: d.cin, bruts: [0, 0, 0] };
      Object.assign(l, { nom: d.nom, cnss: d.cnssMatricule, cle: d.cnssCle, cin: d.cin });
      l.bruts[moisT.indexOf(b.mois)] += d.bulletin.brut;
      m.set(b.salarieId, l);
    }
    return [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [bulletinsT, moisT]);
  const employeur = { matricule: p.cnssMatricule, cle: p.cnssCle, codeExploitation: p.codeExploitation };
  const lignesDs: LigneDs[] = parSalarie.map((l) => ({ matricule: l.cnss, cle: l.cle, nom: l.nom, cin: l.cin, salaire: l.bruts.reduce((s, v) => s + v, 0) }));
  const erreurs = erreursDs(employeur, lignesDs);

  const tMois = totaliser(calcul.lignes.map((l) => l.donnees.bulletin));
  const mensuelle = declarationMensuelle(tMois);
  const moisPret = calcul.fige;

  const moisClosAnnee = Array.from({ length: 12 }, (_, i) => `${annee}-${String(i + 1).padStart(2, "0")}`).filter((m) => clotures.has(m)).length;
  const anneePrete = moisClosAnnee === 12;
  const cumuls = useMemo<CumulAnnuel[]>(() => {
    const m = new Map<string, CumulAnnuel>();
    for (const b of [...(annuel?.bulletins ?? [])].sort((x, y) => x.mois.localeCompare(y.mois))) {
      const d = b.donnees;
      const x = d.bulletin;
      const c = m.get(b.salarieId) ?? { nom: d.nom, cin: d.cin, cnss: "", fonction: d.fonction, mois: 0, brut: 0, cnssRetenue: 0, imposable: 0, irpp: 0, css: 0, net: 0 };
      Object.assign(c, { nom: d.nom, cin: d.cin, fonction: d.fonction, cnss: d.cnssMatricule ? `${d.cnssMatricule}-${d.cnssCle}` : "" });
      c.mois += 1;
      c.brut += x.brut;
      c.cnssRetenue += x.cnss + x.fonds;
      c.imposable += x.imposableMois;
      c.irpp += x.irpp;
      c.css += x.css;
      c.net += x.net;
      m.set(b.salarieId, c);
    }
    return [...m.values()].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  }, [annuel]);

  // CNSS de l'année : chaque trimestre se déclare à part ; ses cotisations se calculent sur ses propres salaires.
  const cnssAnnee = [1, 2, 3, 4].map((q) => {
    const moisQ = moisDuTrimestre(annee, q);
    const bulls = (annuel?.bulletins ?? []).filter((b) => moisQ.includes(b.mois));
    const bq = baremeApplicable(moisQ[2], ctx.baremes);
    const c = cotisationsCnss(
      totaliser(bulls.map((b) => b.donnees.bulletin)),
      bq ? { securiteSocialeBp: bq.cnssSalarieBp + bq.cnssPatronaleBp, accidentTravailBp: p.tauxAtBp } : undefined,
    );
    return { q, clos: moisQ.filter((m) => clotures.has(m)).length, salaries: new Set(bulls.map((b) => b.salarieId)).size, c, depot: depotDe("cnss", `${annee}-T${q}`), echeance: echeanceCnss(annee, q) };
  });

  // Le trimestre choisi remonte en haut de page, dans la carte détaillée.
  const ouvrirTrimestre = (q: number) => {
    setTrimestre(q);
    setOuvert("cnss");
  };
  const etatTrimestre = (l: (typeof cnssAnnee)[number]) => {
    const deposer = () => setDepot({ type: "cnss", periode: `${annee}-T${l.q}`, titre: `CNSS, ${ordinal(l.q)} trimestre ${annee}` });
    if (l.depot)
      return (
        <button type="button" className="pa-lien" onClick={deposer}>
          <span className="pa-pastille is-vert">Déposée le {dateFr(l.depot.deposeeLe)}</span>
        </button>
      );
    if (l.clos === 3)
      return (
        <button type="button" className="pa-lien" onClick={deposer}>
          <span className="pa-pastille is-ambre">À déposer</span>
        </button>
      );
    return <span className="pa-pastille is-gris">{l.clos ? "En cours" : "Aucun mois clôturé"}</span>;
  };

  const echeances = [
    { cle: "cnss", date: echeanceCnss(annee, trimestre), titre: `CNSS, ${ordinal(trimestre)} trimestre ${annee}`, fait: Boolean(depotDe("cnss", periodeCnss)) },
    { cle: "mensuelle", date: echeanceMensuelle(mois, p.echeanceMensuelle), titre: `Déclaration mensuelle de ${libelleMois(mois, false)}`, fait: Boolean(depotDe("mensuelle", mois)) },
    { cle: "annuelle", date: echeanceAnnuelle(annee), titre: `Déclaration annuelle de l'employeur ${annee}`, fait: Boolean(depotDe("annuelle", String(annee))) },
  ];
  const prochaine = echeances.filter((e) => !e.fait).sort((a, b) => a.date.localeCompare(b.date))[0]?.cle;
  const affiche = ouvert ?? prochaine ?? "mensuelle";
  const delai = (type: Declaration["type"], periode: string, date: string) => {
    const d = depotDe(type, periode);
    return d ? `Déposée le ${dateFr(d.deposeeLe)}` : `Avant le ${dateFr(date)}${dans(date)}`;
  };
  const totalAnnee = cnssAnnee.reduce((n, l) => n + l.c.total, 0);
  const maintenant = (cle: string) => (affiche === cle && prochaine === cle ? "À faire maintenant : " : "");
  const plie = (cle: Bloc, titre: string, detail: string, montant?: number) => (
    <button type="button" className="pa-plie" style={{ order: 1 }} aria-expanded={false} onClick={() => setOuvert(cle)}>
      <span>
        <b>{titre}</b>
        <small>{detail}</small>
      </span>
      <span className="pa-plie__droite">
        {montant === undefined ? null : <b>{enDinars(montant)}</b>}
        <u>Ouvrir</u>
      </span>
    </button>
  );

  function telechargerDs() {
    if (erreurs.length) return;
    const texte = fichierDs(employeur, annee, trimestre, lignesDs);
    download(new Blob([texte], { type: "text/plain;charset=us-ascii" }), nomFichierDs(employeur, annee, trimestre));
  }

  return (
    <>
      <FilPaie ctx={ctx} ici="Déclarations" />
      <header className="em is-fixe pa-capsule">
        <span className="em__icone" aria-hidden="true">
          <FileText />
        </span>
        <div className="em__texte">
          <h1>Déclarations de la paie</h1>
          <p className="em__surtitre">
            {societe.raisonSociale} · mensuelle de {libelleMois(mois)} · CNSS du {ordinal(trimestre)} trimestre {annee}
          </p>
        </div>
        <SelecteurMois mois={mois} onMois={ctx.allerMois} />
      </header>

      <div className="pa-decl is-pile pa-verre-cartes">
        {affiche !== "cnss" ? (
          plie("cnss", `CNSS, ${ordinal(trimestre)} trimestre ${annee}`, delai("cnss", periodeCnss, echeanceCnss(annee, trimestre)), cnss.total)
        ) : (
        <section id="pa-cnss-trimestre" className="pa-carte" aria-label={`CNSS du ${ordinal(trimestre)} trimestre`}>
          <header className="pa-decl__tete">
            <h2>
              {maintenant("cnss")}CNSS, {ordinal(trimestre)} trimestre {annee}
            </h2>
            <Pastille depot={depotDe("cnss", periodeCnss)} prete={trimestrePret} attente="Après clôture du trimestre" />
          </header>
          <table className="pa-table is-compact">
            <thead>
              <tr>
                <th scope="col" className="is-g" style={{ width: "60%" }}>
                  Salaires bruts déclarés
                </th>
                <th scope="col">Montant</th>
              </tr>
            </thead>
            <tbody>
              {moisT.map((m, i) => (
                <tr key={m}>
                  <th scope="row" className="is-g font-medium">
                    {majuscule(libelleMois(m, false))}
                    {clotures.has(m) ? "" : " (non clôturé)"}
                  </th>
                  <td>{enDinars(parSalarie.reduce((s, l) => s + l.bruts[i], 0))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="is-g">
                  {parSalarie.length} salarié{parSalarie.length > 1 ? "s" : ""}
                </th>
                <td>{enDinars(tT.brut)}</td>
              </tr>
            </tfoot>
          </table>
          <table className="pa-table is-compact mt-3.5">
            <thead>
              <tr>
                <th scope="col" className="is-g" style={{ width: "60%" }}>
                  Cotisations
                </th>
                <th scope="col">Montant</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="is-g font-medium">
                  Sécurité sociale {cnss.tauxSecuriteSocialeBp ? pctCourt(cnss.tauxSecuriteSocialeBp) : ""}
                  {baremeT ? (
                    <small>
                      salarié {pctCourt(baremeT.cnssSalarieBp)}, employeur {pctCourt(baremeT.cnssPatronaleBp)}
                      {baremeT.fondsPerteEmploiBp ? `, fonds perte d'emploi compris` : ""}
                    </small>
                  ) : null}
                </th>
                <td>{enDinars(cnss.securiteSociale)}</td>
              </tr>
              <tr>
                <th scope="row" className="is-g font-medium">
                  Accident du travail {pctCourt(p.tauxAtBp)}
                </th>
                <td>{enDinars(cnss.accidentTravail)}</td>
              </tr>
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="is-g">
                  À payer à la CNSS
                </th>
                <td>{enDinars(cnss.total)}</td>
              </tr>
            </tfoot>
          </table>
          <div className="pa-actions mt-4">
            <button type="button" className="pa-cb is-plein" disabled={!lignesDs.length || erreurs.length > 0} onClick={telechargerDs}>
              Générer le fichier DS
            </button>
            <button
              type="button"
              className="pa-cb"
              disabled={!lignesDs.length}
              onClick={() =>
                void telechargerEtatCnss(
                  ctx.entete,
                  annee,
                  trimestre,
                  moisT,
                  parSalarie.map((l) => ({ nom: l.nom, cnss: l.cnss ? `${l.cnss}-${l.cle}` : "", cin: l.cin, bruts: l.bruts })),
                  cnss,
                )
              }
            >
              État trimestriel PDF
            </button>
            <button type="button" className="pa-cb" onClick={() => setDepot({ type: "cnss", periode: periodeCnss, titre: `CNSS, ${ordinal(trimestre)} trimestre ${annee}` })}>
              {depotDe("cnss", periodeCnss) ? "Dépôt" : "Marquer déposée"}
            </button>
          </div>
          <p className="pa-note mt-2.5">
            Fichier de 122 caractères par salarié, à téléverser sur le site de la CNSS. Refusé tant qu'un salarié n'a pas de n° CNSS ou de CIN.
            {trimestrePret ? "" : " Le trimestre n'est pas entièrement clôturé : seuls les mois clôturés sont comptés."}
          </p>
          {lignesDs.length && erreurs.length ? (
            <ul className="pa-erreurs">
              {erreurs.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          ) : null}
        </section>
        )}

        {affiche !== "mensuelle" ? (
          plie("mensuelle", `Mensuelle de ${libelleMois(mois, false)}`, delai("mensuelle", mois, echeanceMensuelle(mois, p.echeanceMensuelle)), mensuelle.total)
        ) : (
          <section className="pa-carte" aria-label="Déclaration mensuelle">
            <header className="pa-decl__tete">
              <h2>
                {maintenant("mensuelle")}Mensuelle de {libelleMois(mois)}
              </h2>
              <Pastille depot={depotDe("mensuelle", mois)} prete={moisPret} />
            </header>
            <table className="pa-table is-compact">
              <thead>
                <tr>
                  <th scope="col" className="is-g" style={{ width: "60%" }}>
                    Impôt ou taxe
                  </th>
                  <th scope="col">Montant</th>
                </tr>
              </thead>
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
                    TFP {pctCourt(p.tauxTfpBp)}
                  </th>
                  <td>{enDinars(mensuelle.tfp)}</td>
                </tr>
                <tr>
                  <th scope="row" className="is-g font-medium">
                    FOPROLOS {pctCourt(p.tauxFoprolosBp)}
                  </th>
                  <td>{enDinars(mensuelle.foprolos)}</td>
                </tr>
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" className="is-g">
                    À reporter sur la déclaration
                  </th>
                  <td>{enDinars(mensuelle.total)}</td>
                </tr>
              </tfoot>
            </table>
            <div className="pa-actions mt-4">
              <button type="button" className="pa-cb" disabled={!calcul.lignes.length} onClick={() => void telechargerRecapMensuelle(ctx.entete, mois, tMois, p)}>
                Récapitulatif PDF
              </button>
              <button type="button" className="pa-cb" disabled={!moisPret} onClick={() => setDepot({ type: "mensuelle", periode: mois, titre: `Déclaration mensuelle de ${libelleMois(mois)}` })}>
                {depotDe("mensuelle", mois) ? "Dépôt" : "Marquer déposée"}
              </button>
            </div>
            {!moisPret ? <p className="pa-note mt-2.5">Montants provisoires : le mois n'est pas clôturé.</p> : null}
          </section>
        )}

        {affiche !== "annuelle" ? (
          plie("annuelle", `Annuelle de l'employeur ${annee}`, `${delai("annuelle", String(annee), echeanceAnnuelle(annee))} · ${moisClosAnnee} mois clôturé${moisClosAnnee > 1 ? "s" : ""} sur 12`)
        ) : (
          <section className="pa-sombre" aria-label="Déclaration annuelle">
            <h2>Annuelle {annee} · TEJ</h2>
            <p className="m-0 text-sm">
              Déclaration de l'employeur et {cumuls.length} certificat{cumuls.length > 1 ? "s" : ""} de retenue, déposés sur la plateforme TEJ avant le {dateFr(echeanceAnnuelle(annee))}.{" "}
              {anneePrete ? "Les 12 mois sont clôturés." : `Prête quand les 12 mois de ${annee} sont clôturés : ${moisClosAnnee} sur 12 aujourd'hui.`}
            </p>
            <div className="pa-actions mt-3.5">
              <button type="button" className="pa-b is-nu" disabled={!anneePrete} onClick={() => void telechargerAnnuel(ctx.entete, annee, cumuls)}>
                Récapitulatif et certificats PDF
              </button>
              <button type="button" className="pa-b is-nu" disabled={!anneePrete} onClick={() => setDepot({ type: "annuelle", periode: String(annee), titre: `Déclaration annuelle ${annee}` })}>
                {depotDe("annuelle", String(annee)) ? "Dépôt" : "Marquer déposée"}
              </button>
            </div>
            <p className="pa-note mt-2.5">Le fichier XML de la plateforme TEJ n'est pas encore produit : son format officiel reste à intégrer. Les montants se reportent depuis le récapitulatif.</p>
          </section>
        )}

        {affiche !== "annee" ? (
          plie("annee", `CNSS, les 4 trimestres de ${annee}`, "Total des mois clôturés", totalAnnee)
        ) : (
      <section className="pa-carte" aria-label={`CNSS de l'année ${annee}`}>
        <header className="pa-carte__tete">
          <h2>CNSS de l'année {annee}</h2>
          <span className="pa-note">Quatre déclarations trimestrielles ; seuls les mois clôturés sont comptés. Cliquez sur un trimestre pour ouvrir son détail.</span>
        </header>
        <div className="pa-defile pa-large">
          <table className="pa-table">
            <thead>
              <tr>
                <th scope="col" className="is-g">
                  Trimestre
                </th>
                <th scope="col">Mois clôturés</th>
                <th scope="col">Salariés</th>
                <th scope="col">Salaires déclarés</th>
                <th scope="col">Sécurité sociale</th>
                <th scope="col">Accident du travail</th>
                <th scope="col">Total à payer</th>
                <th scope="col" className="is-g">
                  État
                </th>
              </tr>
            </thead>
            <tbody>
              {cnssAnnee.map((l) => (
                <tr key={l.q} className={cn("pa-trimestre", l.q === trimestre && "is-choisie")}>
                  <th scope="row" className="is-g">
                    <button
                      type="button"
                      className="pa-trimestre__lien"
                      aria-pressed={l.q === trimestre}
                      onClick={() => ouvrirTrimestre(l.q)}
                    >
                      {ordinal(l.q)} trimestre
                      {l.q === trimestre ? <span className="pa-trimestre__vu"> · affiché</span> : null}
                    </button>
                    <small>avant le {dateFr(l.echeance)}</small>
                  </th>
                  <td>{l.clos} / 3</td>
                  <td>{l.salaries}</td>
                  <td>{enDinars(l.c.brut)}</td>
                  <td>{enDinars(l.c.securiteSociale)}</td>
                  <td>{enDinars(l.c.accidentTravail)}</td>
                  <td className="is-fort">{enDinars(l.c.total)}</td>
                  <td className="is-g">{etatTrimestre(l)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" className="is-g">
                  Année {annee}
                </th>
                <td>{cnssAnnee.reduce((n, l) => n + l.clos, 0)} / 12</td>
                <td />
                <td>{enDinars(cnssAnnee.reduce((n, l) => n + l.c.brut, 0))}</td>
                <td>{enDinars(cnssAnnee.reduce((n, l) => n + l.c.securiteSociale, 0))}</td>
                <td>{enDinars(cnssAnnee.reduce((n, l) => n + l.c.accidentTravail, 0))}</td>
                <td>{enDinars(cnssAnnee.reduce((n, l) => n + l.c.total, 0))}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        {/* Téléphone : un bloc par trimestre, tous les montants à l'écran. */}
        <ul className="pa-trimestres pa-mobile">
          {cnssAnnee.map((l) => (
            <li key={l.q} className={cn(l.q === trimestre && "is-choisie")}>
              <div className="pa-trimestres__tete">
                <button type="button" className="pa-trimestre__lien" aria-pressed={l.q === trimestre} onClick={() => ouvrirTrimestre(l.q)}>
                  {ordinal(l.q)} trimestre{l.q === trimestre ? " · affiché" : ""}
                </button>
                {etatTrimestre(l)}
              </div>
              <small>
                {l.clos} mois clôturé{l.clos > 1 ? "s" : ""} sur 3 · {l.salaries} salarié{l.salaries > 1 ? "s" : ""} · avant le {dateFr(l.echeance)}
              </small>
              <dl className="pa-trimestres__montants">
                <dt>Salaires déclarés</dt>
                <dd>{enDinars(l.c.brut)}</dd>
                <dt>Sécurité sociale</dt>
                <dd>{enDinars(l.c.securiteSociale)}</dd>
                <dt>Accident du travail</dt>
                <dd>{enDinars(l.c.accidentTravail)}</dd>
                <dt className="is-fort">Total à payer</dt>
                <dd className="is-fort">{enDinars(l.c.total)}</dd>
              </dl>
            </li>
          ))}
          <li className="pa-trimestres__annee">
            <span>Total à payer en {annee}</span>
            <b>{enDinars(cnssAnnee.reduce((n, l) => n + l.c.total, 0))}</b>
          </li>
        </ul>
      </section>
        )}
      </div>

      {depot ? (
        <DialogueDepot
          societeId={societe.id}
          type={depot.type}
          periode={depot.periode}
          titre={depot.titre}
          depot={depotDe(depot.type, depot.periode)}
          ouvert
          onOuvert={(o) => !o && setDepot(null)}
          onEnregistre={ctx.recharger}
        />
      ) : null}
    </>
  );
}
