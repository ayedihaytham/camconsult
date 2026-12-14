import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Landmark, Split, X } from "lucide-react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import type { EncaissementCandidat } from "@/lib/suiviDeviseBanque";
import { ajouterAffectations, facturesARegler, montantDevise, proposerRepartition, REGIME_LOT, TYPE_MOUVEMENT } from "@/lib/suiviDeviseReleve";
import { cn, formatDate } from "@/lib/utils";
import type { FactureInput, LotInput, MouvementInput } from "@/store/suiviDevise";
import type { SuiviDevise, SuiviDeviseFacture, SuiviDeviseFull, SuiviDeviseLot, SuiviDeviseLotType, SuiviDeviseMouvement, SuiviDeviseMouvementType, SuiviDeviseStockClient } from "@/types";

/* Les saisies du relevé, toutes posées à l'endroit où elles ont été demandées (docs/suivi-devise-releve.md). */

const r2 = (n: number) => Math.round(n * 100) / 100;
const texteMontant = (n: number | null | undefined) => (n == null || Math.abs(n) < 0.0005 ? "" : String(n).replace(".", ","));
const message = (e: unknown, defaut: string) => (e instanceof Error && e.message ? e.message : defaut);

/** Cadre commun : titre, fermeture, corps, erreur et pied d'actions. */
function Cadre({ titre, sous, erreur, occupe, action, onFermer, onEnvoyer, children }: { titre: string; sous?: ReactNode; erreur: string; occupe: boolean; action: string; onFermer: () => void; onEnvoyer: (e: FormEvent) => void; children: ReactNode }) {
  return (
    <form className="sd-saisie" onSubmit={onEnvoyer} aria-label={titre}>
      <header className="sd-saisie__tete">
        <div>
          <h4>{titre}</h4>
          {sous && <p>{sous}</p>}
        </div>
        <button type="button" className="efq-lien" onClick={onFermer} aria-label="Fermer la saisie">
          <X aria-hidden="true" />
        </button>
      </header>
      {children}
      {erreur && (
        <p role="alert" className="sd-erreur">
          {erreur}
        </p>
      )}
      <div className="sd-saisie__pied">
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={occupe}>
          {occupe ? "Enregistrement…" : action}
        </button>
      </div>
    </form>
  );
}

