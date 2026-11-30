import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Eye, FolderInput, Paperclip, Pencil, Route, Trash2 } from "lucide-react";
import { cn, formatDate } from "@/lib/utils";
import { changeDe, fmtMontant, fmtQuantite, fmtQuantiteUnite, montantTndLigne, totauxCote, ecartDevise, uniteCommune } from "@/lib/stockRecap";
import { coteRenseigne, type CoteMouvement } from "@/lib/stockLot";
import { situationMouvement, type SituationStock } from "@/lib/stockFiltres";
import type { StatutFacture } from "@/lib/fournisseurs";
import type { StockLigne, StockMouvement } from "@/types";
import { VisionneuseDocument } from "./VisionneuseDocument";
import { CircuitFinancier } from "./CircuitFinancier";
import { EditeurDouane, EditeurFacture, EditionComplete } from "./StockLotEditeur";
import type { StockMouvementInput } from "@/store/stock";
import { docUrl, TITRES } from "./StockRecapTable";

type Onglet = "synthese" | "pieces" | "circuit";

interface Props {
  /** Lot affiché ; null : rien n'est affiché (la liste des lots reprend sa place). */
  mouvement: StockMouvement | null;
  /** Rang du lot dans la liste affichée (à partir de 1) et taille de cette liste. */
  position: number;
  total: number;
  /** Nom de la société, rappelé au-dessus du titre. */
  societeNom?: string;
  onNaviguer: (delta: -1 | 1) => void;
  onFermer: () => void;
  onEdit: (m: StockMouvement) => void;
  onDelete: (m: StockMouvement) => void;
  onRetirerCote?: (m: StockMouvement, cote: CoteMouvement) => void;
  onClasser: (m: StockMouvement, categorie: CoteMouvement) => void;
  classing: string | null;
  onPreview: (title: string, dataUrl: string | null) => void;
  /** Règlement de la facture d'achat (Suivi fournisseur), s'il est connu. */
  reglement?: StatutFacture;
  /** Enregistre une partie du lot modifiée dans sa carte (« Éditer ») ; sans lui, « Éditer » ouvre la fenêtre du mouvement. */
  onEnregistrer?: (m: StockMouvement, patch: Partial<StockMouvementInput>) => Promise<void>;
}

const SITUATIONS: Record<SituationStock, { texte: (m: StockMouvement) => string; classe: string } | null> = {
  solde: { texte: () => "Soldé", classe: "text-[#059669]" },
  ecart: { texte: (m) => `Écart ${fmtQuantite(m.ecart)}`, classe: "text-[#DC2626]" },
  "sans-achat": { texte: () => "Vendu sans achat", classe: "text-[#B45309]" },
  "sans-vente": { texte: () => "Acheté, pas vendu", classe: "text-[#2563EB]" },
  vide: null,
};

const REGLEMENTS: Record<StatutFacture, { texte: string; classe: string }> = {
  reglee: { texte: "Réglé ✓", classe: "is-ok" },
  partielle: { texte: "Partiellement réglé", classe: "is-partiel" },
  impayee: { texte: "À régler", classe: "is-du" },
};

