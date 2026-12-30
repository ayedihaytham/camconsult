import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, Plus, X } from "lucide-react";
import { arrondi3 } from "../../../../shared/arrondi.js";
import { TYPE_LABELS, type MouvementImport } from "@/lib/banque";
import type { PropositionChange } from "@/lib/banqueChange";
import { changesPossibles, coursMoyenConversions, repartitionConversion } from "@/lib/banqueConversion";
import { COLONNES, collerDansGrille, estVide, ligneVide, lireLigneSaisie, type Colonne, type LigneSaisie } from "@/lib/banqueSaisieRapide";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import type { CompteInput, MouvementInput } from "@/store/banque";
import type { CompteBancaire, MouvementBancaire, TypeMouvementBancaire } from "@/types";
import { CarteSaisie, Champ } from "@/pages/etatsFinanciers/cloture/pieces";

/* Les cartes de saisie de la banque (docs/banque-releve.md) : posées au-dessus de la table, la logique est celle de l'ancien écran. */

const cours4 = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const texteMontant = (n: number | null | undefined) => (n ? fmtMontant(n) : "");
const lu = (t: string) => lireMontant(t);

/** Envoi d'une carte : bouton occupé pendant l'appel ; la carte se ferme si le serveur accepte (l'erreur est déjà affichée par le store). */
function useEnvoi(onFermer: () => void) {
  const [envoi, setEnvoi] = useState(false);
  const envoyer = async (action: () => Promise<unknown>) => {
    setEnvoi(true);
    try {
      await action();
      onFermer();
    } catch {
      setEnvoi(false);
    }
  };
  return { envoi, envoyer };
}

function Pied({ onFermer, envoi, desactive, action, enCours }: { onFermer: () => void; envoi: boolean; desactive?: boolean; action: string; enCours?: string }) {
  return (
    <>
      <button type="button" className="efq-b" onClick={onFermer}>
        Annuler
      </button>
      <button type="submit" form="bq-carte" className="efq-b is-plein" disabled={envoi || desactive}>
        {envoi ? (enCours ?? "Enregistrement…") : action}
      </button>
    </>
  );
}

const vide: CompteInput = { banque: "", devise: "TND", numero: "", soldeDepart: 0, dateDepart: null, soldeReel: null, dateReel: null };

/** Un compte : une banque, une devise ; le solde de départ ouvre le premier mois. */
export function CarteCompte({ compte, onFermer, onEnregistrer }: { compte: CompteBancaire | null; onFermer: () => void; onEnregistrer: (data: CompteInput) => Promise<void> }) {
  const [banque, setBanque] = useState(compte?.banque ?? "");
  const [devise, setDevise] = useState(compte?.devise ?? "TND");
  const [numero, setNumero] = useState(compte?.numero ?? "");
  const [depart, setDepart] = useState(texteMontant(compte?.soldeDepart));
  const [dateDepart, setDateDepart] = useState(compte?.dateDepart ?? "");
  const { envoi, envoyer } = useEnvoi(onFermer);
  const soldeDepart = lu(depart);
  return (
    <CarteSaisie
      titre={compte ? `Modifier ${compte.banque} ${compte.devise}` : "Nouveau compte"}
      sous="Un compte par banque et par devise, comme un onglet du classeur."
      onFermer={onFermer}
      pied={<Pied onFermer={onFermer} envoi={envoi} desactive={!banque.trim() || soldeDepart === null} action={compte ? "Enregistrer" : "Créer le compte"} />}
    >
      <form
        id="bq-carte"
        className="ef5-grille"
        onSubmit={(e) => {
          e.preventDefault();
          if (!banque.trim() || soldeDepart === null) return;
          void envoyer(() =>
            onEnregistrer({ ...(compte ?? vide), banque: banque.trim(), devise: devise.trim().toUpperCase() || "TND", numero: numero.trim(), soldeDepart, dateDepart: dateDepart || null }),
          );
        }}
      >
        <Champ libelle="Banque">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="BIAT, BTL…" autoFocus />
        </Champ>
        <Champ libelle="Devise">
          <input value={devise} onChange={(e) => setDevise(e.target.value.toUpperCase())} placeholder="TND, EUR…" />
        </Champ>
        <Champ libelle="Numéro de compte" aide="Facultatif" large>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} />
        </Champ>
        <Champ libelle="Solde de départ" erreur={soldeDepart === null ? "Ce n'est pas un montant." : null}>
          <input inputMode="decimal" value={depart} onChange={(e) => setDepart(e.target.value)} placeholder="0,000" className="bq-n" />
        </Champ>
        <Champ libelle="Au">
          <input type="date" value={dateDepart} onChange={(e) => setDateDepart(e.target.value)} />
        </Champ>
      </form>
    </CarteSaisie>
  );
}

