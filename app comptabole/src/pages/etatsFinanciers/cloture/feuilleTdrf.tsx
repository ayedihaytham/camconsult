import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { lireMontant, montant } from "@/lib/etatsFinanciers/cloture";
import { resultatComptableAvantImpot } from "@/lib/etatsFinanciers/postes";
import { computeTdrf } from "@/lib/etatsFinanciers/tdrf";
import { cn } from "@/lib/utils";
import { useBalances } from "@/store/balances";
import type { TdrfKind, TdrfLigne, TdrfParametres } from "@/types";
import { ChampMontant } from "./pieces";
import type { Cloture } from "./useCloture";

/*
 * TDRF de l'exercice (Annexe n°2, note commune n°26/2016) : l'enchaînement exact du formulaire, calculé par computeTdrf. Les montants
 * se saisissent dans la feuille et s'enregistrent en sortant du champ ; les lignes libres s'ajoutent sous chaque groupe.
 */

type Params = Omit<TdrfParametres, "societeId" | "exercice" | "majLe">;
type Cle = keyof Params;

const DEFAUT: Params = {
  chiffreAffairesLocal: 0,
  chiffreAffairesExport: 0,
  tauxImposition: 0.2,
  tauxExport: 0.2,
  tauxMinimum: 0.002,
  plancherMinimum: 500,
  contributionSociale: 0,
  excedentsAcomptes: 0,
  pertesChangeNonRealisees: 0,
  gainsChangeNonRealisesAnterieurs: 0,
  remunerationsExcedentairesTitres: 0,
  chargesEspeces5000: 0,
  moinsValueCessionTitresOpcvm: 0,
  impotsDirectsLieuAutrui: 0,
  taxeVoyage: 0,
  transactionsAmendesPenalites: 0,
  depensesEssaimage: 0,
  facturesNonParvenues: 0,
  amortissementsBiensReevalues: 0,
  provisionsNonDeductibles: 0,
  provisionsCreancesDouteusesReintegrees: 0,
  produitsEtranger: 0,
  provisionsCreancesDouteuses: 0,
  provisionsDeprecStocksVente: 0,
  provisionsDeprecActionsCotees: 0,
  provisionsNonExigibiliteEngagements: 0,
  moinsValueLeveeOption: 0,
  reintegrationAmortissementsExercice: 0,
  deductionDeficitsReportes: 0,
  deductionAmortissementsExercice: 0,
  deductionAmortissementsDifferes: 0,
  interetsDepotsTitresDevises: 0,
  excedentsAnterieurs: 0,
  acomptesProvisionnelsPayes: 0,
  retenueALaSource: 0,
  avanceIrppImport: 0,
};

