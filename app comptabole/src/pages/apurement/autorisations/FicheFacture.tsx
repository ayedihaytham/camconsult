import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRightLeft, Check, FolderOpen, History, Link2, Paperclip, Pencil, Plus, Search, Unlink } from "lucide-react";
import { api } from "@/lib/api";
import { displayRate } from "@/lib/apurement";
import { bcsPourFacture, bornesMois, dateFacture, jour, montant, trimestreDe, type FactureVue } from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import type { ApurementControl, ApurementRecord } from "@/types/apurement";
import { BoutonsJoindre, Justificatifs } from "./Justificatifs";
import { corpsBc, corpsFacture, corpsFournisseur, messageErreur, type Ctx } from "./donnees";

const SOURCES: Record<string, string> = { manuel: "Saisie", stock: "Stock", import: "Import Excel" };

/** Exécute un geste (requête), annonce le résultat, recharge le dossier ; l'erreur reste affichée sous le geste. */
function useGeste(ctx: Ctx) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const faire = async (fn: () => Promise<unknown>, ok: string) => {
    setOccupe(true);
    setErreur("");
    try {
      await fn();
      toast.success(ok);
      await ctx.recharger();
      return true;
    } catch (e) {
      setErreur(messageErreur(e));
      return false;
    } finally {
      setOccupe(false);
    }
  };
  return { occupe, erreur, faire };
}

const Erreur = ({ children }: { children: string }) =>
  children ? (
    <p role="alert" className="ap-erreur">
      {children}
    </p>
  ) : null;

/** Ce que chaque contrôle du serveur demande de faire : le nom court de son point, puis son titre. */
const POINTS: Record<string, [string, string]> = {
  BC_MANQUANT: ["Bon de commande", "Affecter un bon de commande"],
  DATE_INCOMPLETE: ["Date", "Compléter la date de la facture"],
  IDENTITE_NON_VERIFIEE: ["Matricule", "Vérifier le matricule fiscal"],
  DATE_BC_MANQUANTE: ["Date du BC", "Dater le bon de commande"],
  HORS_PERIODE: ["Période", "Facture hors du trimestre"],
  PIECE_MANQUANTE: ["Justificatif", "Joindre la facture"],
  PIECE_BC_MANQUANTE: ["Pièce du BC", "Joindre le bon de commande"],
  PIECE_AUTORISATION_MANQUANTE: ["Autorisation", "Joindre l'autorisation"],
  ECART_STOCK: ["Stock", "Comparer avec Stock"],
  TVA_MANUELLE: ["TVA", "Revoir la TVA corrigée"],
  PLAFOND_BC: ["Plafond BC", "Plafond du bon de commande"],
  PLAFOND_AUTORISATION_HT: ["Plafond HT", "Plafond de l'autorisation"],
  PLAFOND_AUTORISATION_TVA: ["Plafond TVA", "Plafond de l'autorisation"],
  VALIDITE_AUTORISATION: ["Validité", "Validité de l'autorisation"],
  AUTORISATION_ANNULEE: ["Autorisation", "Autorisation annulée"],
  IDENTITE_FOURNISSEUR_CORRIGEE: ["Fournisseur", "Identité du fournisseur corrigée"],
  DECLARANT_SOURCE_DIFFERENT: ["Déclarant", "Déclarant différent"],
};

/**
 * La carte d'une facture, par-dessus la liste : un point à régler à la fois (avec le geste qui le lève), les faits en une ligne, puis les
 * autres gestes (modifier, Stock, historique, justificatifs, BC). La fermer ramène à la liste.
 */
