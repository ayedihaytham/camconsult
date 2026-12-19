import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowLeftRight, Check, ChevronDown, Flag, Link2, MoreHorizontal, Pencil, Plus, Trash2, Undo2, Unlink } from "lucide-react";
import { classerMouvement, TYPE_LABELS } from "@/lib/banque";
import type { Piste } from "@/lib/banqueEcart";
import type { RapprochementMois } from "@/lib/banqueMois";
import { aConvertir, aRapprocher, etatMois, ligneVisible, lignesDuMois, type FiltreLignes } from "@/lib/banqueReleve";
import { coursMoyenConversions } from "@/lib/banqueConversion";
import { moisEnLettres as libelleMoisLong } from "@/lib/banqueSocietes";
import { lireMontant, montant } from "@/lib/etatsFinanciers/cloture";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import type { EnCoursInput, MouvementInput } from "@/store/banque";
import type { CompteBancaire, MouvementBancaire, OperationEnCoursBancaire, TypeMouvementBancaire } from "@/types";
import { Champ, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";

/* Un mois du relevé (docs/banque-releve.md) : sa ligne de rapprochement, puis, ouvert, ses lignes et ce qui explique son écart. */

const TON_TYPE: Record<TypeMouvementBancaire, string> = {
  encaissement_client: "is-vert",
  paiement_fournisseur: "is-ambre",
  frais: "is-gris",
  credit: "is-bleu",
  change: "is-bleu",
  autre: "is-gris",
};
const cours4 = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

/** Ce que la page fait d'un geste sur une ligne ou sur le mois. */
export interface Gestes {
  societeId: string;
  /** Où mène « Règlement » : le module Fournisseurs, ou sa section dans le dossier du client. */
  routeFournisseurs: string;
  lecture: boolean;
  vueSociete: boolean;
  /** Lignes de change qui ont une jambe proposée (« Relier les changes »). */
  changesProposes: Set<string>;
  onModifier: (m: MouvementBancaire) => void;
  onSupprimer: (m: MouvementBancaire) => void;
  onARevoir: (m: MouvementBancaire) => void;
  onRapprocher: (m: MouvementBancaire) => void;
  onRapprocherClient: (m: MouvementBancaire) => void;
  /** Défait un rapprochement fait automatiquement ; la ligne ne sera plus reliée d'elle-même. */
  onDefaireAuto: (m: MouvementBancaire) => void;
  onDelierChange: (m: MouvementBancaire) => void;
  onRelierChanges: () => void;
  onConvertir: (m: MouvementBancaire) => void;
  onSoldeReel: (mois: string, v: number | null) => Promise<unknown>;
  onAjouterLigne: (data: MouvementInput) => Promise<unknown>;
  onAjouterEnCours: (mois: string, data: EnCoursInput) => Promise<unknown>;
  onRetirerEnCours: (o: OperationEnCoursBancaire) => void;
}

const sens = (g: Gestes, x: { debit: number; credit: number }) => (g.vueSociete ? { d: x.credit, c: x.debit } : { d: x.debit, c: x.credit });
const titresSens = (g: Gestes) => (g.vueSociete ? ["Débit société", "Crédit société"] : ["Débit", "Crédit"]);

/** L'état du mois, seul (maquette 15) : il tombe juste, a un écart, ou attend le solde réel. */
export function Tampon({ p, devise }: { p: RapprochementMois; devise: string }) {
  const e = etatMois(p);
  if (e === "saisir") return <span className="bq-etat is-ambre">Solde réel à saisir</span>;
  if (e === "ok")
    return (
      <span className="bq-etat is-vert">
        <Check aria-hidden="true" />
        Juste
      </span>
    );
  return (
    <span className="bq-etat is-rouge">
      Écart {montant(p.ecart)} {devise}
    </span>
  );
}

/** La ligne du mois : débit, crédit et solde calculé ; le départ et le solde réel sont dans le mois ouvert. */
export function LigneRappro({ p, g }: { p: RapprochementMois; g: Gestes }) {
  const [d, c] = titresSens(g);
  const v = sens(g, { debit: p.totalDebit, credit: p.totalCredit });
  return (
    <dl className="bq-rappro">
      <div>
        <dt>{d}</dt>
        <dd>{montant(v.d)}</dd>
      </div>
      <div>
        <dt>{c}</dt>
        <dd>{montant(v.c)}</dd>
      </div>
      <div className="is-fort">
        <dt>Solde calculé</dt>
        <dd>{montant(p.calcule)}</dd>
      </div>
    </dl>
  );
}

/** Ce qui reste à faire sur une ligne, dit sur la ligne. */
function Marques({ m, g, devise }: { m: MouvementBancaire; g: Gestes; devise: string }) {
  const marques: JSX.Element[] = [];
  if (m.type === "paiement_fournisseur" && m.debit > 0) {
    if (m.reglementId)
      marques.push(
        <Link key="r" className="efq-ton is-vert bq-geste" to={g.routeFournisseurs}>
          <Link2 aria-hidden="true" />
          {m.rapprocheAuto ? "Règlement, auto" : "Règlement"}
        </Link>,
      );
    else if (!g.lecture)
      marques.push(
        <button key="r" type="button" className="efq-b is-petit bq-etape" onClick={() => g.onRapprocher(m)}>
          Choisir la facture
        </button>,
      );
    else marques.push(<span key="r" className="efq-ton is-ambre">Non rapproché</span>);
  }
  if (m.credit > 0 && m.reglementsClient.length > 0) {
    marques.push(
      <Link key="c" className="efq-ton is-vert bq-geste" to={`/suivi-devise/${g.societeId}/${m.reglementsClient[0].suiviId}`}>
        <Link2 aria-hidden="true" />
        Client{m.reglementsClient.length > 1 ? `, ${m.reglementsClient.length} fiches` : ""}
        {m.rapprocheAuto ? ", auto" : ""}
        {m.credit - m.affecteClient > 0.0005 ? `, reste ${fmtMontant(m.credit - m.affecteClient)}` : ""}
      </Link>,
    );
  } else if (m.credit > 0 && m.type === "encaissement_client" && !g.lecture) {
    marques.push(
      <button key="c" type="button" className="efq-b is-petit bq-etape" onClick={() => g.onRapprocherClient(m)}>
        Relier au client
      </button>,
    );
  }
  if (m.rapprocheAuto && !g.lecture)
    marques.push(
      <button key="a" type="button" className="bq-defaire" title="Rapproché automatiquement : défaire si ce n'est pas le bon" onClick={() => g.onDefaireAuto(m)}>
        <Undo2 aria-hidden="true" />
        Défaire
      </button>,
    );
  if (m.type === "change") {
    if (m.changeLie)
      marques.push(
        <span key="x" className="efq-ton is-bleu" title={`L'autre jambe : ${fmtMontant(m.changeLie.montant)} ${m.changeLie.devise} le ${formatDate(m.changeLie.dateOp)}`}>
          <ArrowLeftRight aria-hidden="true" />
          Change relié{m.coursReel ? `, cours ${cours4(m.coursReel)}` : ""}
        </span>,
      );
    else if (!g.lecture && g.changesProposes.has(m.id))
      marques.push(
        <button key="x" type="button" className="efq-ton is-ambre bq-geste" onClick={g.onRelierChanges}>
          <ArrowLeftRight aria-hidden="true" />À relier
        </button>,
      );
  }
  if (aConvertir(m, devise)) {
    if ((m.conversions?.length ?? 0) > 0) {
      const moyen = coursMoyenConversions(m.conversions ?? []);
      marques.push(
        <button key="v" type="button" className="efq-ton is-bleu bq-geste" onClick={() => g.onConvertir(m)}>
          <ArrowLeftRight aria-hidden="true" />
          Converti {fmtMontant(moyen.converti)} sur {fmtMontant(m.credit)}
          {moyen.cours ? `, cours ${cours4(moyen.cours)}${moyen.partiel ? " (partiel)" : ""}` : ""}
        </button>,
      );
    } else if (!g.lecture)
      marques.push(
        <button key="v" type="button" className="efq-ton is-ambre bq-geste" onClick={() => g.onConvertir(m)}>
          <ArrowLeftRight aria-hidden="true" />À convertir
        </button>,
      );
  }
  if (m.aRevoir)
    marques.push(
      <span key="f" className="efq-ton is-rouge" title={m.note || undefined}>
        <Flag aria-hidden="true" />À revoir
      </span>,
    );
  return marques.length ? <span className="bq-marques">{marques}</span> : null;
}

/** Une ligne qui attend un geste : paiement fournisseur sans règlement, encaissement client sans fiche, ligne à revoir. */
const ligneATraiter = (m: MouvementBancaire) => aRapprocher(m) || (m.type === "encaissement_client" && m.credit > 0 && m.reglementsClient.length === 0) || m.aRevoir;

function MenuLigne({ m, g, devise }: { m: MouvementBancaire; g: Gestes; devise: string }) {
  if (g.lecture) return null;
  return (
    <MenuEtats
      libelle={`Actions sur « ${m.libelle || "la ligne"} » du ${formatDate(m.dateOp)}`}
      choix={[
        { libelle: "Modifier la ligne", icone: Pencil, onChoisir: () => g.onModifier(m) },
        { libelle: m.aRevoir ? "C'est revu" : "Marquer à revoir", icone: Flag, onChoisir: () => g.onARevoir(m) },
        aRapprocher(m) && { libelle: "Créer le règlement fournisseur", icone: Link2, onChoisir: () => g.onRapprocher(m) },
        m.type === "encaissement_client" && m.credit > 0 && { libelle: "Relier au suivi client devise", icone: Link2, onChoisir: () => g.onRapprocherClient(m) },
        aConvertir(m, devise) && { libelle: "Relier aux changes", icone: ArrowLeftRight, onChoisir: () => g.onConvertir(m) },
        m.changeLie && { libelle: "Délier le change", icone: Unlink, onChoisir: () => g.onDelierChange(m) },
        { libelle: "Supprimer la ligne", icone: Trash2, rouge: true, onChoisir: () => g.onSupprimer(m) },
      ]}
    />
  );
}

/** Premières lignes « À traiter » montrées avant « Voir les autres ». */
const A_TRAITER_VISIBLES = 5;

/**
 * Les lignes d'un mois, regroupées par n° de pièce (opération, commission, TVA). Maquette 15 : une ligne = date, libellé avec son type
 * et sa pièce dessous, débit, crédit, une action claire, et « ⋯ » qui ouvre les autres gestes sous la ligne. Ce qui attend un geste
 * passe devant (« À traiter », les 5 premières puis « Voir les autres »), le reste suit.
 */
function Lignes({ p, compte, mouvements, g, filtre, recherche }: { p: RapprochementMois; compte: CompteBancaire; mouvements: MouvementBancaire[]; g: Gestes; filtre: FiltreLignes | null; recherche: string }) {
  const [d, c] = titresSens(g);
  const toutes = lignesDuMois(p, compte.id, mouvements);
  const lignes = toutes.filter((x) => ligneVisible(x.ligne, filtre, recherche));
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [toutATraiter, setToutATraiter] = useState(false);
  const aTraiter = lignes.filter((x) => ligneATraiter(x.ligne));
  const groupes = aTraiter.length && aTraiter.length < lignes.length ? [{ titre: "À traiter", lignes: aTraiter }, { titre: "Les autres lignes", lignes: lignes.filter((x) => !ligneATraiter(x.ligne)) }] : [{ titre: "", lignes }];
  if (!lignes.length) return <p className="efq-doux bq-rien">{toutes.length ? "Aucune ligne de ce mois ne répond au filtre." : "Aucune ligne ce mois-ci."}</p>;
  return (
    <div className="ef-defile">
      <table className="bq-table bq-lignes">
        <caption className="sr-only">
          Lignes de {libelleMoisLong(p.mois)}, {compte.banque} {compte.devise}
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Libellé</th>
            <th scope="col" className="is-n">
              {d}
            </th>
            <th scope="col" className="is-n">
              {c}
            </th>
            <th scope="col">
              <span className="sr-only">À faire</span>
            </th>
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        {groupes.map((gr) => {
          const coupe = gr.titre === "À traiter" && !toutATraiter && gr.lignes.length > A_TRAITER_VISIBLES;
          const visibles = coupe ? gr.lignes.slice(0, A_TRAITER_VISIBLES) : gr.lignes;
          return (
            <tbody key={gr.titre || "toutes"}>
              {gr.titre && (
                <tr className="bq-groupe">
                  <th scope="colgroup" colSpan={6}>
                    {gr.titre} · {gr.lignes.length}
                  </th>
                </tr>
              )}
              {visibles.map(({ ligne: m }, i) => {
                const v = sens(g, m);
                const suite = i > 0 && Boolean(m.numPiece) && visibles[i - 1].ligne.numPiece === m.numPiece;
                const o = ouverte === m.id;
                return (
                  <Fragment key={m.id}>
                    <tr className={cn(suite && "is-suite", m.aRevoir && "is-revoir", o && "is-ouverte")}>
                      <td className="bq-date">{suite ? "" : formatDate(m.dateOp)}</td>
                      <th scope="row">
                        <span className="bq-lib">
                          {m.libelle || "Sans libellé"}
                          <small className={cn("bq-type", TON_TYPE[m.type])}>
                            {TYPE_LABELS[m.type]}
                            {m.numPiece && !suite ? ` · n° ${m.numPiece}` : ""}
                          </small>
                          {m.details && <small>{m.details}</small>}
                          {m.cours ? <small>Cours {m.cours.toLocaleString("fr-FR", { maximumFractionDigits: 5 })}</small> : null}
                        </span>
                        {m.aRevoir && m.note && <small className="bq-note-ligne">{m.note}</small>}
                      </th>
                      <td className={cn("is-n bq-debit", Math.abs(v.d) < 0.0005 && "is-vide")}>{montant(v.d)}</td>
                      <td className={cn("is-n bq-credit", Math.abs(v.c) < 0.0005 && "is-vide")}>{montant(v.c)}</td>
                      <td className="bq-marques-cell">
                        <Marques m={m} g={g} devise={compte.devise} />
                      </td>
                      <td className="bq-menu">
                        {!g.lecture && (
                          <button type="button" className="bq-ouvrir" aria-expanded={o} aria-label={`Gestes sur « ${m.libelle || "la ligne"} » du ${formatDate(m.dateOp)}`} onClick={() => setOuverte(o ? null : m.id)}>
                            <MoreHorizontal aria-hidden="true" />
                          </button>
                        )}
                      </td>
                    </tr>
                    {o && !g.lecture && (
                      <tr className="bq-gestes-ligne">
                        <td colSpan={6}>
                          <MenuLigne m={m} g={g} devise={compte.devise} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {coupe && (
                <tr className="bq-voir">
                  <td colSpan={6}>
                    <button type="button" className="efq-lien" onClick={() => setToutATraiter(true)}>
                      Voir les {gr.lignes.length - A_TRAITER_VISIBLES} autres à traiter
                    </button>
                  </td>
                </tr>
              )}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

const enTexte = (n: number | null) => (n === null ? "" : fmtMontant(n));

/** Le solde réel du relevé : saisi sur place, l'écart se recalcule aussitôt. */
function SoldeReel({ p, compte, g }: { p: RapprochementMois; compte: CompteBancaire; g: Gestes }) {
  const [v, setV] = useState(enTexte(p.soldeReel));
  const [erreur, setErreur] = useState(false);
  useEffect(() => setV(enTexte(p.soldeReel)), [p.mois, p.soldeReel]);
  const valider = () => {
    const n = v.trim() === "" ? null : lireMontant(v);
    if (v.trim() !== "" && n === null) return setErreur(true);
    setErreur(false);
    if (n === p.soldeReel || (n !== null && p.soldeReel !== null && Math.abs(n - p.soldeReel) < 0.0005)) return;
    void g.onSoldeReel(p.mois, n);
  };
  const aSaisir = p.soldeReel === null;
  return (
    <div className={cn("bq-reel", aSaisir && "is-a-saisir")}>
      <label htmlFor={`bq-reel-${compte.id}-${p.mois}`}>Solde réel au relevé, fin {libelleMoisLong(p.mois)}</label>
      <span className="bq-reel__champ">
        <input
          id={`bq-reel-${compte.id}-${p.mois}`}
          inputMode="decimal"
          value={v}
          placeholder="Montant du relevé"
          disabled={g.lecture}
          aria-invalid={erreur || undefined}
          onChange={(e) => setV(e.target.value)}
          onBlur={valider}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setV(enTexte(p.soldeReel));
              setErreur(false);
            }
          }}
        />
        <small>{compte.devise}</small>
        {!g.lecture && (
          <button type="button" className="efq-b is-petit is-plein bq-reel__ok" onMouseDown={(e) => e.preventDefault()} onClick={valider}>
            Enregistrer
          </button>
        )}
      </span>
      <small className={cn("bq-reel__aide", erreur && "is-rouge")}>
        {erreur
          ? "Ce n'est pas un montant."
          : aSaisir
            ? `Départ du mois ${fmtMontant(p.ouverture)} ${compte.devise}. On le compare au solde calculé : l'écart s'affiche aussitôt.`
            : `Départ du mois ${fmtMontant(p.ouverture)}, solde calculé ${fmtMontant(p.calcule)} ${compte.devise}.`}
      </small>
    </div>
  );
}

/** Ce qui explique l'écart : les pistes, puis les opérations écrites chez la société et pas encore passées en banque. */
function Explications({ p, compte, pistes, g }: { p: RapprochementMois; compte: CompteBancaire; pistes: Piste[]; g: Gestes }) {
  const [ajout, setAjout] = useState(false);
  const [designation, setDesignation] = useState("");
  const [mt, setMt] = useState("");
  const [sensOp, setSensOp] = useState<"debit" | "credit">("credit");
  const n = lireMontant(mt);
  const pret = designation.trim() !== "" && n !== null && n > 0;
  return (
    <div className="bq-expl">
      {etatMois(p) === "ecart" && pistes.length > 0 && (
        <section className="bq-pistes" aria-label={`Où chercher l'écart de ${libelleMoisLong(p.mois)}`}>
          <h4>
            <AlertTriangle aria-hidden="true" />
            Où chercher l'écart de {fmtMontant(Math.abs(p.ecart ?? 0))} {compte.devise}
          </h4>
          <ol>
            {pistes.map((x) => (
              <li key={x.texte}>{x.texte}</li>
            ))}
          </ol>
        </section>
      )}
      <section className="bq-encours" aria-label={`Opérations en cours de ${libelleMoisLong(p.mois)}`}>
        <h4>
          Opérations en cours <small>écrites chez la société, pas encore passées en banque</small>
        </h4>
        {p.enCours.length === 0 && !ajout && <p className="efq-doux">Aucune ce mois-ci.</p>}
        {p.enCours.length > 0 && (
          <ul>
            {p.enCours.map((o) => (
              <li key={o.id}>
                <span>{o.designation}</span>
                <b>{o.debit ? `+ ${fmtMontant(o.debit)}` : `− ${fmtMontant(o.credit)}`}</b>
                {!g.lecture && (
                  <button type="button" className="efq-menu__bouton" aria-label={`Retirer « ${o.designation} »`} onClick={() => g.onRetirerEnCours(o)}>
                    <Trash2 aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!g.lecture &&
          (ajout ? (
            <form
              className="bq-ajout"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!pret || n === null) return;
                await g.onAjouterEnCours(p.mois, { designation: designation.trim(), debit: sensOp === "debit" ? n : 0, credit: sensOp === "credit" ? n : 0 });
                setAjout(false);
                setDesignation("");
                setMt("");
              }}
            >
              <input aria-label="Désignation de l'opération en cours" placeholder="Chèque n° …, remise…" value={designation} onChange={(e) => setDesignation(e.target.value)} autoFocus />
              <div className="ef2-choix bq-choix" role="group" aria-label="Sens de l'opération en cours">
                <button type="button" aria-pressed={sensOp === "debit"} onClick={() => setSensOp("debit")}>
                  Entrée attendue
                </button>
                <button type="button" aria-pressed={sensOp === "credit"} onClick={() => setSensOp("credit")}>
                  Sortie à venir
                </button>
              </div>
              <input aria-label="Montant de l'opération en cours" inputMode="decimal" placeholder="Montant" value={mt} onChange={(e) => setMt(e.target.value)} className="bq-n bq-ajout__mt" />
              <button type="submit" className="efq-b is-petit is-plein" disabled={!pret}>
                Ajouter
              </button>
              <button type="button" className="efq-b is-petit" onClick={() => setAjout(false)}>
                Annuler
              </button>
            </form>
          ) : (
            <button type="button" className="efq-lien" onClick={() => setAjout(true)}>
              <Plus aria-hidden="true" />
              Ajouter une opération en cours
            </button>
          ))}
        {p.enCours.length > 0 && (
          <p className="bq-theo">
            Solde théorique ({p.soldeReel === null ? "solde calculé" : "solde réel"} + entrées attendues − sorties à venir) :{" "}
            <b>
              {fmtMontant(p.theorique)} {compte.devise}
            </b>
          </p>
        )}
      </section>
    </div>
  );
}

const TYPES = Object.entries(TYPE_LABELS) as [TypeMouvementBancaire, string][];

/** Une nouvelle ligne écrite directement dans le mois ouvert ; son type suit le libellé tant qu'il n'est pas choisi. */
export function NouvelleLigne({ mois, compte, g, onFermer }: { mois: string; compte: CompteBancaire; g: Gestes; onFermer: () => void }) {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const [v, setV] = useState({ dateOp: aujourdhui.startsWith(mois) ? aujourdhui : `${mois}-01`, libelle: "", details: "", numPiece: "" });
  const [mt, setMt] = useState("");
  const [sensL, setSensL] = useState<"debit" | "credit">("debit");
  const [type, setType] = useState<TypeMouvementBancaire | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const n = lireMontant(mt);
  const devine = classerMouvement(`${v.libelle} ${v.details}`, sensL === "debit" ? (n ?? 0) : 0, sensL === "credit" ? (n ?? 0) : 0);
  const choisi = type ?? devine;
  const pret = /^\d{4}-\d{2}-\d{2}$/.test(v.dateOp) && n !== null && n > 0;
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      className="bq-nouvelle"
      aria-label={`Nouvelle ligne, ${libelleMoisLong(mois)}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!pret || n === null) return;
        setEnvoi(true);
        try {
          await g.onAjouterLigne({
            dateOp: v.dateOp,
            dateValeur: null,
            libelle: v.libelle.trim(),
            details: v.details.trim(),
            reference: "",
            numPiece: v.numPiece.trim(),
            debit: sensL === "debit" ? n : 0,
            credit: sensL === "credit" ? n : 0,
            type: choisi,
            cours: null,
          });
          onFermer();
        } catch {
          setEnvoi(false);
        }
      }}
    >
      <h4>Nouvelle ligne, {libelleMoisLong(mois)}</h4>
      <div className="bq-nouvelle__champs">
        <Champ libelle="Date d'opération">
          <input type="date" value={v.dateOp} onChange={set("dateOp")} required />
        </Champ>
        <Champ libelle="Libellé">
          <input value={v.libelle} onChange={set("libelle")} autoFocus />
        </Champ>
        <Champ libelle="Détails">
          <input value={v.details} onChange={set("details")} />
        </Champ>
        <Champ libelle="N° de pièce">
          <input value={v.numPiece} onChange={set("numPiece")} />
        </Champ>
        <Champ libelle={`Montant (${compte.devise})`} erreur={n === null ? "Ce n'est pas un montant." : null}>
          <input inputMode="decimal" value={mt} onChange={(e) => setMt(e.target.value)} className="bq-n" />
        </Champ>
        <div className="ef5-champ">
          <span id={`bq-sens-${mois}`}>Sens</span>
          <div className="ef2-choix bq-choix" role="group" aria-labelledby={`bq-sens-${mois}`}>
            <button type="button" aria-pressed={sensL === "debit"} onClick={() => setSensL("debit")}>
              Sort du compte
            </button>
            <button type="button" aria-pressed={sensL === "credit"} onClick={() => setSensL("credit")}>
              Entre sur le compte
            </button>
          </div>
        </div>
      </div>
      <div className="ef5-champ">
        <span id={`bq-type-${mois}`}>Type {type === null && <small>déduit du libellé</small>}</span>
        <div className="ef2-choix bq-choix" role="group" aria-labelledby={`bq-type-${mois}`}>
          {TYPES.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={choisi === k} onClick={() => setType(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      <div className="bq-nouvelle__pied">
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={!pret || envoi}>
          {envoi ? "Ajout…" : "Ajouter la ligne"}
        </button>
      </div>
    </form>
  );
}

/** Un mois du compte : la ligne de rapprochement, et, ouvert, le solde réel, ses lignes et ce qui explique l'écart. */
export function MoisReleve({
  p,
  compte,
  mouvements,
  pistes,
  ouvert,
  onBasculer,
  filtre,
  recherche,
  g,
}: {
  p: RapprochementMois;
  compte: CompteBancaire;
  mouvements: MouvementBancaire[];
  pistes: Piste[];
  ouvert: boolean;
  onBasculer: () => void;
  filtre: FiltreLignes | null;
  recherche: string;
  g: Gestes;
}) {
  const [nouvelle, setNouvelle] = useState(false);
  const corps = `bq-mois-${compte.id}-${p.mois}`;
  return (
    <li className={cn("bq-mois", `is-${etatMois(p)}`, ouvert && "is-ouvert")} id={`bq-${compte.id}-${p.mois}`}>
      <div className="bq-mois__ligne">
        <h3 className="bq-mois__nom">
          <button type="button" aria-expanded={ouvert} aria-controls={corps} onClick={onBasculer}>
            <b>{libelleMoisLong(p.mois)}</b>
            <small>
              {p.nbLignes} ligne{p.nbLignes > 1 ? "s" : ""}
              {p.aRevoir ? `, ${p.aRevoir} à revoir` : ""}
            </small>
          </button>
        </h3>
        <LigneRappro p={p} g={g} />
        <Tampon p={p} devise={compte.devise} />
        <ChevronDown className="bq-fleche" aria-hidden="true" />
      </div>
      {ouvert && (
        <div className="bq-mois__corps" id={corps}>
          <div className="bq-mois__tete">
            <SoldeReel p={p} compte={compte} g={g} />
            <span className="efu-reste" />
            {!g.lecture && (
              <button type="button" className="efq-b is-petit" aria-expanded={nouvelle} onClick={() => setNouvelle((x) => !x)}>
                <Plus aria-hidden="true" />
                Nouvelle ligne
              </button>
            )}
          </div>
          {nouvelle && <NouvelleLigne mois={p.mois} compte={compte} g={g} onFermer={() => setNouvelle(false)} />}
          <Lignes p={p} compte={compte} mouvements={mouvements} g={g} filtre={filtre} recherche={recherche} />
          <Explications p={p} compte={compte} pistes={pistes} g={g} />
        </div>
      )}
    </li>
  );
}
