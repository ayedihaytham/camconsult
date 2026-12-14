import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, ChevronDown, Paperclip, Pencil, Plus, Save, Send, Trash2 } from "lucide-react";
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
  TON_ETAT,
  tnd,
  type Balance,
  type LigneFacture,
} from "@/lib/etatSwiftBalance";
import { downloadDataUrl, MAX_INLINE_FILE_BYTES, readFileAsDataUrl } from "@/lib/file";
import { cn, formatDate } from "@/lib/utils";
import type { VirementInput } from "@/store/etatSwift";
import type { SwiftFacture, SwiftVirement } from "@/types";
import { Champ, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";

/* Un virement de « la balance » (docs/etat-swift-balance.md) : sa ligne (date, libellé, jauge, reste) ; ouverte, le calcul
   virement − factures = reste, puis ses factures d'achat, modifiables d'un seul enregistrement. */

const texte = (n: number | null | undefined, decimales = 3) => (n == null || Math.abs(n) < 0.0005 ? "" : n.toFixed(decimales).replace(".", ","));
const message = (e: unknown, defaut: string) => (e instanceof Error && e.message ? e.message : defaut);

export function Etat({ v }: { v: Pick<SwiftVirement, "envoye" | "statut"> }) {
  const e = etatSwift(v);
  return (
    <span className={cn("efq-ton sw-etat", `is-${TON_ETAT[e]}`)}>
      {e === "ecart" && <AlertTriangle aria-hidden="true" />}
      {LIBELLE_ETAT[e]}
    </span>
  );
}

/** La jauge d'un virement : l'équivalent en devise vaut toute la piste ; chaque facture en est un segment, le dépassement déborde en rouge. */
export function Jauge({ b, factures, grande }: { b: Balance; factures: Pick<SwiftFacture, "numFacture" | "montantDevise" | "devise">[]; grande?: boolean }) {
  const j = segmentsJauge(b, factures);
  if (!j)
    return (
      <div className={cn("sw-jauge is-vide", grande && "is-grande")}>
        <span>équivalent en devise à indiquer</span>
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

function Reste({ envoye, b }: { envoye: boolean; b: Balance }) {
  const ton = !envoye || b.reste === null ? "ton-gris" : b.statut === "justifie" ? "ton-vert" : b.statut === "ecart" ? "ton-rouge" : "";
  return (
    <span className={cn("sw-reste", ton)}>
      {envoye && b.statut === "justifie" && b.reste !== null && <Check aria-hidden="true" />}
      {texteReste(envoye, b)}
    </span>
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
    <form className="sw-saisie" aria-label={virement ? "Modifier le virement" : "Nouveau virement"} onSubmit={(e) => void envoyer(e, false)}>
      <h3>{virement ? "Modifier le virement" : "Nouveau virement SWIFT"}</h3>
      <div className="sw-saisie__champs">
        <Champ libelle="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Champ>
        <Champ libelle="Montant (TND)" erreur={lireMontant(montant) === null ? "Montant illisible." : null}>
          <input className="sw-chiffre" inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0,000" />
        </Champ>
        <Champ libelle="Libellé">
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Ex. Règlement fournisseurs import" maxLength={300} />
        </Champ>
        <Champ libelle="Banque">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="Ex. BIAT" maxLength={120} />
        </Champ>
      </div>
      {erreur && (
        <p role="alert" className="sw-note is-alerte">
          {erreur}
        </p>
      )}
      <footer>
        <small>{deja ? "La société voit déjà ce virement : la modification lui est visible tout de suite." : "La société ne voit le virement qu'une fois envoyé ; elle reçoit alors une notification avec le montant à justifier."}</small>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        {deja ? (
          <button type="submit" className="efq-b is-petit is-plein" disabled={occupe}>
            <Save aria-hidden="true" />
            Enregistrer
          </button>
        ) : (
          <>
            <button type="submit" className="efq-b is-petit" disabled={occupe}>
              {virement ? "Enregistrer en brouillon" : "Garder en brouillon"}
            </button>
            <button type="button" className="efq-b is-petit is-plein" disabled={occupe} onClick={(e) => void envoyer(e, true)}>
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

  const ton = TON_ETAT[b.statut];
  const nbModifs = modifie ? "Modifications non enregistrées" : "";

  return (
    <>
      <Jauge b={b} factures={lignes} grande />
      <div className="sw-balance">
        <section aria-label="Le virement">
          <h4>Le virement</h4>
          <dl>
            <div>
              <dt>
                Viré le {v.date ? formatDate(v.date) : "–"}, {v.banque}
              </dt>
              <dd>
                {tnd(v.montant)} <small>TND</small>
              </dd>
            </div>
            <div>
              <dt>Équivalent en devise</dt>
              <dd>
                {b.equivalent === null ? (
                  <span className="sw-doux">à indiquer</span>
                ) : (
                  <>
                    {enDevise(b.equivalent)} <small>{b.devise}</small>
                  </>
                )}
              </dd>
            </div>
          </dl>
          {!lecture && (
            <div className="sw-equiv">
              <span>{vueSociete ? "À combien ce virement correspond-il en devise ? Vos factures sont comparées à ce montant." : "Équivalent indiqué par la société, à corriger au besoin."}</span>
              <input
                className="sw-chiffre"
                inputMode="decimal"
                aria-label="Équivalent du virement en devise"
                aria-invalid={eq === null}
                value={equivalent}
                placeholder="0,00"
                onChange={(e) => changer(() => setEquivalent(e.target.value))}
              />
              <ChoixDevise libelle="Devise du virement" valeur={devise} onChoisir={changerDevise} />
            </div>
          )}
        </section>
        <span className="sw-balance__signe" aria-hidden="true">
          −
        </span>
        <section aria-label="Les factures">
          <h4>
            Les factures <small>{lignes.length}</small>
          </h4>
          <dl>
            <div>
              <dt>Total en devise</dt>
              <dd>
                {enDevise(b.justifieDevise)} <small>{b.devise}</small>
              </dd>
            </div>
            <div>
              <dt>Contre-valeur au taux des factures</dt>
              <dd>
                {tnd(b.justifieTnd)} <small>TND</small>
              </dd>
            </div>
          </dl>
          {b.autreDevise && <p className="sw-note">Les factures dans une autre devise ne sont pas comptées.</p>}
        </section>
        <span className="sw-balance__signe" aria-hidden="true">
          =
        </span>
        <section className={cn("sw-balance__reste", `ton-${ton}`)} aria-label="Reste">
          <h4>Reste</h4>
          <b>
            {b.reste === null ? "–" : enDevise(Math.abs(b.reste))} <small>{b.reste === null ? "" : b.reste < 0 ? `${b.devise} de trop` : b.devise}</small>
          </b>
          <Etat v={{ envoye: true, statut: b.statut }} />
        </section>
      </div>

      <div className="sw-factures">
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
                    {l.pieceNom ? (
                      <button type="button" className="efq-lien sw-piece" title={l.pieceNom} onClick={() => void ouvrirPiece(l)}>
                        <Paperclip aria-hidden="true" />
                        <span>{l.pieceNom}</span>
                      </button>
                    ) : lecture ? (
                      <span className="efq-ton is-ambre">pièce manquante</span>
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
                      <button type="button" className="sw-x" aria-label={`Retirer la facture ${i + 1}`} onClick={() => changer(() => setLignes((ls) => ls.filter((x) => x.cle !== l.cle)))}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    )}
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
            <button type="button" className="efq-b is-petit" onClick={() => changer(() => setLignes((ls) => [...ls, ligneVide(devise)]))}>
              <Plus aria-hidden="true" />
              Ajouter une facture
            </button>
            <p>
              {b.equivalent === null
                ? "Indiquez d'abord l'équivalent du virement en devise : c'est avec lui que les factures sont comparées."
                : b.statut === "justifie"
                  ? `Le total des factures atteint l'équivalent (${enDevise(b.equivalent)} ${b.devise}).`
                  : b.statut === "ecart"
                    ? `Dépassement de ${enDevise(-(b.reste ?? 0))} ${b.devise} : vérifiez les montants ou retirez une facture.`
                    : `Encore ${enDevise(b.reste ?? 0)} ${b.devise} à couvrir avec d'autres factures.`}
            </p>
          </div>
        )}
      </div>

      {!lecture && modifie && (
        <div className="sw-enregistrer" role="region" aria-label="Enregistrer les factures">
          <p className={cn(erreur && "is-erreur")} role={erreur ? "alert" : undefined}>
            {erreur || nbModifs}
          </p>
          <button type="button" className="efq-lien-sombre" onClick={annuler}>
            Annuler
          </button>
          <button type="button" className="efq-b is-petit is-plein" disabled={occupe} onClick={() => void enregistrer()}>
            {vueSociete ? <Send aria-hidden="true" /> : <Save aria-hidden="true" />}
            {occupe ? "Enregistrement…" : vueSociete ? "Envoyer au cabinet" : "Enregistrer les corrections"}
          </button>
        </div>
      )}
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

/* ---------------------------------------------------------------- La ligne */
export function LigneVirement({
  v,
  ouvert,
  onBasculer,
  vueSociete,
  gerer,
  lecture,
  onEnvoyer,
  onModifier,
  onSupprimer,
  onEnregistrerFactures,
}: {
  v: SwiftVirement;
  ouvert: boolean;
  onBasculer: () => void;
  vueSociete: boolean;
  /** Le cabinet, hors lecture seule : envoyer, modifier, supprimer. */
  gerer: boolean;
  lecture: boolean;
  onEnvoyer: () => Promise<void>;
  onModifier: (data: VirementInput) => Promise<void>;
  onSupprimer: () => void;
  onEnregistrerFactures: (factures: SwiftFacture[], reference: { equivalentDevise: number; devise: string }) => Promise<SwiftVirement>;
}) {
  const [modif, setModif] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const b = balanceDe(v);
  const cleJustif = `${v.id}:${JSON.stringify([v.factures, v.equivalentDevise, v.devise])}`;
  return (
    <li id={`sw-v-${v.id}`} className={cn(ouvert && "is-ouvert")}>
      <div className="sw-ligne">
        <span className="sw-date">
          {v.date ? formatDate(v.date) : "–"}
          <small>{v.banque}</small>
        </span>
        <h3>
          <button type="button" aria-expanded={ouvert} aria-controls={`sw-c-${v.id}`} onClick={onBasculer}>
            {v.libelle}
          </button>
          <small>
            {tnd(v.montant)} TND{!v.envoye && ", brouillon"}
          </small>
        </h3>
        <Jauge b={b} factures={v.factures} />
        <span className="sw-ligne__etat">
          <Etat v={v} />
          <Reste envoye={v.envoye} b={b} />
        </span>
        <ChevronDown className="sw-fleche" aria-hidden="true" />
      </div>
      {ouvert && (
        <div id={`sw-c-${v.id}`} className="sw-ligne__corps">
          {modif && (
            <SaisieVirement
              virement={v}
              onFermer={() => setModif(false)}
              onEnregistrer={async (data) => {
                await onModifier(data);
                setModif(false);
              }}
            />
          )}
          {v.envoye || !vueSociete ? (
            <Justification key={cleJustif} v={v} vueSociete={vueSociete} lecture={lecture || (!v.envoye && !gerer)} onEnregistrer={onEnregistrerFactures} />
          ) : null}
          {!v.envoye && <p className="sw-note">Pas encore envoyé : la société ne voit pas ce virement.</p>}
          {gerer && (
            <div className="sw-gestes">
              {!v.envoye && (
                <button
                  type="button"
                  className="efq-b is-petit is-plein"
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
              {!modif && (
                <button type="button" className="efq-b is-petit" onClick={() => setModif(true)}>
                  <Pencil aria-hidden="true" />
                  Modifier le virement
                </button>
              )}
              <MenuEtats libelle={`Autres gestes : ${v.libelle}`} choix={[{ libelle: "Supprimer le virement", icone: Trash2, rouge: true, onChoisir: onSupprimer }]} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}