const TYPES = Object.entries(TYPE_LABELS) as [TypeMouvementBancaire, string][];

/** Une ligne du relevé à modifier. Le sens est celui de la banque : le débit sort du compte. */
export function CarteLigne({ ligne, devise, onFermer, onEnregistrer }: { ligne: MouvementBancaire; devise: string; onFermer: () => void; onEnregistrer: (data: MouvementInput) => Promise<void> }) {
  const [v, setV] = useState({ dateOp: ligne.dateOp, dateValeur: ligne.dateValeur ?? "", libelle: ligne.libelle, details: ligne.details, reference: ligne.reference, numPiece: ligne.numPiece });
  const [sens, setSens] = useState<"debit" | "credit">(ligne.credit > 0 ? "credit" : "debit");
  const [mt, setMt] = useState(texteMontant(ligne.credit > 0 ? ligne.credit : ligne.debit));
  const [type, setType] = useState<TypeMouvementBancaire>(ligne.type);
  const [cours, setCours] = useState(ligne.cours ? String(ligne.cours).replace(".", ",") : "");
  const { envoi, envoyer } = useEnvoi(onFermer);
  const montant = lu(mt);
  const valide = /^\d{4}-\d{2}-\d{2}$/.test(v.dateOp) && montant !== null && montant > 0;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <CarteSaisie
      titre="Modifier la ligne"
      sous={`${ligne.libelle || "Sans libellé"}, ${formatDate(ligne.dateOp)}`}
      onFermer={onFermer}
      pied={<Pied onFermer={onFermer} envoi={envoi} desactive={!valide} action="Enregistrer" />}
    >
      <form
        id="bq-carte"
        className="ef5-grille"
        onSubmit={(e) => {
          e.preventDefault();
          if (!valide || montant === null) return;
          const c = lu(cours);
          void envoyer(() =>
            onEnregistrer({
              dateOp: v.dateOp,
              dateValeur: v.dateValeur || null,
              libelle: v.libelle.trim(),
              details: v.details.trim(),
              reference: v.reference.trim(),
              numPiece: v.numPiece.trim(),
              debit: sens === "debit" ? montant : 0,
              credit: sens === "credit" ? montant : 0,
              type,
              cours: type === "change" && c ? c : null,
            }),
          );
        }}
      >
        <Champ libelle="Date d'opération">
          <input type="date" value={v.dateOp} onChange={set("dateOp")} />
        </Champ>
        <Champ libelle="Date de valeur">
          <input type="date" value={v.dateValeur} onChange={set("dateValeur")} />
        </Champ>
        <Champ libelle="Libellé" large>
          <input value={v.libelle} onChange={set("libelle")} />
        </Champ>
        <Champ libelle="Détails">
          <input value={v.details} onChange={set("details")} />
        </Champ>
        <Champ libelle="Référence">
          <input value={v.reference} onChange={set("reference")} />
        </Champ>
        <Champ libelle="N° de pièce">
          <input value={v.numPiece} onChange={set("numPiece")} />
        </Champ>
        <Champ libelle={`Montant (${devise})`} erreur={montant === null ? "Ce n'est pas un montant." : null}>
          <input inputMode="decimal" value={mt} onChange={(e) => setMt(e.target.value)} className="bq-n" />
        </Champ>
        <div className="ef5-champ is-large">
          <span id="bq-sens">Sens</span>
          <div className="ef2-choix bq-choix" role="group" aria-labelledby="bq-sens">
            <button type="button" aria-pressed={sens === "debit"} onClick={() => setSens("debit")}>
              Débit, sort du compte
            </button>
            <button type="button" aria-pressed={sens === "credit"} onClick={() => setSens("credit")}>
              Crédit, entre sur le compte
            </button>
          </div>
        </div>
        <div className="ef5-champ is-large">
          <span id="bq-type">Type</span>
          <div className="ef2-choix bq-choix" role="group" aria-labelledby="bq-type">
            {TYPES.map(([k, l]) => (
              <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
                {l}
              </button>
            ))}
          </div>
        </div>
        {type === "change" && (
          <Champ libelle="Cours de change (TND)">
            <input inputMode="decimal" value={cours} onChange={(e) => setCours(e.target.value)} className="bq-n" />
          </Champ>
        )}
      </form>
    </CarteSaisie>
  );
}

