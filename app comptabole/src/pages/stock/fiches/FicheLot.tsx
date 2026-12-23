import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle, Check, ChevronDown, FileText, FolderInput, Loader2, Pencil, Receipt, Ship, ShoppingCart, Trash2, Truck, type LucideIcon,
} from "lucide-react";
import { montantCote, origineCours } from "@/lib/coursStock";
import type { StatutFacture } from "@/lib/fournisseurs";
import { coteRenseigne, type CoteMouvement } from "@/lib/stockLot";
import { changeDe, fmtMontant, fmtQuantite, fmtQuantiteUnite, totauxCote, uniteCommune } from "@/lib/stockRecap";
import { bilanLot, manquesLot, NOM_COTE, PIECE_COTE, versSaisie, type Manque } from "@/lib/stock/fiches";
import { cn, formatDate } from "@/lib/utils";
import type { StockMouvementInput } from "@/store/stock";
import type { StockLigne, StockMouvement } from "@/types";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Circuit, Document } from "./pieces";
import { EditeurLot, useTables } from "./saisie";

/* Une fiche de lot (docs/stock-fiches.md) : achat, douane, vente en trois cases ; ce qui manque au pied ; la fiche s'ouvre sur place. */

const ICONE: Record<CoteMouvement, LucideIcon> = { achat: ShoppingCart, douane: Ship, vente: Truck };
const docDe = (m: StockMouvement, c: CoteMouvement) => (c === "achat" ? m.achatDocDataUrl : c === "vente" ? m.venteDocDataUrl : m.douaneDocDataUrl);
/** « Voir dans l'apurement TVA » masqué tant que l'apurement TVA n'est pas testé et complété (22/12/2026) ; repasser à true pour le rétablir. */
const LIEN_APUREMENT_TVA = false;

const REGLEMENT: Record<StatutFacture, { texte: string; ton: string }> = {
  reglee: { texte: "Payée", ton: "sk-ton-vert" },
  partielle: { texte: "Payée en partie", ton: "is-ambre" },
  impayee: { texte: "À payer", ton: "is-ambre" },
};

export interface FicheLotProps {
  m: StockMouvement;
  societeId: string;
  ouverte: boolean;
  onOuvrir: (ouvrir: boolean) => void;
  base: "TND" | "USD";
  doublons: { achat: ReadonlySet<string>; vente: ReadonlySet<string> };
  reglement?: StatutFacture;
  nouveau?: boolean;
  classing: string | null;
  onEnregistrer: (m: StockMouvement, saisie: StockMouvementInput) => Promise<void>;
  onSupprimer: (m: StockMouvement) => void;
  onRetirerCote: (m: StockMouvement, cote: CoteMouvement) => void;
  onClasser: (m: StockMouvement, cote: CoteMouvement) => void;
  onApurement: (m: StockMouvement) => void;
  /** Le n° de facture de vente saisi sur la ligne (section 11) ; absent en lecture seule. */
  onNumeroVente?: (m: StockMouvement, numero: string) => Promise<void>;
}

type Vue = "lot" | "pieces" | "argent";

