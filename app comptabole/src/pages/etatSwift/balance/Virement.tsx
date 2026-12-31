import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Paperclip, Pencil, Plus, Save, Send, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { ecrireBrouillon, effacerBrouillon, lireBrouillon } from "@/lib/brouillons";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import {
  balance,
  balanceDe,
  devisesProposees,
  enDevise,
  etatSwift,
  facturesAEnvoyer,
  LIBELLE_ETAT,
  ligneVide,
  lignesDe,
  majLigne,
  segmentsJauge,
  texteReste,
  tnd,
  type Balance,
  type EtatSwift,
  type LigneFacture,
} from "@/lib/etatSwiftBalance";
import { downloadDataUrl, MAX_INLINE_FILE_BYTES, readFileAsDataUrl } from "@/lib/file";
import { cn, formatDate } from "@/lib/utils";
import type { VirementInput } from "@/store/etatSwift";
import type { SwiftFacture, SwiftVirement } from "@/types";
import { Champ } from "@/pages/etatsFinanciers/cloture/pieces";

/* Un virement de « la balance » (docs/etat-swift-balance.md) : sa ligne dans la liste, puis son écran (le calcul virement − factures = reste
   en cases, et ses factures d'achat, modifiables d'un seul enregistrement). Présentation du 31/12/2026 (maquette validée). */

const texte = (n: number | null | undefined, decimales = 3) => (n == null || Math.abs(n) < 0.0005 ? "" : n.toFixed(decimales).replace(".", ","));
const message = (e: unknown, defaut: string) => (e instanceof Error && e.message ? e.message : defaut);

const CLASSE_ETAT: Record<EtatSwift, string> = { brouillon: "is-vide", a_justifier: "is-du", en_cours: "is-du", justifie: "is-solde", ecart: "is-ecart" };

export function Etat({ v }: { v: Pick<SwiftVirement, "envoye" | "statut"> }) {
  const e = etatSwift(v);
  return <span className={cn("sd-etat", CLASSE_ETAT[e])}>{LIBELLE_ETAT[e]}</span>;
}

/** La jauge d'un virement : l'équivalent en devise vaut toute la piste ; chaque facture en est un segment, le dépassement déborde en rouge. */
export function Jauge({ b, factures, grande }: { b: Balance; factures: Pick<SwiftFacture, "numFacture" | "montantDevise" | "devise">[]; grande?: boolean }) {
  const j = segmentsJauge(b, factures);
  if (!j)
    return (
      <div className={cn("sw-jauge is-vide", grande && "is-grande")}>
        {grande && <span>Équivalent en devise à indiquer</span>}
      </div>
    );
  const ton = b.statut === "ecart" ? "ton-rouge" : b.statut === "justifie" ? "ton-vert" : "";
  const comptees = factures.filter((f) => f.devise.trim().toUpperCase() === b.devise && f.montantDevise > 0);
  return (
    <div className={cn("sw-jauge", grande && "is-grande")} role="img" aria-label={`${enDevise(b.justifieDevise)} ${b.devise} justifiés sur ${enDevise(b.equivalent ?? 0)}`}>
      <div className="sw-jauge__piste" style={{ width: `${j.piste}%` }} />
      <div className="sw-jauge__segments">
        {j.segments.map((w, i) => (
          <span key={i} className={ton} style={{ width: `${w}%` }} title={`${comptees[i]?.numFacture || "Facture"} : ${enDevise(comptees[i]?.montantDevise ?? 0)} ${b.devise}`}>
            {grande && w > 14 && comptees[i]?.numFacture && <small>{comptees[i].numFacture}</small>}
          </span>
        ))}
      </div>
      {j.borne !== null && <i className="sw-jauge__borne" style={{ left: `${j.borne}%` }} aria-hidden="true" />}
    </div>
  );
}