const ENTETES: Record<Colonne, string> = { date: "Date", libelle: "Libellé", debit: "Débit", credit: "Crédit" };
const NB_LIGNES = 10;

/**
 * Saisie rapide : une grille comme un tableur. Tab et Entrée passent à la cellule suivante, Entrée dans la dernière cellule ajoute une ligne
 * (qui reprend la date de la précédente), et un tableau copié depuis Excel se colle d'un coup.
 */
export function CarteSaisieRapide({ compte, dateParDefaut, onFermer, onAjouter }: { compte: CompteBancaire; dateParDefaut: string; onFermer: () => void; onAjouter: (m: MouvementImport[]) => Promise<void> }) {
  const [lignes, setLignes] = useState<LigneSaisie[]>(() => Array.from({ length: NB_LIGNES }, () => ligneVide(dateParDefaut)));
  const { envoi, envoyer } = useEnvoi(onFermer);
  const grille = useRef<HTMLTableElement>(null);
  const annee = useMemo(() => /\d{4}$/.exec(dateParDefaut)?.[0] ?? String(new Date().getFullYear()), [dateParDefaut]);
  const lues = useMemo(() => lignes.map((l) => lireLigneSaisie(l, annee)), [lignes, annee]);
  const valides = lues.flatMap((r) => (r.etat === "ok" ? [r.mouvement] : []));
  const nbErreurs = lues.filter((r) => r.etat === "erreur").length;
  const debit = arrondi3(valides.reduce((s, m) => s + m.debit, 0));
  const credit = arrondi3(valides.reduce((s, m) => s + m.credit, 0));

  const cellule = (r: number, c: number) => grille.current?.querySelector<HTMLInputElement>(`[data-cell="${r}-${c}"]`) ?? null;
  const aller = (r: number, c: number) => {
    const existante = cellule(r, c);
    if (existante) existante.focus();
    else setTimeout(() => cellule(r, c)?.focus(), 0);
  };
  const modifier = (r: number, colonne: Colonne, valeur: string) => setLignes((prev) => prev.map((l, i) => (i === r ? { ...l, [colonne]: valeur } : l)));
  const ajouterLigne = (apres: number) => {
    setLignes((prev) => [...prev, ligneVide(prev[apres]?.date ?? dateParDefaut)]);
    aller(apres + 1, 0);
  };
  function touche(e: React.KeyboardEvent<HTMLInputElement>, r: number, c: number) {
    if (e.key === "Enter") {
      e.preventDefault();
      if (c < COLONNES.length - 1) aller(r, c + 1);
      else if (r < lignes.length - 1) aller(r + 1, 0);
      else ajouterLigne(r);
    } else if (e.key === "ArrowDown" && r < lignes.length - 1) {
      e.preventDefault();
      aller(r + 1, c);
    } else if (e.key === "ArrowUp" && r > 0) {
      e.preventDefault();
      aller(r - 1, c);
    }
  }
  function coller(e: React.ClipboardEvent<HTMLInputElement>, r: number, c: number) {
    const texte = e.clipboardData.getData("text");
    if (!texte.includes("\t") && !texte.includes("\n")) return;
    e.preventDefault();
    setLignes((prev) => collerDansGrille(prev, texte, r, COLONNES[c]));
  }

  return (
    <CarteSaisie
      titre="Saisie rapide"
      large
      sous={`Tab ou Entrée passe à la cellule suivante ; un tableau copié depuis Excel (date, libellé, débit, crédit) se colle d'un coup. Les lignes s'ajoutent à ${compte.banque} ${compte.devise}.`}
      onFermer={onFermer}
      pied={
        <>
          <p className="bq-pied-texte">
            <b>{valides.length}</b> ligne{valides.length > 1 ? "s" : ""} prête{valides.length > 1 ? "s" : ""}, débit {fmtMontant(debit)}, crédit {fmtMontant(credit)} {compte.devise}
            {nbErreurs > 0 && <span className="is-rouge">, {nbErreurs} à corriger</span>}
          </p>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={envoi || valides.length === 0 || nbErreurs > 0} onClick={() => void envoyer(() => onAjouter(valides))}>
            {envoi ? "Ajout…" : `Ajouter ${valides.length} ligne${valides.length > 1 ? "s" : ""}`}
          </button>
        </>
      }
    >
      <div className="ef-defile">
        <table ref={grille} className="bq-grille" aria-label="Grille de saisie">
          <thead>
            <tr>
              <th scope="col">#</th>
              {COLONNES.map((c) => (
                <th key={c} scope="col" className={cn((c === "debit" || c === "credit") && "is-n")}>
                  {ENTETES[c]}
                </th>
              ))}
              <th scope="col">Type</th>
              <th scope="col">
                <span className="sr-only">Vider</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lignes.map((l, r) => {
              const lue = lues[r];
              return (
                <tr key={r} className={cn(lue.etat === "erreur" && "is-erreur")}>
                  <td className="bq-grille__num">{r + 1}</td>
                  {COLONNES.map((colonne, c) => (
                    <td key={colonne}>
                      <input
                        data-cell={`${r}-${c}`}
                        value={l[colonne]}
                        inputMode={colonne === "debit" || colonne === "credit" ? "decimal" : undefined}
                        placeholder={ENTETES[colonne]}
                        aria-label={`${ENTETES[colonne]}, ligne ${r + 1}`}
                        aria-invalid={lue.etat === "erreur" || undefined}
                        onChange={(e) => modifier(r, colonne, e.target.value)}
                        onKeyDown={(e) => touche(e, r, c)}
                        onPaste={(e) => coller(e, r, c)}
                        onFocus={(e) => e.target.select()}
                        className={cn(colonne === "libelle" && "is-large", (colonne === "debit" || colonne === "credit") && "bq-n")}
                      />
                    </td>
                  ))}
                  <td className="bq-grille__type">{lue.etat === "ok" ? TYPE_LABELS[lue.mouvement.type] : lue.etat === "erreur" ? <span className="is-rouge">{lue.erreur}</span> : ""}</td>
                  <td>
                    {!estVide(l) && (
                      <button type="button" className="efq-menu__bouton" aria-label={`Vider la ligne ${r + 1}`} onClick={() => setLignes((prev) => prev.map((x, i) => (i === r ? ligneVide(x.date) : x)))}>
                        <X aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <button type="button" className="efq-b is-petit bq-ajouter" onClick={() => ajouterLigne(lignes.length - 1)}>
        <Plus aria-hidden="true" />
        Ajouter une ligne
      </button>
    </CarteSaisie>
  );
}

const montantDe = (m: { debit: number; credit: number }) => (m.debit > 0 ? m.debit : m.credit);

/** Les paires de lignes qui sont probablement les deux jambes d'un même change : les sûres sont cochées, les autres sont à vérifier. */
export function CarteChanges({ propositions, comptes, onFermer, onLier }: { propositions: PropositionChange[]; comptes: CompteBancaire[]; onFermer: () => void; onLier: (paires: { a: string; b: string }[]) => Promise<void> }) {
  const cle = (p: PropositionChange) => `${p.a.id}|${p.b.id}`;
  const [choisies, setChoisies] = useState<Set<string>>(() => new Set(propositions.filter((p) => p.sure).map(cle)));
  const { envoi, envoyer } = useEnvoi(onFermer);
  const devise = (compteId: string) => comptes.find((c) => c.id === compteId)?.devise ?? "";
  const bascule = (k: string) =>
    setChoisies((prev) => {
      const suivant = new Set(prev);
      if (!suivant.delete(k)) suivant.add(k);
      return suivant;
    });
  return (
    <CarteSaisie
      titre="Relier les changes"
      sous="Une jambe sort d'un compte, l'autre entre sur le compte de l'autre devise. Reliées, elles donnent le cours réel du change, proposé ensuite pour les règlements en devise ; rien n'est recalculé avec."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button
            type="button"
            className="efq-b is-plein"
            disabled={envoi || choisies.size === 0}
            onClick={() => void envoyer(() => onLier(propositions.filter((p) => choisies.has(cle(p))).map((p) => ({ a: p.a.id, b: p.b.id }))))}
          >
            {envoi ? "Liaison…" : `Relier ${choisies.size} change${choisies.size > 1 ? "s" : ""}`}
          </button>
        </>
      }
    >
      <ul className="bq-coches" aria-label="Changes à relier">
        {propositions.map((p) => {
          const k = cle(p);
          const sortie = p.a.debit > 0 ? p.a : p.b;
          const entree = p.a.debit > 0 ? p.b : p.a;
          return (
            <li key={k}>
              <label>
                <input type="checkbox" checked={choisies.has(k)} onChange={() => bascule(k)} />
                <span>
                  <b>
                    {fmtMontant(montantDe(sortie))} {devise(sortie.compteId)}
                    <ArrowLeftRight aria-label="contre" />
                    {fmtMontant(montantDe(entree))} {devise(entree.compteId)}
                  </b>
                  <small>
                    Sortie le {formatDate(sortie.dateOp)}, {sortie.libelle || "sans libellé"} ; entrée le {formatDate(entree.dateOp)}, {entree.libelle || "sans libellé"}
                    {p.ecartJours > 0 ? ` ; ${p.ecartJours} jour${p.ecartJours > 1 ? "s" : ""} d'écart` : ""}
                  </small>
                </span>
                <span className="bq-coches__fin">
                  <b>cours {cours4(p.coursReel)}</b>
                  <span className={cn("efq-ton", p.sure ? "is-vert" : "is-ambre")}>{p.sure ? "Sûre" : "À vérifier"}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </CarteSaisie>
  );
}

/** Les changes qui ont converti un encaissement en devise : proposés dans l'ordre des dates, avec le cours réel de chacun et le cours moyen obtenu. */
export function CarteConvertir({
  encaissement,
  mouvements,
  devise,
  onFermer,
  onEnregistrer,
}: {
  encaissement: MouvementBancaire;
  mouvements: MouvementBancaire[];
  devise: string;
  onFermer: () => void;
  onEnregistrer: (conversions: { changeId: string; montant: number }[]) => Promise<void>;
}) {
  const possibles = useMemo(() => changesPossibles(encaissement, mouvements), [encaissement, mouvements]);
  const depart = () => {
    const actuelles = encaissement.conversions ?? [];
    const parts = actuelles.length > 0 ? actuelles.map((c) => ({ changeId: c.changeId, montant: c.montant })) : repartitionConversion(encaissement, possibles).parts;
    return Object.fromEntries(parts.map((p) => [p.changeId, texteMontant(p.montant)]));
  };
  const [parts, setParts] = useState<Record<string, string>>(depart);
  const { envoi, envoyer } = useEnvoi(onFermer);
  useEffect(() => setParts(depart()), [encaissement.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nombre = (t: string | undefined) => Math.max(0, lu(t ?? "") ?? 0);
  const choisies = possibles.map((c) => ({ c, montant: nombre(parts[c.mouvement.id]) })).filter((x) => x.montant > 0);
  const total = arrondi3(choisies.reduce((t, x) => t + x.montant, 0));
  const trop = total > encaissement.credit + 0.0005;
  const depasse = choisies.some((x) => x.montant > x.c.reste + 0.0005);
  const moyen = coursMoyenConversions(choisies.map((x) => ({ changeId: x.c.mouvement.id, montant: x.montant, dateOp: x.c.mouvement.dateOp, coursReel: x.c.mouvement.coursReel ?? null })));
  const aucune = choisies.length === 0;
  return (
    <CarteSaisie
      titre="Convertir l'encaissement en dinars"
      sous={`${encaissement.libelle.trim() || "Encaissement"}, ${fmtMontant(encaissement.credit)} ${devise} le ${formatDate(encaissement.dateOp)} : quelle part de chaque change l'a converti. Le cours réel reste une information.`}
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button
            type="button"
            className="efq-b is-plein"
            disabled={envoi || trop || depasse || (aucune && (encaissement.conversions ?? []).length === 0)}
            onClick={() => void envoyer(() => onEnregistrer(choisies.map((x) => ({ changeId: x.c.mouvement.id, montant: x.montant }))))}
          >
            {aucune ? "Retirer les liens" : "Relier"}
          </button>
        </>
      }
    >
      {possibles.length === 0 ? (
        <p className="ef5-vide">Aucune sortie de change de ce compte, à cette date ou après, n'a encore de quoi convertir. Importez le relevé qui contient le change, puis reliez ses deux jambes.</p>
      ) : (
        <>
          <ul className="bq-coches" aria-label="Changes possibles">
            {possibles.map(({ mouvement: m, reste }) => (
              <li key={m.id}>
                <div className="bq-coches__ligne">
                  <span>
                    <b>{m.libelle.trim() || "Change"}</b>
                    <small>
                      {formatDate(m.dateOp)}, {fmtMontant(m.debit)} {devise} vendus, reste {fmtMontant(reste)}
                      {m.coursReel ? `, cours réel ${cours4(m.coursReel)}` : ", autre jambe non reliée : cours inconnu"}
                    </small>
                  </span>
                  <input
                    inputMode="decimal"
                    className="bq-n bq-part"
                    value={parts[m.id] ?? ""}
                    placeholder="0,000"
                    aria-label={`Part de ${m.libelle.trim() || "ce change"} (${devise})`}
                    onChange={(e) => setParts((p) => ({ ...p, [m.id]: e.target.value }))}
                  />
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="efq-lien" onClick={() => setParts(Object.fromEntries(repartitionConversion(encaissement, possibles).parts.map((p) => [p.changeId, texteMontant(p.montant)])))}>
            Répartir dans l'ordre des dates
          </button>
        </>
      )}
      <dl className="bq-recap">
        <div>
          <dt>Converti</dt>
          <dd className={cn((trop || depasse) && "is-rouge")}>
            {fmtMontant(total)} {devise}
          </dd>
        </div>
        <div>
          <dt>Non converti</dt>
          <dd>
            {fmtMontant(Math.max(0, arrondi3(encaissement.credit - total)))} {devise}
          </dd>
        </div>
        <div>
          <dt>Cours moyen obtenu</dt>
          <dd>{moyen.cours ? `${cours4(moyen.cours)}${moyen.partiel ? " (partiel)" : ""}` : "–"}</dd>
        </div>
      </dl>
      {trop && <p role="alert" className="bq-alerte">Le total dépasse le montant de l'encaissement.</p>}
      {!trop && depasse && <p role="alert" className="bq-alerte">Une part dépasse ce qui reste du change.</p>}
    </CarteSaisie>
  );
}