/** Un choix parmi quelques valeurs (devise, lot, régime, type). */
function Choix<T extends string>({ libelle, valeur, options, onChoisir }: { libelle: string; valeur: T; options: [T, string][]; onChoisir: (v: T) => void }) {
  return (
    <div className="ef5-champ">
      <span>{libelle}</span>
      <div className="ef2-choix sd-choix" role="group" aria-label={libelle}>
        {options.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={valeur === v} onClick={() => onChoisir(v)}>
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function Montant({ libelle, valeur, onChange, aide, requis, lecture }: { libelle: string; valeur: string; onChange: (v: string) => void; aide?: ReactNode; requis?: boolean; lecture?: boolean }) {
  const invalide = lireMontant(valeur) === null;
  return (
    <label className="ef5-champ">
      <span>{libelle}</span>
      <input className="sd-chiffre" inputMode="decimal" value={valeur} onChange={(e) => onChange(e.target.value)} required={requis} readOnly={lecture} aria-invalid={invalide} placeholder="0,00" />
      {invalide ? <small className="is-erreur">Montant illisible.</small> : aide ? <small>{aide}</small> : null}
    </label>
  );
}

const lu = (v: string) => lireMontant(v) ?? 0;
const lisible = (...vs: string[]) => vs.every((v) => lireMontant(v) !== null);

/* ---------------------------------------------------------------- La fiche */
const DEVISES = ["EUR", "USD", "GBP", "TND"];

export type FicheInput = { client: string; exercice: string; devise: string; note: string; soldeOuverture: number };

/** Valeurs proposées sous un champ libre (jamais une liste déroulante) : celles qui contiennent ce qui est tapé, six au plus. */
function Proposes({ libelle, valeurs, saisie, onChoisir }: { libelle: string; valeurs: { valeur: string; detail?: string }[]; saisie: string; onChoisir: (v: string) => void }) {
  const t = saisie.trim().toLowerCase();
  const vues = valeurs.filter((v) => v.valeur.toLowerCase() !== t && (!t || v.valeur.toLowerCase().includes(t))).slice(0, 6);
  if (vues.length === 0) return null;
  return (
    <div className="ef5-proposes" role="group" aria-label={libelle}>
      {vues.map((v) => (
        <button key={v.valeur + (v.detail ?? "")} type="button" onClick={() => onChoisir(v.valeur)}>
          <b>{v.valeur}</b>
          {v.detail && <span>{v.detail}</span>}
        </button>
      ))}
    </div>
  );
}

export function SaisieFiche({ fiche, clientsStock = [], onFermer, onEnregistrer }: { fiche?: SuiviDevise; clientsStock?: SuiviDeviseStockClient[]; onFermer: () => void; onEnregistrer: (v: FicheInput) => Promise<void> }) {
  const [client, setClient] = useState(fiche?.client ?? "");
  const [exercice, setExercice] = useState(fiche?.exercice ?? String(new Date().getFullYear()));
  const [devise, setDevise] = useState(fiche?.devise ?? "EUR");
  const [report, setReport] = useState(texteMontant(fiche?.soldeOuverture));
  const [note, setNote] = useState(fiche?.note ?? "");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const devises = DEVISES.includes(devise) ? DEVISES : [...DEVISES, devise];

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!client.trim()) return setErreur("Le client est obligatoire.");
    if (!lisible(report)) return setErreur("Le report d'ouverture n'est pas lisible.");
    setErreur("");
    setOccupe(true);
    try {
      await onEnregistrer({ client: client.trim(), exercice: exercice.trim(), devise, note: note.trim(), soldeOuverture: lu(report) });
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
      setOccupe(false);
    }
  }

  return (
    <Cadre
      titre={fiche ? `Modifier la fiche ${fiche.client}` : "Nouvelle fiche client"}
      sous="Une fiche par client, par exercice et par devise : un même client en EUR et en USD, c'est deux fiches."
      erreur={erreur}
      occupe={occupe}
      action={fiche ? "Enregistrer la fiche" : "Créer la fiche"}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <div className="sd-saisie__grille">
        <label className="ef5-champ is-large">
          <span>Client</span>
          <input value={client} autoFocus={!fiche} required onChange={(e) => setClient(e.target.value)} />
          {clientsStock.length > 0 && !fiche && <small>Les clients du stock sans fiche sont proposés ; choisi, il donne aussi l'exercice et la devise.</small>}
        </label>
        {!fiche && (
          <div className="is-large">
            <Proposes
              libelle="Clients du stock sans fiche"
              valeurs={clientsStock.map((c) => ({ valeur: c.client, detail: `${c.devise} ${c.exercice}, ${c.nbFactures} vente${c.nbFactures > 1 ? "s" : ""}` }))}
              saisie={client}
              onChoisir={(v) => {
                setClient(v);
                const connu = clientsStock.find((c) => c.client === v);
                if (connu) {
                  setExercice(connu.exercice);
                  setDevise(connu.devise);
                }
              }}
            />
          </div>
        )}
        <label className="ef5-champ">
          <span>Exercice</span>
          <input value={exercice} onChange={(e) => setExercice(e.target.value)} inputMode="numeric" />
        </label>
        <Choix libelle="Devise" valeur={devise} options={devises.map((d) => [d, d])} onChoisir={setDevise} />
        <Montant libelle={`Report d'ouverture (${devise})`} valeur={report} onChange={setReport} aide="Positif : un avoir reporté, il diminue ce que le client doit. Négatif : une dette reportée." />
        <label className="ef5-champ">
          <span>Libellé du report, note</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex. Avoir au 31/12/2025" />
        </label>
      </div>
    </Cadre>
  );
}

/* ---------------------------------------------------------------- Une facture */
export function SaisieFacture({ full, facture, lotInitial, onFermer, onEnregistrer }: { full: SuiviDeviseFull; facture?: SuiviDeviseFacture; lotInitial?: string | null; onFermer: () => void; onEnregistrer: (v: FactureInput) => Promise<void> }) {
  // Facture reprise du stock : ses champs se corrigent dans la gestion de stock.
  const liee = Boolean(facture?.mouvementStockId);
  const [numero, setNumero] = useState(facture?.nFacture ?? "");
  const [secondaire, setSecondaire] = useState(facture?.nSecondaire ?? "");
  const [date, setDate] = useState(facture?.dateFacture ?? "");
  const [mode, setMode] = useState(facture?.modePaiement ?? (lotInitial ? "LC" : "BANK TRANSFER"));
  const [lot, setLot] = useState<string>(facture?.lotId ?? lotInitial ?? "");
  const [produit, setProduit] = useState(facture?.designationProduit ?? "");
  const [fournisseur, setFournisseur] = useState(facture?.fournisseur ?? "");
  const [qte, setQte] = useState(texteMontant(facture?.qteTonnes));
  const [pu, setPu] = useState(texteMontant(facture?.pu));
  const [montant, setMontant] = useState(texteMontant(facture?.montantTotal));
  // Le montant suit Qté × PU tant qu'il n'a pas été tapé à la main (une facture existante garde le sien).
  const [touche, setTouche] = useState(Boolean(facture));
  const [avoir, setAvoir] = useState(texteMontant(facture?.avoirMontant));
  const [avoirDate, setAvoirDate] = useState(facture?.avoirDate ?? "");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const calcule = r2(lu(qte) * lu(pu));
  const montantAffiche = touche ? montant : texteMontant(calcule);
  const modes = [...new Set(["BANK TRANSFER", "LC", ...full.factures.map((f) => f.modePaiement).filter(Boolean)])];

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!lisible(qte, pu, montantAffiche, avoir)) return setErreur("Un montant n'est pas lisible.");
    if (!numero.trim() && !lu(qte)) return setErreur("Indiquez au moins le n° de facture ou la quantité.");
    setErreur("");
    setOccupe(true);
    try {
      await onEnregistrer({
        lotId: lot || null,
        nFacture: numero.trim(),
        nSecondaire: secondaire.trim(),
        dateFacture: date || null,
        modePaiement: mode.trim(),
        designationProduit: produit.trim(),
        fournisseur: fournisseur.trim(),
        qteTonnes: lu(qte),
        pu: lu(pu),
        montantTotal: lu(montantAffiche),
        avoirMontant: avoir.trim() ? lu(avoir) : null,
        avoirDate: avoirDate || null,
      });
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
      setOccupe(false);
    }
  }

  return (
    <Cadre
      titre={facture ? `Modifier la facture ${facture.nFacture || "sans n°"}` : "Nouvelle facture"}
      sous={liee ? "Reprise du stock : le n°, la date, le produit, le fournisseur, la quantité, le PU et le montant se corrigent dans le stock. Le lot, le mode de paiement et l'avoir se règlent ici." : "Une vente export du client."}
      erreur={erreur}
      occupe={occupe}
      action={facture ? "Enregistrer la facture" : "Ajouter la facture"}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <div className="sd-saisie__grille">
        <label className="ef5-champ">
          <span>N° de facture</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} readOnly={liee} autoFocus={!facture} />
        </label>
        <label className="ef5-champ">
          <span>N° secondaire</span>
          <input value={secondaire} onChange={(e) => setSecondaire(e.target.value)} />
        </label>
        <label className="ef5-champ">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} readOnly={liee} />
        </label>
        <div className="ef5-champ">
          <label className="ef5-champ">
            <span>Mode de paiement</span>
            <input value={mode} onChange={(e) => setMode(e.target.value)} />
          </label>
          <Proposes libelle="Modes de paiement déjà utilisés" valeurs={modes.map((m) => ({ valeur: m }))} saisie={mode} onChoisir={setMode} />
        </div>
        {full.lots.length > 0 && (
          <div className="is-large">
            <Choix libelle="Lettre de crédit" valeur={lot} options={[["", "Aucune, payée par virement"], ...full.lots.map((l): [string, string] => [l.id, l.libelle || "Lot sans nom"])]} onChoisir={setLot} />
          </div>
        )}
        <label className="ef5-champ">
          <span>Désignation du produit</span>
          <input value={produit} onChange={(e) => setProduit(e.target.value)} readOnly={liee} />
        </label>
        <label className="ef5-champ">
          <span>Fournisseur</span>
          <input value={fournisseur} onChange={(e) => setFournisseur(e.target.value)} readOnly={liee} />
        </label>
        <Montant libelle="Quantité (t)" valeur={qte} onChange={setQte} lecture={liee} />
        <Montant libelle={`Prix unitaire (${full.devise})`} valeur={pu} onChange={setPu} lecture={liee} />
        <Montant
          libelle={`Montant (${full.devise})`}
          valeur={montantAffiche}
          lecture={liee}
          onChange={(v) => {
            setTouche(true);
            setMontant(v);
          }}
          aide={
            !liee && touche && Math.abs(lu(montantAffiche) - calcule) > 0.0005 ? (
              <button type="button" className="efq-lien" onClick={() => setTouche(false)}>
                Reprendre Qté × PU ({montantDevise(calcule, full.devise)})
              </button>
            ) : (
              "Qté × PU, modifiable"
            )
          }
        />
        <Montant libelle={`Avoir noté sur la facture (${full.devise})`} valeur={avoir} onChange={setAvoir} aide="Facultatif, pour mémoire : il n'entre pas dans le solde." />
        <label className="ef5-champ">
          <span>Date de l'avoir</span>
          <input type="date" value={avoirDate} onChange={(e) => setAvoirDate(e.target.value)} />
        </label>
      </div>
    </Cadre>
  );
}