/** Détail d'un lot (mouvement de stock) en pleine page : les deux factures, la douane, le bilan, les pièces et le circuit financier. */
export function StockMouvementPanel({ mouvement: m, position, total, societeNom, onNaviguer, onFermer, onEdit, onDelete, onRetirerCote, onClasser, classing, onPreview, reglement, onEnregistrer }: Props) {
  const [onglet, setOnglet] = useState<Onglet>("synthese");
  /** Carte modifiée sur place (une à la fois). */
  const [edition, setEdition] = useState<CoteMouvement | "tout" | null>(null);
  const [piece, setPiece] = useState<CoteMouvement>("vente");
  const racine = useRef<HTMLElement>(null);
  const id = m?.id ?? null;

  // Un autre lot : retour à la synthèse, sur la première pièce disponible, et en haut de la vue.
  useEffect(() => {
    setOnglet("synthese");
    setEdition(null);
    if (id) racine.current?.focus({ preventScroll: true });
  }, [id]);
  useEffect(() => {
    if (!m) return;
    const ordre: CoteMouvement[] = ["vente", "achat", "douane"];
    setPiece((courante) => (docUrl(m, courante) ? courante : ordre.find((c) => docUrl(m, c)) ?? courante));
    // Le choix ne dépend que du lot affiché.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (!m) return null;

  function clavier(e: KeyboardEvent<HTMLElement>) {
    const cible = e.target as HTMLElement;
    if (cible.closest("input, textarea, select, [role=dialog], .stock-ed")) return;
    if (e.key === "ArrowDown" || e.key === "ArrowRight") {
      e.preventDefault();
      onNaviguer(1);
    } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
      e.preventDefault();
      onNaviguer(-1);
    } else if (e.key === "Escape") {
      onFermer();
    }
  }

  const situation = SITUATIONS[situationMouvement(m)];
  /** « Éditer » / « + Ajouter » : modification sur place quand c'est possible, sinon la fenêtre du mouvement. */
  const editer = (cote: CoteMouvement) => (onEnregistrer ? setEdition(cote) : onEdit(m));
  /** « Tout modifier » / « Modifier le lot » : toute la saisie du lot dans la page, sinon la fenêtre du mouvement. */
  const toutModifier = () => {
    if (!onEnregistrer) return onEdit(m);
    setOnglet("synthese");
    setEdition("tout");
  };
  const nbPieces = (["vente", "achat", "douane"] as const).filter((c) => docUrl(m, c)).length;
  const numero = m.venteNumFacture || m.achatNumFacture;

  return (
    <section ref={racine} tabIndex={-1} onKeyDown={clavier} aria-label="Détail du lot" className="stock-lot">
      <header className="stock-lot__tete">
        <button type="button" onClick={onFermer} className="stock-lot__retour">
          <ArrowLeft aria-hidden="true" />
          Retour aux lots
        </button>
        <div className="stock-lot__titre">
          <p className="stock-lot__repere">
            <b>Lot {position} sur {total}</b>
            {societeNom && <><span aria-hidden="true">·</span>{societeNom}</>}
            {numero && <><span aria-hidden="true">·</span><span className="font-mono">{numero}</span></>}
            {situation && <><span aria-hidden="true">·</span><b className={situation.classe}>{situation.texte(m)}</b></>}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2>{m.natureMarchandise || "Lot sans nature"}</h2>
            <button type="button" onClick={toutModifier} className="stock-lot__modifier">
              <Pencil aria-hidden="true" />
              Modifier le lot
            </button>
          </div>
        </div>
        <div className="stock-lot__nav">
          <button type="button" onClick={() => onNaviguer(-1)} aria-label="Mouvement précédent" disabled={total < 2}>
            <ChevronLeft aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onNaviguer(1)} aria-label="Mouvement suivant" disabled={total < 2}>
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        <div className="stock-lot__onglets" role="tablist" aria-label="Contenu du lot">
          {([
            ["synthese", "Synthèse", Eye],
            ["pieces", `Pièces (${nbPieces})`, Paperclip],
            ["circuit", "Circuit", Route],
          ] as const).map(([valeur, nom, Icone]) => (
            <button key={valeur} type="button" role="tab" aria-selected={onglet === valeur && edition !== "tout"} onClick={() => { setOnglet(valeur); if (edition === "tout") setEdition(null); }}>
              <Icone aria-hidden="true" />
              {nom}
            </button>
          ))}
          <button type="button" onClick={toutModifier} aria-pressed={edition === "tout"} className="stock-lot__tout">
            <Pencil aria-hidden="true" />
            Tout modifier
          </button>
        </div>
        <button type="button" onClick={() => onDelete(m)} aria-label="Supprimer le lot" title="Supprimer le lot" className="stock-lot__corbeille">
          <Trash2 aria-hidden="true" />
        </button>
      </header>

      <div className="stock-lot__corps">
        {edition === "tout" && onEnregistrer ? (
          <EditionComplete
            m={m}
            societeNom={societeNom}
            onAnnuler={() => setEdition(null)}
            onFenetre={() => { setEdition(null); onEdit(m); }}
            onEnregistrer={async (patch) => {
              await onEnregistrer(m, patch);
              setEdition(null);
            }}
          />
        ) : onglet === "synthese" ? (
          <>
            {(["vente", "achat"] as const).map((cote) =>
              edition === cote && onEnregistrer ? (
                <EditeurFacture
                  key={cote}
                  m={m}
                  cote={cote}
                  onAnnuler={() => setEdition(null)}
                  onEnregistrer={async (patch) => {
                    await onEnregistrer(m, patch);
                    setEdition(null);
                  }}
                  onRetirer={onRetirerCote && coteRenseigne(m, cote) ? () => { setEdition(null); onRetirerCote(m, cote); } : undefined}
                />
              ) : (
                <CarteFacture key={cote} m={m} cote={cote} classing={classing} onPreview={onPreview} onClasser={onClasser} onEdit={onEdit} onEditer={editer} onRetirerCote={onRetirerCote} reglement={cote === "achat" ? reglement : undefined} />
              ),
            )}
            {edition === "douane" && onEnregistrer ? (
              <EditeurDouane
                m={m}
                onAnnuler={() => setEdition(null)}
                onEnregistrer={async (patch) => {
                  await onEnregistrer(m, patch);
                  setEdition(null);
                }}
                onRetirer={onRetirerCote && coteRenseigne(m, "douane") ? () => { setEdition(null); onRetirerCote(m, "douane"); } : undefined}
              />
            ) : (
              <CarteDouane m={m} classing={classing} onPreview={onPreview} onClasser={onClasser} onEdit={onEdit} onEditer={editer} onRetirerCote={onRetirerCote} />
            )}
            {m.note && <p className="stock-lot__note">Note : {m.note}</p>}
            <Bilan m={m} onEdit={toutModifier} onDelete={() => onDelete(m)} />
          </>
        ) : onglet === "circuit" ? (
          <CircuitFinancier mouvementId={m.id} societeId={m.societeId} />
        ) : (
          <div className="space-y-3">
            <div role="group" aria-label="Pièce à afficher" className="stock-lot__pieces">
              {(["vente", "achat", "douane"] as const).map((c) => (
                <button key={c} type="button" aria-pressed={piece === c} disabled={!docUrl(m, c)} onClick={() => setPiece(c)}>
                  {c === "vente" ? "Vente" : c === "achat" ? "Achat" : "Douane"}
                </button>
              ))}
            </div>
            {docUrl(m, piece) ? (
              <VisionneuseDocument dataUrl={docUrl(m, piece) as string} titre={TITRES[piece]} className="h-[calc(100vh-17rem)] min-h-72" onAgrandir={() => onPreview(TITRES[piece], docUrl(m, piece))} />
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-card px-4 py-8 text-center text-sm text-muted-foreground">Aucune pièce jointe à ce lot. Ajoutez-la avec « Tout modifier ».</p>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

interface CarteProps {
  m: StockMouvement;
  classing: string | null;
  onPreview: Props["onPreview"];
  onClasser: Props["onClasser"];
  onEdit: Props["onEdit"];
  onRetirerCote?: Props["onRetirerCote"];
  onEditer: (cote: CoteMouvement) => void;
}

/** « Pièce jointe » (aperçu) et classement dans Structuration. */
function BoutonsPiece({ m, cote, classing, onPreview, onClasser, libelle = "Pièce jointe" }: Pick<CarteProps, "m" | "classing" | "onPreview" | "onClasser"> & { cote: CoteMouvement; libelle?: string }) {
  const url = docUrl(m, cote);
  return (
    <>
      <button type="button" className="stock-btn" disabled={!url} title={url ? undefined : "Aucune pièce jointe"} onClick={() => url && onPreview(TITRES[cote], url)}>
        <Paperclip aria-hidden="true" />
        {libelle}
      </button>
      {url && (
        <button
          type="button"
          className="stock-btn stock-btn--icone"
          disabled={classing === `${m.id}-${cote}`}
          onClick={() => onClasser(m, cote)}
          title="Classer dans Structuration"
          aria-label={`Classer dans Structuration : ${TITRES[cote]}`}
        >
          <FolderInput className={cn(classing === `${m.id}-${cote}` && "animate-pulse")} aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function BoutonRetirer({ m, cote, nom, onRetirerCote }: { m: StockMouvement; cote: CoteMouvement; nom: string; onRetirerCote?: Props["onRetirerCote"] }) {
  if (!onRetirerCote || !coteRenseigne(m, cote)) return null;
  return (
    <button type="button" className="stock-btn stock-btn--icone stock-btn--danger" onClick={() => onRetirerCote(m, cote)} aria-label={`Supprimer ${nom}`} title={`Supprimer ${nom}`}>
      <Trash2 aria-hidden="true" />
    </button>
  );
}

function Info({ label, children, droite = false }: { label: string; children: ReactNode; droite?: boolean }) {
  return (
    <div className={cn("min-w-0", droite && "text-right")}>
      <dt>{label}</dt>
      <dd>{children || "—"}</dd>
    </div>
  );
}

function CarteFacture({ m, cote, classing, onPreview, onClasser, onEditer, onRetirerCote, reglement }: CarteProps & { cote: "vente" | "achat"; reglement?: StatutFacture }) {
  const v = cote === "vente";
  const titre = v ? "Facture de vente" : "Facture d'achat";
  const nom = v ? "la facture de vente" : "la facture d'achat";
  if (!coteRenseigne(m, cote)) {
    return (
      <article className={cn("stock-carte", v ? "is-vente" : "is-achat")} aria-label={titre}>
        <div className="stock-carte__tete">
          <div>
            <h3>{titre}</h3>
            <p className="stock-carte__sous">{v ? "Aucune facture de vente." : "Aucune facture d'achat."}</p>
          </div>
          <button type="button" className="stock-btn stock-btn--pointille" onClick={() => onEditer(cote)}>
            + Ajouter {nom}
          </button>
        </div>
      </article>
    );
  }
  const lignes = v ? m.venteLignes : m.achatLignes;
  const devise = v ? m.venteDevise : m.achatDevise;
  const cours = v ? m.venteCours : m.achatCours;
  const change = changeDe(m, cote);
  const t = totauxCote(lignes, undefined, change);
  const date = v ? m.venteDate : m.achatDate;
  const numero = v ? m.venteNumFacture : m.achatNumFacture;
  const r = !v && reglement ? REGLEMENTS[reglement] : null;
  return (
    <article className={cn("stock-carte", v ? "is-vente" : "is-achat")} aria-label={titre}>
      <div className="stock-carte__tete">
        <div className="min-w-0">
          <h3>{titre}</h3>
          <p className="stock-carte__sous">
            N° <b className="font-mono">{numero || "—"}</b>
            <span aria-hidden="true" className="stock-carte__barre">|</span>
            Date : <b className="font-mono">{date ? formatDate(date) : "—"}</b>
          </p>
        </div>
        <div className="stock-carte__actions">
          {r && <span className={cn("stock-reglement", r.classe)}>{r.texte}</span>}
          <BoutonsPiece m={m} cote={cote} classing={classing} onPreview={onPreview} onClasser={onClasser} />
          <button type="button" className="stock-btn" onClick={() => onEditer(cote)} aria-label={`Éditer ${nom}`}>Éditer</button>
          <BoutonRetirer m={m} cote={cote} nom={nom} onRetirerCote={onRetirerCote} />
        </div>
      </div>
      <dl className="stock-carte__infos">
        <Info label={v ? "Client" : "Fournisseur"}><span className="stock-carte__tiers">{v ? m.client : m.fournisseur}</span></Info>
        <Info label="Devise · cours"><span className="font-mono">{devise}{cours ? ` · ${cours.toLocaleString("fr-FR", { maximumFractionDigits: 5 })}` : ""}</span></Info>
        <Info label="Quantité"><span className="font-mono">{lignes.length > 0 ? fmtQuantiteUnite(t.quantite, uniteCommune(lignes) || "u.") : ""}</span></Info>
        <Info label="Total TND" droite>
          {t.montantTnd ? <span className="stock-carte__total">{fmtMontant(t.montantTnd)} TND</span> : <span className="text-[#B45309]">Cours manquant</span>}
          {t.montantDevise && devise !== "TND" ? <small className="stock-carte__devise">{fmtMontant(t.montantDevise)} {devise}</small> : null}
        </Info>
      </dl>
      <Produits lignes={lignes} devise={devise} change={change} />
    </article>
  );
}

function Produits({ lignes, devise, change }: { lignes: StockLigne[]; devise: string; change: ReturnType<typeof changeDe> }) {
  if (lignes.length === 0) return <p className="stock-carte__vide">Aucun produit.</p>;
  const total = totauxCote(lignes, undefined, change);
  const unite = uniteCommune(lignes);
  return (
    <table className="stock-produits">
      <thead>
        <tr>
          <th className="text-left">Produit</th>
          <th>Qté</th>
          <th>P.U.</th>
          <th>Montant ({devise})</th>
          <th>Total TND</th>
        </tr>
      </thead>
      <tbody>
        {lignes.map((l, i) => {
          const tnd = montantTndLigne(l, change);
          return (
            <tr key={l.id ?? i}>
              <td className="text-left">{l.designation || "(sans désignation)"}</td>
              <td>{fmtQuantiteUnite(l.quantite, l.unite ?? "")}</td>
              <td>{l.prixUnitaire ? l.prixUnitaire.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 5 }) : "—"}</td>
              <td>{l.montantDevise ? fmtMontant(l.montantDevise) : "—"}</td>
              <td className="font-bold text-[#0D2142]">{tnd ? fmtMontant(tnd) : "—"}</td>
            </tr>
          );
        })}
      </tbody>
      {lignes.length > 1 && (
        <tfoot>
          <tr>
            <td className="text-left">Total</td>
            <td>{fmtQuantiteUnite(total.quantite, unite)}</td>
            <td />
            <td>{fmtMontant(total.montantDevise)}</td>
            <td>{total.montantTnd ? fmtMontant(total.montantTnd) : "—"}</td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}

function CarteDouane({ m, classing, onPreview, onClasser, onEditer, onRetirerCote }: CarteProps) {
  if (!coteRenseigne(m, "douane")) {
    return (
      <article className="stock-carte stock-douane" aria-label="Douane">
        <div className="stock-carte__tete">
          <div>
            <h3 className="stock-douane__etiquette">Douane</h3>
            <p className="stock-carte__sous">Aucune déclaration douanière.</p>
          </div>
          <button type="button" className="stock-btn stock-btn--pointille" onClick={() => onEditer("douane")}>
            + Ajouter une déclaration
          </button>
        </div>
      </article>
    );
  }
  return (
    <article className="stock-carte stock-douane" aria-label="Douane">
      <div className="stock-douane__ligne">
        <div className="stock-douane__principal">
          <h3 className="stock-douane__etiquette">Douane · déclaration{m.douaneTypeDeclaration ? ` ${m.douaneTypeDeclaration}` : ""}</h3>
          <p className="font-mono">{m.douaneNumDeclaration || "—"}</p>
        </div>
        <dl className="stock-douane__infos">
          <Info label="Date"><span className="font-mono">{m.douaneDate ? formatDate(m.douaneDate) : ""}</span></Info>
          <Info label="Taux de change"><span className="font-mono">{m.douaneTauxChange ? m.douaneTauxChange.toLocaleString("fr-FR", { maximumFractionDigits: 5 }) : ""}</span></Info>
          <Info label="Valeur en douane (TND)"><span className="font-mono">{m.douaneValeurTnd ? `${fmtMontant(m.douaneValeurTnd)} TND` : ""}</span></Info>
          <Info label="PTFN"><span className="font-mono">{m.douanePtfn ? `${fmtMontant(m.douanePtfn)} TND` : ""}</span></Info>
        </dl>
        <div className="stock-carte__actions">
          <BoutonsPiece m={m} cote="douane" classing={classing} onPreview={onPreview} onClasser={onClasser} libelle="Afficher" />
          <button type="button" className="stock-btn" onClick={() => onEditer("douane")} aria-label="Éditer la déclaration douanière">Éditer</button>
          <BoutonRetirer m={m} cote="douane" nom="la déclaration douanière" onRetirerCote={onRetirerCote} />
        </div>
      </div>
      {(m.douaneExportateur || m.douaneImportateur) && (
        <dl className="stock-douane__tiers">
          <Info label="Exportateur">{m.douaneExportateur}</Info>
          <Info label="Importateur">{m.douaneImportateur}</Info>
        </dl>
      )}
    </article>
  );
}

function Bilan({ m, onEdit, onDelete }: { m: StockMouvement; onEdit: () => void; onDelete: () => void }) {
  const ecart = ecartDevise(m);
  const marge = totauxCote(m.venteLignes, undefined, changeDe(m, "vente")).montantTnd - totauxCote(m.achatLignes, undefined, changeDe(m, "achat")).montantTnd;
  const avecLesDeux = m.venteLignes.length > 0 && m.achatLignes.length > 0;
  const signe = (n: number) => (n > 0 ? "+" : "");
  return (
    <div className="stock-bilan" aria-label="Bilan du lot">
      <dl>
        <div>
          <dt>Écart achat − vente</dt>
          <dd className={m.ecart === 0 ? "is-ok" : "is-alerte"}>{fmtQuantite(m.ecart)}{m.ecart === 0 ? " (Soldé)" : ""}</dd>
        </div>
        {ecart && (
          <div>
            <dt>Vente − achat (devise)</dt>
            <dd>{fmtMontant(ecart.valeur)} {ecart.devise}</dd>
          </div>
        )}
        {avecLesDeux && (
          <div>
            <dt>Marge TND</dt>
            <dd className={marge >= 0 ? "is-ok" : "is-alerte"}>{signe(marge)}{fmtMontant(marge)} TND</dd>
          </div>
        )}
      </dl>
      <div className="stock-bilan__actions">
        <button type="button" className="stock-bilan__modifier" onClick={onEdit}>
          <Pencil aria-hidden="true" />
          Tout modifier
        </button>
        <button type="button" className="stock-bilan__supprimer" onClick={onDelete}>
          <Trash2 aria-hidden="true" />
          Supprimer
        </button>
      </div>
    </div>
  );
}