/* ---------------------------------------------------------------- Saisie d'un virement */
export function SaisieVirement({
  virement,
  onFermer,
  onEnregistrer,
}: {
  virement?: SwiftVirement;
  onFermer: () => void;
  onEnregistrer: (v: VirementInput) => Promise<void>;
}) {
  const [date, setDate] = useState(virement?.date ?? new Date().toISOString().slice(0, 10));
  const [montant, setMontant] = useState(texte(virement?.montant));
  const [libelle, setLibelle] = useState(virement?.libelle ?? "");
  const [banque, setBanque] = useState(virement?.banque ?? "");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const deja = Boolean(virement?.envoye);

  async function envoyer(e: FormEvent, envoyerSociete: boolean) {
    e.preventDefault();
    const m = lireMontant(montant);
    if (!date) return setErreur("La date est obligatoire.");
    if (m === null || !(m > 0)) return setErreur("Le montant en dinars doit être supérieur à zéro.");
    if (!libelle.trim()) return setErreur("Le libellé est obligatoire.");
    if (!banque.trim()) return setErreur("La banque est obligatoire.");
    setErreur("");
    setOccupe(true);
    try {
      await onEnregistrer({ date, montant: m, libelle: libelle.trim(), banque: banque.trim(), envoyer: deja || envoyerSociete });
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
      setOccupe(false);
    }
  }

  return (
    <form className="sd-carte sw-saisie" aria-label={virement ? "Modifier le virement" : "Nouveau virement"} onSubmit={(e) => void envoyer(e, false)}>
      <div className="sw-saisie__champs">
        <Champ libelle="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Champ>
        <Champ libelle="Montant (TND)" erreur={lireMontant(montant) === null ? "Montant illisible." : null}>
          <input className="sd-chiffre" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} />
        </Champ>
        <Champ libelle="Banque">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} maxLength={120} />
        </Champ>
        <div className="is-large">
          <Champ libelle="Libellé">
            <input value={libelle} onChange={(e) => setLibelle(e.target.value)} maxLength={300} />
          </Champ>
        </div>
      </div>
      {erreur && (
        <p role="alert" className="sd-erreur">
          {erreur}
        </p>
      )}
      <footer>
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        {deja ? (
          <button type="submit" className="efq-b is-plein" disabled={occupe}>
            <Save aria-hidden="true" />
            Enregistrer
          </button>
        ) : (
          <>
            <button type="submit" className="efq-b" disabled={occupe}>
              {virement ? "Enregistrer en brouillon" : "Garder en brouillon"}
            </button>
            <button type="button" className="efq-b is-plein" disabled={occupe} onClick={(e) => void envoyer(e, true)}>
              <Send aria-hidden="true" />
              {virement ? "Enregistrer et envoyer" : "Envoyer à la société"}
            </button>
          </>
        )}
      </footer>
    </form>
  );
}

/* ---------------------------------------------------------------- Justifier : l'équivalent et les factures */
type Brouillon = { base: string; lignes: LigneFacture[]; equivalent: string; devise: string };

function ChoixDevise({ libelle, valeur, onChoisir, lecture }: { libelle: string; valeur: string; onChoisir: (d: string) => void; lecture?: boolean }) {
  if (lecture) return <span>{valeur}</span>;
  return (
    <div className="sw-devises" role="group" aria-label={libelle}>
      {devisesProposees(valeur).map((d) => (
        <button key={d} type="button" aria-pressed={valeur.trim().toUpperCase() === d} onClick={() => onChoisir(d)}>
          {d}
        </button>
      ))}
    </div>
  );
}

