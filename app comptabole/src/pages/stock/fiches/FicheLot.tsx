import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowRight, Check, FileText, FolderInput, Loader2, Pencil, Receipt, Ship, ShoppingCart, Trash2, Truck, type LucideIcon,
  Plus,
} from "lucide-react";
import { origineCours } from "@/lib/coursStock";
import type { StatutFacture } from "@/lib/fournisseurs";
import { coteRenseigne, mouvementVide, type CoteMouvement } from "@/lib/stockLot";
import { changeDe, fmtMontant, fmtQuantite, fmtQuantiteUnite, totauxCote } from "@/lib/stockRecap";
import { bilanLot, manquesLot, margeUsd, nomDuLot, sansCoursUsd, NOM_COTE, PIECE_COTE, versSaisie, type Manque } from "@/lib/stock/fiches";
import { cn, formatDate } from "@/lib/utils";
import type { StockMouvementInput } from "@/store/stock";
import type { StockLigne, StockMouvement } from "@/types";
import { Circuit, Document } from "./pieces";
import { Replis, TableAchats, VenteResume } from "./Achats";
import { EditeurLot, useTables } from "./saisie";

/* Une fiche de lot (docs/stock-fiches.md) : achat, douane, vente en trois cases ; ce qui manque au pied ; la fiche s'ouvre sur place. */

const ICONE: Record<CoteMouvement, LucideIcon> = { achat: ShoppingCart, douane: Ship, vente: Truck };
const docDe = (m: StockMouvement, c: CoteMouvement) => (c === "achat" ? m.achatDocDataUrl : c === "vente" ? m.venteDocDataUrl : m.douaneDocDataUrl);
/** « Voir dans l'apurement TVA » masqué tant que l'apurement TVA n'est pas testé et complété (22/12/2026) ; repasser à true pour le rétablir. */
const LIEN_APUREMENT_TVA = false;
/** Onglet « L'argent » (circuit des règlements d'un lot) masqué à la demande du 29/12/2026 ; repasser à true pour le rétablir. */
const ONGLET_ARGENT: boolean = false;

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
  /** Statut de paiement de chaque facture d'achat (lot à plusieurs achats). */
  reglements: ReadonlyMap<string, StatutFacture>;
  onAjouterAchat: (saisie: StockMouvementInput) => Promise<void>;
}

type Vue = "lot" | "pieces" | "argent";

/** Ce qui manque, dit comme une action. */
const aFaire = (x: Manque) => x.libelle.replace(/^Pièce (.+) à joindre$/, "Joindre les documents : $1").replace(/^Achat à saisir$/, "Saisir l'achat");