const LIB: Partial<Record<Cle, string>> = {
  pertesChangeNonRealisees: "1.10 Pertes de change non réalisées",
  gainsChangeNonRealisesAnterieurs: "1.11 Gains de change non réalisés antérieurement non imposés",
  remunerationsExcedentairesTitres: "1.12 Rémunérations excédentaires des titres participatifs et des comptes courants associés",
  chargesEspeces5000: "1.13 Charges d'une valeur ≥ 5 000 dinars payées en espèces",
  moinsValueCessionTitresOpcvm: "1.14 Moins-value de cession des titres d'OPCVM dans la limite des dividendes distribués",
  impotsDirectsLieuAutrui: "1.15 Impôts directs supportés au lieu et place d'autrui",
  taxeVoyage: "1.16 Taxe de voyage",
  transactionsAmendesPenalites: "1.17 Transactions, amendes, confiscations et pénalités non déductibles",
  depensesEssaimage: "1.18 Dépenses excédentaires engagées pour les opérations d'essaimage",
  facturesNonParvenues: "1.19 Factures non parvenues",
  amortissementsBiensReevalues: "2.1 Amortissements non déductibles relatifs aux biens réévalués",
  provisionsNonDeductibles: "3.1 Provisions non déductibles",
  provisionsCreancesDouteusesReintegrees: "3.2 Provisions pour créances douteuses (hors établissements de crédit)",
  produitsEtranger: "Produits réalisés par les établissements situés à l'étranger",
  provisionsCreancesDouteuses: "Provisions pour créances douteuses",
  provisionsDeprecStocksVente: "Provisions pour dépréciation des stocks destinés à la vente",
  provisionsDeprecActionsCotees: "Provisions pour dépréciation des actions cotées en bourse",
  provisionsNonExigibiliteEngagements: "Provisions pour non-exigibilité des engagements techniques (assurances)",
  moinsValueLeveeOption: "Moins-value de la levée d'option de souscription ou d'acquisition",
  reintegrationAmortissementsExercice: "Réintégration des amortissements de l'exercice (s'ajoute au résultat)",
  deductionDeficitsReportes: "Déduction des déficits reportés",
  deductionAmortissementsExercice: "Déduction des amortissements de l'exercice",
  deductionAmortissementsDifferes: "Déduction des amortissements différés en périodes déficitaires",
  interetsDepotsTitresDevises: "Intérêts des dépôts et titres en devises ou en dinars convertibles",
  chiffreAffairesLocal: "Chiffre d'affaires local",
  chiffreAffairesExport: "Chiffre d'affaires export",
  tauxImposition: "Taux d'imposition (%)",
  tauxExport: "Taux d'imposition, part export (%)",
  tauxMinimum: "Taux minimum d'impôt (%), sur le chiffre d'affaires local",
  plancherMinimum: "Plancher du minimum d'impôt",
  contributionSociale: "Contribution sociale de solidarité",
  excedentsAcomptes: "Excédents et acomptes provisionnels imputables",
  excedentsAnterieurs: "Excédents antérieurs",
  acomptesProvisionnelsPayes: "Acomptes provisionnels payés",
  retenueALaSource: "Retenue à la source",
  avanceIrppImport: "Avance IRPP sur import",
};
const TAUX = new Set<Cle>(["tauxImposition", "tauxExport", "tauxMinimum"]);
const NON_DEDUCTIBLES: Cle[] = [
  "pertesChangeNonRealisees",
  "gainsChangeNonRealisesAnterieurs",
  "remunerationsExcedentairesTitres",
  "chargesEspeces5000",
  "moinsValueCessionTitresOpcvm",
  "impotsDirectsLieuAutrui",
  "taxeVoyage",
  "transactionsAmendesPenalites",
  "depensesEssaimage",
  "facturesNonParvenues",
];