/** Le calcul et les factures d'un virement, tenus en local jusqu'à l'enregistrement (une saisie non envoyée survit au rechargement). */
function Justification({
  v,
  vueSociete,
  lecture,
  onEnregistrer,
}: {
  v: SwiftVirement;
  vueSociete: boolean;
  lecture: boolean;
  onEnregistrer: (factures: SwiftFacture[], reference: { equivalentDevise: number; devise: string }) => Promise<SwiftVirement>;
}) {
  const cle = `swift:${v.id}`;
  const base = JSON.stringify([v.factures, v.equivalentDevise ?? 0, v.devise]);
  const deviseInitiale = (v.devise || v.factures[0]?.devise || "EUR").toUpperCase();
  const [repris] = useState(() => {
    const b = lecture ? null : lireBrouillon<Brouillon>(cle);
    return b && b.base === base ? b : null;
  });
  const [lignes, setLignes] = useState<LigneFacture[]>(() => repris?.lignes ?? lignesDe(v.factures));
  const [equivalent, setEquivalent] = useState(repris?.equivalent ?? texte(v.equivalentDevise, 2));
  const [devise, setDevise] = useState(repris?.devise ?? deviseInitiale);
  const [modifie, setModifie] = useState(Boolean(repris));
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [cible, setCible] = useState<string | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (repris) toast.info("Saisie non envoyée retrouvée : enregistrez-la ou annulez-la.");
  }, [repris]);
  useEffect(() => {
    if (lecture) return;
    if (modifie) ecrireBrouillon(cle, { base, lignes, equivalent, devise });
    else effacerBrouillon(cle);
  }, [lecture, modifie, cle, base, lignes, equivalent, devise]);

  const eq = lireMontant(equivalent);
  const b = useMemo(() => balance(eq, devise, lignes), [eq, devise, lignes]);
  const sansNumero = lignes.some((l) => !l.numFacture.trim());

  const changer = (f: () => void) => {
    f();
    setModifie(true);
    setErreur("");
  };
  const maj = (cleLigne: string, patch: Partial<LigneFacture>) => changer(() => setLignes((ls) => ls.map((l) => (l.cle === cleLigne ? majLigne(l, patch) : l))));
  const nombre = (s: string) => lireMontant(s) ?? 0;

  function changerDevise(d: string) {
    // Les factures qui étaient dans l'ancienne devise suivent le changement.
    changer(() => {
      setLignes((ls) => ls.map((l) => (l.devise.trim().toUpperCase() === devise ? { ...l, devise: d } : l)));
      setDevise(d);
    });
  }

  function annuler() {
    setLignes(lignesDe(v.factures));
    setEquivalent(texte(v.equivalentDevise, 2));
    setDevise(deviseInitiale);
    setModifie(false);
    setErreur("");
  }

  async function choisirPiece(f: File | undefined) {
    if (!f || !cible) return;
    if (f.size > MAX_INLINE_FILE_BYTES) {
      setErreur("Pièce trop volumineuse : 2 Mo au plus.");
      return;
    }
    const dataUrl = await readFileAsDataUrl(f);
    maj(cible, { pieceNom: f.name, pieceDataUrl: dataUrl });
    setCible(null);
  }

  async function ouvrirPiece(l: LigneFacture) {
    try {
      if (l.pieceDataUrl) return downloadDataUrl(l.pieceDataUrl, l.pieceNom || "piece");
      if (!l.id) return;
      const { nom, dataUrl } = await api.get<{ nom: string; dataUrl: string }>(`/etat-swift/factures/${l.id}/piece`);
      downloadDataUrl(dataUrl, nom);
    } catch {
      toast.error("La pièce n'a pas pu être ouverte.");
    }
  }

  async function enregistrer() {
    if (sansNumero) return setErreur("Indiquez le n° de chaque facture.");
    if (eq === null) return setErreur("L'équivalent en devise n'est pas lisible.");
    setOccupe(true);
    try {
      const apres = await onEnregistrer(facturesAEnvoyer(lignes), { equivalentDevise: eq, devise });
      setModifie(false);
      effacerBrouillon(cle);
      if (vueSociete) toast.success(apres.statut === "justifie" ? "Virement justifié : le cabinet est prévenu" : "Factures envoyées au cabinet");
      else toast.success("Corrections enregistrées");
    } catch (err) {
      setErreur(message(err, "Enregistrement impossible."));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <>
      <div className="sd-carte">
        <div className="sw-cases">
          <section aria-label="Le virement">
            <h2>Le virement</h2>
            <b>
              {tnd(v.montant)} <em>TND</em>
            </b>
            <small>Équivalent en devise</small>
            {lecture ? (
              <strong>{b.equivalent === null ? "à indiquer" : `${enDevise(b.equivalent)} ${b.devise}`}</strong>
            ) : (
              <div className="sw-equiv">
                <input
                  className="sd-chiffre"
                  inputMode="decimal"
                  aria-label="Équivalent du virement en devise"
                  aria-invalid={eq === null}
                  value={equivalent}
                  onChange={(e) => changer(() => setEquivalent(e.target.value))}
                />
                <ChoixDevise libelle="Devise du virement" valeur={devise} onChoisir={changerDevise} />
              </div>
            )}
          </section>
          <section aria-label="Les factures">
            <h2>Les factures ({lignes.length})</h2>
            <b>
              {enDevise(b.justifieDevise)} <em>{b.devise}</em>
            </b>
            <small>{tnd(b.justifieTnd)} TND au taux des factures</small>
            {b.autreDevise && <small className="sw-alerte">Les factures dans une autre devise ne sont pas comptées.</small>}
          </section>
          <section aria-label="Reste" className={cn("sw-reste", `is-${b.statut}`)}>
            <h2>{b.statut === "ecart" ? "Dépassement" : "Reste à justifier"}</h2>
            <b>
              {b.reste === null ? "–" : enDevise(Math.abs(b.reste))} <em>{b.reste === null ? "" : b.devise}</em>
            </b>
            <Etat v={{ envoye: true, statut: b.statut }} />
          </section>
        </div>
        <div className="sw-cases__jauge">
          <Jauge b={b} factures={lignes} grande />
        </div>
      </div>

      <div className="sd-carte sw-factures">
        <input
          ref={fichier}
          type="file"
          accept="application/pdf,image/*"
          hidden
          aria-label="Joindre la facture"
          onChange={(e) => {
            void choisirPiece(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        {lignes.length > 0 ? (
          <table>
            <thead>
              <tr>
                <th scope="col">N° facture</th>
                <th scope="col">Fournisseur</th>
                <th scope="col" className="is-n">
                  Montant devise
                </th>
                <th scope="col">Devise</th>
                <th scope="col" className="is-n">
                  Taux
                </th>
                <th scope="col" className="is-n">
                  TND
                </th>
                <th scope="col" className="is-fin">
                  Pièce
                </th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l, i) => (
                <tr key={l.cle}>
                  <td data-libelle="N° facture">
                    {lecture ? (
                      <b>{l.numFacture}</b>
                    ) : (
                      <input className="sw-case" aria-label={`Numéro de la facture ${i + 1}`} aria-invalid={Boolean(erreur) && !l.numFacture.trim()} value={l.numFacture} onChange={(e) => maj(l.cle, { numFacture: e.target.value })} placeholder="N° facture" />
                    )}
                  </td>
                  <td data-libelle="Fournisseur">
                    {lecture ? l.fournisseur || <span className="sw-doux">–</span> : <input className="sw-case" aria-label={`Fournisseur de la facture ${i + 1}`} value={l.fournisseur ?? ""} maxLength={200} onChange={(e) => maj(l.cle, { fournisseur: e.target.value })} placeholder="Fournisseur" />}
                  </td>
                  <td data-libelle="Montant devise" className="is-n">
                    {lecture ? enDevise(l.montantDevise) : <CaseNombre libelle={`Montant devise de la facture ${i + 1}`} valeur={l.montantDevise} decimales={2} onChange={(n) => maj(l.cle, { montantDevise: n })} lire={nombre} />}
                  </td>
                  <td data-libelle="Devise">
                    <ChoixDevise libelle={`Devise de la facture ${i + 1}`} valeur={l.devise} lecture={lecture} onChoisir={(d) => maj(l.cle, { devise: d })} />
                  </td>
                  <td data-libelle="Taux" className="is-n">
                    {lecture ? String(l.taux).replace(".", ",") : <CaseNombre libelle={`Taux de change de la facture ${i + 1}`} valeur={l.taux} decimales={4} onChange={(n) => maj(l.cle, { taux: n })} lire={nombre} />}
                  </td>
                  <td data-libelle="TND" className="is-n">
                    {lecture ? (
                      tnd(l.montantTnd)
                    ) : (
                      <CaseNombre libelle={`Montant en dinar de la facture ${i + 1}`} valeur={l.montantTnd} decimales={3} manuel={l.tndManuel} onChange={(n) => maj(l.cle, { montantTnd: n, tndManuel: true })} lire={nombre} />
                    )}
                  </td>
                  <td className="is-fin">
                    <div className="sw-pieces">
                      {l.pieceNom ? (
                        <button type="button" className="efq-b is-petit sw-piece" onClick={() => void ouvrirPiece(l)}>
                          <Paperclip aria-hidden="true" />
                          <span>{l.pieceNom}</span>
                        </button>
                      ) : lecture ? (
                        <span className="sd-etat is-du">pièce manquante</span>
                      ) : (
                        <button
                          type="button"
                          className="efq-b is-petit"
                          onClick={() => {
                            setCible(l.cle);
                            fichier.current?.click();
                          }}
                        >
                          <Paperclip aria-hidden="true" />
                          Joindre
                        </button>
                      )}
                      {!lecture && (
                        <button type="button" className="efq-b is-petit ef5-danger" aria-label={`Retirer la facture ${i + 1}`} onClick={() => changer(() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle)))}>
                          <Trash2 aria-hidden="true" />
                          Retirer
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="sw-factures__vide">{vueSociete ? "Aucune facture pour l'instant : ajoutez la première facture d'achat." : "Aucune facture reçue de la société."}</p>
        )}
        {!lecture && (
          <div className="sw-factures__pied">
            <button type="button" className="efq-b" onClick={() => changer(() => setLignes((ls) => [...ls, ligneVide(devise)]))}>
              <Plus aria-hidden="true" />
              Ajouter une facture
            </button>
            {modifie && (
              <div className="sw-enregistrer" role="region" aria-label="Enregistrer les factures">
                <p className={cn(erreur && "is-erreur")} role={erreur ? "alert" : undefined}>
                  {erreur || "Modifications non enregistrées"}
                </p>
                <button type="button" className="efq-b" onClick={annuler}>
                  Annuler
                </button>
                <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void enregistrer()}>
                  {vueSociete ? <Send aria-hidden="true" /> : <Save aria-hidden="true" />}
                  {occupe ? "Enregistrement…" : vueSociete ? "Envoyer au cabinet" : "Enregistrer les corrections"}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

/** Un montant de la table : se lit à la française, garde la saisie telle quelle tant qu'on tape. */
function CaseNombre({ libelle, valeur, decimales, manuel, onChange, lire }: { libelle: string; valeur: number; decimales: number; manuel?: boolean; onChange: (n: number) => void; lire: (s: string) => number }) {
  const [t, setT] = useState(texte(valeur, decimales));
  const [focus, setFocus] = useState(false);
  useEffect(() => {
    if (!focus) setT(texte(valeur, decimales));
  }, [valeur, decimales, focus]);
  return (
    <input
      className={cn("sw-case is-n", manuel && "is-manuel")}
      inputMode="decimal"
      aria-label={libelle}
      aria-invalid={lireMontant(t) === null}
      title={manuel ? "Saisi à la main : il ne suit plus montant × taux" : undefined}
      value={t}
      placeholder={decimales === 4 ? "0,0000" : decimales === 2 ? "0,00" : "0,000"}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      onChange={(e) => {
        setT(e.target.value);
        onChange(lire(e.target.value));
      }}
    />
  );
}

/* ---------------------------------------------------------------- La ligne dans la liste */
export function LigneVirement({ v }: { v: SwiftVirement }) {
  const b = balanceDe(v);
  return (
    <li>
      <Link className="sd-li sw-li" to={`?virement=${encodeURIComponent(v.id)}`} state={{ sd: true }}>
        <span className="sw-li__date">
          {v.date ? formatDate(v.date) : "–"}
          <small>{v.banque}</small>
        </span>
        <span className="sd-li__qui">
          <b>{v.libelle}</b>
        </span>
        <span className="sd-li__mt">
          {tnd(v.montant)} <small>TND</small>
        </span>
        <Jauge b={b} factures={v.factures} />
        <span className="sw-li__etat">
          <Etat v={v} />
          <small>{texteReste(v.envoye, b)}</small>
        </span>
        <span className="sd-b sd-li__ouvrir" aria-hidden="true">
          Ouvrir
        </span>
      </Link>
    </li>
  );
}

/* ---------------------------------------------------------------- L'écran d'un virement */
export function EcranVirement({
  v,
  vueSociete,
  gerer,
  lecture,
  onEnvoyer,
  onModifier,
  onSupprimer,
  onEnregistrerFactures,
}: {
  v: SwiftVirement;
  vueSociete: boolean;
  /** Le cabinet, hors lecture seule : envoyer, modifier, supprimer. */
  gerer: boolean;
  lecture: boolean;
  onEnvoyer: () => Promise<void>;
  onModifier: () => void;
  onSupprimer: () => void;
  onEnregistrerFactures: (factures: SwiftFacture[], reference: { equivalentDevise: number; devise: string }) => Promise<SwiftVirement>;
}) {
  const [envoi, setEnvoi] = useState(false);
  const cleJustif = `${v.id}:${JSON.stringify([v.factures, v.equivalentDevise, v.devise])}`;
  return (
    <>
      <header className="sd-haut" data-tour="page-identity">
        <div className="sd-haut__titre">
          <h1>{v.libelle}</h1>
          <p>
            {v.date ? formatDate(v.date) : "–"} · {v.banque}
            {!v.envoye && " · brouillon, pas encore envoyé"}
          </p>
        </div>
        {gerer && (
          <div className="sd-haut__gestes">
            {!v.envoye && (
              <button
                type="button"
                className="efq-b is-plein"
                disabled={envoi}
                onClick={() => {
                  setEnvoi(true);
                  void onEnvoyer().finally(() => setEnvoi(false));
                }}
              >
                <Send aria-hidden="true" />
                Envoyer à la société
              </button>
            )}
            <button type="button" className="efq-b" onClick={onModifier}>
              <Pencil aria-hidden="true" />
              Modifier le virement
            </button>
            <button type="button" className="efq-b ef5-danger" onClick={onSupprimer}>
              <Trash2 aria-hidden="true" />
              Supprimer
            </button>
          </div>
        )}
      </header>
      <Justification key={cleJustif} v={v} vueSociete={vueSociete} lecture={lecture || (!v.envoye && !gerer)} onEnregistrer={onEnregistrerFactures} />
    </>
  );
}
