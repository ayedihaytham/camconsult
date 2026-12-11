import { useEffect, useMemo, useRef } from "react";
import { Ban, Pencil, Plus, RotateCcw, Trash2, Upload } from "lucide-react";
import { montant, variation, valeursEtat, ROWS_ETAT, TITRE_ETAT, type EtatCle } from "@/lib/etatsFinanciers/cloture";
import { computeFlux, suggestEmpruntsMouvement, type FluxResult } from "@/lib/etatsFinanciers/flux";
import { computeControle, ecartNonNul } from "@/lib/etatsFinanciers/controle";
import { computeImmoVariation, MASSE_LABELS, MASSES, suggestImmoMouvement } from "@/lib/etatsFinanciers/immobilisations";
import { computeSig, sigLigneValeur, SIG_BLOCS } from "@/lib/etatsFinanciers/postes";
import { cn } from "@/lib/utils";
import { useBalances } from "@/store/balances";
import type { ImmoBien, ImmoMasse } from "@/types";
import type { ActionBien } from "./CloturePage";
import type { CleFeuille } from "./exports";
import { FeuilleNotes } from "./feuilleNotes";
import { FeuilleTdrf } from "./feuilleTdrf";
import { ChampMontant, MenuEtats, Vide } from "./pieces";
import type { Cloture } from "./useCloture";

/** La feuille choisie, travaillée sur place (docs/etats-financiers-cloture.md). */
export function Feuille({ f, c, onBien }: { f: CleFeuille; c: Cloture; onBien: (a: ActionBien, b?: ImmoBien) => void }) {
  if (f === "actif" || f === "passif" || f === "resultat") return <TableEtat etat={f} c={c} />;
  if (f === "registre") return <FeuilleRegistre c={c} onBien={onBien} />;
  if (!c.postes) return <Vide>Les feuilles de {c.exercice} se calculent dès que la balance est importée et affectée.</Vide>;
  switch (f) {
    case "sig":
      return <FeuilleSig c={c} />;
    case "synthese":
      return <FeuilleSynthese c={c} />;
    case "flux":
      return <FeuilleFlux c={c} />;
    case "immo":
      return <FeuilleVariation c={c} />;
    case "tdrf":
      return <FeuilleTdrf c={c} />;
    case "notes":
      return <FeuilleNotes c={c} />;
    case "controle":
      return <FeuilleControle c={c} />;
    default:
      return null;
  }
}

const enTetes = (c: Cloture, premier = "Rubrique") => (
  <thead>
    <tr>
      <th scope="col">{premier}</th>
      <th scope="col">{c.exercice}</th>
      <th scope="col">{c.avant?.exercice ?? "N-1"}</th>
    </tr>
  </thead>
);