export function FeuilleTdrf({ c }: { c: Cloture }) {
  const save = useBalances((s) => s.saveTdrfParametres);
  const societeId = c.societe?.id ?? "";
  const enregistre = c.tdrfParametres.find((p) => p.exercice === c.exercice);
  const postes = c.postes!;
  const export_ = postes.caExportSuggere > 0;
  const base: Params = {
    ...DEFAUT,
    ...(enregistre ?? {}),
    chiffreAffairesLocal: enregistre?.chiffreAffairesLocal || postes.caLocalSuggere || 0,
    chiffreAffairesExport: enregistre?.chiffreAffairesExport || postes.caExportSuggere || 0,
    tauxImposition: enregistre?.tauxImposition ?? (export_ ? 0.15 : 0.2),
    tauxExport: enregistre?.tauxExport ?? (export_ ? 0.1 : 0.2),
  };
  const [p, setP] = useState<Params>(base);
  useEffect(() => setP(base), [enregistre, c.exercice]); // eslint-disable-line react-hooks/exhaustive-deps

  // Comme auparavant : sans paramètres pour l'exercice, le chiffre d'affaires lu dans la balance s'enregistre une fois (sinon l'export
  // verrait des zéros) ; tout reste modifiable.
  const applique = useRef<string | null>(null);
  useEffect(() => {
    if (c.lecture || enregistre || applique.current === c.exercice) return;
    applique.current = c.exercice;
    if (postes.caLocalSuggere || postes.caExportSuggere) void save(societeId, c.exercice, base).catch(() => undefined);
  }, [c.exercice, enregistre, c.lecture]); // eslint-disable-line react-hooks/exhaustive-deps

  const lignes = c.tdrfLignes.filter((l) => l.exercice === c.exercice);
  const r = computeTdrf(resultatComptableAvantImpot(postes.postes), lignes, p);
  const modifier = (k: Cle, v: number) => {
    const suivant = { ...p, [k]: v };
    setP(suivant);
    return save(societeId, c.exercice, suivant);
  };
  const champ = (k: Cle, negatif = false) => (
    <tr key={k} className="ef5-retrait">
      <th scope="row">{LIB[k]}</th>
      <td>
        {TAUX.has(k) ? (
          <ChampTaux lecture={c.lecture} valeur={p[k] as number} libelle={LIB[k]!} onEnregistrer={(v) => modifier(k, v)} />
        ) : (
          <ChampMontant lecture={c.lecture} valeur={p[k] as number} libelle={LIB[k]!} onEnregistrer={(v) => modifier(k, v)} />
        )}
        {negatif && <span className="sr-only"> (vient en diminution)</span>}
      </td>
    </tr>
  );
  const lu = (lib: string, v: number, cls?: string) => (
    <tr key={lib} className={cls ?? "ef5-retrait"}>
      <th scope="row">{lib}</th>
      <td>{montant(v)}</td>
    </tr>
  );
  const section = (t: string) => (
    <tr key={t} className="ef-etat__masse">
      <th scope="rowgroup" colSpan={2}>
        {t}
      </th>
    </tr>
  );

  return (
    <table className="ef-etat ef5-tdrf ef8-cartes">
      <caption className="sr-only">Tableau de détermination du résultat fiscal {c.exercice}</caption>
      <thead>
        <tr>
          <th scope="col">Rubrique</th>
          <th scope="col">{c.exercice}</th>
        </tr>
      </thead>
      <tbody>
        {lu("Résultat comptable avant impôt", r.resultatComptable, "ef5-total")}
        {section("Réintégrations, charges non déductibles")}
        {NON_DEDUCTIBLES.map((k) => champ(k))}
        {section("Réintégrations, amortissements")}
        {champ("amortissementsBiensReevalues")}
        {section("Réintégrations, provisions")}
        {champ("provisionsNonDeductibles")}
        {champ("provisionsCreancesDouteusesReintegrees")}
        <LignesLibres c={c} kind="reintegration" titre="Autres réintégrations" lignes={lignes.filter((l) => l.kind === "reintegration")} />
        {lu("Total des réintégrations", r.totalReintegrations, "ef5-total")}

        {section("Déductions")}
        {champ("produitsEtranger")}
        {lu("Résultat fiscal avant déduction des provisions", r.resultatFiscalAvantDeductionProvisions, "ef5-total")}
        {section("Déduction des provisions, plafonnée à 50 % du résultat fiscal")}
        {champ("provisionsCreancesDouteuses")}
        {champ("provisionsDeprecStocksVente")}
        {champ("provisionsDeprecActionsCotees")}
        {champ("provisionsNonExigibiliteEngagements")}
        {lu("Plafond (50 %)", r.plafondProvisions)}
        {lu("Provisions déductibles (plafonnées)", r.provisionsDeductibles)}
        {lu("Résultat fiscal après déduction des provisions", r.resultatFiscalApresProvisions, "ef5-total")}
        {section("Moins-value de levée d'option, plafonnée à 5 % du résultat")}
        {champ("moinsValueLeveeOption")}
        {lu("Plafond (5 %)", r.plafondMoinsValueLeveeOption)}
        {lu("Déductible (plafonnée)", r.moinsValueLeveeOptionDeductible)}
        {lu("Résultat fiscal avant déduction des déficits et amortissements", r.resultatFiscalAvantDeficitsAmortissements, "ef5-total")}
        {section("Amortissements différés et déficits reportés")}
        {champ("reintegrationAmortissementsExercice")}
        {champ("deductionDeficitsReportes")}
        {champ("deductionAmortissementsExercice")}
        {champ("deductionAmortissementsDifferes")}
        {lu("Résultat fiscal après déduction des déficits et amortissements", r.resultatFiscalApresDeficitsAmortissements, "ef5-total")}
        {section("Bénéfices ou revenus exceptionnels non imposables")}
        {champ("interetsDepotsTitresDevises")}
        <LignesLibres c={c} kind="deduction" titre="Autres déductions" lignes={lignes.filter((l) => l.kind === "deduction")} />
        {lu("Résultat imposable", r.resultatImposable, "ef5-grand")}

        {section("Détermination de l'impôt")}
        <tr className="ef5-sous">
          <th scope="row" colSpan={2}>
            Chiffre d'affaires lu dans la balance (libellés des comptes de ventes), à vérifier.
          </th>
        </tr>
        {champ("chiffreAffairesLocal")}
        {champ("chiffreAffairesExport")}
        {champ("tauxImposition")}
        {champ("tauxExport")}
        {champ("tauxMinimum")}
        {champ("plancherMinimum")}
        {lu("Impôt au taux (résultat imposable réparti local / export)", r.isCalcule)}
        {lu("Minimum d'impôt (plancher inclus)", r.minimumImpot)}
        {lu("Impôt sur les sociétés (le plus élevé des deux)", r.impotSocietes, "ef5-total")}

        {section("Contribution sociale et impôts à payer")}
        {champ("contributionSociale")}
        {champ("excedentsAcomptes", true)}
        {champ("excedentsAnterieurs", true)}
        {champ("acomptesProvisionnelsPayes", true)}
        {champ("retenueALaSource", true)}
        {champ("avanceIrppImport", true)}
        <tr className="ef5-grand">
          <th scope="row">
            Impôts à payer (report)
            {r.tauxEffectif !== null && <span className="ef5-cede">Taux effectif : {(r.tauxEffectif * 100).toFixed(1).replace(".", ",")} %</span>}
          </th>
          <td>{montant(r.impotsAPayer)}</td>
        </tr>
      </tbody>
    </table>
  );
}

