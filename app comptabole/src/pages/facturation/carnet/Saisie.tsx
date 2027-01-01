import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { DELAI_PAIEMENT_JOURS, TIMBRE_DEFAUT, TVA_TAUX, ajouterJours, calculerTotaux, formatTnd, montantEnLettres, prochainNumero } from "@/lib/facturation";
import { manquesClientEinvoice } from "@/lib/facturationCarnet";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { cn, formatDate } from "@/lib/utils";
import { useSocietes } from "@/store/data";
import type { FactureInput } from "@/store/facturation";
import type { Facture } from "@/types";
import { Champ, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { parCodeClient } from "@/lib/societes/ordre";

export type ModeSaisie = "nouvelle" | "modification" | "copie";

interface LigneDraft {
  description: string;
  quantite: string;
  prix: string;
}

const aujourdhui = () => new Date().toISOString().slice(0, 10);
const DELAIS = [
  { libelle: "À réception", jours: 0 },
  { libelle: "30 jours", jours: 30 },
  { libelle: "45 jours", jours: 45 },
  { libelle: "60 jours", jours: 60 },
];
const SUGGESTIONS = ["Honoraires de tenue comptable — mois", "Déclarations fiscales mensuelles", "Assistance fiscale annuelle", "Bilan et liasse fiscale", "Conseil juridique"];
const nombre = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const vide = (): LigneDraft => ({ description: "", quantite: "1", prix: "" });

/**
 * La facture qu'on écrit, posée à l'endroit du clic (en tête du carnet, ou dans la souche à modifier) : société, dates, TVA, timbre,
 * prestations ; le net à payer et sa somme en lettres se calculent pendant la saisie. Le serveur reste seul maître du n° et des totaux.
 */
export function Saisie({
  mode,
  source,
  societeParDefaut,
  numeros,
  onEnregistrer,
  onFermer,
}: {
  mode: ModeSaisie;
  source?: Facture | null;
  societeParDefaut?: string;
  /** N° déjà attribués, pour annoncer celui de la nouvelle facture. */
  numeros: string[];
  onEnregistrer: (data: FactureInput) => Promise<void>;
  onFermer: () => void;
}) {
  const societes = useSocietes();
  const jour = aujourdhui();
  const modif = mode === "modification" && source;
  const [societeId, setSocieteId] = useState(source?.societeId ?? societeParDefaut ?? "");
  const [dateEmission, setDateEmission] = useState(modif ? source.dateEmission : jour);
  const [echeance, setEcheance] = useState(modif ? (source.echeance ?? "") : ajouterJours(jour, DELAI_PAIEMENT_JOURS));
  const [tvaTaux, setTvaTaux] = useState<number>(source?.tvaTaux ?? 19);
  const [timbre, setTimbre] = useState(nombre(source?.timbre ?? TIMBRE_DEFAUT));
  const [note, setNote] = useState(source?.note ?? "");
  const [lignes, setLignes] = useState<LigneDraft[]>(source?.lignes.length ? source.lignes.map((l) => ({ description: l.description, quantite: nombre(l.quantite), prix: nombre(l.montantHt) })) : [vide()]);
  const [envoi, setEnvoi] = useState(false);

  const triees = useMemo(() => [...societes].sort((a, b) => parCodeClient(a, b)), [societes]);
  const societe = societes.find((s) => s.id === societeId) ?? null;
  const lues = lignes.map((l) => ({ description: l.description.trim(), quantite: lireMontant(l.quantite) ?? 0, montantHt: lireMontant(l.prix) ?? 0 }));
  const valides = lues.filter((l) => l.description && l.montantHt > 0 && l.quantite > 0);
  const timbreLu = lireMontant(timbre);
  const totaux = calculerTotaux(valides, tvaTaux, timbreLu ?? 0);
  const echeanceAvant = Boolean(echeance && dateEmission && echeance < dateEmission);
  const manques = societe ? manquesClientEinvoice(societe) : [];
  const numero = modif ? source.numero : prochainNumero(numeros, dateEmission);
  const pret = Boolean(societeId) && valides.length > 0 && !echeanceAvant && timbreLu !== null && !envoi;
  const message = !societeId
    ? "Choisissez la société facturée."
    : echeanceAvant
      ? "L'échéance ne peut pas précéder la date d'émission."
      : valides.length === 0
        ? "Ajoutez au moins une prestation avec une désignation et un prix."
        : timbreLu === null
          ? "Le droit de timbre n'est pas un montant."
          : null;

  const setLigne = (i: number, patch: Partial<LigneDraft>) => setLignes((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function enregistrer() {
    if (!pret) return;
    setEnvoi(true);
    try {
      await onEnregistrer({ societeId, dateEmission, echeance: echeance || null, tvaTaux, timbre: timbreLu ?? 0, note: note.trim(), lignes: valides });
      onFermer();
    } catch {
      // Le magasin a affiché l'erreur ; la saisie reste ouverte.
    } finally {
      setEnvoi(false);
    }
  }

  const titre = modif ? `Facture ${source.numero}` : mode === "copie" && source ? `Nouvelle facture, d'après la ${source.numero}` : "Nouvelle facture";
  return (
    <form
      className="fa-saisie"
      aria-label={modif ? `Modifier la facture ${source.numero}` : "Nouvelle facture"}
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <header>
        <h3>{titre}</h3>
        <small>
          {modif
            ? source.einvoice?.statut === "prete"
              ? "Le n° est conservé. Le message électronique déjà préparé devra être régénéré avant la signature."
              : "Le n° est conservé."
            : `Elle prendra le n° ${numero}.`}
        </small>
      </header>

      <div className="fa-saisie__champs">
        <div className="ef5-champ fa-saisie__societe">
          <span id="fa-societe">Société facturée</span>
          <MenuEtats
            libelle="Société facturée"
            texte={societe?.raisonSociale ?? "Choisir la société"}
            icone={ChevronDown}
            inverse
            choix={triees.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : Plus, onChoisir: () => setSocieteId(s.id) }))}
          />
        </div>
        <Champ libelle="Émise le">
          <input type="date" value={dateEmission} onChange={(e) => setDateEmission(e.target.value)} />
        </Champ>
        <Champ libelle="Échéance" erreur={echeanceAvant ? "Avant la date d'émission." : null}>
          <input type="date" value={echeance} aria-invalid={echeanceAvant} onChange={(e) => setEcheance(e.target.value)} />
        </Champ>
        <div className="ef5-champ">
          <span id="fa-delai">Délai de paiement</span>
          <div className="fa-choix" role="group" aria-labelledby="fa-delai">
            {DELAIS.map((d) => {
              const cible = ajouterJours(dateEmission || jour, d.jours);
              return (
                <button key={d.jours} type="button" aria-pressed={echeance === cible} onClick={() => setEcheance(cible)}>
                  {d.libelle}
                </button>
              );
            })}
          </div>
        </div>
        <div className="ef5-champ">
          <span id="fa-tva">TVA</span>
          <div className="fa-choix" role="group" aria-labelledby="fa-tva">
            {TVA_TAUX.map((t) => (
              <button key={t} type="button" aria-pressed={tvaTaux === t} onClick={() => setTvaTaux(t)}>
                {t} %
              </button>
            ))}
          </div>
        </div>
        <Champ libelle="Droit de timbre (TND)" erreur={timbreLu === null ? "Montant illisible." : null}>
          <input inputMode="decimal" className="fa-n" value={timbre} onChange={(e) => setTimbre(e.target.value)} />
        </Champ>
      </div>

      {societe && (
        <p className={cn("fa-client", manques.length > 0 && "is-manque")}>
          <b>{societe.raisonSociale}</b> {[societe.adresse, societe.tva && `MF ${societe.tva}`].filter(Boolean).join(", ") || "adresse et matricule fiscal non renseignés"}
          {manques.length === 0 ? (
            <span className="efq-ton is-vert">
              <Check aria-hidden="true" />
              Facture électronique possible
            </span>
          ) : (
            <>
              <span className="efq-ton is-ambre">
                <AlertTriangle aria-hidden="true" />À compléter pour la facture électronique : {manques.join(", ")}
              </span>
              <Link className="efq-lien" to="/societes">
                Compléter la société
              </Link>
            </>
          )}
        </p>
      )}

      <fieldset className="fa-saisie__lignes">
        <legend>Prestations</legend>
        <div className="fa-saisie__ligne is-tete" aria-hidden="true">
          <span>Désignation</span>
          <span>Qté</span>
          <span>Prix unitaire HT</span>
          <span>Total HT</span>
          <span />
        </div>
        {lignes.map((l, i) => (
          <div key={i} className="fa-saisie__ligne">
            <input aria-label={`Désignation, ligne ${i + 1}`} list="fa-suggestions" value={l.description} placeholder="Désignation de la prestation" onChange={(e) => setLigne(i, { description: e.target.value })} />
            <input aria-label={`Quantité, ligne ${i + 1}`} className="fa-n" inputMode="decimal" value={l.quantite} onChange={(e) => setLigne(i, { quantite: e.target.value })} />
            <input
              aria-label={`Prix unitaire HT, ligne ${i + 1}`}
              className="fa-n"
              inputMode="decimal"
              value={l.prix}
              placeholder="0,000"
              onChange={(e) => setLigne(i, { prix: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Enter" && i === lignes.length - 1) {
                  e.preventDefault();
                  setLignes((ls) => [...ls, vide()]);
                }
              }}
            />
            <span className="fa-saisie__total" aria-label={`Total HT, ligne ${i + 1}`}>
              {formatTnd(Math.round(lues[i].quantite * lues[i].montantHt * 1000) / 1000)}
            </span>
            <button type="button" className="efq-menu__bouton" aria-label={`Retirer la ligne ${i + 1}`} disabled={lignes.length === 1} onClick={() => setLignes((ls) => ls.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden="true" />
            </button>
          </div>
        ))}
        <datalist id="fa-suggestions">
          {SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
        <p className="fa-saisie__ajout">
          <button type="button" className="efq-lien" onClick={() => setLignes((ls) => [...ls, vide()])}>
            <Plus aria-hidden="true" />
            Ajouter une prestation
          </button>
          <small>Entrée dans le prix de la dernière ligne en ajoute une.</small>
        </p>
      </fieldset>

      <Champ libelle="Mention en bas de la facture" large>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Facultative" />
      </Champ>

      <dl className="fa-saisie__totaux">
        <div>
          <dt>Total HT</dt>
          <dd>{formatTnd(totaux.totalHt)}</dd>
        </div>
        <div>
          <dt>TVA {tvaTaux} %</dt>
          <dd>{formatTnd(totaux.tva)}</dd>
        </div>
        <div>
          <dt>Timbre</dt>
          <dd>{formatTnd(timbreLu ?? 0)}</dd>
        </div>
        <div className="is-fort">
          <dt>Net à payer</dt>
          <dd>{formatTnd(totaux.netAPayer)} TND</dd>
        </div>
      </dl>
      <p className="fa-saisie__lettres">Arrêtée à la somme de {montantEnLettres(totaux.netAPayer).replace(/^./, (l) => l.toLocaleLowerCase("fr"))}.</p>

      <footer className="fa-saisie__pied">
        <p role="status" className={cn("efq-doux", !message && "is-ok")}>
          {message ?? (modif ? `Émise le ${formatDate(dateEmission)}, prête à être enregistrée.` : `${valides.length} prestation${valides.length > 1 ? "s" : ""}, prête à être émise.`)}
        </p>
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-plein" disabled={!pret}>
          {envoi ? "Enregistrement…" : modif ? "Enregistrer" : "Émettre la facture"}
        </button>
      </footer>
    </form>
  );
}