/** Un état comparé N / N-1 : sections, lignes, sous-totaux, variation. Une ligne de poste peut se choisir (ses comptes). */
export function TableEtat({ etat, c, choisi, onChoisir }: { etat: EtatCle; c: Cloture; choisi?: string | null; onChoisir?: (id: string) => void }) {
  const n = valeursEtat(etat, c.postes);
  const m = valeursEtat(etat, c.avant);
  if (!n) return <Vide>Les postes de {c.exercice} se calculent dès que la balance est importée et affectée.</Vide>;
  return (
    <table className="ef-etat">
      <caption className="sr-only">
        {TITRE_ETAT[etat]}, {c.exercice}
        {c.avant ? ` et ${c.avant.exercice}` : ""}
      </caption>
      <thead>
        <tr>
          <th scope="col">Poste</th>
          <th scope="col">{c.exercice}</th>
          <th scope="col">{c.avant?.exercice ?? "N-1"}</th>
          <th scope="col">Variation</th>
        </tr>
      </thead>
      <tbody>
        {ROWS_ETAT[etat].map((r) => {
          if (r.section)
            return (
              <tr key={r.id} className="ef-etat__masse">
                <th scope="rowgroup" colSpan={4}>
                  {r.label}
                </th>
              </tr>
            );
          const vn = n[r.id] ?? 0;
          const vm = m ? (m[r.id] ?? 0) : null;
          // Les lignes détaillées sans montant ni en N ni en N-1 se taisent (achats détaillés, dotations détaillées…).
          if (r.posteKeys && !r.bold && Math.abs(vn) < 0.0005 && (vm === null || Math.abs(vm) < 0.0005)) return null;
          return (
            <tr key={r.id} className={cn(r.bold && "ef5-total", r.indent && "ef5-retrait", choisi === r.id && "is-choisi")}>
              <th scope="row">
                {onChoisir && r.posteKeys ? (
                  <button type="button" className="ef-lien-ligne" aria-pressed={choisi === r.id} onClick={() => onChoisir(r.id)}>
                    {r.label}
                  </button>
                ) : (
                  r.label
                )}
              </th>
              <td>{montant(vn)}</td>
              <td>{vm === null ? "–" : montant(vm)}</td>
              <td className="ef-var">{vm === null ? "" : variation(vn, vm)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/* ---------- SIG ---------- */
function FeuilleSig({ c }: { c: Cloture }) {
  const n = c.postes!;
  const m = c.avant;
  const sn = computeSig(n.postes);
  const sm = m ? computeSig(m.postes) : null;
  return (
    <table className="ef-etat ef5-compare ef5-sig">
      <caption className="sr-only">Soldes intermédiaires de gestion, {c.exercice}</caption>
      {enTetes(c)}
      <tbody>
        {SIG_BLOCS.map((bloc, i) => (
          <SigBloc key={bloc.soldeId} i={i} bloc={bloc} c={c} sn={sn} sm={sm} />
        ))}
      </tbody>
    </table>
  );
}
function SigBloc({
  i,
  bloc,
  c,
  sn,
  sm,
}: {
  i: number;
  bloc: (typeof SIG_BLOCS)[number];
  c: Cloture;
  sn: ReturnType<typeof computeSig>;
  sm: ReturnType<typeof computeSig> | null;
}) {
  const precedent = i > 0 ? SIG_BLOCS[i - 1] : null;
  const ligne = (lib: string, keys: string[], nature: "produit" | "charge") => (
    <tr key={`${nature}-${lib}`} className="ef5-retrait">
      <th scope="row">{lib}</th>
      <td>{montant(sigLigneValeur(c.postes!.postes, { label: lib, keys }, nature))}</td>
      <td>{c.avant ? montant(sigLigneValeur(c.avant.postes, { label: lib, keys }, nature)) : "–"}</td>
    </tr>
  );
  return (
    <>
      <tr className="ef-etat__masse">
        <th scope="rowgroup" colSpan={3}>
          {bloc.soldeLabel}
        </th>
      </tr>
      {precedent && (
        <tr className="ef5-report">
          <th scope="row">Report : {precedent.soldeLabel.toLowerCase()}</th>
          <td>{montant(sn[precedent.soldeId])}</td>
          <td>{sm ? montant(sm[precedent.soldeId]) : "–"}</td>
        </tr>
      )}
      {bloc.produits.length > 0 && (
        <tr className="ef5-sous">
          <th scope="row" colSpan={3}>
            Produits
          </th>
        </tr>
      )}
      {bloc.produits.map((p) => ligne(p.label, p.keys, "produit"))}
      {bloc.charges.length > 0 && (
        <tr className="ef5-sous">
          <th scope="row" colSpan={3}>
            Charges
          </th>
        </tr>
      )}
      {bloc.charges.map((p) => ligne(p.label, p.keys, "charge"))}
      <tr className="ef5-solde">
        <th scope="row">{bloc.soldeLabel}</th>
        <td>{montant(sn[bloc.soldeId])}</td>
        <td>{sm ? montant(sm[bloc.soldeId]) : "–"}</td>
      </tr>
    </>
  );
}

/* ---------- Synthèse AFFECTAT ---------- */
function FeuilleSynthese({ c }: { c: Cloture }) {
  const n = c.postes!;
  const m = c.avant;
  const codes = [...new Set([...Object.keys(n.codes), ...(m ? Object.keys(m.codes) : [])])].sort((a, b) => (a || "~").localeCompare(b || "~"));
  const total = (x: typeof n | null) => (x ? Object.values(x.codes).reduce((t, v) => t + v, 0) : null);
  return (
    <>
      <p className="ef5-aide">Soldes regroupés par code AFFECTAT brut, pour vérifier un import. La ligne « sans code » reste visible, même à zéro.</p>
      <table className="ef-etat ef5-synthese">
        <caption className="sr-only">Synthèse AFFECTAT, {c.exercice}</caption>
        <thead>
          <tr>
            <th scope="col">Code</th>
            <th scope="col">Libellé</th>
            <th scope="col">{c.exercice}</th>
            <th scope="col">{m?.exercice ?? "N-1"}</th>
          </tr>
        </thead>
        <tbody>
          {codes.map((k) => (
            <tr key={k || "sans-code"} className={cn(!k && "is-libre")}>
              <th scope="row" className="ef-compte">
                {k || "Sans code"}
              </th>
              <td className="ef-texte">{k ? (c.codes.get(k)?.libelle ?? "Code absent de la grille") : "Montants non reclassés"}</td>
              <td>{montant(n.codes[k] ?? 0)}</td>
              <td>{m ? montant(m.codes[k] ?? 0) : "–"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              Total (zéro si la balance est équilibrée)
            </th>
            <td>{montant(total(n))}</td>
            <td>{m ? montant(total(m)) : "–"}</td>
          </tr>
        </tfoot>
      </table>
    </>
  );
}

/* ---------- Flux de trésorerie ---------- */
type CleFin = "capitalNumeraire" | "dividendesDistribues" | "empruntsContractes" | "empruntsRembourses" | "interetsCourusNonEchus";
type LigneFlux = [type: "section" | "sous" | "ligne" | "retrait" | "total" | "grand", libelle: string, cle?: keyof FluxResult, saisie?: CleFin];
const FLUX: LigneFlux[] = [
  ["section", "Flux de trésorerie liés à l'exploitation"],
  ["ligne", "Résultat net de l'exercice", "resultatNet"],
  ["sous", "Ajustements pour :"],
  ["retrait", "Dotations aux amortissements et aux provisions", "dotationsNettes"],
  ["retrait", "Intérêts sur placements courus et non échus", "interetsCourusNonEchus", "interetsCourusNonEchus"],
  ["sous", "Variation des :"],
  ["retrait", "Clients et comptes rattachés", "variationClients"],
  ["retrait", "Autres actifs", "variationAutresActifs"],
  ["retrait", "Fournisseurs et autres dettes", "variationFournisseursAutresDettes"],
  ["retrait", "Modifications comptables", "variationModificationsComptables"],
  ["total", "Flux de trésorerie provenant des opérations d'exploitation", "fluxExploitation"],
  ["section", "Flux de trésorerie liés à l'investissement"],
  ["ligne", "Acquisition / cession d'immobilisations corporelles et incorporelles", "acquisitionCessionImmoCorpIncorp"],
  ["ligne", "Acquisition / cession d'immobilisations financières", "acquisitionCessionImmoFin"],
  ["total", "Flux de trésorerie affectés à des activités d'investissement", "fluxInvestissement"],
  ["section", "Flux de trésorerie liés aux activités de financement"],
  ["ligne", "Variation des placements", "variationPlacements"],
  ["ligne", "Encaissement suite à une augmentation de capital", "capitalNumeraire", "capitalNumeraire"],
  ["ligne", "Distribution de dividendes", "dividendesDistribues", "dividendesDistribues"],
  ["ligne", "Emprunts contractés", "empruntsContractes", "empruntsContractes"],
  ["ligne", "Remboursements d'emprunts", "empruntsRembourses", "empruntsRembourses"],
  ["total", "Flux de trésorerie affectés à des activités de financement", "fluxFinancement"],
  ["grand", "Variation de trésorerie", "variationTresorerie"],
  ["ligne", "Trésorerie au début de l'exercice", "tresorerieOuverture"],
  ["grand", "Trésorerie à la clôture de l'exercice", "tresorerieCloture"],
];

function FeuilleFlux({ c }: { c: Cloture }) {
  const saveFinancement = useBalances((s) => s.saveFinancementMouvement);
  const flux = useMemo(() => computeFlux(c.postesParExercice, c.immoMouvements, c.financement), [c.postesParExercice, c.immoMouvements, c.financement]);
  const n = flux.find((x) => x.exercice === c.exercice);
  const m = c.avant ? flux.find((x) => x.exercice === c.avant!.exercice) : undefined;
  const saisi = c.financement.find((x) => x.exercice === c.exercice);
  const societeId = c.societe?.id ?? "";

  // Comme auparavant : sans saisie pour l'exercice, les emprunts déduits de la balance (débit/crédit d'une année sur l'autre)
  // s'enregistrent une fois, puis restent modifiables.
  const applique = useRef<string | null>(null);
  useEffect(() => {
    if (c.lecture || saisi || !c.postes || applique.current === c.exercice) return;
    applique.current = c.exercice;
    const s = suggestEmpruntsMouvement(c.postes.postesDebit, c.postes.postesCredit, c.avant?.postesDebit ?? null, c.avant?.postesCredit ?? null);
    if (s && (s.empruntsContractes || s.empruntsRembourses))
      void saveFinancement(societeId, c.exercice, { capitalNumeraire: 0, dividendesDistribues: 0, interetsCourusNonEchus: 0, ...s }).catch(() => undefined);
  }, [c.lecture, saisi, c.postes, c.avant, c.exercice, saveFinancement, societeId]);

  const enregistrer = (cle: CleFin, v: number) =>
    saveFinancement(societeId, c.exercice, {
      capitalNumeraire: saisi?.capitalNumeraire ?? 0,
      dividendesDistribues: saisi?.dividendesDistribues ?? 0,
      empruntsContractes: saisi?.empruntsContractes ?? 0,
      empruntsRembourses: saisi?.empruntsRembourses ?? 0,
      interetsCourusNonEchus: saisi?.interetsCourusNonEchus ?? 0,
      [cle]: v,
    });
  const val = (x: FluxResult | undefined, k?: keyof FluxResult) => {
    const v = x && k ? x[k] : null;
    return typeof v === "number" ? montant(v) : "–";
  };
  const ecart = n ? (c.postes?.postes["actif.liquidites"] ?? 0) - n.tresorerieCloture : 0;
  return (
    <>
      <p className="ef5-aide">Méthode indirecte. Les montants de financement se saisissent ici ; le reste vient de la balance et du registre.</p>
      <table className="ef-etat ef5-compare">
        <caption className="sr-only">Flux de trésorerie, {c.exercice}</caption>
        {enTetes(c)}
        <tbody>
          {FLUX.map(([t, lib, k, saisie], i) =>
            t === "section" ? (
              <tr key={i} className="ef-etat__masse">
                <th scope="rowgroup" colSpan={3}>
                  {lib}
                </th>
              </tr>
            ) : t === "sous" ? (
              <tr key={i} className="ef5-sous">
                <th scope="row" colSpan={3}>
                  {lib}
                </th>
              </tr>
            ) : (
              <tr key={i} className={cn(t === "retrait" && "ef5-retrait", t === "total" && "ef5-total", t === "grand" && "ef5-grand")}>
                <th scope="row">{lib}</th>
                <td>
                  {saisie && n ? (
                    <ChampMontant lecture={c.lecture} valeur={(saisi?.[saisie] as number | undefined) ?? 0} libelle={`${lib}, ${c.exercice}`} onEnregistrer={(v) => enregistrer(saisie, v)} />
                  ) : (
                    val(n, k)
                  )}
                </td>
                <td>{val(m, k)}</td>
              </tr>
            ),
          )}
        </tbody>
      </table>
      {n && (
        <p className={cn("ef5-verif", Math.abs(ecart) < 0.01 ? "is-ok" : "is-ko")}>
          {Math.abs(ecart) < 0.01
            ? `Trésorerie de clôture égale aux liquidités du bilan (${montant(n.tresorerieCloture)}).`
            : `Écart de ${montant(ecart)} avec les liquidités du bilan : un mouvement de financement ou d'immobilisation manque sans doute.`}
        </p>
      )}
    </>
  );
}

/* ---------- Variation des immobilisations ---------- */
type CleMvt = "acquisitions" | "cessions" | "dotations" | "reprises";
const COLS: [keyof ReturnType<typeof computeImmoVariation>[number], string, CleMvt?][] = [
  ["brutOuverture", "Brut ouverture"],
  ["acquisitions", "Acquisitions", "acquisitions"],
  ["cessions", "Cessions", "cessions"],
  ["brutCloture", "Brut clôture"],
  ["amortOuverture", "Amort. ouverture"],
  ["dotations", "Dotations", "dotations"],
  ["reprises", "Reprises", "reprises"],
  ["amortCloture", "Amort. clôture"],
  ["netCloture", "Valeur nette"],
];

function FeuilleVariation({ c }: { c: Cloture }) {
  const saveImmo = useBalances((s) => s.saveImmoMouvement);
  const societeId = c.societe?.id ?? "";
  const lignes = computeImmoVariation(c.exercice, c.postes!.postes, c.avant?.postes ?? null, c.immoMouvements);
  const saisi = (masse: ImmoMasse) => c.immoSaisis.find((x) => x.exercice === c.exercice && x.masse === masse);

  // Comme auparavant : une masse hors registre et sans saisie reçoit une fois les mouvements déduits de la balance, modifiables ensuite.
  const applique = useRef<string | null>(null);
  useEffect(() => {
    if (c.lecture || !c.postes || applique.current === c.exercice) return;
    applique.current = c.exercice;
    for (const masse of MASSES) {
      if (c.massesRegistre.includes(masse) || saisi(masse)) continue;
      const s = suggestImmoMouvement(masse, c.postes.postesDebit, c.postes.postesCredit, c.avant?.postesDebit ?? null, c.avant?.postesCredit ?? null);
      if (s && (s.acquisitions || s.cessions || s.dotations || s.reprises)) void saveImmo(societeId, c.exercice, masse, s).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.exercice, c.postes, c.lecture]);

  const enregistrer = (masse: ImmoMasse, cle: CleMvt, v: number) => {
    const l = lignes.find((x) => x.masse === masse)!;
    return saveImmo(societeId, c.exercice, masse, { acquisitions: l.acquisitions, cessions: l.cessions, dotations: l.dotations, reprises: l.reprises, [cle]: v });
  };
  const total = (k: (typeof COLS)[number][0]) => lignes.reduce((t, l) => t + (l[k] as number), 0);
  return (
    <>
      <p className="ef5-aide">
        {c.massesRegistre.length
          ? `Les ${c.massesRegistre.map((x) => MASSE_LABELS[x].toLowerCase()).join(" et ")} se calculent depuis le registre ; les autres mouvements se saisissent ici.`
          : "Mouvements de l'exercice, saisis ici ; les ouvertures se déduisent des soldes de clôture."}
      </p>
      <table className="ef-etat ef5-large">
        <caption className="sr-only">Variation des immobilisations, {c.exercice}</caption>
        <thead>
          <tr>
            <th scope="col">Masse</th>
            {COLS.map(([k, lib]) => (
              <th key={k} scope="col">
                {lib}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lignes.map((l) => {
            const registre = c.massesRegistre.includes(l.masse);
            return (
              <tr key={l.masse}>
                <th scope="row">
                  {MASSE_LABELS[l.masse]}
                  {registre && <span className="ef5-cede">Depuis le registre</span>}
                  {l.brutOuvertureEcart !== null && Math.abs(l.brutOuvertureEcart) > 0.01 && (
                    <span className="ef5-cede is-rouge">Ouverture : écart de {montant(l.brutOuvertureEcart)} avec la clôture {c.avant?.exercice}</span>
                  )}
                </th>
                {COLS.map(([k, lib, saisie]) => (
                  <td key={k} className={cn((k === "brutCloture" || k === "amortCloture" || k === "netCloture") && "is-fort")}>
                    {saisie && !registre ? (
                      <ChampMontant
                        lecture={c.lecture}
                        valeur={l[k] as number}
                        libelle={`${lib}, ${MASSE_LABELS[l.masse]}, ${c.exercice}`}
                        onEnregistrer={(v) => enregistrer(l.masse, saisie, v)}
                      />
                    ) : (
                      montant(l[k] as number)
                    )}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            {COLS.map(([k]) => (
              <td key={k}>{montant(total(k))}</td>
            ))}
          </tr>
        </tfoot>
      </table>
    </>
  );
}

/* ---------- Registre des immobilisations ---------- */
function FeuilleRegistre({ c, onBien }: { c: Cloture; onBien: (a: ActionBien, b?: ImmoBien) => void }) {
  const lignes = c.biensExercice;
  const parCategorie = c.categories
    .map((k) => ({ k, ls: lignes.filter((x) => x.categorie.id === k.id) }))
    .filter((g) => g.ls.length > 0);
  const somme = (ls: typeof lignes, k: "coutAcquisition" | "dotations" | "amortCloture" | "vcn") =>
    ls.reduce((t, x) => t + (k === "coutAcquisition" ? x.bien.coutAcquisition : x[k]), 0);
  return (
    <div className="ef5-registre">
      {!c.lecture && (
        <div className="ef3-outils">
          <button type="button" className="efq-b is-petit is-plein" onClick={() => onBien("ajouter")}>
            <Plus aria-hidden="true" />
            Ajouter un bien
          </button>
          <button type="button" className="efq-b is-petit" onClick={() => onBien("importer")}>
            <Upload aria-hidden="true" />
            Importer des biens
          </button>
        </div>
      )}
      {!lignes.length && (
        <Vide>
          Aucun bien en {c.exercice}. {c.biens.length ? "Les biens du registre sont acquis après ou cédés avant cet exercice." : "Ajoutez les biens un à un, ou importez le fichier Excel des immobilisations."}
        </Vide>
      )}
      {parCategorie.map(({ k, ls }) => (
        <section key={k.id} className="ef5-cat" aria-label={k.nom}>
          <h4>
            {k.nom} <small>{k.masse}, {String(k.taux).replace(".", ",")} %</small>
          </h4>
          <div className="ef-defile">
            <table className="ef-etat">
              <caption className="sr-only">
                {k.nom}, exercice {c.exercice}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Bien</th>
                  <th scope="col">Acquis le</th>
                  <th scope="col">Coût</th>
                  <th scope="col">Taux</th>
                  <th scope="col">Dotation {c.exercice}</th>
                  <th scope="col">Amort. cumulés</th>
                  <th scope="col">Valeur nette</th>
                  {!c.lecture && (
                    <th scope="col">
                      <span className="sr-only">Actions</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {ls.map((x) => {
                  const b = x.bien;
                  return (
                    <tr key={b.id}>
                      <th scope="row">
                        {b.libelle || k.nom}
                        {b.dateCession && (
                          <span className="ef5-cede">
                            Cédé le {new Date(`${b.dateCession}T00:00:00`).toLocaleDateString("fr-FR")}
                            {b.valeurCession ? ` pour ${montant(b.valeurCession)}` : ", sans prix de cession"}
                          </span>
                        )}
                      </th>
                      <td>{new Date(`${b.dateAcquisition}T00:00:00`).toLocaleDateString("fr-FR")}</td>
                      <td>{montant(b.coutAcquisition)}</td>
                      <td>{String(b.taux).replace(".", ",")} %</td>
                      <td>{montant(x.dotations)}</td>
                      <td>{montant(x.amortCloture)}</td>
                      <td>{montant(x.vcn)}</td>
                      {!c.lecture && (
                        <td className="ef5-actions">
                          <MenuEtats
                            libelle={`Actions pour ${b.libelle || k.nom}`}
                            choix={[
                              { libelle: "Modifier", icone: Pencil, onChoisir: () => onBien("modifier", b) },
                              b.dateCession
                                ? { libelle: "Annuler la cession", icone: RotateCcw, onChoisir: () => onBien("annuler-cession", b) }
                                : { libelle: "Céder le bien", icone: Ban, onChoisir: () => onBien("ceder", b) },
                              { libelle: "Supprimer", icone: Trash2, rouge: true, onChoisir: () => onBien("supprimer", b) },
                            ]}
                          />
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={2}>
                    Total {k.nom}
                  </th>
                  <td>{montant(somme(ls, "coutAcquisition"))}</td>
                  <td />
                  <td>{montant(somme(ls, "dotations"))}</td>
                  <td>{montant(somme(ls, "amortCloture"))}</td>
                  <td>{montant(somme(ls, "vcn"))}</td>
                  {!c.lecture && <td />}
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

/* ---------- Contrôle des états (recoupements) ---------- */
function FeuilleControle({ c }: { c: Cloture }) {
  const tous = computeControle(c.postesParExercice, c.immoMouvements, c.financement, c.tdrfLignes, c.tdrfParametres);
  const ex = tous.find((x) => x.exercice === c.exercice);
  if (!ex) return null;
  return (
    <table className="ef-etat ef5-compare">
      <caption className="sr-only">Contrôle des états financiers, {c.exercice}</caption>
      <thead>
        <tr>
          <th scope="col">Recoupement</th>
          <th scope="col">Première source</th>
          <th scope="col">Seconde source</th>
          <th scope="col">Écart</th>
        </tr>
      </thead>
      <tbody>
        {ex.lignes.map((l, i) => {
          const ko = ecartNonNul(l);
          return (
            <tr key={i} className={cn(ko && "is-ko")}>
              <th scope="row">{l.libelle}</th>
              <td>
                {montant(l.valeur1)}
                <span className="ef5-cede">{l.sourceLabel1.toLowerCase()}</span>
              </td>
              <td>
                {montant(l.valeur2)}
                <span className="ef5-cede">{l.sourceLabel2.toLowerCase()}</span>
              </td>
              <td className={cn(ko && "is-rouge")}>{ko ? montant(l.valeur1 - l.valeur2) : "Concordant"}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