/* ---------------------------------------------------------------- Un lot (lettre de crédit) */
export function SaisieLot({ lot, devise, onFermer, onEnregistrer }: { lot?: SuiviDeviseLot; devise: string; onFermer: () => void; onEnregistrer: (v: LotInput) => Promise<void> }) {
  const [libelle, setLibelle] = useState(lot?.libelle ?? "");
  const [quantite, setQuantite] = useState(texteMontant(lot?.quantiteTonnes));
  const [incoterm, setIncoterm] = useState(lot?.incoterm ?? "");
  const [prix, setPrix] = useState(texteMontant(lot?.prixRendu));
  const [rabais, setRabais] = useState(texteMontant(lot?.rabais));
  const [type, setType] = useState<SuiviDeviseLotType>(lot?.type ?? "aucun");
  const [reference, setReference] = useState(texteMontant(lot?.valeurReference));
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!lisible(quantite, prix, rabais, reference)) return setErreur("Un montant n'est pas lisible.");
    setErreur("");
    setOccupe(true);
    try {
      await onEnregistrer({ libelle: libelle.trim(), quantiteTonnes: lu(quantite), incoterm: incoterm.trim(), prixRendu: lu(prix), rabais: lu(rabais), type, valeurReference: type === "aucun" ? 0 : lu(reference) });
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
      setOccupe(false);
    }
  }

  return (
    <Cadre
      titre={lot ? `Modifier le lot ${lot.libelle || "sans nom"}` : "Nouvelle lettre de crédit"}
      sous="Les factures payées par cette lettre de crédit n'entrent pas dans le solde ; seul l'écart du lot le diminue."
      erreur={erreur}
      occupe={occupe}
      action={lot ? "Enregistrer le lot" : "Ajouter le lot"}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <div className="sd-saisie__grille">
        <label className="ef5-champ">
          <span>Libellé</span>
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="ex. LC 4000 t" autoFocus={!lot} />
        </label>
        <label className="ef5-champ">
          <span>Incoterm</span>
          <input value={incoterm} onChange={(e) => setIncoterm(e.target.value)} placeholder="EX WORK, CIF, FOB…" />
        </label>
        <Montant libelle="Quantité (t)" valeur={quantite} onChange={setQuantite} />
        <Montant libelle={`Prix rendu (${devise})`} valeur={prix} onChange={setPrix} />
        <Montant libelle={`Rabais (${devise})`} valeur={rabais} onChange={setRabais} />
        <div className="is-large">
          <Choix libelle="Écart du lot" valeur={type} options={(Object.keys(REGIME_LOT) as SuiviDeviseLotType[]).map((k) => [k, REGIME_LOT[k][0].toUpperCase() + REGIME_LOT[k].slice(1)])} onChoisir={setType} />
        </div>
        {type !== "aucun" && (
          <Montant
            libelle={type === "charges_trans_av" ? `Prix de référence par tonne (${devise})` : `Total de référence du lot (${devise})`}
            valeur={reference}
            onChange={setReference}
            aide={type === "charges_trans_av" ? "Écart d'une facture = quantité × (prix facturé − ce prix)." : "Écart d'une facture = montant facturé − ce total."}
          />
        )}
      </div>
    </Cadre>
  );
}

