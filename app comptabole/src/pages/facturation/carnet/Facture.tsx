import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  Check,
  Copy,
  Eye,
  FileCode2,
  FileDown,
  LoaderCircle,
  Pencil,
  PenLine,
  Printer,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { PARAMETRES_APERCU, chargerLogo, construireFacturePdf } from "@/lib/facturePdf";
import { estEnRetard, formatTnd } from "@/lib/facturation";
import { ETAPES_EI, LIBELLE_GESTE, chronologieEinvoice, gesteEi, modifiable, rangEi } from "@/lib/facturationCarnet";
import { cn, formatDate } from "@/lib/utils";
import { useFacturation, type FactureInput } from "@/store/facturation";
import type { EinvoiceEtat, EinvoiceProbleme, Facture, FactureJournalEntry } from "@/types";
import { Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import type { Reglage } from "./MiseEnRoute";
import { Deverrouillage } from "./Reglages";
import { Saisie } from "./Saisie";
import { reglageMasque } from "../reglagesVisibles";

const quantite = (q: number) => q.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
const jjmm = (iso: string) => formatDate(iso).slice(0, 5);
const joursDepuis = (iso: string) => Math.max(1, Math.round((Date.now() - new Date(`${iso}T12:00:00`).getTime()) / 86400000));

/** La chaîne TTN en quatre cases ; la case rejetée prend la place de « Déposée ». */
export function Chaine({ f, compacte }: { f: Facture; compacte?: boolean }) {
  const s = f.einvoice?.statut;
  const rang = rangEi(f);
  const texte = !s ? "pas préparée" : s === "rejetee" ? "rejetée par TTN" : ETAPES_EI[rang].libelle.toLowerCase();
  return (
    <span className={cn("fa-chaine", compacte && "is-compacte")} role="img" aria-label={`Facture électronique : ${texte}`}>
      {ETAPES_EI.map((e, i) => {
        const rejet = s === "rejetee" && i === 2;
        return (
          <span key={e.cle} className={rejet ? "is-rejet" : i <= rang ? "is-fait" : undefined}>
            {compacte ? "" : rejet ? "Rejetée" : e.libelle}
          </span>
        );
      })}
      {compacte && <em>{texte.charAt(0).toUpperCase() + texte.slice(1)}</em>}
    </span>
  );
}

/** Le tampon de la souche : annulée, payée, en retard (en jours) ou l'échéance. */
export function Tampon({ f }: { f: Facture }) {
  if (f.statut === "annulee") return <span className="fa-tampon is-gris">Annulée</span>;
  if (f.statut === "payee") return <span className="fa-tampon is-vert">Payée{f.payeLe ? ` ${jjmm(f.payeLe)}` : ""}</span>;
  if (estEnRetard(f) && f.echeance) return <span className="fa-tampon is-rouge">{joursDepuis(f.echeance)} j de retard</span>;
  return <span className="fa-tampon is-bleu">{f.echeance ? `Échéance ${jjmm(f.echeance)}` : "Émise"}</span>;
}

const OU: Record<EinvoiceProbleme["ou"], string> = { cabinet: "Cabinet", societe: "Client", facture: "Facture" };

/** Le message du serveur répète souvent « Cabinet : » ou « Client : », déjà écrit en gras devant lui. */
function sansPrefixe(p: EinvoiceProbleme): string {
  const texte = p.message.replace(new RegExp(`^${OU[p.ou]}\\s*:\\s*`), "");
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export interface GestesFacture {
  numeros: string[];
  onModifier: (f: Facture, data: FactureInput) => Promise<void>;
  onDupliquer: (f: Facture) => void;
  onPayer: (f: Facture) => Promise<void>;
  onSignerPapier: (f: Facture) => Promise<void>;
  onAnnuler: (f: Facture) => void;
  onImprimer: (f: Facture) => void;
  onPdf: (f: Facture) => Promise<unknown>;
  onReglage: (r: Reglage) => void;
}

type Confirmation = "regenerer" | "signer" | "deposer" | "rouvrir";

/**
 * Une facture ouverte dans sa souche : la facture telle qu'elle sort (client, prestations, totaux, mentions), puis sa facture
 * électronique (conformité, signature, dépôt chez TTN) et, au pied, le geste qui l'attend. Modifier la réécrit sur place.
 */
export function FactureOuverte({ f, g }: { f: Facture; g: GestesFacture }) {
  const conformite = useFacturation((s) => s.conformite);
  const preparer = useFacturation((s) => s.preparer);
  const signer = useFacturation((s) => s.signer);
  const deposer = useFacturation((s) => s.deposer);
  const actualiser = useFacturation((s) => s.actualiser);
  const rouvrir = useFacturation((s) => s.rouvrir);
  const telechargerXml = useFacturation((s) => s.telechargerXml);
  const journal = useFacturation((s) => s.journal);
  const signature = useFacturation((s) => s.signature);
  const ttn = useFacturation((s) => s.ttn);
  const cabinet = useFacturation((s) => s.cabinet);

  const [edition, setEdition] = useState(false);
  const [etat, setEtat] = useState<EinvoiceEtat | null>(null);
  const [verif, setVerif] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [confirmer, setConfirmer] = useState<Confirmation | null>(null);
  const [historique, setHistorique] = useState<FactureJournalEntry[] | null | "erreur">(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [apercuEnCours, setApercuEnCours] = useState(false);

  const statutEi = f.einvoice?.statut;
  const annulee = f.statut === "annulee";
  const verifier = useCallback(async () => {
    setVerif(true);
    try {
      setEtat(await conformite(f.id));
    } catch {
      setEtat(null);
    } finally {
      setVerif(false);
    }
  }, [conformite, f.id]);

  // La conformité se lit à l'ouverture et quand la chaîne avance : une requête pour la facture ouverte seulement.
  useEffect(() => {
    if (!annulee) void verifier();
  }, [verifier, annulee, statutEi]);
  useEffect(() => () => void (apercu && URL.revokeObjectURL(apercu)), [apercu]);

  async function operation(action: () => Promise<EinvoiceEtat>, succes: string) {
    setOccupe(true);
    try {
      setEtat(await action());
      toast.success(succes);
      return true;
    } catch {
      await verifier();
      return false;
    } finally {
      setOccupe(false);
    }
  }

  async function voirPdf() {
    if (apercu) return setApercu(null);
    setApercuEnCours(true);
    try {
      const doc = await construireFacturePdf(f, cabinet, { logo: await chargerLogo(window.location.origin) });
      setApercu(URL.createObjectURL(doc.output("blob")));
    } catch {
      toast.error(`L'aperçu de la facture ${f.numero} n'a pas pu être préparé`);
    } finally {
      setApercuEnCours(false);
    }
  }

  function lireHistorique(ouvert: boolean) {
    if (!ouvert || historique !== null) return;
    journal(f.id).then(setHistorique, () => setHistorique("erreur"));
  }

  if (edition)
    return <Saisie mode="modification" source={f} numeros={g.numeros} onEnregistrer={(data) => g.onModifier(f, data)} onFermer={() => setEdition(false)} />;

  const ei = f.einvoice ?? null;
  const geste = gesteEi(f);
  const bloquants = etat?.problemes.filter((p) => p.niveau === "bloquant") ?? [];
  const avertissements = etat?.problemes.filter((p) => p.niveau === "avertissement") ?? [];
  const certificat = signature?.certificat ?? null;
  const peutSigner = Boolean(signature?.configuree && certificat && !certificat.expire && signature.deverrouille && etat?.pret);
  const reel = ttn?.connexion?.environnement === "reel";
  const bloque =
    occupe ||
    (geste === "preparer" && !etat?.pret) ||
    (geste === "signer" && !peutSigner) ||
    (geste === "deposer" && !ttn?.connexion);

  function lancerGeste() {
    if (geste === "preparer") void operation(() => preparer(f.id), `Facture ${f.numero} préparée (message TEIF)`);
    else if (geste === "actualiser") void operation(() => actualiser(f.id), "État vérifié auprès de TTN");
    else if (geste === "signer" || geste === "deposer" || geste === "rouvrir") setConfirmer(geste);
  }

  const xml = (version?: "signe" | "non-signe" | "ttn") => () => void telechargerXml(f.id, f.numero, version).catch(() => undefined);
  const signee = statutEi === "signee" || statutEi === "deposee" || statutEi === "validee" || statutEi === "rejetee";

  return (
    <article className="fa-papier" aria-label={`Facture ${f.numero}`}>
      <header>
        <div className="fa-papier__n">
          <small>Facture n°</small>
          <b>{f.numero}</b>
        </div>
        <dl>
          <div>
            <dt>Émise le</dt>
            <dd>{formatDate(f.dateEmission)}</dd>
          </div>
          <div>
            <dt>Échéance</dt>
            <dd>{f.echeance ? formatDate(f.echeance) : "À réception"}</dd>
          </div>
        </dl>
        <address>
          <b>{f.societeNom}</b>
          {f.clientAdresse || "Adresse non renseignée"}
          <small>{[f.clientTva && `MF ${f.clientTva}`, f.clientRne && `RNE ${f.clientRne}`].filter(Boolean).join(", ") || "Matricule fiscal non renseigné"}</small>
        </address>
      </header>

      <div className="ef-defile">
        <table className="bq-table fa-lignes">
          <caption className="sr-only">Prestations de la facture {f.numero}</caption>
          <thead>
            <tr>
              <th scope="col">Désignation</th>
              <th scope="col" className="is-n">
                Qté
              </th>
              <th scope="col" className="is-n">
                Prix unitaire HT
              </th>
              <th scope="col" className="is-n">
                Total HT
              </th>
            </tr>
          </thead>
          <tbody>
            {f.lignes.map((l, i) => (
              <tr key={l.id ?? i}>
                <th scope="row">{l.description}</th>
                <td className="is-n">{quantite(l.quantite)}</td>
                <td className="is-n">{formatTnd(l.montantHt)}</td>
                <td className="is-n">{formatTnd(Math.round(l.quantite * l.montantHt * 1000) / 1000)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Total HT
              </th>
              <td className="is-n">{formatTnd(f.totalHt)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={3}>
                TVA {f.tvaTaux} %
              </th>
              <td className="is-n">{formatTnd(f.tva)}</td>
            </tr>
            <tr>
              <th scope="row" colSpan={3}>
                Droit de timbre
              </th>
              <td className="is-n">{formatTnd(f.timbre)}</td>
            </tr>
            <tr className="is-net">
              <th scope="row" colSpan={3}>
                Net à payer
              </th>
              <td className="is-n">{formatTnd(f.netAPayer)} TND</td>
            </tr>
          </tfoot>
        </table>
      </div>
      {f.note && <p className="fa-note">{f.note}</p>}

      {!annulee && (
        <section className="fa-ei" aria-label="Facture électronique">
          {verif && !etat ? (
            <p className="efq-doux">
              <LoaderCircle className="fa-tourne" aria-hidden="true" /> Vérification de la conformité…
            </p>
          ) : !etat ? (
            <p className="fa-alerte">
              La conformité n'a pas pu être vérifiée.{" "}
              <button type="button" className="efq-lien" onClick={() => void verifier()}>
                Revérifier
              </button>
            </p>
          ) : null}

          {etat && (!ei || statutEi === "prete") && bloquants.length > 0 && (
            <div className="fa-problemes">
              <h4>À corriger avant de préparer le message ({bloquants.length})</h4>
              <ul>
                {bloquants.map((p, i) => (
                  <li key={`${p.champ}-${i}`}>
                    <AlertTriangle aria-hidden="true" />
                    <span>
                      <b>{OU[p.ou]} :</b> {sansPrefixe(p)}
                    </span>
                  </li>
                ))}
              </ul>
              <p>
                {bloquants.some((p) => p.ou === "cabinet") && (
                  <button type="button" className="efq-lien" onClick={() => g.onReglage("cabinet")}>
                    Compléter l'identité du cabinet
                  </button>
                )}
                {bloquants.some((p) => p.ou === "societe") && (
                  <Link className="efq-lien" to="/societes">
                    Compléter la société cliente
                  </Link>
                )}
                {bloquants.some((p) => p.ou === "facture") && modifiable(f) && (
                  <button type="button" className="efq-lien" onClick={() => setEdition(true)}>
                    Corriger la facture
                  </button>
                )}
                <button type="button" className="efq-lien" disabled={verif} onClick={() => void verifier()}>
                  <RefreshCw aria-hidden="true" />
                  Revérifier
                </button>
              </p>
            </div>
          )}
          {etat && !ei && bloquants.length === 0 && (
            <p className="fa-ok">
              <Check aria-hidden="true" />
              Conforme : le message TEIF peut être préparé.
            </p>
          )}
          {avertissements.length > 0 && (!ei || statutEi === "prete") && (
            <ul className="fa-avert">
              {avertissements.map((p, i) => (
                <li key={`${p.champ}-${i}`}>
                  <b>{OU[p.ou]} :</b> {sansPrefixe(p)}
                </li>
              ))}
            </ul>
          )}

          {statutEi === "prete" && ei && (
            <div className="fa-etape">
              <p className="efq-doux">
                Message préparé le {ei.genereLe ? formatDate(ei.genereLe) : "–"}, non signé. Empreinte <code>{ei.sha256.slice(0, 16)}…</code>
              </p>
              {!signature ? (
                <p className="efq-doux">Lecture de l'état de la signature…</p>
              ) : !signature.configuree ? (
                <p className="fa-alerte">La signature n'est pas activée sur ce serveur.</p>
              ) : !certificat || certificat.expire ? (
                <p className="fa-alerte">
                  {certificat ? "Le certificat de signature est expiré." : "Aucun certificat de signature n'est chargé."}{" "}
                  {!reglageMasque("signature") && (
                    <button type="button" className="efq-lien" onClick={() => g.onReglage("signature")}>
                      {certificat ? "Remplacer le certificat" : "Charger le certificat"}
                    </button>
                  )}
                </p>
              ) : (
                <Deverrouillage />
              )}
            </div>
          )}

          {signee && ei && (
            <div className="fa-etape">
              <p className="fa-ok">
                <ShieldCheck aria-hidden="true" />
                Signée le {ei.signeLe ? formatDate(ei.signeLe) : "–"} avec le certificat du cabinet : le fichier est figé.
              </p>
              {statutEi === "signee" &&
                (ttn?.connexion ? (
                  <p className="efq-doux">
                    Prête à être déposée sur le service <b>{reel ? "RÉEL" : "de TEST"}</b> de TTN.
                  </p>
                ) : (
                  <p className="fa-alerte">
                    {ttn && !ttn.configuree ? "L'accès à TTN n'est pas activé sur ce serveur." : "Les accès TTN ne sont pas encore enregistrés."}{" "}
                    {(!ttn || ttn.configuree) && !reglageMasque("ttn") && (
                      <button type="button" className="efq-lien" onClick={() => g.onReglage("ttn")}>
                        Enregistrer les accès TTN
                      </button>
                    )}
                  </p>
                ))}
              {statutEi === "deposee" && (
                <p className="efq-doux">
                  Déposée le {ei.deposeLe ? formatDate(ei.deposeLe) : "–"}. TTN n'a pas encore rendu sa décision : elle est vérifiée toutes les 5 minutes, ou tout de suite avec « Actualiser ».
                </p>
              )}
              {statutEi === "validee" && (
                <p className="fa-ok">
                  <Check aria-hidden="true" />
                  Validée par TTN{ei.refTtnDate ? ` le ${formatDate(ei.refTtnDate)}` : ""}, référence <b>{ei.refTtn}</b> ; le QR officiel s'imprime sur la facture.
                </p>
              )}
              {statutEi === "rejetee" && (
                <div className="fa-rejet">
                  <AlertTriangle aria-hidden="true" />
                  <div>
                    <b>TTN a rejeté le dépôt.</b>
                    {(ei.acquittements ?? []).length > 0 ? (
                      <ul>
                        {(ei.acquittements ?? []).map((a, i) => (
                          <li key={i}>{Object.values(a).join(", ")}</li>
                        ))}
                      </ul>
                    ) : (
                      <span> Aucun motif détaillé n'a été renvoyé.</span>
                    )}
                    <span> Rouvrez-la : elle redevient préparée, se corrige, se signe et se redépose.</span>
                  </div>
                </div>
              )}
              {ei.messageTtn && <p className="efq-doux">Message de TTN : « {ei.messageTtn} »</p>}
              {ei.erreurTtn && <p className="fa-alerte">Dernier échec de communication avec TTN : {ei.erreurTtn}</p>}
            </div>
          )}
        </section>
      )}

      {apercu && <iframe className="fa-apercu" src={`${apercu}${PARAMETRES_APERCU}`} title={`Aperçu de la facture ${f.numero}`} />}

      <details className="fa-historique" onToggle={(e) => lireHistorique(e.currentTarget.open)}>
        <summary>Historique de la facture</summary>
        {ei && (
          <ol className="fa-chrono">
            {chronologieEinvoice(ei).map((c) => (
              <li key={c.libelle} className={`is-${c.etat}`}>
                <b>{c.libelle}</b> <small>{c.detail}</small>
              </li>
            ))}
          </ol>
        )}
        {historique === null ? (
          <p className="efq-doux">Lecture du journal…</p>
        ) : historique === "erreur" ? (
          <p className="fa-alerte">Le journal n'a pas pu être lu.</p>
        ) : historique.length === 0 ? (
          <p className="efq-doux">Aucune action enregistrée pour cette facture.</p>
        ) : (
          <ul className="fa-journal">
            {historique.map((h) => (
              <li key={h.id}>
                {h.label} <small>{new Date(h.at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}, {h.actor}</small>
              </li>
            ))}
          </ul>
        )}
      </details>

      <footer>
        <Chaine f={f} />
        <span className="fa-papier__gestes">
          {f.signeeLe && (
            <span className="efq-ton is-gris">
              <PenLine aria-hidden="true" />
              Signée papier le {jjmm(f.signeeLe)}
            </span>
          )}
          {f.statut === "emise" && (
            <button type="button" className="efq-b is-petit" onClick={() => void g.onPayer(f)}>
              <Wallet aria-hidden="true" />
              Marquer payée
            </button>
          )}
          {geste && (
            <button type="button" className="efq-b is-petit is-plein" disabled={bloque} onClick={lancerGeste}>
              {geste === "rouvrir" ? <RotateCcw aria-hidden="true" /> : geste === "actualiser" ? <RefreshCw aria-hidden="true" /> : <Send aria-hidden="true" />}
              {occupe ? "En cours…" : LIBELLE_GESTE[geste]}
            </button>
          )}
          <MenuEtats
            libelle={`Autres gestes sur la facture ${f.numero}`}
            choix={[
              modifiable(f) && { libelle: "Modifier", icone: Pencil, onChoisir: () => setEdition(true) },
              { libelle: "Dupliquer", icone: Copy, onChoisir: () => g.onDupliquer(f) },
              { libelle: "Imprimer", icone: Printer, onChoisir: () => g.onImprimer(f) },
              { libelle: "Télécharger le PDF", icone: FileDown, onChoisir: () => void g.onPdf(f) },
              { libelle: apercu ? "Masquer l'aperçu du PDF" : apercuEnCours ? "Aperçu en préparation…" : "Voir le PDF ici", icone: Eye, onChoisir: () => void voirPdf(), desactive: apercuEnCours },
              statutEi === "prete" && { libelle: "Télécharger le XML", icone: FileCode2, onChoisir: xml() },
              statutEi === "prete" && { libelle: "Régénérer le message", icone: RefreshCw, onChoisir: () => setConfirmer("regenerer"), desactive: !etat?.pret || occupe },
              signee && { libelle: "XML signé", icone: FileCode2, onChoisir: xml("signe") },
              signee && { libelle: "XML sans signature", icone: FileCode2, onChoisir: xml("non-signe") },
              statutEi === "validee" && { libelle: "XML validé par TTN", icone: FileCode2, onChoisir: xml("ttn") },
              f.statut !== "annulee" && {
                libelle: f.statut === "payee" ? "Retirer le paiement" : "Marquer payée",
                icone: f.statut === "payee" ? RotateCcw : Wallet,
                onChoisir: () => void g.onPayer(f),
              },
              f.statut !== "annulee" && { libelle: f.signeeLe ? "Retirer la signature papier" : "Marquer signée (papier)", icone: PenLine, onChoisir: () => void g.onSignerPapier(f) },
              f.statut !== "annulee" && { libelle: "Annuler la facture", icone: Ban, rouge: true, onChoisir: () => g.onAnnuler(f) },
            ]}
          />
        </span>
      </footer>

      {confirmer === "regenerer" && (
        <Confirmer
          titre="Régénérer le message ?"
          texte="Il est refait à partir des données actuelles du cabinet, du client et de la facture ; le fichier préparé est remplacé. Possible tant que la facture n'est ni signée ni déposée."
          action="Régénérer"
          onFermer={() => setConfirmer(null)}
          onOui={() => operation(() => preparer(f.id, true), "Message régénéré")}
        />
      )}
      {confirmer === "signer" && (
        <Confirmer
          titre={`Signer la facture ${f.numero} ?`}
          texte="Elle est signée avec le certificat du cabinet. Signée, elle ne peut plus être régénérée, modifiée ni annulée ici : une correction passera par un avoir."
          action="Signer"
          onFermer={() => setConfirmer(null)}
          onOui={() => operation(() => signer(f.id), `Facture ${f.numero} signée`)}
        />
      )}
      {confirmer === "deposer" && (
        <Confirmer
          titre={`Déposer la facture ${f.numero} chez TTN (${reel ? "RÉEL" : "test"}) ?`}
          texte={
            reel
              ? "Environnement RÉEL : le dépôt est définitif. Déposée, elle ne peut plus être modifiée ni annulée ici ; en cas d'erreur, TTN la rejette ou un avoir sera nécessaire."
              : "Environnement de TEST : la facture part au service de test de TTN. Déposée, elle ne peut plus être modifiée ici."
          }
          action="Déposer"
          onFermer={() => setConfirmer(null)}
          onOui={() => operation(() => deposer(f.id), `Facture ${f.numero} déposée chez TTN`)}
        />
      )}
      {confirmer === "rouvrir" && (
        <Confirmer
          titre={`Rouvrir la facture ${f.numero} pour la corriger ?`}
          texte="La signature et le dépôt sont effacés ; elle redevient préparée et s'ouvre à la modification. Il faudra ensuite régénérer le message, le signer et le redéposer."
          action="Rouvrir"
          onFermer={() => setConfirmer(null)}
          onOui={async () => {
            if (await operation(() => rouvrir(f.id), `Facture ${f.numero} rouverte`)) setEdition(true);
          }}
        />
      )}
    </article>
  );
}