export function FicheLot(p: FicheLotProps) {
  const { m, ouverte, doublons } = p;
  const manques = manquesLot(m, doublons, p.base);
  const b = bilanLot(m);
  const margeLigne = margeEn(m, p.base, b.marge);
  const racine = useRef<HTMLLIElement>(null);
  const [vue, setVue] = useState<Vue>("lot");
  // Vente, puis achat ; la douane tient en une ligne, son détail s'ouvre à la demande.
  const douanePresente = coteRenseigne(m, "douane");
  const [voirDouane, setVoirDouane] = useState(false);
  // « lot » : l'éditeur complet d'un lot à plusieurs achats, ouvert depuis ses replis.
  const [edition, setEdition] = useState<CoteMouvement | "tout" | "lot" | null>(null);
  // La facture d'achat rattachée en cours de saisie (« nouveau » : une facture de plus).
  const [achatSaisi, setAchatSaisi] = useState<StockMouvement | "nouveau" | null>(null);
  // Le lot tel qu'il est enregistré : m réunit les achats pour l'affichage et ne s'enregistre jamais.
  const brut = m.brut ?? m;
  // « Pièce jointe » d'un côté : ouvre l'onglet des pièces sur ce document.
  const [pieceVoulue, setPieceVoulue] = useState<CoteMouvement | null>(null);
  const [saisieNumero, setSaisieNumero] = useState(false);
  const [numero, setNumero] = useState("");
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    if (!ouverte) {
      setEdition(null);
      setAchatSaisi(null);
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
    setAchatSaisi(null);
    const rattache = x.mouvementId ? m.achats?.find((a) => a.id === x.mouvementId) : undefined;
    if (rattache) {
      setEdition(null);
      setAchatSaisi(rattache);
    } else if (x.cle === "couverture") {
      setEdition(null);
      setAchatSaisi("nouveau");
    } else setEdition(x.cote ?? (m.achats ? "lot" : "tout"));
  };

  /** Une facture d'achat de ce lot : la sienne se modifie sur le lot, les autres sur leur propre écriture. */
  const modifierAchat = (a: StockMouvement) => (a.id === brut.id ? (setAchatSaisi(null), setEdition("achat")) : (setEdition(null), setAchatSaisi(a)));
  const retirerAchat = (a: StockMouvement) => (a.id === brut.id ? p.onRetirerCote(brut, "achat") : p.onSupprimer(a));
  const ajouterAchat = () => {
    setVue("lot");
    if (!coteRenseigne(brut, "achat")) return setEdition("achat");
    setEdition(null);
    setAchatSaisi("nouveau");
  };
  const nouvelAchat = (): StockMouvementInput => {
    const dernier = m.achats?.[m.achats.length - 1] ?? brut;
    const ligne = m.venteLignes[0] ?? dernier.achatLignes[0];
    return {
      ...mouvementVide(p.societeId),
      lotId: brut.id,
      natureMarchandise: brut.natureMarchandise,
      achatDevise: dernier.achatDevise || brut.venteDevise,
      achatLignes: [{ designation: ligne?.designation ?? "", quantite: 0, prixUnitaire: 0, montantDevise: 0, montantTnd: 0, unite: ligne?.unite ?? "" }],
    };
  };
  // La date affichée en tête du lot est celle de la vente (comme le n° de facture), à défaut celle de l'achat puis de la douane.
  const date = m.venteDate ?? m.achatDate ?? m.douaneDate;

  const numeroVente = manques[0]?.cle === "numero-vente" && Boolean(p.onNumeroVente);
  async function enregistrerNumero() {
    if (!numero.trim() || !p.onNumeroVente) return;
    setEnvoi(true);
    try {
      await p.onNumeroVente(brut, numero.trim());
      setSaisieNumero(false);
      setNumero("");
    } finally {
      setEnvoi(false);
    }
  }

  // Reste en stock : acheté moins vendu ; sans vente, tout ce qui a été acheté.
  const reste = b.ecart !== null ? b.ecart : b.achat && !b.vente ? b.achat.quantite : null;
  const cellule = (libelle: string, valeur: string, classe?: string, vide = "non saisi") => (
    <span className={cn("sk-cellule", classe)}>
      <small>{libelle} </small>
      {valeur ? <b>{valeur}</b> : <em>{vide}</em>}
    </span>
  );

  const fournisseur = coteRenseigne(m, "achat") ? m.fournisseur : "";
  const client = coteRenseigne(m, "vente") ? m.client : "";
  const tiers = fournisseur && client ? `${fournisseur} → ${client}` : fournisseur ? `Fournisseur : ${fournisseur}` : client ? `Client : ${client}` : "";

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
            <b>{m.venteNumFacture || m.achatNumFacture || "Sans n°"}</b>
            <small>{date ? formatDate(date) : "Sans date"}</small>
          </span>
          <span className="sk-ligne__qui">
            <span className="sk-ligne__nom">{nomDuLot(m) || "Lot sans marchandise"}</span>
            <span className="sk-ligne__tiers">{tiers}</span>
          </span>
        </button>
        {cellule("Quantité achetée", b.achat ? fmtQuantiteUnite(b.achat.quantite, b.unite || "u.") : "", "is-n", "–")}
        {cellule("Quantité vendue", b.vente ? fmtQuantiteUnite(b.vente.quantite, b.unite || "u.") : "", "is-n", "non vendu")}
        {cellule("Reste en stock", reste === null ? "" : fmtQuantiteUnite(reste, b.unite || "u."), cn("is-n is-reste", reste !== null && reste < 0 && "is-negatif"), "–")}
        <p className="sk-ligne__etat">
          {manques.length ? (
            <button type="button" className="sk-manque" onClick={() => completer(manques[0])}>
              <AlertTriangle aria-hidden="true" />
              <span>{manques.map(aFaire).join(" ; ")}</span>
            </button>
          ) : (
            <span className="sk-ligne__ok">
              <Check aria-hidden="true" />
              {margeLigne !== null ? `Complet · Marge ${margeLigne > 0 ? "+" : ""}${fmtMontant(margeLigne)} ${p.base}` : b.achat && !b.vente ? "Pas encore vendu" : "Complet"}
            </span>
          )}
          {numeroVente && !saisieNumero && (
            <button type="button" className="efq-b is-petit is-plein" onClick={() => setSaisieNumero(true)}>
              Saisir
            </button>
          )}
        </p>
        <button type="button" className="efq-b is-petit sk-ligne__ouvrir" onClick={() => p.onOuvrir(true)}>
          Ouvrir
        </button>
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

  // Pendant la saisie, la fiche ne montre que le formulaire : ni rappel, ni onglets, ni suppressions.
  const enSaisie = vue === "lot" && (edition !== null || achatSaisi !== null);
  const fermerSaisie = () => (setEdition(null), setAchatSaisi(null));

  return (
    <li ref={racine} id={`lot-${m.id}`} className={cn("sk-fiche", "is-ouverte", manques.length > 0 && "is-a-completer", p.nouveau && "is-nouveau")}>
      {ouverte && (
        <div className="sk-ouverte">
          <header className="sd-haut">
            <div className="sd-haut__titre">
              <h1>{m.venteNumFacture || m.achatNumFacture ? `Facture ${m.venteNumFacture || m.achatNumFacture}` : "Lot sans numéro"}{date ? ` du ${formatDate(date)}` : ""}</h1>
              <p>{nomDuLot(m) || "Lot sans marchandise"}</p>
            </div>
            {!enSaisie && (
              <div className="sd-haut__gestes">
                <button type="button" className="efq-b" onClick={() => (setVue("lot"), setEdition("tout"))}>
                  <Pencil aria-hidden="true" />
                  Tout modifier
                </button>
                {LIEN_APUREMENT_TVA && m.achatDate && (
                  <button type="button" className="efq-b" onClick={() => p.onApurement(brut)}>
                    <Receipt aria-hidden="true" />
                    Voir dans l'apurement TVA
                  </button>
                )}
                <button type="button" className="efq-b sk-rouge" onClick={() => p.onSupprimer(brut)}>
                  <Trash2 aria-hidden="true" />
                  Supprimer le lot
                </button>
              </div>
            )}
          </header>
          {!enSaisie && manques.length > 0 && (
            <ul className="sk-manques" aria-label="À compléter">
              <li className="sk-manques__titre" aria-hidden="true">
                <AlertTriangle />
                <span>À faire <small>{manques.length > 1 ? `${manques.length} actions` : "1 action"}</small></span>
              </li>
              {manques.map((x) => (
                <li key={x.cle}>
                  <button type="button" className="efq-b is-petit" onClick={() => completer(x)}>
                    {aFaire(x)}
                    <ArrowRight aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!enSaisie && <div className="sk-ouverte__barre">
            <div className="sk-seg" role="group" aria-label="Contenu du lot">
              {([["lot", "Le lot"], ["pieces", "Les pièces"], ["argent", "L'argent"]] as const).filter(([k]) => k !== "argent" || ONGLET_ARGENT).map(([k, t]) => (
                <button key={k} type="button" aria-pressed={vue === k} onClick={() => (setVue(k), fermerSaisie(), setPieceVoulue(null))}>
                  {t}
                </button>
              ))}
            </div>
          </div>}

          {vue === "lot" &&
            (achatSaisi ? (
              <EditeurLot
                key={achatSaisi === "nouveau" ? "nouveau" : achatSaisi.id}
                depart={achatSaisi === "nouveau" ? nouvelAchat() : versSaisie(achatSaisi)}
                portee="achat"
                societeId={p.societeId}
                titre={achatSaisi === "nouveau" ? "Ajouter une facture d'achat" : `Modifier la facture d'achat ${achatSaisi.achatNumFacture}`}
                onAnnuler={fermerSaisie}
                onEnregistrer={async (saisie) => {
                  if (achatSaisi !== "nouveau") await p.onEnregistrer(achatSaisi, saisie);
                  else {
                    if (!saisie.fournisseur.trim() && !saisie.achatNumFacture.trim() && !saisie.achatLignes.some((l) => l.quantite || l.montantDevise)) {
                      toast.error("Indiquez au moins le fournisseur, le numéro ou la quantité de la facture.");
                      return;
                    }
                    await p.onAjouterAchat(saisie);
                  }
                  setAchatSaisi(null);
                }}
              />
            ) : edition === "tout" && m.achats ? (
              <Replis m={m} onLot={() => setEdition("lot")} onVente={() => setEdition("vente")} onAchat={modifierAchat} onRetirer={retirerAchat} onAjouter={ajouterAchat} onDouane={() => setEdition("douane")} onFermer={fermerSaisie} />
            ) : edition ? (
              <EditeurLot
                depart={versSaisie(brut)}
                portee={edition === "lot" ? "tout" : edition}
                societeId={p.societeId}
                titre={edition === "tout" || edition === "lot" ? "Modifier le lot" : `Modifier ${edition === "douane" ? "la déclaration" : edition === "achat" ? "l'achat" : "la vente"}`}
                onAnnuler={fermerSaisie}
                onEnregistrer={async (saisie) => {
                  await p.onEnregistrer(brut, saisie);
                  setEdition(null);
                }}
              />
            ) : (
              <>
                {m.achats ? (
                  <>
                    <VenteResume m={brut} base={p.base} onModifier={() => setEdition("vente")} onSupprimer={coteRenseigne(brut, "vente") ? () => p.onRetirerCote(brut, "vente") : undefined} onVoirPiece={() => (setPieceVoulue("vente"), setVue("pieces"))} />
                    <TableAchats m={m} base={p.base} reglements={p.reglements} onAjouter={ajouterAchat} onModifier={modifierAchat} onRetirer={retirerAchat} />
                  </>
                ) : (
                  <>
                    <div className="sk-compare">
                      <div className="sk-compare__libelles" aria-hidden="true">
                        {["", "Client ou fournisseur", "N° de facture", "Date", "Quantité × prix", "Montant total", "Cours de change", "Document"].map((t, i) => <span key={i}>{t}</span>)}
                      </div>
                      {(["vente", "achat"] as const).map((c) => (
                        <Cote
                          key={c}
                          m={m}
                          cote={c}
                          base={p.base}
                          reglement={c === "achat" ? p.reglement : undefined}
                          onModifier={() => setEdition(c)}
                          onSupprimer={coteRenseigne(brut, c) ? () => p.onRetirerCote(brut, c) : undefined}
                          onAjouterAchat={c === "achat" && coteRenseigne(m, "achat") ? ajouterAchat : undefined}
                          onVoirPiece={() => (setPieceVoulue(c), setVue("pieces"))}
                        />
                      ))}
                    </div>
                  </>
                )}
                <div className={cn("sk-douane", !douanePresente && "is-vide")}>
                  <Ship aria-hidden="true" />
                  <p>
                    <b>Douane</b>
                    {douanePresente
                      ? `Déclaration ${m.douaneNumDeclaration || "sans numéro"}${m.douaneDate ? ` du ${formatDate(m.douaneDate)}` : ""}`
                      : "Aucune déclaration saisie pour ce lot."}
                  </p>
                  {douanePresente ? (
                    <button type="button" className="efq-b is-petit" aria-expanded={voirDouane} onClick={() => setVoirDouane((v) => !v)}>
                      {voirDouane ? "Masquer le détail" : "Voir le détail"}
                    </button>
                  ) : (
                    <button type="button" className="efq-b is-petit" onClick={() => setEdition("douane")}>
                      Ajouter la déclaration
                    </button>
                  )}
                  {douanePresente && (
                    <button type="button" className="efq-b is-petit sk-rouge" onClick={() => p.onRetirerCote(brut, "douane")}>
                      Supprimer la déclaration
                    </button>
                  )}
                  {douanePresente && voirDouane && <Cote m={m} cote="douane" base={p.base} onModifier={() => setEdition("douane")} onVoirPiece={() => (setPieceVoulue("douane"), setVue("pieces"))} />}
                </div>
                {m.note && <p className="sk-note">{m.note}</p>}
                <h4 className="sk-resultat">Résultat du lot</h4>
                <Bilan m={m} base={p.base} />
              </>
            ))}

          {vue === "pieces" && <Pieces key={pieceVoulue ?? "toutes"} m={brut} initiale={pieceVoulue} classing={p.classing} onClasser={(c) => p.onClasser(brut, c)} />}
          {vue === "argent" && <Circuit mouvementId={m.id} societeId={p.societeId} />}
        </div>
      )}
    </li>
  );
}

/** Marge dans la monnaie choisie (En TND / En USD), chacune avec son propre tableau de cours. */
const margeEn = (m: StockMouvement, base: "TND" | "USD", margeTnd: number | null) => (base === "USD" ? margeUsd(m) : margeTnd);

function Cote({ m, cote, base, reglement, onModifier, onSupprimer, onAjouterAchat, onVoirPiece }: { m: StockMouvement; cote: CoteMouvement; base: "TND" | "USD"; reglement?: StatutFacture; onModifier: () => void; onSupprimer?: () => void; onAjouterAchat?: () => void; onVoirPiece: () => void }) {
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
    <button type="button" className="efq-b is-petit" aria-label={`Modifier ${cote === "douane" ? "la déclaration" : cote === "achat" ? "l'achat" : "la vente"}`} onClick={onModifier}>
      Modifier
    </button>
  );
  if (cote === "douane") {
    return (
      <section className="sk-cote" aria-label={PIECE_COTE.douane}>
        <dl className="sk-dl">
          {m.douaneTypeDeclaration && <div><dt>Type de déclaration</dt><dd>{m.douaneTypeDeclaration}</dd></div>}
          <div><dt>Taux de change</dt><dd>{m.douaneTauxChange ? m.douaneTauxChange.toLocaleString("fr-FR", { maximumFractionDigits: 5 }) : "–"}</dd></div>
          <div><dt>Valeur en douane</dt><dd>{m.douaneValeurTnd ? `${fmtMontant(m.douaneValeurTnd)} TND` : "–"}</dd></div>
          <div><dt>PTFN</dt><dd>{m.douanePtfn ? `${fmtMontant(m.douanePtfn)} TND` : "–"}</dd></div>
          {(m.douaneExportateur || m.douaneImportateur) && <div><dt>Exportateur → importateur</dt><dd>{m.douaneExportateur || "?"} → {m.douaneImportateur || "?"}</dd></div>}
        </dl>
        <div className="sk-douane__pied">
          <PieceEtat m={m} cote="douane" onVoir={onVoirPiece} onJoindre={onModifier} />
          <button type="button" className="sk-piece-etat" aria-label="Modifier la déclaration" onClick={onModifier}>
            <Pencil aria-hidden="true" />Modifier
          </button>
        </div>
      </section>
    );
  }
  const a = cote === "achat";
  const lignes = a ? m.achatLignes : m.venteLignes;
  const devise = (a ? m.achatDevise : m.venteDevise) || "TND";
  const cours = a ? m.achatCours : m.venteCours;
  const origine = origineCours(devise, a ? m.achatDate : m.venteDate, cours, m.douaneTauxChange, tables);
  const change = changeDe(m, cote);
  const r = reglement ? REGLEMENT[reglement] : null;
  const numero = (a ? m.achatNumFacture : m.venteNumFacture) || "sans numéro";
  const jour = a ? m.achatDate : m.venteDate;
  const t = totauxCote(lignes, undefined, change);
  // Le cours n'est dit que s'il vient de la facture ; en USD, seulement son absence (il vient du tableau en dollars).
  const absent = base === "USD" ? (sansCoursUsd(devise, a ? m.achatCoursUsd : m.venteCoursUsd) ? "Cours en dollars manquant" : "") : devise !== "TND" && !cours ? `Cours ${devise} manquant` : "";
  const coursLu = base !== "USD" && devise !== "TND" && cours && origine === "facture" ? `${cours.toLocaleString("fr-FR", { maximumFractionDigits: 5 })}, lu sur la facture` : devise === "TND" ? "Facture en dinars" : "Pas écrit sur la facture";
  // Une ligne par rangée du tableau : le libellé n'est affiché ici que sur téléphone (sur ordinateur, la colonne de gauche le porte).
  const rang = (libelle: string, valeur: React.ReactNode, classe?: string) => (
    <div className={cn("sk-rang", classe)}>
      <small>{libelle}</small>
      <div>{valeur}</div>
    </div>
  );
  return (
    <section className="sk-cote" aria-label={PIECE_COTE[cote]}>
      <h4><Icone aria-hidden="true" />{NOM_COTE[cote]}{r && <span className={cn("efq-ton", r.ton)}>{r.texte}</span>}{modifier}</h4>
      {rang(a ? "Fournisseur" : "Client", <b>{(a ? m.fournisseur : m.client) || "non saisi"}</b>)}
      {rang("N° de facture", numero)}
      {rang("Date", jour ? formatDate(jour) : "non saisie")}
      {rang("Quantité × prix", <Produits lignes={lignes} devise={devise} />)}
      {rang("Montant total", <strong>{t.montantDevise ? `${fmtMontant(t.montantDevise)} ${devise}` : "–"}</strong>)}
      {rang("Cours de change", absent ? <span className="efq-ton is-ambre">{absent}</span> : coursLu)}
      {rang("Document", <PieceEtat m={m} cote={cote} onVoir={onVoirPiece} onJoindre={onModifier} />)}
      <div className="sk-cote__pied">
        {onAjouterAchat && (
          <button type="button" className="efq-b is-petit" onClick={onAjouterAchat}>
            <Plus aria-hidden="true" />
            Ajouter une facture d'achat
          </button>
        )}
        {onSupprimer && (
          <button type="button" className="efq-b is-petit sk-rouge" onClick={onSupprimer}>
            Supprimer {a ? "l'achat" : "la vente"}
          </button>
        )}
      </div>
    </section>
  );
}

/** Chaque produit : sa désignation, puis quantité × prix unitaire ; le montant se lit à la ligne « Montant total ». */
function Produits({ lignes, devise }: { lignes: StockLigne[]; devise: string }) {
  if (lignes.length === 0) return <span className="efq-doux">Aucun produit.</span>;
  const prix = (x: number) => x.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 5 });
  return (
    <ul className="sk-articles" aria-label="Produits">
      {lignes.map((l, i) => (
        <li key={l.id ?? i}>
          <span>{l.designation || "(sans désignation)"}</span>
          {fmtQuantiteUnite(l.quantite, l.unite ?? "") || "0"} × {l.prixUnitaire ? `${prix(l.prixUnitaire)} ${devise}` : "prix non saisi"}
          {lignes.length > 1 && l.montantDevise ? ` = ${fmtMontant(l.montantDevise)} ${devise}` : ""}
        </li>
      ))}
    </ul>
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
  // En dinars : le montant, la quantité dessous ; en dollars, les quantités seules (les montants sont au récapitulatif).
  const cote = (x: typeof b.achat) =>
    !x ? "–" : base === "TND" && x.montantTnd ? (
      <>
        {fmtMontant(x.montantTnd)} TND<small>{fmtQuantiteUnite(x.quantite, u)}</small>
      </>
    ) : (
      fmtQuantiteUnite(x.quantite, u)
    );
  return (
    <dl className="sk-bilan" aria-label="Bilan du lot">
      <div><dt>Acheté</dt><dd>{cote(b.achat)}</dd></div>
      <div><dt>Vendu</dt><dd>{cote(b.vente)}</dd></div>
      <div className={b.ecart !== null && Math.abs(b.ecart) > 0.0005 ? "is-alerte" : ""}>
        <dt>Reste en stock</dt>
        <dd>{b.ecart === null ? "–" : Math.abs(b.ecart) < 0.0005 ? "Rien" : `${fmtQuantite(b.ecart)} ${u}`}</dd>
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
  if (!c) return <p className="sk-pieces sk-doux">Aucune pièce jointe à ce lot. Joignez-la en modifiant l'achat, la vente ou la déclaration.</p>;
  const enCours = classing === `${m.id}-${c}`;
  return (
    <div className="sk-pieces">
      <div className="sk-ouverte__barre">
        <div className="sk-seg" role="group" aria-label="Pièce affichée">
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