/** Un taux saisi en pour cent, enregistré en fraction (20 % → 0,2), comme le modèle. */
function ChampTaux({ valeur, libelle, onEnregistrer, lecture }: { valeur: number; libelle: string; onEnregistrer: (n: number) => Promise<unknown>; lecture?: boolean }) {
  const affiche = (n: number) => String(Math.round(n * 100 * 1000) / 1000).replace(".", ",");
  const [v, setV] = useState(affiche(valeur));
  const [erreur, setErreur] = useState(false);
  useEffect(() => setV(affiche(valeur)), [valeur]);
  if (lecture) return <span className="ef5-montant is-lecture">{affiche(valeur)} %</span>;
  return (
    <span className="ef5-taux">
      <input
        className={cn("ef5-montant", erreur && "is-erreur")}
        inputMode="decimal"
        aria-label={libelle}
        aria-invalid={erreur}
        value={v}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => {
          const n = lireMontant(v);
          if (n === null || n < 0 || n > 100) return setErreur(true);
          setErreur(false);
          if (Math.abs(n / 100 - valeur) > 1e-9) void onEnregistrer(n / 100);
        }}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      />
      <span aria-hidden="true">%</span>
    </span>
  );
}

/** Les lignes libres d'un groupe (ce que le formulaire ne prévoit pas) : modifiables, supprimables, et une ligne pour en ajouter. */
function LignesLibres({ c, kind, titre, lignes }: { c: Cloture; kind: TdrfKind; titre: string; lignes: TdrfLigne[] }) {
  const add = useBalances((s) => s.addTdrfLigne);
  const update = useBalances((s) => s.updateTdrfLigne);
  const remove = useBalances((s) => s.removeTdrfLigne);
  const [nouvelle, setNouvelle] = useState<{ libelle: string; montant: string } | null>(null);
  const societeId = c.societe?.id ?? "";
  const ajouter = async () => {
    if (!nouvelle) return;
    const m = lireMontant(nouvelle.montant);
    if (!nouvelle.libelle.trim() || m === null) return;
    await add(societeId, c.exercice, kind, nouvelle.libelle.trim(), m);
    setNouvelle(null);
  };
  const retirer = async (l: TdrfLigne) => {
    await remove(l.id);
    toast.success(`Ligne « ${l.libelle} » supprimée`, {
      action: { label: "Annuler", onClick: () => void add(societeId, l.exercice, l.kind, l.libelle, l.montant).catch(() => undefined) },
    });
  };
  if (c.lecture && !lignes.length) return null;
  return (
    <>
      <tr className="ef5-sous">
        <th scope="row" colSpan={2}>
          {titre}
        </th>
      </tr>
      {lignes.map((l) => (
        <tr key={l.id} className="ef5-retrait">
          <th scope="row">
            {c.lecture ? (
              l.libelle
            ) : (
              <span className="ef5-libre">
                <input
                  className="ef5-libelle"
                  aria-label={`Libellé de la ligne ${l.libelle}`}
                  defaultValue={l.libelle}
                  onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== l.libelle && void update(l.id, { libelle: e.target.value.trim() })}
                />
                <button type="button" className="efq-menu__bouton" aria-label={`Supprimer la ligne ${l.libelle}`} onClick={() => void retirer(l)}>
                  <Trash2 aria-hidden="true" />
                </button>
              </span>
            )}
          </th>
          <td>
            <ChampMontant lecture={c.lecture} valeur={l.montant} libelle={`Montant de ${l.libelle}`} onEnregistrer={(v) => update(l.id, { montant: v })} />
          </td>
        </tr>
      ))}
      {!c.lecture && (
        <tr className="ef5-retrait ef5-ajout">
          {nouvelle ? (
            <>
              <th scope="row">
                <span className="ef5-libre">
                  <input
                    className="ef5-libelle"
                    aria-label={`Libellé, ${titre.toLowerCase()}`}
                    placeholder="Libellé de la ligne"
                    autoFocus
                    value={nouvelle.libelle}
                    onChange={(e) => setNouvelle({ ...nouvelle, libelle: e.target.value })}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") void ajouter();
                      if (e.key === "Escape") setNouvelle(null);
                    }}
                  />
                  <button type="button" className="efq-b is-petit is-plein" onClick={() => void ajouter()} disabled={!nouvelle.libelle.trim()}>
                    Ajouter
                  </button>
                  <button type="button" className="efq-b is-petit" onClick={() => setNouvelle(null)}>
                    Annuler
                  </button>
                </span>
              </th>
              <td>
                <input
                  className="ef5-montant"
                  inputMode="decimal"
                  aria-label={`Montant, ${titre.toLowerCase()}`}
                  placeholder="0,000"
                  value={nouvelle.montant}
                  onChange={(e) => setNouvelle({ ...nouvelle, montant: e.target.value })}
                  onKeyDown={(e) => e.key === "Enter" && void ajouter()}
                />
              </td>
            </>
          ) : (
            <td colSpan={2}>
              <button type="button" className="efq-lien" onClick={() => setNouvelle({ libelle: "", montant: "" })}>
                <Plus aria-hidden="true" />
                Ajouter une ligne
              </button>
            </td>
          )}
        </tr>
      )}
    </>
  );
}
