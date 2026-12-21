import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Landmark } from "lucide-react";
import { arrondi3 as round3 } from "../../../../shared/arrondi.js";
import { facturesCitees } from "@/lib/banque";
import { coursDuMois, coursParUnite } from "@/lib/coursChange";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { calculerRs, MODE_LABELS, soldesFactures, type ReglementPrefill } from "@/lib/fournisseurs";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import { useCoursChange } from "@/store/coursChange";
import type { ReglementInput } from "@/store/fournisseurs";
import type { FactureFournisseur, ModeReglement, ReglementFournisseur } from "@/types";
import { Champ } from "@/pages/etatsFinanciers/cloture/pieces";

const enTexte = (n: number) => (n ? fmtMontant(n) : "");
const MODES = Object.entries(MODE_LABELS) as [ModeReglement, string][];

/**
 * Le règlement se compose là où il est demandé, dans le compte du fournisseur (docs/fournisseurs-compte.md) : factures cochées (montant proposé =
 * reste dû), retenue à la source, mode, banque. Depuis un paiement en banque : date, référence et factures citées sont reprises, la retenue
 * est ce que le virement n'a pas couvert. La logique est celle de l'ancien formulaire.
 */
export function Reglement({
  societeId,
  fournisseurCle,
  factures,
  reglements,
  reglement,
  prefill,
  choixDepart = [],
  doublons,
  onFermer,
  onEnregistrer,
}: {
  societeId: string;
  fournisseurCle: string;
  /** Factures de ce fournisseur. */
  factures: FactureFournisseur[];
  /** Tous les règlements de la société (pour connaître le solde de chaque facture). */
  reglements: ReglementFournisseur[];
  /** Règlement à modifier, ou null pour un nouveau. */
  reglement: ReglementFournisseur | null;
  /** Paiement en banque d'où vient ce nouveau règlement. */
  prefill: ReglementPrefill | null;
  /** Factures à cocher d'emblée (« Régler cette facture »). */
  choixDepart?: string[];
  doublons: ReadonlySet<string>;
  onFermer: () => void;
  /** Rejette en cas d'échec : la saisie reste ouverte. */
  onEnregistrer: (data: ReglementInput) => Promise<void>;
}) {
  const soldes = useMemo(() => soldesFactures(factures, reglements), [factures, reglements]);
  const dejaAffecte = (id: string) => reglement?.affectations.find((a) => a.mouvementId === id)?.montant ?? 0;
  /** Part de la facture qu'on peut encore régler (en modifiant, on récupère la part de ce règlement). */
  const disponible = (f: FactureFournisseur) => round3((soldes.get(f.id)?.solde ?? f.montant) + dejaAffecte(f.id));
  const devises = useMemo(() => [...new Set(factures.map((f) => f.devise))], [factures]);

  // Départ : le règlement modifié, sinon le dernier règlement du fournisseur (banque, taux), sinon le paiement en banque.
  const [depart] = useState(() => {
    const dernier = [...reglements].reverse().find((r) => r.fournisseurCle === fournisseurCle);
    const deviseLibre = factures.find((f) => disponible(f) > 0.0015)?.devise ?? devises[0] ?? "TND";
    if (reglement) {
      return {
        devise: reglement.devise, date: reglement.date ?? "", mode: reglement.mode, reference: reglement.reference, banque: reglement.banque, cours: reglement.cours,
        rsTaux: reglement.rsTaux, rsMontant: reglement.rsMontant, rsTouche: true, rsNumero: reglement.rsNumero, note: reglement.note,
        choix: Object.fromEntries(reglement.affectations.map((a) => [a.mouvementId, enTexte(a.montant)])),
      };
    }
    if (prefill) {
      const devise = devises.includes(prefill.devise) ? prefill.devise : deviseLibre;
      const citees = facturesCitees(prefill.libelle, factures.filter((f) => f.devise === devise && disponible(f) > 0.0015));
      const selection = Object.fromEntries(citees.map((id) => [id, disponible(factures.find((f) => f.id === id)!)]));
      const total = round3(Object.values(selection).reduce((s, m) => s + m, 0));
      // Facture et compte dans la même devise : la retenue est ce que le virement n'a pas couvert. Devises différentes (facture en EUR
      // payée d'un compte en dinars) : les montants ne se comparent pas ; pas de retenue déduite, et le cours est celui du paiement réel.
      const memeDevise = devise === prefill.devise;
      const rs = memeDevise && total > 0 ? Math.max(0, round3(total - prefill.montant)) : 0;
      const coursPaye = !memeDevise && prefill.devise === "TND" && devise !== "TND" && total > 0 ? Math.round((prefill.montant / total) * 1e5) / 1e5 : 0;
      return {
        devise, date: prefill.date, mode: (/CHEQ/i.test(prefill.libelle) ? "cheque" : "virement") as ModeReglement, reference: prefill.reference, banque: prefill.banque || dernier?.banque || "",
        cours: coursPaye || (devise !== "TND" && prefill.cours ? prefill.cours : 0),
        rsTaux: memeDevise && total > 0 ? round3((rs / total) * 100) : 0, rsMontant: rs, rsTouche: memeDevise && total > 0, rsNumero: "", note: "",
        choix: Object.fromEntries(Object.entries(selection).map(([id, m]) => [id, enTexte(m)])),
      };
    }
    const cochees = factures.filter((f) => choixDepart.includes(f.id));
    return {
      devise: cochees[0]?.devise ?? deviseLibre, date: "", mode: "virement" as ModeReglement, reference: "", banque: dernier?.banque ?? "", cours: 0,
      rsTaux: dernier?.rsTaux ?? 1, rsMontant: 0, rsTouche: false, rsNumero: "", note: "",
      choix: Object.fromEntries(cochees.map((f) => [f.id, enTexte(disponible(f))])),
    };
  });

  const [devise, setDevise] = useState(depart.devise);
  const [date, setDate] = useState(depart.date);
  const [mode, setMode] = useState<ModeReglement>(depart.mode);
  const [reference, setReference] = useState(depart.reference);
  const [banque, setBanque] = useState(depart.banque);
  const [cours, setCours] = useState(depart.cours ? String(depart.cours).replace(".", ",") : "");
  const [rsTaux, setRsTaux] = useState(String(depart.rsTaux).replace(".", ","));
  const [rsMontant, setRsMontant] = useState(enTexte(depart.rsMontant));
  const [rsTouche, setRsTouche] = useState(depart.rsTouche);
  const [rsNumero, setRsNumero] = useState(depart.rsNumero);
  const [note, setNote] = useState(depart.note);
  const [choix, setChoix] = useState<Record<string, string>>(depart.choix);
  const [envoi, setEnvoi] = useState(false);

  const fetchCours = useCoursChange((s) => s.fetch);
  const tableCours = useCoursChange((s) => s.cours);
  const tableDevises = useCoursChange((s) => s.devises);
  useEffect(() => {
    if (devise !== "TND") void fetchCours();
  }, [devise, fetchCours]);

  const candidates = factures.filter((f) => f.devise === devise && (disponible(f) > 0.0015 || f.id in choix));
  const parts = Object.fromEntries(Object.entries(choix).map(([id, t]) => [id, lireMontant(t)]));
  const brut = round3(Object.values(parts).reduce<number>((s, m) => s + (m ?? 0), 0));
  const taux = lireMontant(rsTaux) ?? 0;
  const rsCalcule = calculerRs(brut, taux);
  const rs = rsTouche ? (lireMontant(rsMontant) ?? 0) : rsCalcule;
  const vire = round3(brut - rs);
  const coursN = lireMontant(cours) ?? 0;
  const partInvalide = Object.values(parts).some((m) => m === null || m < 0);
  const invalide = brut <= 0 || rs > brut || partInvalide;
  // Écart avec le paiement en banque, dans la devise du compte : même devise, le viré ; compte en dinars et facture en devise, le viré
  // converti au cours saisi (sans cours, pas de comparaison). Autres couples de devises : rien à comparer.
  const deviseBanque = prefill?.devise ?? devise;
  const vireBanque = deviseBanque === devise ? vire : deviseBanque === "TND" && coursN > 0 ? round3(vire * coursN) : null;
  const ecartBanque = prefill && !reglement && vireBanque !== null ? round3(vireBanque - prefill.montant) : 0;
  const toleranceBanque = deviseBanque === devise ? 0.0015 : Math.max(0.01, (prefill?.montant ?? 0) * 0.001);
  const trouve = devise !== "TND" ? coursDuMois(tableCours, devise, date) : undefined;
  const suggere = trouve ? coursParUnite(trouve, tableDevises) : null;

  function basculer(f: FactureFournisseur) {
    setChoix((c) => {
      const suite = { ...c };
      if (f.id in suite) delete suite[f.id];
      else suite[f.id] = enTexte(disponible(f));
      return suite;
    });
  }

  async function enregistrer() {
    if (invalide) return;
    setEnvoi(true);
    try {
      await onEnregistrer({
        societeId,
        fournisseurCle,
        dateReglement: date || null,
        mode,
        reference: reference.trim(),
        banque: banque.trim(),
        devise,
        cours: devise === "TND" ? 0 : coursN,
        rsTaux: taux,
        rsNumero: rsNumero.trim(),
        rsMontant: rs,
        note: note.trim(),
        mouvementBancaireId: reglement ? reglement.mouvementBancaireId : (prefill?.mouvementId ?? null),
        affectations: Object.entries(parts)
          .filter(([, m]) => (m ?? 0) > 0)
          .map(([mouvementId, montant]) => ({ mouvementId, montant: montant ?? 0 })),
      });
      onFermer();
    } catch {
      setEnvoi(false);
    }
  }

  return (
    <form
      className="fo-regl"
      aria-label={reglement ? `Règlement du ${reglement.date ? formatDate(reglement.date) : "sans date"}` : "Nouveau règlement"}
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <header>
        <h4>{reglement ? `Règlement du ${reglement.date ? formatDate(reglement.date) : "sans date"}` : "Nouveau règlement"}</h4>
        {prefill && !reglement && (
          <span className="efq-ton is-bleu">
            <Landmark aria-hidden="true" />
            Paiement en banque du {formatDate(prefill.date)}, {fmtMontant(prefill.montant)} {prefill.devise}
          </span>
        )}
      </header>

      {devises.length > 1 && (
        <div className="ef5-champ">
          <span id="fo-devise">Devise du règlement</span>
          <div className="ef2-choix fo-choix" role="group" aria-labelledby="fo-devise">
            {devises.map((d) => (
              <button key={d} type="button" aria-pressed={devise === d} onClick={() => (setDevise(d), setChoix({}))}>
                {d}
              </button>
            ))}
          </div>
        </div>
      )}

      <fieldset className="fo-regl__factures">
        <legend>Factures couvertes</legend>
        {candidates.length === 0 ? (
          <p className="efq-doux">Aucune facture à régler en {devise} pour ce fournisseur.</p>
        ) : (
          candidates.map((f) => {
            const coche = f.id in choix;
            return (
              <div key={f.id} className={cn(coche && "is-coche")}>
                <label>
                  <input type="checkbox" checked={coche} onChange={() => basculer(f)} />
                  <span>
                    <b>{f.numFacture || "Sans numéro"}</b> {f.date ? `du ${formatDate(f.date)}` : "sans date"}
                    {doublons.has(f.id) && (
                      <span className="efq-ton is-rouge">
                        <AlertTriangle aria-hidden="true" />
                        N° en doublon
                      </span>
                    )}
                    <small>
                      Reste dû {fmtMontant(disponible(f))} {f.devise}
                    </small>
                  </span>
                </label>
                {coche && (
                  <input
                    aria-label={`Montant réglé sur la facture ${f.numFacture || "sans numéro"}`}
                    aria-invalid={parts[f.id] === null || undefined}
                    className="fo-regl__mt"
                    inputMode="decimal"
                    value={choix[f.id]}
                    onChange={(e) => setChoix((c) => ({ ...c, [f.id]: e.target.value }))}
                  />
                )}
              </div>
            );
          })
        )}
      </fieldset>

      <div className="fo-regl__champs">
        <Champ libelle="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Champ>
        <Champ libelle="Référence" aide="N° de chèque, de virement…">
          <input value={reference} onChange={(e) => setReference(e.target.value)} />
        </Champ>
        <Champ libelle="Banque">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="BIAT, BTL…" />
        </Champ>
        <Champ libelle="Retenue à la source (%)" erreur={lireMontant(rsTaux) === null ? "Ce n'est pas un taux." : null}>
          <input inputMode="decimal" value={rsTaux} onChange={(e) => (setRsTaux(e.target.value), setRsTouche(false))} className="bq-n" />
        </Champ>
        <Champ libelle="Montant de la retenue" aide={rsTouche ? "Corrigé à la main" : "Suit le taux"}>
          <input inputMode="decimal" value={rsTouche ? rsMontant : enTexte(rsCalcule)} onChange={(e) => (setRsMontant(e.target.value), setRsTouche(true))} className="bq-n" />
        </Champ>
        <Champ libelle="N° du certificat de retenue">
          <input value={rsNumero} onChange={(e) => setRsNumero(e.target.value)} />
        </Champ>
        {devise !== "TND" && (
          <div className="ef5-champ">
            <span>Cours du jour (TND pour 1 {devise})</span>
            <span className="fo-cours">
              <input inputMode="decimal" aria-label={`Cours du jour, TND pour 1 ${devise}`} value={cours} onChange={(e) => setCours(e.target.value)} className="bq-n" />
              {suggere !== null && Math.abs(suggere - coursN) > 1e-9 && (
                <button type="button" className="efq-b is-petit" title={`Cours moyen ${devise} du mois : appliquer`} onClick={() => setCours(String(suggere).replace(".", ","))}>
                  {suggere.toLocaleString("fr-FR", { maximumFractionDigits: 4 })}
                </button>
              )}
            </span>
            <small>{date ? (suggere !== null ? "Le bouton applique le cours moyen du mois." : "Aucun cours moyen pour ce mois.") : "Renseignez la date pour proposer le cours moyen du mois."}</small>
          </div>
        )}
        <Champ libelle="Note" large={devise === "TND"}>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Champ>
      </div>

      <div className="ef5-champ">
        <span id="fo-mode">Mode de règlement</span>
        <div className="ef2-choix fo-choix" role="group" aria-labelledby="fo-mode">
          {MODES.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={mode === k} onClick={() => setMode(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>

      <dl className="fo-regl__calcul">
        <div>
          <dt>Brut (factures couvertes)</dt>
          <dd>{fmtMontant(brut)}</dd>
        </div>
        <div>
          <dt>Retenue {taux.toLocaleString("fr-FR")} %</dt>
          <dd>− {fmtMontant(rs)}</dd>
        </div>
        <div className="is-fort">
          <dt>Viré</dt>
          <dd>
            {fmtMontant(vire)} <small>{devise}</small>
            {devise !== "TND" && coursN > 0 && <small className="fo-tnd">environ {fmtMontant(vire * coursN)} TND</small>}
          </dd>
        </div>
      </dl>
      {rs > brut && <p className="fo-alerte">La retenue dépasse le total des factures couvertes.</p>}
      {prefill && !reglement && brut > 0 && Math.abs(ecartBanque) > toleranceBanque && (
        <p className="fo-alerte">
          <AlertTriangle aria-hidden="true" />
          {deviseBanque === devise ? (
            <>
              Le viré ({fmtMontant(vire)}) ne tombe pas sur le paiement en banque ({fmtMontant(prefill.montant)}) : {ecartBanque > 0 ? "il le dépasse de" : "il lui manque"} {fmtMontant(Math.abs(ecartBanque))} {devise}. Vérifiez la
              retenue ou les montants affectés.
            </>
          ) : (
            <>
              Au cours saisi, le viré vaut {fmtMontant(vireBanque ?? 0)} {deviseBanque}, pour un paiement en banque de {fmtMontant(prefill.montant)} {deviseBanque} : {ecartBanque > 0 ? "il le dépasse de" : "il lui manque"}{" "}
              {fmtMontant(Math.abs(ecartBanque))} {deviseBanque}. Vérifiez le cours, la retenue ou les montants affectés.
            </>
          )}
        </p>
      )}
      <div className="fo-regl__pied">
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={envoi || invalide}>
          {envoi ? "Enregistrement…" : reglement ? "Enregistrer" : prefill ? "Enregistrer et rapprocher" : "Enregistrer le règlement"}
        </button>
      </div>
    </form>
  );
}
