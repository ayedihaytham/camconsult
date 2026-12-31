import { useEffect, useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { ChevronDown, Download, History, Plus, Search } from "lucide-react";
import { api } from "@/lib/api";
import { decimalTnd, inputTnd } from "@/lib/apurement";
import { etatDeclaration, jour, montant, pourcentage, SEUIL_HAUT } from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import type { ApurementPlafonds, ApurementRecord, Quarter } from "@/types/apurement";
import { Historique } from "./FicheFacture";
import { Justificatifs } from "./Justificatifs";
import { corpsAutorisation, corpsBc, corpsFournisseur, messageErreur, type Ctx } from "./donnees";

export type Onglet = "autorisations" | "bcs" | "fournisseurs" | "profil" | "rappels" | "guide";
const ONGLETS: [Onglet, string][] = [
  ["autorisations", "Autorisations"],
  ["bcs", "Bons de commande"],
  ["fournisseurs", "Fournisseurs"],
  ["profil", "Profil déclarant"],
  ["rappels", "Rappel"],
  ["guide", "Guide"],
];
const STATUTS: [string, string][] = [
  ["brouillon", "Brouillon"],
  ["active", "Active"],
  ["fermee", "Fermée"],
  ["annulee", "Annulée"],
];
const statutLibelle = (s?: string) => STATUTS.find(([v]) => v === s)?.[1] ?? "Brouillon";

/**
 * Le dossier de la société, ouvert sur place sous l'en-tête : les registres (autorisations, BC, fournisseurs) avec leurs fiches,
 * justificatifs et historique ; le profil fiscal déclarant ; le rappel du trimestre ; le guide.
 */
export function Dossier({
  ctx,
  plafonds,
  annee,
  trimestre,
  onglet,
  ouvert,
  onOnglet,
  onFacture,
  societeNom,
}: {
  ctx: Ctx;
  societeNom: string;
  plafonds: ApurementPlafonds | null;
  annee: number;
  trimestre: Quarter;
  onglet: Onglet;
  ouvert?: string | null;
  onOnglet: (o: Onglet) => void;
  onFacture: (id: string, annee: number, trimestre: Quarter) => void;
}) {
  return (
    <section className="ap-dossier-carte" aria-labelledby="ap-dossier-titre">
      <header className="ap-haut-c">
        <div className="ap-haut-c__titre">
          <h1 id="ap-dossier-titre">Dossier de la société</h1>
          <p>{societeNom}</p>
        </div>
      </header>
      <div className="ap-dossier-carte__corps">
      <div className="ap-onglets" role="group" aria-label="Partie du dossier">
        {ONGLETS.map(([v, l]) => (
          <button key={v} type="button" className="ap-b" aria-pressed={onglet === v} onClick={() => onOnglet(v)}>
            {l}
          </button>
        ))}
      </div>
      {onglet === "autorisations" && <Registre ctx={ctx} kind="autorisations" plafonds={plafonds} ouvert={ouvert} onFacture={onFacture} />}
      {onglet === "bcs" && <Registre ctx={ctx} kind="bcs" plafonds={plafonds} ouvert={ouvert} onFacture={onFacture} />}
      {onglet === "fournisseurs" && <Registre ctx={ctx} kind="fournisseurs" plafonds={plafonds} ouvert={ouvert} onFacture={onFacture} />}
      {onglet === "profil" && <Profil ctx={ctx} />}
      {onglet === "rappels" && <Rappel ctx={ctx} annee={annee} trimestre={trimestre} />}
      {onglet === "guide" && <Guide />}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ Registres */

type Kind = "autorisations" | "bcs" | "fournisseurs";
const NOUVEAU: Record<Kind, string> = { autorisations: "Nouvelle autorisation", bcs: "Nouveau bon de commande", fournisseurs: "Nouveau fournisseur" };

function Registre({ ctx, kind, plafonds, ouvert, onFacture }: { ctx: Ctx; kind: Kind; plafonds: ApurementPlafonds | null; ouvert?: string | null; onFacture: (id: string, annee: number, trimestre: Quarter) => void }) {
  const [courant, setCourant] = useState<string | null>(ouvert ?? null);
  const [q, setQ] = useState("");
  useEffect(() => setCourant(ouvert ?? null), [ouvert]);
  const fs = new Map(ctx.refs.fournisseurs.map((x) => [x.id, x]));
  const auts = new Map(ctx.refs.autorisations.map((x) => [x.id, x]));
  const t = q.trim().toLowerCase();
  const lignes = [...ctx.refs[kind]]
    .sort((a, b) => (a.numero ?? a.raisonSociale ?? "").localeCompare(b.numero ?? b.raisonSociale ?? "", "fr", { numeric: true }))
    .filter((r) => !t || `${r.numero ?? ""} ${r.raisonSociale ?? ""} ${r.matriculeFiscalNormalise ?? r.matriculeFiscalRaw ?? ""} ${fs.get(r.fournisseurId ?? "")?.raisonSociale ?? ""}`.toLowerCase().includes(t));

  const resume = (r: ApurementRecord): [string, string] => {
    if (kind === "autorisations") {
      const pct = pourcentage(plafonds?.autorisations[r.id]?.ht, r.plafondHtMillimes);
      return [statutLibelle(r.statutInterne), pct == null ? "sans plafond" : `${pct} % du plafond HT`];
    }
    if (kind === "bcs") {
      const pct = pourcentage(plafonds?.bcs[r.id]?.ht, r.plafondHtMillimes);
      return [`${fs.get(r.fournisseurId ?? "")?.raisonSociale ?? "fournisseur inconnu"}, ${auts.get(r.autorisationId ?? "")?.numero ?? "autorisation inconnue"}`, pct == null ? (r.dateBc ? jour(r.dateBc) : "non daté") : `${pct} % du plafond`];
    }
    return [r.matriculeFiscalNormalise ? `MF ${r.matriculeFiscalNormalise}` : "MF à vérifier", r.matriculeFiscalRaw ? `lu : ${r.matriculeFiscalRaw}` : ""];
  };

  return (
    <div className="ap-registre">
      <div className="ap-registre__outils">
        <label className="ap-cherche">
          <Search aria-hidden="true" />
          <span className="sr-only">Chercher dans le registre</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher" />
        </label>
        <button type="button" className="efq-b is-petit" aria-expanded={courant === "nouveau"} onClick={() => setCourant(courant === "nouveau" ? null : "nouveau")}>
          <Plus aria-hidden="true" />
          {NOUVEAU[kind]}
        </button>
      </div>
      {courant === "nouveau" && (
        <div className="ap-registre__fiche is-nouveau">
          <FormRegistre ctx={ctx} kind={kind} onFait={() => setCourant(null)} />
        </div>
      )}
      {lignes.length === 0 && courant !== "nouveau" && <p className="ap-doux">{t ? "Rien ne correspond." : "Le registre est vide."}</p>}
      <ul className="ap-registre__liste">
        {lignes.map((r) => {
          const [a, b] = resume(r);
          const ouverte = courant === r.id;
          const pct = kind === "autorisations" ? pourcentage(plafonds?.autorisations[r.id]?.ht, r.plafondHtMillimes) : kind === "bcs" ? pourcentage(plafonds?.bcs[r.id]?.ht, r.plafondHtMillimes) : null;
          return (
            <li key={r.id} className={cn(ouverte && "is-ouvert")}>
              <button type="button" className="ap-registre__ligne" aria-expanded={ouverte} onClick={() => setCourant(ouverte ? null : r.id)}>
                <b>{r.numero ?? r.raisonSociale}</b>
                <span>{a}</span>
                <span className={cn(pct != null && pct >= SEUIL_HAUT && "is-haut")}>{b}</span>
                <ChevronDown aria-hidden="true" />
              </button>
              {ouverte && (
                <div className="ap-registre__fiche">
                  <FormRegistre ctx={ctx} kind={kind} r={r} onFait={() => undefined} />
                  {kind !== "fournisseurs" && <Justificatifs societeId={ctx.societeId} parentType={kind === "bcs" ? "bc" : "autorisation"} parentId={r.id} onChange={() => void ctx.recharger()} />}
                  {kind === "bcs" && <Rapprochement societeId={ctx.societeId} bcId={r.id} onFacture={onFacture} />}
                  <HistoriqueRepli societeId={ctx.societeId} id={r.id} />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function HistoriqueRepli({ societeId, id }: { societeId: string; id: string }) {
  const [ouvert, setOuvert] = useState(false);
  return ouvert ? (
    <Historique societeId={societeId} id={id} onFermer={() => setOuvert(false)} />
  ) : (
    <button type="button" className="efq-lien" onClick={() => setOuvert(true)}>
      <History aria-hidden="true" />
      Historique
    </button>
  );
}

const ou = (v: string) => (v.trim() ? inputTnd(v) : null);

/** La fiche d'un registre, modifiable sur place (ou vide pour en créer une). */
function FormRegistre({ ctx, kind, r, onFait }: { ctx: Ctx; kind: Kind; r?: ApurementRecord; onFait: () => void }) {
  const [v, setV] = useState<Record<string, string>>(() => ({
    numero: r?.numero ?? "",
    dateDebut: r?.dateDebut ?? "",
    dateFin: r?.dateFin ?? "",
    plafondHt: r?.plafondHtMillimes ? decimalTnd(r.plafondHtMillimes) : "",
    plafondTva: r?.plafondTvaMillimes ? decimalTnd(r.plafondTvaMillimes) : "",
    statutInterne: r?.statutInterne ?? (kind === "autorisations" ? "active" : ""),
    autorisation: r?.autorisationId ? (ctx.refs.autorisations.find((a) => a.id === r.autorisationId)?.numero ?? "") : "",
    fournisseur: r?.fournisseurId ? (ctx.refs.fournisseurs.find((x) => x.id === r.fournisseurId)?.raisonSociale ?? "") : "",
    dateBc: r?.dateBc ?? "",
    description: r?.description ?? "",
    raisonSociale: r?.raisonSociale ?? "",
    mfRaw: r?.matriculeFiscalRaw ?? "",
    mf: r?.matriculeFiscalNormalise ?? "",
    aliases: (r?.aliases ?? []).join(" ; "),
  }));
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const ids = { a: useId(), f: useId() };
  const champ = (k: string, libelle: string, extra: Record<string, unknown> = {}) => (
    <label className="ef5-champ">
      <span>{libelle}</span>
      <input value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value }))} {...extra} />
    </label>
  );

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOccupe(true);
    try {
      let corps: Record<string, unknown>;
      if (kind === "autorisations") {
        const c = { numero: v.numero.trim(), dateDebut: v.dateDebut || null, dateFin: v.dateFin || null, plafondHtMillimes: ou(v.plafondHt), plafondTvaMillimes: ou(v.plafondTva), statutInterne: v.statutInterne };
        corps = r ? corpsAutorisation(r, c) : c;
      } else if (kind === "bcs") {
        const a = ctx.refs.autorisations.find((x) => x.numero?.trim().toLowerCase() === v.autorisation.trim().toLowerCase());
        const f = ctx.refs.fournisseurs.find((x) => x.raisonSociale?.trim().toLowerCase() === v.fournisseur.trim().toLowerCase());
        if (!a) throw new Error("Choisissez une autorisation du registre.");
        if (!f) throw new Error("Choisissez un fournisseur du registre.");
        const c = { numero: v.numero.trim(), autorisationId: a.id, fournisseurId: f.id, dateBc: v.dateBc || null, description: v.description, plafondHtMillimes: ou(v.plafondHt) };
        corps = r ? corpsBc(r, c) : c;
      } else {
        const c = {
          raisonSociale: v.raisonSociale.trim(),
          matriculeFiscalRaw: v.mfRaw.trim(),
          matriculeFiscalNormalise: v.mf.trim() ? v.mf.trim().toUpperCase() : null,
          aliases: v.aliases.split(";").map((s) => s.trim()).filter(Boolean),
        };
        corps = r ? corpsFournisseur(r, c) : c;
      }
      if (r) await api.patch(`/apurement/${kind}/${r.id}`, corps);
      else await api.post(`/apurement/${kind}`, { societeId: ctx.societeId, ...corps });
      toast.success(r ? "Fiche enregistrée" : "Ajouté au registre");
      await ctx.recharger();
      onFait();
    } catch (err) {
      setErreur(messageErreur(err, "Enregistrement impossible."));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="ap-registre__form" onSubmit={envoyer}>
      <div className="ap-saisie__grille">
        {kind === "autorisations" && (
          <>
            {champ("numero", "N° d'autorisation", { required: true })}
            {champ("dateDebut", "Début de validité", { type: "date" })}
            {champ("dateFin", "Fin de validité", { type: "date" })}
            {champ("plafondHt", "Plafond HT (TND)", { inputMode: "decimal", className: "ap-chiffre" })}
            {champ("plafondTva", "Plafond TVA (TND)", { inputMode: "decimal", className: "ap-chiffre" })}
            <fieldset className="ap-saisie__date">
              <legend>Statut</legend>
              <div className="ef2-choix" role="group" aria-label="Statut de l'autorisation">
                {STATUTS.map(([s, l]) => (
                  <button key={s} type="button" aria-pressed={v.statutInterne === s} onClick={() => setV((x) => ({ ...x, statutInterne: s }))}>
                    {l}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        {kind === "bcs" && (
          <>
            {champ("numero", "N° du BC", { required: true })}
            {champ("autorisation", "Autorisation", { list: ids.a, required: true })}
            {champ("fournisseur", "Fournisseur", { list: ids.f, required: true })}
            {champ("dateBc", "Date du BC", { type: "date" })}
            {champ("plafondHt", "Plafond HT (TND)", { inputMode: "decimal", className: "ap-chiffre" })}
            {champ("description", "Description")}
            <datalist id={ids.a}>
              {ctx.refs.autorisations.map((a) => (
                <option key={a.id} value={a.numero} />
              ))}
            </datalist>
            <datalist id={ids.f}>
              {ctx.refs.fournisseurs.map((x) => (
                <option key={x.id} value={x.raisonSociale} />
              ))}
            </datalist>
          </>
        )}
        {kind === "fournisseurs" && (
          <>
            {champ("raisonSociale", "Raison sociale", { required: true })}
            {champ("mfRaw", "Matricule fiscal lu")}
            {champ("mf", "Matricule fiscal vérifié", { placeholder: "vide tant qu'il n'est pas vérifié" })}
            {champ("aliases", "Autres noms (séparés par ;)")}
          </>
        )}
      </div>
      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
      <div className="ap-saisie__pied">
        {!r && (
          <button type="button" className="efq-b" onClick={onFait}>
            Annuler
          </button>
        )}
        <button type="submit" className="efq-b is-plein" disabled={occupe}>
          {occupe ? "Enregistrement…" : r ? "Enregistrer" : "Ajouter"}
        </button>
      </div>
    </form>
  );
}

type Rappro = {
  periodes: { annee: number; trimestre: Quarter; factures: number; ht: string; tva: string }[];
  declarations: { id: string; annee: number; trimestre: Quarter; version: number; depot: string | null }[];
};

/** Le BC dans le temps : ses factures par trimestre, et les déclarations qui l'ont repris. */
function Rapprochement({ societeId, bcId, onFacture }: { societeId: string; bcId: string; onFacture: (id: string, annee: number, trimestre: Quarter) => void }) {
  const [r, setR] = useState<Rappro | null>(null);
  const [factures, setFactures] = useState<ApurementRecord[]>([]);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    let vivant = true;
    Promise.all([api.get<Rappro>(`/apurement/bcs/${bcId}/rapprochement`), api.get<{ items: ApurementRecord[] }>(`/apurement/factures?societeId=${societeId}&bcId=${bcId}&size=100`)]).then(
      ([a, b]) => {
        if (!vivant) return;
        setR(a);
        setFactures(b.items);
      },
      (e) => vivant && setErreur(messageErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [societeId, bcId]);
  if (erreur)
    return (
      <p role="alert" className="ap-erreur">
        {erreur}
      </p>
    );
  if (!r) return <p className="bq-attente">Le rapprochement arrive…</p>;
  return (
    <div className="ap-rappro">
      <h5>Rapprochement</h5>
      {r.periodes.length === 0 && <p className="ap-doux">Aucune facture sur ce BC.</p>}
      <ul>
        {r.periodes.map((p) => (
          <li key={`${p.annee}-${p.trimestre}`}>
            <b>
              {p.trimestre} {p.annee}
            </b>
            <span>
              {p.factures} facture{p.factures > 1 ? "s" : ""}
            </span>
            <span className="ap-chiffre">HT {montant(p.ht)}</span>
            <span className="ap-chiffre">TVA {montant(p.tva)}</span>
          </li>
        ))}
      </ul>
      {r.declarations.length > 0 && (
        <p className="ap-doux">
          Déclaré en{" "}
          {r.declarations.map((d, i) => (
            <span key={d.id}>
              {i > 0 && ", "}
              {d.trimestre} {d.annee} v{d.version} ({etatDeclaration("valide", d.depot).libelle.toLowerCase()})
            </span>
          ))}
          .
        </p>
      )}
      {factures.length > 0 && (
        <div className="ap-rappro__factures">
          {factures.map((f) => (
            <button key={f.id} type="button" className="efq-lien" onClick={() => f.annee && f.trimestre && onFacture(f.id, f.annee, f.trimestre)}>
              {f.numeroFacture} ({f.trimestre} {f.annee})
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ Profil, rappel, guide */

const CHAMPS_PROFIL: [string, string, boolean][] = [
  ["raisonSociale", "Raison sociale déclarant", true],
  ["matriculeFiscal", "Matricule fiscal déclarant", true],
  ["activite", "Activité", false],
  ["ville", "Ville", false],
  ["rue", "Rue", false],
  ["numero", "Numéro", false],
  ["codePostal", "Code postal", false],
  ["reference", "Référence de vérification", true],
];
type ProfilDeclarant = { version: number; donnees: Record<string, string>; verifiedAt?: string | null; differenceSociete?: boolean };

function Profil({ ctx }: { ctx: Ctx }) {
  const [p, setP] = useState<ProfilDeclarant | null>(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let vivant = true;
    api.get<ProfilDeclarant>(`/apurement/societes/${ctx.societeId}/profil`).then(
      (r) => vivant && setP(r),
      (e) => vivant && setErreur(messageErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [ctx.societeId]);
  const incomplet = !p || CHAMPS_PROFIL.some(([k, , req]) => req && !p.donnees[k]?.trim());
  const enregistrer = async (verifier: boolean) => {
    if (!p) return;
    setOccupe(true);
    setErreur("");
    try {
      setP(await api.put<ProfilDeclarant>(`/apurement/societes/${ctx.societeId}/profil`, { expectedVersion: p.version, donnees: p.donnees, verifier }));
      toast.success(verifier ? "Profil vérifié" : "Profil enregistré");
      await ctx.recharger();
    } catch (e) {
      setErreur(messageErreur(e, "Enregistrement impossible."));
    } finally {
      setOccupe(false);
    }
  };
  if (!p) return erreur ? <p role="alert" className="ap-erreur">{erreur}</p> : <p className="bq-attente">Le profil arrive…</p>;
  return (
    <form
      className="ap-registre__form"
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer(false);
      }}
    >
      <p className={cn("ap-doux", !p.verifiedAt && "is-alerte")}>
        L'identité qui figure sur la déclaration, indépendante de la fiche Société. {p.verifiedAt ? "Vérifiée par le cabinet." : "À vérifier avant de soumettre."}
        {p.differenceSociete && " La fiche Société diffère de ce profil ; rien n'a été écrasé."}
      </p>
      <div className="ap-saisie__grille">
        {CHAMPS_PROFIL.map(([k, l, req]) => (
          <label key={k} className="ef5-champ">
            <span>{l}</span>
            <input value={p.donnees[k] ?? ""} required={req} onChange={(e) => setP({ ...p, donnees: { ...p.donnees, [k]: e.target.value } })} />
          </label>
        ))}
      </div>
      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
      <div className="ap-saisie__pied">
        <button type="submit" className="efq-b" disabled={occupe || incomplet}>
          Enregistrer le profil
        </button>
        {ctx.manager && (
          <button type="button" className="efq-b is-plein" disabled={occupe || incomplet} onClick={() => void enregistrer(true)}>
            Confirmer la vérification
          </button>
        )}
      </div>
    </form>
  );
}

function Rappel({ ctx, annee, trimestre }: { ctx: Ctx; annee: number; trimestre: Quarter }) {
  const [echeance, setEcheance] = useState("");
  const [cadence, setCadence] = useState("3");
  const [actif, setActif] = useState(false);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let vivant = true;
    api.get<{ echeance: string; cadenceJours: number; actif: boolean }[]>(`/apurement/rappels?societeId=${ctx.societeId}&annee=${annee}&trimestre=${trimestre}`).then(
      (rows) => {
        if (!vivant) return;
        setEcheance(rows[0]?.echeance?.slice(0, 10) ?? "");
        setCadence(String(rows[0]?.cadenceJours || 3));
        setActif(rows[0]?.actif ?? false);
      },
      (e) => vivant && setErreur(messageErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [ctx.societeId, annee, trimestre]);
  const lecture = !ctx.manager;
  return (
    <form
      className="ap-registre__form"
      onSubmit={async (e) => {
        e.preventDefault();
        setOccupe(true);
        setErreur("");
        try {
          await api.put("/apurement/rappels", { societeId: ctx.societeId, annee, trimestre, echeance, cadenceJours: Number(cadence), actif });
          toast.success("Rappel enregistré");
        } catch (err) {
          setErreur(messageErreur(err, "Enregistrement impossible."));
        } finally {
          setOccupe(false);
        }
      }}
    >
      <p className="ap-doux">
        Rappel interne pour {trimestre} {annee} : une échéance choisie par le cabinet, sans présumer d'un délai légal.{lecture && " Seul le responsable le règle."}
      </p>
      <div className="ap-saisie__grille">
        <label className="ef5-champ">
          <span>Échéance</span>
          <input type="date" value={echeance} disabled={lecture} onChange={(e) => setEcheance(e.target.value)} required />
        </label>
        <label className="ef5-champ is-court">
          <span>Tous les (jours)</span>
          <input type="number" min={1} max={365} value={cadence} disabled={lecture} onChange={(e) => setCadence(e.target.value)} />
        </label>
        <fieldset className="ap-saisie__date">
          <legend>Rappel</legend>
          <div className="ef2-choix" role="group" aria-label="Rappel">
            <button type="button" aria-pressed={actif} disabled={lecture} onClick={() => setActif(true)}>
              En marche
            </button>
            <button type="button" aria-pressed={!actif} disabled={lecture} onClick={() => setActif(false)}>
              Arrêté
            </button>
          </div>
        </fieldset>
      </div>
      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
      {!lecture && (
        <div className="ap-saisie__pied">
          <button type="submit" className="efq-b is-plein" disabled={occupe || !echeance}>
            Enregistrer le rappel
          </button>
        </div>
      )}
    </form>
  );
}

function Guide() {
  return (
    <div className="ap-guide">
      <div>
        <h5>À quoi sert ce module</h5>
        <p>
          Préparer, chaque trimestre, l'état des achats faits en suspension de TVA : chaque facture rattachée au bon de commande qui l'autorise,
          lui-même rattaché à une autorisation et à ses plafonds.
        </p>
        <ol>
          <li>Saisir ou importer les factures du trimestre.</li>
          <li>Régler ce que chaque facture signale : BC, date, matricule, justificatifs.</li>
          <li>Préparer la déclaration, la faire valider, puis enregistrer le dépôt et sa réponse.</li>
        </ol>
      </div>
      <dl>
        <div>
          <dt>HT</dt>
          <dd>Montant hors taxes de la facture, en dinars au millime.</dd>
        </div>
        <div>
          <dt>TVA suspendue</dt>
          <dd>La TVA non payée grâce à l'autorisation : calculée par facture, ou corrigée avec un motif.</dd>
        </div>
        <div>
          <dt>BC</dt>
          <dd>Bon de commande visé, qui relie la facture à l'autorisation et consomme ses plafonds.</dd>
        </div>
      </dl>
      <p className="ap-guide__liens">
        <a className="efq-lien" href="/apurement-aide/GUIDE_UTILISATION.md" download>
          <Download aria-hidden="true" />
          Guide d'utilisation
        </a>
        <a className="efq-lien" href="/apurement-aide/modele-achats.xlsx" download>
          <Download aria-hidden="true" />
          Modèle Excel d'achats
        </a>
      </p>
    </div>
  );
}