/* ---------------------------------------------------------------- Un mouvement */
export function SaisieMouvement({
  full,
  mouvement,
  encaissements,
  encaissementInitial,
  onFermer,
  onEnregistrer,
}: {
  full: SuiviDeviseFull;
  mouvement?: SuiviDeviseMouvement;
  encaissements: EncaissementCandidat[];
  encaissementInitial?: string | null;
  onFermer: () => void;
  onEnregistrer: (v: MouvementInput) => Promise<void>;
}) {
  const dev = full.devise;
  const initial = !mouvement && encaissementInitial ? encaissements.find((e) => e.mouvement.id === encaissementInitial) : undefined;
  const [type, setType] = useState<SuiviDeviseMouvementType>(mouvement?.type ?? "reglement");
  const [lot, setLot] = useState<string>(mouvement?.lotId ?? "");
  const [libelle, setLibelle] = useState(mouvement?.libelle ?? initial?.mouvement.libelle ?? "");
  const [date, setDate] = useState(mouvement?.date ?? initial?.mouvement.dateOp ?? "");
  const [montant, setMontant] = useState(texteMontant(mouvement?.montant ?? initial?.reste));
  const [encaissementId, setEncaissementId] = useState<string | null>(mouvement?.mouvementBancaireId ?? initial?.mouvement.id ?? null);
  const aRegler = useMemo(() => facturesARegler(full, mouvement), [full, mouvement]);
  const versParts = (a: { factureId: string; montant: number }[]) => Object.fromEntries(a.map((x) => [x.factureId, texteMontant(x.montant)]));
  const [parts, setParts] = useState<Record<string, string>>(() =>
    versParts(mouvement?.affectations ?? (initial ? proposerRepartition(full, initial.reste, `${initial.mouvement.libelle} ${initial.mouvement.details}`) : [])),
  );
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  const total = r2(aRegler.reduce((t, x) => t + lu(parts[x.f.id] ?? ""), 0));
  const mt = lu(montant);
  const trop = total > mt + 0.0005;
  const encaissement = encaissements.find((e) => e.mouvement.id === encaissementId) ?? null;
  // Le règlement modifié garde son encaissement même s'il n'a plus de reste à affecter.
  const depasse = Boolean(encaissement && mt > encaissement.reste + 0.0005);
  const libelleBanque = encaissement ? `${encaissement.mouvement.libelle} ${encaissement.mouvement.details}` : libelle;

  function choisirEncaissement(id: string | null) {
    setEncaissementId(id);
    const e = encaissements.find((x) => x.mouvement.id === id);
    if (!e) return;
    setDate(e.mouvement.dateOp);
    setLibelle(e.mouvement.libelle);
    setMontant(texteMontant(e.reste));
    setParts(versParts(proposerRepartition(full, e.reste, `${e.mouvement.libelle} ${e.mouvement.details}`, mouvement)));
  }

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!lisible(montant, ...Object.values(parts))) return setErreur("Un montant n'est pas lisible.");
    if (trop) return setErreur("La répartition dépasse le montant du règlement.");
    if (depasse) return setErreur(`Le montant dépasse ce qu'il reste à affecter sur l'encaissement (${montantDevise(encaissement!.reste, dev)} ${dev}).`);
    setErreur("");
    setOccupe(true);
    const reglement = type === "reglement";
    try {
      await onEnregistrer({
        type,
        lotId: lot || null,
        libelle: libelle.trim(),
        date: date || null,
        montant: mt,
        mouvementBancaireId: reglement ? encaissementId : null,
        affectations: reglement ? aRegler.map((x) => ({ factureId: x.f.id, montant: lu(parts[x.f.id] ?? "") })).filter((a) => a.montant > 0) : [],
      });
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
      setOccupe(false);
    }
  }

  // Les encaissements proposés : ceux du suivi bancaire en devise de la fiche (★ s'ils nomment le client), et celui du règlement modifié.
  const proposes = encaissements.slice(0, 8);
  return (
    <Cadre
      titre={mouvement ? `Modifier ${TYPE_MOUVEMENT[mouvement.type].toLowerCase()} du ${mouvement.date ? formatDate(mouvement.date) : "sans date"}` : "Nouveau mouvement"}
      sous="Un règlement reçu, un avoir accordé ou une charge de transport supportée : chacun diminue ce que le client doit."
      erreur={erreur}
      occupe={occupe}
      action={mouvement ? "Enregistrer le mouvement" : "Ajouter le mouvement"}
      onFermer={onFermer}
      onEnvoyer={envoyer}
    >
      <div className="sd-saisie__grille">
        <div className="is-large">
          <Choix libelle="Nature" valeur={type} options={(Object.keys(TYPE_MOUVEMENT) as SuiviDeviseMouvementType[]).map((t) => [t, TYPE_MOUVEMENT[t]])} onChoisir={setType} />
        </div>
        {type === "reglement" && (proposes.length > 0 || encaissementId) && (
          <fieldset className="sd-radios is-large">
            <legend>Encaissement du suivi bancaire</legend>
            <label>
              <input type="radio" name={`sd-enc-${mouvement?.id ?? "n"}`} checked={!encaissementId} onChange={() => choisirEncaissement(null)} />
              <b>Aucun</b>
              <small>règlement saisi à la main</small>
            </label>
            {encaissementId && !encaissement && mouvement?.mouvementBancaireId === encaissementId && (
              <label>
                <input type="radio" name={`sd-enc-${mouvement.id}`} checked readOnly />
                <b>{mouvement.banqueLibelle || "Encaissement relié"}</b>
                <small>{mouvement.banqueDate ? formatDate(mouvement.banqueDate) : ""}</small>
              </label>
            )}
            {proposes.map((x) => (
              <label key={x.mouvement.id}>
                <input type="radio" name={`sd-enc-${mouvement?.id ?? "n"}`} checked={encaissementId === x.mouvement.id} onChange={() => choisirEncaissement(x.mouvement.id)} />
                <b>
                  {x.nommeLeClient && <Landmark aria-label="Le libellé nomme ce client" className="sd-radios__nomme" />}
                  {formatDate(x.mouvement.dateOp)}, {x.mouvement.libelle || "sans libellé"}
                </b>
                <small>
                  {montantDevise(x.reste, dev)} {dev} à affecter
                </small>
              </label>
            ))}
          </fieldset>
        )}
        <label className="ef5-champ">
          <span>Date</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <Montant libelle={`Montant (${dev})`} valeur={montant} onChange={setMontant} requis />
        <label className="ef5-champ is-large">
          <span>Libellé</span>
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder={type === "reglement" ? "ex. Virement du client, factures 94 et 95/2026" : ""} />
        </label>
        {full.lots.length > 0 && (
          <div className="is-large">
            <Choix libelle="Lettre de crédit concernée" valeur={lot} options={[["", "Aucune"], ...full.lots.map((l): [string, string] => [l.id, l.libelle || "Lot sans nom"])]} onChoisir={setLot} />
          </div>
        )}
      </div>
      {type === "reglement" && aRegler.length > 0 && (
        <fieldset className="sd-repartition">
          <legend>
            Factures payées
            <button type="button" className="efq-lien" disabled={mt <= 0} onClick={() => setParts(versParts(proposerRepartition(full, mt, libelleBanque, mouvement)))}>
              <Split aria-hidden="true" />
              Répartir automatiquement
            </button>
          </legend>
          {aRegler.map(({ f, reste }) => {
            const v = parts[f.id] ?? "";
            return (
              <div key={f.id} className={cn(lu(v) > reste + 0.0005 && "is-trop")}>
                <span>
                  <b>{f.nFacture || "Sans n°"}</b>
                  <small>
                    {f.dateFacture ? formatDate(f.dateFacture) : "sans date"}, reste {montantDevise(reste, dev)} {dev}
                  </small>
                </span>
                <input className="sd-chiffre" inputMode="decimal" aria-label={`Montant payé sur la facture ${f.nFacture}`} value={v} onChange={(e) => setParts((p) => ({ ...p, [f.id]: e.target.value }))} placeholder="0,00" />
              </div>
            );
          })}
          <p className={cn("sd-repartition__total", trop && "is-erreur")}>
            Réparti {montantDevise(total, dev)} {dev}, non réparti {montantDevise(Math.max(0, r2(mt - total)), dev)} {dev}
          </p>
        </fieldset>
      )}
    </Cadre>
  );
}