export function CarteFacture({ vue, ctx, onModifier }: { vue: FactureVue; ctx: Ctx; onModifier: () => void }) {
  const { f, fournisseur, bc, controles } = vue;
  const [volet, setVolet] = useState<"stock" | "historique" | "pieces" | null>(null);
  const [rang, setRang] = useState(0);
  const [nbPieces, setNbPieces] = useState<number | null>(null);
  const autorisation = bc?.autorisationId ? ctx.refs.autorisations.find((a) => a.id === bc.autorisationId) : undefined;
  const manuel = f.tvaMode === "manuel";
  const i = Math.min(rang, Math.max(controles.length - 1, 0));
  const c = controles[i];
  const mf = fournisseur?.matriculeFiscalNormalise ?? (fournisseur?.matriculeFiscalRaw ? `${fournisseur.matriculeFiscalRaw}, à vérifier` : "Absent");

  useEffect(() => {
    let vivant = true;
    api.get<unknown[]>(`/apurement/pieces?societeId=${ctx.societeId}&parentType=facture&parentId=${f.id}`).then(
      (p) => vivant && setNbPieces(p.length),
      () => undefined,
    );
    return () => {
      vivant = false;
    };
  }, [ctx.societeId, f.id, controles, volet]);

  const basculer = (v: "stock" | "historique" | "pieces") => setVolet((x) => (x === v ? null : v));

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="ap-voile" />
      <DialogPrimitive.Content className="tt-jetons ef-jetons ap ap-sombre ap-carte-f" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
        <header className="ap-carte-f__tete">
          <div>
            <DialogPrimitive.Title>{f.numeroFacture}</DialogPrimitive.Title>
            <p>
              {fournisseur?.raisonSociale ?? "Fournisseur inconnu"} · TVA suspendue {montant(f.tvaSuspendueMillimes)} TND
            </p>
          </div>
          <DialogPrimitive.Close className="ap-b">Fermer</DialogPrimitive.Close>
        </header>

        {controles.length > 1 && (
          <div className="ap-carte-f__points" role="group" aria-label="Points à régler">
            {controles.map((x, n) => (
              <button key={`${x.code}-${x.fingerprint}`} type="button" className="ap-b" aria-pressed={n === i} onClick={() => setRang(n)}>
                {n + 1}. {POINTS[x.code]?.[0] ?? "À vérifier"}
              </button>
            ))}
          </div>
        )}

        {c ? (
          <ul className="ap-carte-f__un" aria-label="Ce qui reste à régler">
            <Geste key={`${c.code}-${c.fingerprint}`} c={c} rang={i} total={controles.length} vue={vue} ctx={ctx} onStock={() => setVolet("stock")} onModifier={onModifier} />
          </ul>
        ) : (
          <p className="ap-ok">
            <Check aria-hidden="true" />
            Rien à régler : la facture entre dans la déclaration.
          </p>
        )}

        <dl className="ap-carte-f__faits">
          <div>
            <dt>Bon de commande</dt>
            <dd>
              {bc ? bc.numero : "Aucun"}
              {bc && <small>{autorisation ? `autorisation ${autorisation.numero}` : "autorisation inconnue"}</small>}
            </dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>
              {dateFacture(f)}
              <small>
                déclarée en {f.trimestre} {f.annee}
              </small>
            </dd>
          </div>
          <div>
            <dt>Matricule fiscal</dt>
            <dd>{mf}</dd>
          </div>
          <div>
            <dt>Hors taxes</dt>
            <dd>{montant(f.montantHtMillimes)}</dd>
          </div>
          <div>
            <dt>Taux</dt>
            <dd>
              {displayRate(f.tauxTvaBps)} %{manuel && <small>TVA corrigée (calculée {montant(f.tvaCalculeeMillimes)})</small>}
            </dd>
          </div>
          <div>
            <dt>Justificatif</dt>
            <dd>{nbPieces == null ? "…" : nbPieces === 0 ? "Aucun" : `${nbPieces} fichier${nbPieces > 1 ? "s" : ""}`}</dd>
          </div>
        </dl>
        {(f.objet || (manuel && f.motifCorrection) || (f.source && f.source !== "manuel")) && (
          <p className="ap-fiche__notes">
            {f.objet && <span>Objet : {f.objet}</span>}
            {manuel && f.motifCorrection && <span>Correction de TVA : {f.motifCorrection}</span>}
            {f.source && f.source !== "manuel" && <span>Origine : {SOURCES[f.source] ?? f.source}</span>}
          </p>
        )}

        <div className="ap-carte-f__pied">
          <button type="button" className="ap-b" onClick={onModifier}>
            <Pencil aria-hidden="true" />
            Modifier la facture
          </button>
          <button type="button" className="ap-b" aria-expanded={volet === "stock"} onClick={() => basculer("stock")}>
            <Link2 aria-hidden="true" />
            {f.stockMouvementId ? "Comparer avec Stock" : "Lier à un achat Stock"}
          </button>
          <button type="button" className="ap-b" aria-expanded={volet === "historique"} onClick={() => basculer("historique")}>
            <History aria-hidden="true" />
            Historique
          </button>
          <button type="button" className="ap-b" aria-expanded={volet === "pieces"} onClick={() => basculer("pieces")}>
            <Paperclip aria-hidden="true" />
            Justificatifs
          </button>
          {bc && (
            <button type="button" className="ap-b" onClick={() => ctx.ouvrirDossier("bcs", bc.id)}>
              <FolderOpen aria-hidden="true" />
              Ouvrir {bc.numero}
            </button>
          )}
        </div>
        {volet && (
          <div className="ap-carte-f__volet">
            {volet === "stock" && <SourceStock f={f} ctx={ctx} onFermer={() => setVolet(null)} />}
            {volet === "historique" && <Historique societeId={ctx.societeId} id={f.id} onFermer={() => setVolet(null)} />}
            {volet === "pieces" && <Justificatifs societeId={ctx.societeId} parentType="facture" parentId={f.id} onChange={() => void ctx.recharger()} />}
          </div>
        )}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

/* ------------------------------------------------------------ Gestes */

function Geste({ c, rang, total, vue, ctx, onStock, onModifier }: { c: ApurementControl; rang: number; total: number; vue: FactureVue; ctx: Ctx; onStock: () => void; onModifier: () => void }) {
  const grave = c.severity === "blocage";
  return (
    <li>
      <div className="ap-carte-f__quoi">
        <h3>{POINTS[c.code]?.[1] ?? "À vérifier"}</h3>
        <p>
          {total > 1 && `Point ${rang + 1} sur ${total} · `}
          <span>{c.message}</span>
          {!grave && (c.ack ? " (revu)" : " (à faire revoir)")}
        </p>
      </div>
      <div className="ap-carte-f__faire">
        <Remede c={c} vue={vue} ctx={ctx} onStock={onStock} onModifier={onModifier} />
        {!grave && <Revue c={c} ctx={ctx} />}
      </div>
    </li>
  );
}

function Remede({ c, vue, ctx, onStock, onModifier }: { c: ApurementControl; vue: FactureVue; ctx: Ctx; onStock: () => void; onModifier: () => void }) {
  const { f, fournisseur, bc } = vue;
  const autId = bc?.autorisationId;
  switch (c.code) {
    case "BC_MANQUANT":
      return <RattacherBc f={f} ctx={ctx} />;
    case "DATE_INCOMPLETE":
      return <CompleterDate f={f} ctx={ctx} />;
    case "IDENTITE_NON_VERIFIEE":
      return fournisseur ? <VerifierMf fournisseur={fournisseur} ctx={ctx} /> : null;
    case "DATE_BC_MANQUANTE":
      return bc ? <DaterBc bc={bc} ctx={ctx} /> : null;
    case "HORS_PERIODE":
      return c.severity === "blocage" ? <HorsPeriode f={f} ctx={ctx} /> : null;
    case "PIECE_MANQUANTE":
      return <BoutonsJoindre societeId={ctx.societeId} parentType="facture" parentId={f.id} libelle="Joindre la facture" onJoint={() => void ctx.recharger()} />;
    case "PIECE_BC_MANQUANTE":
      return bc ? <BoutonsJoindre societeId={ctx.societeId} parentType="bc" parentId={bc.id} libelle={`Joindre ${bc.numero}`} onJoint={() => void ctx.recharger()} /> : null;
    case "PIECE_AUTORISATION_MANQUANTE":
      return autId ? <BoutonsJoindre societeId={ctx.societeId} parentType="autorisation" parentId={autId} libelle="Joindre l'autorisation" onJoint={() => void ctx.recharger()} /> : null;
    case "ECART_STOCK":
      return (
        <button type="button" className="efq-b is-petit" onClick={onStock}>
          <ArrowRightLeft aria-hidden="true" />
          Comparer avec Stock
        </button>
      );
    case "TVA_MANUELLE":
      return (
        <button type="button" className="efq-lien" onClick={onModifier}>
          Revoir la TVA corrigée
        </button>
      );
    case "PLAFOND_BC":
      return bc ? (
        <button type="button" className="efq-lien" onClick={() => ctx.ouvrirDossier("bcs", bc.id)}>
          Ouvrir {bc.numero} et son plafond
        </button>
      ) : null;
    case "PLAFOND_AUTORISATION_HT":
    case "PLAFOND_AUTORISATION_TVA":
    case "VALIDITE_AUTORISATION":
    case "AUTORISATION_ANNULEE":
      return autId ? (
        <button type="button" className="efq-lien" onClick={() => ctx.ouvrirDossier("autorisations", autId)}>
          Ouvrir l'autorisation
        </button>
      ) : null;
    case "IDENTITE_FOURNISSEUR_CORRIGEE":
    case "DECLARANT_SOURCE_DIFFERENT":
      return fournisseur ? (
        <button type="button" className="efq-lien" onClick={() => ctx.ouvrirDossier("fournisseurs", fournisseur.id)}>
          Ouvrir la fiche fournisseur
        </button>
      ) : null;
    default:
      return null;
  }
}

/** Un avertissement se lève par une revue motivée du responsable ; le préparateur voit qu'il l'attend. */
function Revue({ c, ctx }: { c: ApurementControl; ctx: Ctx }) {
  const [motif, setMotif] = useState("");
  const { occupe, erreur, faire } = useGeste(ctx);
  const id = useId();
  if (c.ack)
    return (
      <p className="ap-doux">
        Revu par {c.ack.acteur} : « {c.ack.motif} »
      </p>
    );
  if (!ctx.manager) return <p className="ap-doux">Le responsable revoit cet avertissement avant la déclaration.</p>;
  return (
    <form
      className="ap-mini"
      onSubmit={(e) => {
        e.preventDefault();
        if (motif.trim()) void faire(() => api.post(`/apurement/controles/${c.factureId}/ack`, { code: c.code, fingerprint: c.fingerprint, motif: motif.trim() }), "Avertissement revu");
      }}
    >
      <label htmlFor={id} className="sr-only">
        Motif de la revue
      </label>
      <input id={id} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Pourquoi c'est acceptable" />
      <button type="submit" className="efq-b is-petit" disabled={!motif.trim() || occupe}>
        <Check aria-hidden="true" />
        Revu
      </button>
      <Erreur>{erreur}</Erreur>
    </form>
  );
}

function RattacherBc({ f, ctx }: { f: ApurementRecord; ctx: Ctx }) {
  const proposes = bcsPourFacture(f, ctx.refs.bcs);
  const [nouveau, setNouveau] = useState(false);
  const { occupe, erreur, faire } = useGeste(ctx);
  const rattacher = (b: ApurementRecord) => faire(() => api.patch(`/apurement/factures/${f.id}`, corpsFacture(f, { bcId: b.id })), `Facture rattachée à ${b.numero}`);
  return (
    <>
      {proposes.slice(0, 3).map((b) => (
        <button key={b.id} type="button" className="efq-b is-petit is-plein" disabled={occupe} onClick={() => void rattacher(b)}>
          Rattacher à {b.numero}
        </button>
      ))}
      {proposes.length > 3 && (
        <MenuEtats
          libelle="Autres bons de commande du fournisseur"
          texte={`${proposes.length - 3} autres`}
          choix={proposes.slice(3).map((b) => ({ libelle: b.numero ?? b.id, icone: Link2, onChoisir: () => void rattacher(b) }))}
        />
      )}
      <button type="button" className="efq-lien" aria-expanded={nouveau} onClick={() => setNouveau((v) => !v)}>
        <Plus aria-hidden="true" />
        {proposes.length ? "Un autre BC" : "Créer son bon de commande"}
      </button>
      {nouveau && <NouveauBc f={f} ctx={ctx} onFait={() => setNouveau(false)} />}
      <Erreur>{erreur}</Erreur>
    </>
  );
}

/** Créer le BC manquant sur place : numéro, date, autorisation (existante ou nouvelle, par son numéro), puis rattacher la facture. */
function NouveauBc({ f, ctx, onFait }: { f: ApurementRecord; ctx: Ctx; onFait: () => void }) {
  const [numero, setNumero] = useState("");
  const [date, setDate] = useState("");
  const [aut, setAut] = useState(() => ctx.refs.autorisations.find((a) => a.statutInterne === "active")?.numero ?? "");
  const { occupe, erreur, faire } = useGeste(ctx);
  const liste = useId();
  const existante = ctx.refs.autorisations.find((a) => (a.numero ?? "").trim().toLowerCase() === aut.trim().toLowerCase());
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    if (!numero.trim() || !aut.trim()) return;
    void faire(async () => {
      const autorisationId =
        existante?.id ?? (await api.post<ApurementRecord>("/apurement/autorisations", { societeId: ctx.societeId, numero: aut.trim(), statutInterne: "active" })).id;
      const bc = await api.post<ApurementRecord>("/apurement/bcs", {
        societeId: ctx.societeId,
        autorisationId,
        fournisseurId: f.fournisseurId,
        numero: numero.trim(),
        dateBc: date || null,
      });
      await api.patch(`/apurement/factures/${f.id}`, corpsFacture(f, { bcId: bc.id }));
    }, `${numero.trim()} créé, facture rattachée`).then((ok) => ok && onFait());
  };
  return (
    <form className="ap-mini is-large" onSubmit={envoyer}>
      <label className="ef5-champ">
        <span>N° du BC</span>
        <input value={numero} onChange={(e) => setNumero(e.target.value)} required autoFocus />
      </label>
      <label className="ef5-champ">
        <span>Date du BC</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label className="ef5-champ">
        <span>Autorisation</span>
        <input value={aut} onChange={(e) => setAut(e.target.value)} list={liste} required />
        <small>{aut.trim() && !existante ? "Nouvelle autorisation, à compléter dans le dossier" : " "}</small>
      </label>
      <datalist id={liste}>
        {ctx.refs.autorisations.map((a) => (
          <option key={a.id} value={a.numero} />
        ))}
      </datalist>
      <button type="submit" className="efq-b is-petit is-plein" disabled={occupe || !numero.trim() || !aut.trim()}>
        Créer et rattacher
      </button>
      <Erreur>{erreur}</Erreur>
    </form>
  );
}