export function FicheLot(p: FicheLotProps) {
  const { m, ouverte, doublons } = p;
  const manques = manquesLot(m, doublons);
  const b = bilanLot(m);
  const margeLigne = margeEn(m, p.base, b.marge);
  const racine = useRef<HTMLLIElement>(null);
  const [vue, setVue] = useState<Vue>("lot");
  // Vente, puis achat ; la douane n'apparaît que si elle est renseignée (ou signalée à compléter), sinon sur demande.
  const douanePresente = coteRenseigne(m, "douane") || manques.some((x) => x.cote === "douane");
  const [voirDouane, setVoirDouane] = useState(false);
  const cotesVues = (["vente", "achat", ...(douanePresente || voirDouane ? (["douane"] as const) : [])] as const) as readonly CoteMouvement[];
  const [edition, setEdition] = useState<CoteMouvement | "tout" | null>(null);
  // « Pièce jointe » d'un côté : ouvre l'onglet des pièces sur ce document.
  const [pieceVoulue, setPieceVoulue] = useState<CoteMouvement | null>(null);
  const [saisieNumero, setSaisieNumero] = useState(false);
  const [numero, setNumero] = useState("");
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    if (!ouverte) {
      setEdition(null);
      setVue("lot");
    }
  }, [ouverte]);
  useEffect(() => {
    if (p.nouveau) racine.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [p.nouveau]);

  /** Ouvre la fiche sur ce qu'il faut compléter. */
  const completer = (x: Manque) => {
    p.onOuvrir(true);
    setVue("lot");
    setEdition(x.cote ?? "tout");
  };
  // La date affichée en tête du lot est celle de la vente (comme le n° de facture), à défaut celle de l'achat puis de la douane.
  const date = m.venteDate ?? m.achatDate ?? m.douaneDate;

  const numeroVente = manques[0]?.cle === "numero-vente" && Boolean(p.onNumeroVente);
  async function enregistrerNumero() {
    if (!numero.trim() || !p.onNumeroVente) return;
    setEnvoi(true);
    try {
      await p.onNumeroVente(m, numero.trim());
      setSaisieNumero(false);
      setNumero("");
    } finally {
      setEnvoi(false);
    }
  }

  if (!ouverte)
    return (
      // Toute la ligne ouvre la fiche (le bouton du nom reste l'accès au clavier) ; les boutons et le champ de la ligne gardent leur action.
      <li
        ref={racine}
        id={`lot-${m.id}`}
        className={cn("sk-fiche is-ligne", manques.length > 0 && "is-a-completer", p.nouveau && "is-nouveau")}
        onClick={(e) => {
          if (!(e.target as HTMLElement).closest("button, a, input, select, textarea, form")) p.onOuvrir(true);
        }}
      >
        <button type="button" className="sk-ligne__tete" aria-expanded={false} onClick={() => p.onOuvrir(true)}>
          <span className="sk-ligne__date">
            <b>{date ? formatDate(date) : "Sans date"}</b>
            <small>{m.venteNumFacture || m.achatNumFacture || "Sans n°"}</small>
          </span>
          <span className="sk-ligne__nom">{m.natureMarchandise || "Lot sans marchandise"}</span>
        </button>
        <span className="sk-ligne__tiers">
          <b>{coteRenseigne(m, "achat") ? m.fournisseur || "Fournisseur ?" : "Achat à saisir"}</b>
          <small>achat</small>
        </span>
        <span className="sk-ligne__tiers">
          <b>{coteRenseigne(m, "vente") ? m.client || "Client ?" : "Pas encore vendu"}</b>
          <small>vente</small>
        </span>
        <p className="sk-ligne__etat">
          {b.ecart !== null && Math.abs(b.ecart) > 0.0005 && <span className="sk-tampon">Écart {b.ecart > 0 ? "+" : ""}{fmtQuantiteUnite(b.ecart, b.unite)}</span>}
          {manques.length ? (
            <button type="button" className="sk-manque" onClick={() => completer(manques[0])}>
              <AlertTriangle aria-hidden="true" />
              <span>
                {manques[0].libelle}
                {manques.length > 1 && <span className="sk-manque__suite">, et {manques.length - 1} autre{manques.length > 2 ? "s" : ""}</span>}
              </span>
            </button>
          ) : margeLigne !== null ? (
            <span className="sk-ligne__ok"><Check aria-hidden="true" />Marge {margeLigne > 0 ? "+" : ""}{fmtMontant(margeLigne)} {p.base}</span>
          ) : b.achat && !b.vente ? (
            <span className="efq-doux">En stock : {fmtQuantiteUnite(b.achat.quantite, b.unite || "u.")}</span>
          ) : (
            <span className="sk-ligne__ok"><Check aria-hidden="true" />Complet</span>
          )}
          {numeroVente && !saisieNumero && (
            <button type="button" className="efq-b is-petit is-plein" onClick={() => setSaisieNumero(true)}>
              Saisir
            </button>
          )}
        </p>
        {saisieNumero && (
          <form
            className="sk-ligne__numero"
            onSubmit={(e) => {
              e.preventDefault();
              void enregistrerNumero();
            }}
          >
            <input autoFocus aria-label="N° de facture de vente" placeholder="N° de facture de vente" value={numero} onChange={(e) => setNumero(e.target.value)} />
            <button type="submit" className="efq-b is-petit is-plein" disabled={envoi || !numero.trim()}>
              {envoi ? "Un instant…" : "Enregistrer"}
            </button>
            <button type="button" className="efq-b is-petit" onClick={() => setSaisieNumero(false)}>
              Annuler
            </button>
            {m.client && <small>la vente rejoint seule la fiche de {m.client} dans le suivi devise</small>}
          </form>
        )}
      </li>
    );

  return (
    <li ref={racine} id={`lot-${m.id}`} className={cn("sk-fiche", "is-ouverte", manques.length > 0 && "is-a-completer", p.nouveau && "is-nouveau")}>
      <button type="button" className="sk-fiche__tete" aria-expanded={ouverte} onClick={() => p.onOuvrir(!ouverte)}>
        <span className="sk-fiche__titre">
          <span className="sk-fiche__meta">
            <small>{[date ? formatDate(date) : null, m.venteNumFacture || m.achatNumFacture].filter(Boolean).join(", ") || "Sans date ni numéro"}</small>
            {b.ecart !== null && Math.abs(b.ecart) > 0.0005 && <span className="sk-tampon">Écart {b.ecart > 0 ? "+" : ""}{fmtQuantiteUnite(b.ecart, b.unite)}</span>}
          </span>
          <b>{m.natureMarchandise || "Lot sans marchandise"}</b>
        </span>
        <ChevronDown className="sk-fiche__fleche" aria-hidden="true" />
      </button>

      <ol className={cn("sk-cases", cotesVues.length === 2 && "is-deux")} aria-label={cotesVues.length === 2 ? "Vente, achat" : "Vente, achat, douane"}>
        {cotesVues.map((c) => {
          const present = coteRenseigne(m, c);
          const faute = manques.some((x) => x.cote === c) || (c === "achat" && !present && coteRenseigne(m, "vente"));
          const Icone = ICONE[c];
          return (
            <li key={c} className={!present ? "is-vide" : faute ? "is-faute" : "is-ok"}>
              <Icone aria-hidden="true" />
              <span>
                <b>{NOM_COTE[c]}</b>
                <small>{!present ? (c === "vente" ? "Pas encore vendu" : c === "douane" ? "Aucune déclaration" : "À saisir") : c === "douane" ? m.douaneNumDeclaration || "Sans n°" : c === "achat" ? m.fournisseur || "Fournisseur ?" : m.client || "Client ?"}</small>
              </span>
            </li>
          );
        })}
      </ol>

      {ouverte && (
        <div className="sk-ouverte">
          {manques.length > 0 && (
            <ul className="sk-manques" aria-label="À compléter">
              {manques.map((x) => (
                <li key={x.cle}>
                  <button type="button" onClick={() => completer(x)}>
                    <AlertTriangle aria-hidden="true" />
                    {x.libelle}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="sk-ouverte__barre">
            <div className="ef2-choix" role="group" aria-label="Contenu du lot">
              {([["lot", "Le lot"], ["pieces", "Les pièces"], ["argent", "L'argent"]] as const).map(([k, t]) => (
                <button key={k} type="button" aria-pressed={vue === k} onClick={() => (setVue(k), setEdition(null), setPieceVoulue(null))}>
                  {t}
                </button>
              ))}
            </div>
            <span className="sk-reste-place" />
            {edition === null && (
              <button type="button" className="efq-b is-petit" onClick={() => (setVue("lot"), setEdition("tout"))}>
                <Pencil aria-hidden="true" />
                Tout modifier
              </button>
            )}
            <MenuEtats
              libelle={`Plus d'actions sur le lot ${m.natureMarchandise}`}
              choix={[
                LIEN_APUREMENT_TVA && m.achatDate ? { libelle: "Voir dans l'apurement TVA", icone: Receipt, onChoisir: () => p.onApurement(m) } : null,
                ...(["achat", "vente", "douane"] as const).map((c) => coteRenseigne(m, c) && { libelle: `Supprimer ${c === "douane" ? "la déclaration" : c === "achat" ? "l'achat" : "la vente"}`, icone: Trash2, rouge: true, onChoisir: () => p.onRetirerCote(m, c) }),
                { libelle: "Supprimer le lot", icone: Trash2, rouge: true, onChoisir: () => p.onSupprimer(m) },
              ]}
            />
          </div>

          {vue === "lot" &&
            (edition ? (
              <EditeurLot
                depart={versSaisie(m)}
                portee={edition}
                societeId={p.societeId}
                titre={edition === "tout" ? "Modifier le lot" : `Modifier ${edition === "douane" ? "la déclaration" : edition === "achat" ? "l'achat" : "la vente"}`}
                onAnnuler={() => setEdition(null)}
                onEnregistrer={async (saisie) => {
                  await p.onEnregistrer(m, saisie);
                  setEdition(null);
                }}
              />
            ) : (
              <>
                <div className={cn("sk-trois", cotesVues.length === 2 && "is-deux")}>
                  {cotesVues.map((c) => (
                    <Cote key={c} m={m} cote={c} reglement={c === "achat" ? p.reglement : undefined} onModifier={() => setEdition(c)} onVoirPiece={() => (setPieceVoulue(c), setVue("pieces"))} />
                  ))}
                </div>
                {!douanePresente && (
                  <button type="button" className="efq-b is-petit sk-voir-douane" aria-expanded={voirDouane} onClick={() => setVoirDouane((v) => !v)}>
                    <Ship aria-hidden="true" />
                    {voirDouane ? "Masquer la douane" : "Afficher la douane"}
                  </button>
                )}
                {m.note && <p className="sk-note">{m.note}</p>}
                <Bilan m={m} base={p.base} />
              </>
            ))}

          {vue === "pieces" && <Pieces key={pieceVoulue ?? "toutes"} m={m} initiale={pieceVoulue} classing={p.classing} onClasser={(c) => p.onClasser(m, c)} />}
          {vue === "argent" && <Circuit mouvementId={m.id} societeId={p.societeId} />}
        </div>
      )}
    </li>
  );
}

/** Marge en dollars : seulement si les deux factures ont un cours en dollars (dollar, ou tableau en dollars) ; sinon null, jamais
 * de montant tiré du tableau en dinars. */
function margeUsd(m: StockMouvement): number | null {
  const sansCours = (devise: string, coursUsd: number | undefined) => devise.trim().toUpperCase() !== "USD" && !coursUsd;
  if (!m.achatLignes.length || !m.venteLignes.length || sansCours(m.achatDevise, m.achatCoursUsd) || sansCours(m.venteDevise, m.venteCoursUsd)) return null;
  return montantCote(m.venteLignes, m.venteCoursUsd, "USD", changeDe(m, "vente")) - montantCote(m.achatLignes, m.achatCoursUsd, "USD", changeDe(m, "achat"));
}

/** Marge dans la monnaie choisie (En TND / En USD), chacune avec son propre tableau de cours. */
const margeEn = (m: StockMouvement, base: "TND" | "USD", margeTnd: number | null) => (base === "USD" ? margeUsd(m) : margeTnd);

function Cote({ m, cote, reglement, onModifier, onVoirPiece }: { m: StockMouvement; cote: CoteMouvement; reglement?: StatutFacture; onModifier: () => void; onVoirPiece: () => void }) {
  const Icone = ICONE[cote];
  const tables = useTables();
  const present = coteRenseigne(m, cote);
  if (!present) {
    return (
      <section className="sk-cote is-vide" aria-label={PIECE_COTE[cote]}>
        <h4><Icone aria-hidden="true" />{NOM_COTE[cote]}</h4>
        <p>{cote === "vente" ? "Pas encore vendu." : cote === "douane" ? "Aucune déclaration." : "Achat à saisir."}</p>
        <button type="button" className="efq-b is-petit" onClick={onModifier}>
          {cote === "douane" ? "Ajouter la déclaration" : cote === "vente" ? "Saisir la vente" : "Saisir l'achat"}
        </button>
      </section>
    );
  }
  const modifier = (
    <button type="button" className="efq-menu__bouton" aria-label={`Modifier ${cote === "douane" ? "la déclaration" : cote === "achat" ? "l'achat" : "la vente"}`} onClick={onModifier}>
      <Pencil aria-hidden="true" />
    </button>
  );
  if (cote === "douane") {
    return (
      <section className="sk-cote" aria-label={PIECE_COTE.douane}>
        <h4><Icone aria-hidden="true" />Douane{modifier}</h4>
        <dl className="sk-dl">
          <div><dt>Déclaration</dt><dd>{m.douaneNumDeclaration || "–"}{m.douaneTypeDeclaration && <small> type {m.douaneTypeDeclaration}</small>}</dd></div>
          <div><dt>Date</dt><dd>{m.douaneDate ? formatDate(m.douaneDate) : "–"}</dd></div>
          <div><dt>Taux de change</dt><dd>{m.douaneTauxChange ? m.douaneTauxChange.toLocaleString("fr-FR", { maximumFractionDigits: 5 }) : "–"}</dd></div>
          <div><dt>Valeur en douane</dt><dd>{m.douaneValeurTnd ? `${fmtMontant(m.douaneValeurTnd)} TND` : "–"}</dd></div>
          <div><dt>PTFN</dt><dd>{m.douanePtfn ? `${fmtMontant(m.douanePtfn)} TND` : "–"}</dd></div>
          {(m.douaneExportateur || m.douaneImportateur) && <div><dt>Exportateur → importateur</dt><dd>{m.douaneExportateur || "?"} → {m.douaneImportateur || "?"}</dd></div>}
        </dl>
        <PieceEtat m={m} cote="douane" onVoir={onVoirPiece} onJoindre={onModifier} />
      </section>
    );
  }
  const a = cote === "achat";
  const lignes = a ? m.achatLignes : m.venteLignes;
  const devise = (a ? m.achatDevise : m.venteDevise) || "TND";
  const cours = a ? m.achatCours : m.venteCours;
  const origine = origineCours(devise, a ? m.achatDate : m.venteDate, cours, m.douaneTauxChange, tables);
  const change = changeDe(m, cote);
  const totalDevise = totauxCote(lignes, undefined, change).montantDevise;
  const r = reglement ? REGLEMENT[reglement] : null;
  return (
    <section className="sk-cote" aria-label={PIECE_COTE[cote]}>
      <h4><Icone aria-hidden="true" />{NOM_COTE[cote]}{r && <span className={cn("efq-ton", r.ton)}>{r.texte}</span>}{modifier}</h4>
      <dl className="sk-dl">
        <div><dt>{a ? "Fournisseur" : "Client"}</dt><dd>{(a ? m.fournisseur : m.client) || "–"}</dd></div>
        <div><dt>Facture</dt><dd>{(a ? m.achatNumFacture : m.venteNumFacture) || "–"}{(a ? m.achatDate : m.venteDate) && <small> du {formatDate((a ? m.achatDate : m.venteDate) as string)}</small>}</dd></div>
        {/* Le cours n'est affiché que s'il vient de la facture ; pris à la douane ou au tableau « Cours de change », il reste dans le Récapitulatif. */}
        {devise === "TND" ? <div><dt>Devise</dt><dd>Dinars</dd></div>
          : !cours ? <div><dt>Devise, cours</dt><dd><span className="efq-ton is-ambre">{devise}, cours manquant</span></dd></div>
          : origine === "facture" ? <div><dt>Devise, cours</dt><dd>{devise}, {cours.toLocaleString("fr-FR", { maximumFractionDigits: 5 })}</dd></div>
          : <div><dt>Devise</dt><dd>{devise}</dd></div>}
        {/* Seulement ce qui est lu sur la facture, dans sa devise : les conversions (dinars, dollars) sont dans le Récapitulatif. */}
        <div><dt>Total {devise}</dt><dd><b>{totalDevise ? fmtMontant(totalDevise) : "–"}</b></dd></div>
      </dl>
      <Produits lignes={lignes} devise={devise} change={change} />
      <PieceEtat m={m} cote={cote} onVoir={onVoirPiece} onJoindre={onModifier} />
    </section>
  );
}

function Produits({ lignes, devise, change }: { lignes: StockLigne[]; devise: string; change: ReturnType<typeof changeDe> }) {
  if (lignes.length === 0) return <p className="efq-doux">Aucun produit.</p>;
  const unite = uniteCommune(lignes);
  const t = totauxCote(lignes, undefined, change);
  return (
    <div className="sk-defile">
      <table className="sk-produits">
        <thead>
          <tr><th scope="col">Produit</th><th scope="col" className="is-n">Qté</th><th scope="col" className="is-n">P.U. {devise}</th><th scope="col" className="is-n">Montant {devise}</th></tr>
        </thead>
        <tbody>
          {lignes.map((l, i) => (
            <tr key={l.id ?? i}>
              <th scope="row">{l.designation || "(sans désignation)"}</th>
              <td className="is-n" data-libelle="Qté">{fmtQuantiteUnite(l.quantite, l.unite ?? "")}</td>
              <td className="is-n" data-libelle={`P.U. ${devise}`}>{l.prixUnitaire ? l.prixUnitaire.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 5 }) : "–"}</td>
              <td className="is-n" data-libelle={`Montant ${devise}`}>{l.montantDevise ? fmtMontant(l.montantDevise) : "–"}</td>
            </tr>
          ))}
        </tbody>
        {lignes.length > 1 && (
          <tfoot>
            <tr><th scope="row">Total</th><td className="is-n" data-libelle="Qté">{fmtQuantiteUnite(t.quantite, unite)}</td><td className="sk-produits__vide" /><td className="is-n" data-libelle={`Montant ${devise}`}>{t.montantDevise ? fmtMontant(t.montantDevise) : "–"}</td></tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

/** La pièce d'un côté : un clic l'affiche (onglet des pièces) ; absente, un clic ouvre la saisie pour la joindre. */
function PieceEtat({ m, cote, onVoir, onJoindre }: { m: StockMouvement; cote: CoteMouvement; onVoir: () => void; onJoindre: () => void }) {
  return docDe(m, cote) ? (
    <button type="button" className="sk-piece-etat" onClick={onVoir} aria-label={`Voir la pièce jointe : ${PIECE_COTE[cote]}`}>
      <FileText aria-hidden="true" />Pièce jointe
    </button>
  ) : (
    <button type="button" className="sk-piece-etat is-manque" onClick={onJoindre}>
      <FileText aria-hidden="true" />Pièce à joindre
    </button>
  );
}

function Bilan({ m, base }: { m: StockMouvement; base: "TND" | "USD" }) {
  const b = bilanLot(m);
  const u = b.unite || "u.";
  const marge = margeEn(m, base, b.marge);
  return (
    <dl className="sk-bilan" aria-label="Bilan du lot">
      <div><dt>Acheté</dt><dd>{b.achat ? fmtQuantiteUnite(b.achat.quantite, u) : "–"}</dd></div>
      <div><dt>Vendu</dt><dd>{b.vente ? fmtQuantiteUnite(b.vente.quantite, u) : "–"}</dd></div>
      <div className={b.ecart !== null && Math.abs(b.ecart) > 0.0005 ? "is-alerte" : ""}>
        <dt>Écart achat − vente</dt>
        <dd>{b.ecart === null ? "–" : Math.abs(b.ecart) < 0.0005 ? "Soldé" : `${b.ecart > 0 ? "+" : ""}${fmtQuantite(b.ecart)} ${u}`}</dd>
      </div>
      <div className={marge !== null && marge < 0 ? "is-alerte" : ""}>
        <dt>Marge</dt>
        <dd>{marge === null ? "–" : `${marge > 0 ? "+" : ""}${fmtMontant(marge)} ${base}`}</dd>
      </div>
    </dl>
  );
}

function Pieces({ m, initiale, classing, onClasser }: { m: StockMouvement; initiale?: CoteMouvement | null; classing: string | null; onClasser: (c: CoteMouvement) => void }) {
  const dispo = (["achat", "vente", "douane"] as const).filter((c) => docDe(m, c));
  const [c, setC] = useState<CoteMouvement | null>(initiale && docDe(m, initiale) ? initiale : (dispo[0] ?? null));
  if (!c) return <p className="ef5-vide">Aucune pièce jointe à ce lot. Joignez-la en modifiant l'achat, la vente ou la déclaration.</p>;
  const enCours = classing === `${m.id}-${c}`;
  return (
    <div className="sk-pieces">
      <div className="sk-ouverte__barre">
        <div className="ef2-choix" role="group" aria-label="Pièce affichée">
          {(["achat", "vente", "douane"] as const).map((x) => (
            <button key={x} type="button" aria-pressed={c === x} disabled={!docDe(m, x)} onClick={() => setC(x)}>
              {NOM_COTE[x]}
            </button>
          ))}
        </div>
        <span className="sk-reste-place" />
        <button type="button" className="efq-b is-petit" disabled={enCours} onClick={() => onClasser(c)}>
          {enCours ? <Loader2 className="sk-tourne" aria-hidden="true" /> : <FolderInput aria-hidden="true" />}
          Classer dans Structuration
        </button>
      </div>
      <Document dataUrl={docDe(m, c) as string} titre={PIECE_COTE[c]} />
    </div>
  );
}