/* ---------------------------------------------------------------- Répartir ce qui reste d'un règlement */
export function Repartir({ full, mouvement, libre, onFermer, onRepartir }: { full: SuiviDeviseFull; mouvement: SuiviDeviseMouvement; libre: number; onFermer: () => void; onRepartir: (affectations: { factureId: string; montant: number }[]) => Promise<void> }) {
  const dev = full.devise;
  const candidates = useMemo(() => facturesARegler(full).filter((x) => x.reste > 0.0005), [full]);
  const [parts, setParts] = useState<Record<string, string>>(() =>
    Object.fromEntries(proposerRepartition(full, libre, `${mouvement.libelle} ${mouvement.banqueLibelle}`).map((a) => [a.factureId, texteMontant(a.montant)])),
  );
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const total = r2(candidates.reduce((t, x) => t + lu(parts[x.f.id] ?? ""), 0));
  const trop = candidates.find((x) => lu(parts[x.f.id] ?? "") > x.reste + 0.0005);
  const probleme = !lisible(...Object.values(parts))
    ? "Un montant n'est pas lisible."
    : trop
      ? `${trop.f.nFacture || "Une facture"} : le montant dépasse son reste de ${montantDevise(trop.reste, dev)} ${dev}.`
      : total > libre + 0.0005
        ? `${montantDevise(total, dev)} ${dev} répartis pour ${montantDevise(libre, dev)} disponibles.`
        : "";

  if (candidates.length === 0)
    return (
      <p className="sd-repartir is-vide">
        Aucune facture n'a de reste : ce règlement reste une avance du client.{" "}
        <button type="button" className="efq-lien" onClick={onFermer}>
          Fermer
        </button>
      </p>
    );
  return (
    <form
      className="sd-repartir"
      aria-label="Répartir le règlement"
      onSubmit={async (e) => {
        e.preventDefault();
        if (probleme || total <= 0) return;
        setOccupe(true);
        setErreur("");
        try {
          await onRepartir(ajouterAffectations(mouvement.affectations, candidates.map((x) => ({ factureId: x.f.id, montant: lu(parts[x.f.id] ?? "") }))));
        } catch (err) {
          setErreur(message(err, "Répartition impossible."));
          setOccupe(false);
        }
      }}
    >
      <p className="sd-repartir__dit">
        <Split aria-hidden="true" />
        <span>
          <b>
            {montantDevise(libre, dev)} {dev}
          </b>{" "}
          à répartir. Proposé sur les factures que le libellé cite, puis de la plus ancienne à la plus récente.
        </span>
      </p>
      <ul>
        {candidates.map(({ f, reste }) => (
          <li key={f.id}>
            <span>
              <b>{f.nFacture || "Sans n°"}</b>
              <small>
                {f.dateFacture ? formatDate(f.dateFacture) : "sans date"}, reste {montantDevise(reste, dev)} {dev}
              </small>
            </span>
            <input className="sd-chiffre" inputMode="decimal" aria-label={`Montant pour ${f.nFacture}`} value={parts[f.id] ?? ""} onChange={(e) => setParts((p) => ({ ...p, [f.id]: e.target.value }))} placeholder="0,00" />
          </li>
        ))}
      </ul>
      <footer>
        {probleme || erreur ? (
          <span className="sd-erreur" role="alert">
            {erreur || probleme}
          </span>
        ) : (
          <span className="efq-doux">
            Non réparti ensuite : {montantDevise(Math.max(0, r2(libre - total)), dev)} {dev}
          </span>
        )}
        <span className="sd-repartir__vide" />
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={Boolean(probleme) || total <= 0 || occupe}>
          {occupe ? "Répartition…" : "Répartir"}
        </button>
      </footer>
    </form>
  );
}