function CompleterDate({ f, ctx }: { f: ApurementRecord; ctx: Ctx }) {
  const bornes = bornesMois(f.dateBrute);
  const [d, setD] = useState("");
  const { occupe, erreur, faire } = useGeste(ctx);
  const id = useId();
  return (
    <form
      className="ap-mini"
      onSubmit={(e) => {
        e.preventDefault();
        if (d) void faire(() => api.patch(`/apurement/factures/${f.id}`, corpsFacture(f, { dateFacture: d, datePrecision: "day", dateBrute: "" })), `Date du ${jour(d)} enregistrée`);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Jour de la facture
      </label>
      <input id={id} type="date" value={d} min={bornes.min} max={bornes.max} onChange={(e) => setD(e.target.value)} />
      <button type="submit" className="efq-b is-petit" disabled={!d || occupe}>
        Compléter la date
      </button>
      <Erreur>{erreur}</Erreur>
    </form>
  );
}

function VerifierMf({ fournisseur, ctx }: { fournisseur: ApurementRecord; ctx: Ctx }) {
  const [mf, setMf] = useState(fournisseur.matriculeFiscalRaw ?? "");
  const { occupe, erreur, faire } = useGeste(ctx);
  const id = useId();
  return (
    <form
      className="ap-mini"
      onSubmit={(e) => {
        e.preventDefault();
        if (mf.trim())
          void faire(
            () => api.patch(`/apurement/fournisseurs/${fournisseur.id}`, corpsFournisseur(fournisseur, { matriculeFiscalNormalise: mf.trim().toUpperCase() })),
            `Matricule de ${fournisseur.raisonSociale} vérifié`,
          );
      }}
    >
      <label htmlFor={id} className="sr-only">
        Matricule fiscal vérifié de {fournisseur.raisonSociale}
      </label>
      <input id={id} value={mf} onChange={(e) => setMf(e.target.value)} placeholder="Matricule fiscal" />
      <button type="submit" className="efq-b is-petit" disabled={!mf.trim() || occupe}>
        Matricule vérifié
      </button>
      <Erreur>{erreur}</Erreur>
    </form>
  );
}

function DaterBc({ bc, ctx }: { bc: ApurementRecord; ctx: Ctx }) {
  const [d, setD] = useState("");
  const { occupe, erreur, faire } = useGeste(ctx);
  const id = useId();
  return (
    <form
      className="ap-mini"
      onSubmit={(e) => {
        e.preventDefault();
        if (d) void faire(() => api.patch(`/apurement/bcs/${bc.id}`, corpsBc(bc, { dateBc: d })), `${bc.numero} daté du ${jour(d)}`);
      }}
    >
      <label htmlFor={id} className="sr-only">
        Date de {bc.numero}
      </label>
      <input id={id} type="date" value={d} onChange={(e) => setD(e.target.value)} />
      <button type="submit" className="efq-b is-petit" disabled={!d || occupe}>
        Dater {bc.numero}
      </button>
      <Erreur>{erreur}</Erreur>
    </form>
  );
}

/** Facture datée hors du trimestre : la déplacer au trimestre de sa date, ou la garder ici avec un motif. */
function HorsPeriode({ f, ctx }: { f: ApurementRecord; ctx: Ctx }) {
  const [motif, setMotif] = useState("");
  const { occupe, erreur, faire } = useGeste(ctx);
  const id = useId();
  const cible = f.dateFacture ? trimestreDe(f.dateFacture) : null;
  return (
    <>
      {cible && (
        <button
          type="button"
          className="efq-b is-petit is-plein"
          disabled={occupe}
          onClick={() => void faire(() => api.patch(`/apurement/factures/${f.id}`, corpsFacture(f, cible)), `Facture déplacée en ${cible.trimestre} ${cible.annee}`)}
        >
          Déplacer en {cible.trimestre} {cible.annee}
        </button>
      )}
      <form
        className="ap-mini"
        onSubmit={(e) => {
          e.preventDefault();
          if (motif.trim()) void faire(() => api.patch(`/apurement/factures/${f.id}`, corpsFacture(f, { motifPeriode: motif.trim() })), "Motif enregistré");
        }}
      >
        <label htmlFor={id} className="sr-only">
          Motif pour garder la facture dans ce trimestre
        </label>
        <input id={id} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="ou la garder ici : motif" />
        <button type="submit" className="efq-b is-petit" disabled={!motif.trim() || occupe}>
          Garder ici
        </button>
      </form>
      <Erreur>{erreur}</Erreur>
    </>
  );
}

/* ------------------------------------------------------------ Volets */

function Volet({ titre, onFermer, children }: { titre: string; onFermer: () => void; children: ReactNode }) {
  return (
    <section className="ap-volet" aria-label={titre}>
      <header>
        <h5>{titre}</h5>
        <button type="button" className="efq-lien" onClick={onFermer}>
          Fermer
        </button>
      </header>
      {children}
    </section>
  );
}

type SourceStockLigne = { id: string; hash: string; numero: string; fournisseur: string; date: string | null; htMillimes: string; erreur?: string };
type Resolution = "stock" | "apurement" | "conflit";
const RESOLUTIONS: [Resolution, string][] = [
  ["stock", "Reprendre Stock"],
  ["apurement", "Garder l'Apurement (en-tête)"],
  ["conflit", "Ouvrir un conflit"],
];

/** Lier la facture à un achat Stock (ou comparer une liaison existante), avec une résolution explicite ; délier avec motif. */
function SourceStock({ f, ctx, onFermer }: { f: ApurementRecord; ctx: Ctx; onFermer: () => void }) {
  const [q, setQ] = useState(f.numeroFacture ?? "");
  const [sources, setSources] = useState<SourceStockLigne[] | null>(null);
  const [resolution, setResolution] = useState<Resolution>("stock");
  const [motif, setMotif] = useState("");
  const { occupe, erreur, faire } = useGeste(ctx);
  const [lecture, setLecture] = useState("");
  const lie = Boolean(f.stockMouvementId);

  const chercher = async () => {
    setLecture("");
    setSources(null);
    try {
      if (lie) setSources([await api.get<SourceStockLigne>(`/apurement/factures/${f.id}/stock`)]);
      else setSources((await api.post<{ items: SourceStockLigne[] }>("/apurement/stock/suggestions", { societeId: ctx.societeId, q })).items);
    } catch (e) {
      setLecture(messageErreur(e, "Stock n'a pas pu être lu."));
      setSources([]);
    }
  };
  useEffect(() => {
    if (lie) void chercher();
    // Une liaison existante se compare dès l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lie, f.id]);

  return (
    <Volet titre={lie ? "Source Stock liée" : "Lier à un achat Stock"} onFermer={onFermer}>
      <p className="ap-doux">La liaison synchronise la date et le numéro. Les montants liés se corrigent dans Stock.</p>
      {f.conflit != null && (
        <p role="alert" className="ap-erreur">
          Conflit Stock ouvert : choisissez une résolution avant de modifier la facture.
        </p>
      )}
      {!lie && (
        <form
          className="ap-mini"
          onSubmit={(e) => {
            e.preventDefault();
            void chercher();
          }}
        >
          <label className="ap-cherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Numéro ou fournisseur dans Stock</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Numéro ou fournisseur dans Stock" />
          </label>
          <button type="submit" className="efq-b is-petit">
            Chercher dans Stock
          </button>
        </form>
      )}
      {sources && sources.length > 0 && (
        <div className="ef2-choix" role="group" aria-label="Résolution">
          {RESOLUTIONS.map(([v, l]) => (
            <button key={v} type="button" aria-pressed={resolution === v} onClick={() => setResolution(v)}>
              {l}
            </button>
          ))}
        </div>
      )}
      {sources?.length === 0 && !lecture && <p className="ap-doux">Aucun achat Stock ne correspond.</p>}
      {sources && sources.length > 0 && (
        <ul className="ap-stock">
          {sources.map((s) => (
            <li key={s.id}>
              <span>
                <b>{s.numero}</b>
                <small>
                  {s.fournisseur}, {s.date ? jour(s.date) : "date absente"}
                </small>
              </span>
              <span className={cn("ap-chiffre", s.htMillimes !== f.montantHtMillimes && "is-ecart")}>
                Stock {montant(s.htMillimes)}
                <small>ici {montant(f.montantHtMillimes)}</small>
              </span>
              {s.erreur ? (
                <span className="ap-doux">{s.erreur}</span>
              ) : (
                <button
                  type="button"
                  className="efq-b is-petit is-plein"
                  disabled={occupe}
                  onClick={() =>
                    void faire(
                      () =>
                        api.post(`/apurement/factures/${f.id}/${lie ? "synchroniser" : "lier-stock"}`, {
                          expectedVersion: f.version,
                          stockId: s.id,
                          stockHash: s.hash,
                          resolution,
                          confirmer: true,
                        }),
                      lie ? "Liaison Stock synchronisée" : "Facture liée à Stock",
                    ).then((ok) => ok && onFermer())
                  }
                >
                  {lie ? "Synchroniser" : "Lier cet achat"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {lie && (
        <form
          className="ap-mini"
          onSubmit={(e) => {
            e.preventDefault();
            if (motif.trim()) void faire(() => api.post(`/apurement/factures/${f.id}/delier-stock`, { expectedVersion: f.version, motif: motif.trim() }), "Facture déliée de Stock").then((ok) => ok && onFermer());
          }}
        >
          <Link to={`/stock/${ctx.societeId}`} className="efq-lien">
            Ouvrir Stock
          </Link>
          <label className="sr-only" htmlFor={`delier-${f.id}`}>
            Motif de la déliaison
          </label>
          <input id={`delier-${f.id}`} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Motif pour délier" />
          <button type="submit" className="efq-b is-petit" disabled={!motif.trim() || occupe}>
            <Unlink aria-hidden="true" />
            Délier
          </button>
        </form>
      )}
      <Erreur>{lecture || erreur}</Erreur>
    </Volet>
  );
}

type Entree = { id: string; action: string; nomActeur: string; createdAt: string; avant: unknown; apres: unknown };
const ACTIONS: Record<string, string> = { create: "Création", update: "Modification", ack: "Revue", link_stock: "Liaison Stock", unlink_stock: "Déliaison Stock" };
const quand = (d: string) => new Date(d).toLocaleString("fr-FR", { timeZone: "Africa/Tunis", dateStyle: "short", timeStyle: "short" });
const valeur = (v: unknown) => (v == null || v === "" ? "vide" : typeof v === "object" ? JSON.stringify(v) : String(v));

/** Ce qui a changé, champ par champ (avant → après). */
export function ecarts(avant: unknown, apres: unknown): [string, string, string][] {
  const a = (avant && typeof avant === "object" ? avant : {}) as Record<string, unknown>;
  const b = (apres && typeof apres === "object" ? apres : {}) as Record<string, unknown>;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => !["version", "updatedAt", "updated_at"].includes(k) && JSON.stringify(a[k]) !== JSON.stringify(b[k]))
    .map((k) => [k, valeur(a[k]), valeur(b[k])]);
}

export function Historique({ societeId, id, onFermer }: { societeId: string; id: string; onFermer: () => void }) {
  const [lignes, setLignes] = useState<Entree[] | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    let vivant = true;
    api.get<Entree[]>(`/apurement/audit?societeId=${societeId}&entityId=${id}`).then(
      (r) => vivant && setLignes(r),
      (e) => vivant && setErreur(messageErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [societeId, id]);
  return (
    <Volet titre="Historique" onFermer={onFermer}>
      {lignes == null && !erreur && <p className="bq-attente">L'historique arrive…</p>}
      {lignes?.length === 0 && <p className="ap-doux">Aucune modification enregistrée.</p>}
      {!!lignes?.length && (
        <ol className="ap-histoire">
          {lignes.map((l) => {
            const e = ecarts(l.avant, l.apres);
            return (
              <li key={l.id}>
                <p>
                  <b>{ACTIONS[l.action] ?? l.action}</b> par {l.nomActeur}, le {quand(l.createdAt)}
                </p>
                {e.length > 0 && l.avant != null && (
                  <ul>
                    {e.slice(0, 8).map(([k, av, ap]) => (
                      <li key={k}>
                        {k} : {av} → {ap}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <Erreur>{erreur}</Erreur>
    </Volet>
  );
}
