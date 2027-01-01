import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, ChevronDown, Eye, Loader2, Ship, ShoppingCart, Truck, Upload } from "lucide-react";
import { coursAutoInitial } from "@/lib/coursStock";
import { readFileAsDataUrl } from "@/lib/file";
import { alleger } from "@/lib/image";
import { mouvementDuGroupe, regrouperPieces, resumeMontant, resumeQuantite, type GroupeLot, type PieceAffectee, type PieceLot, type TypeAffecte } from "@/lib/stockLot";
import { avecCoursDeRepli, avecTauxDouane, NOM_COTE } from "@/lib/stock/fiches";
import { cn } from "@/lib/utils";
import { useCoursChange } from "@/store/coursChange";
import { useStock, type StockMouvementInput } from "@/store/stock";
import type { StockDocType, StockMouvement } from "@/types";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Document } from "./pieces";

/** Plafond de fichiers : chaque page lue est un appel au moteur d'extraction. */
export const MAX_FICHIERS_LOT = 40;
const DOC = { achat: "achatDocDataUrl", vente: "venteDocDataUrl", douane: "douaneDocDataUrl" } as const;
const ICONE = { achat: ShoppingCart, vente: Truck, douane: Ship };

type Etape = "choix" | "lecture" | "resultat";
interface Fichier {
  nom: string;
  etat: "attente" | "lecture" | "ok" | "erreur";
  pages: number;
  nonLues: number;
  avertissements: string[];
}

/** Cours comme dans la saisie : taux de la douane, sinon cours moyen du mois de la date de la facture. */
function avecCours(m: StockMouvementInput): StockMouvementInput {
  const auto = coursAutoInitial();
  const { cours, devises, coursUsd } = useCoursChange.getState();
  const x = m.douaneTauxChange ? avecTauxDouane(m, m.douaneTauxChange, auto) : m;
  return avecCoursDeRepli(x, auto, { cours, devises, coursUsd });
}

function Resume({ piece, type }: { piece: PieceAffectee; type: StockDocType }) {
  const c = piece.champs;
  if (type === "douane") {
    return (
      <>
        <b>{c.numDeclaration || "Sans n°"}</b>
        <small>{c.exportateur || "Exportateur ?"}</small>
        <small>{c.valeurTnd ? `${c.valeurTnd.toLocaleString("fr-FR", { minimumFractionDigits: 3 })} TND` : "Valeur ?"}</small>
      </>
    );
  }
  return (
    <>
      <b>{c.numFacture || "Sans n°"}{c.date ? `, ${c.date}` : ""}</b>
      <small>{(type === "achat" ? c.fournisseur : c.client) || (type === "achat" ? "Fournisseur ?" : "Client ?")}</small>
      <small>{[resumeQuantite(c.lignes), resumeMontant(c.lignes, c.devise)].filter(Boolean).join(", ")}</small>
    </>
  );
}

/**
 * Nouveaux lots depuis des pièces : chaque page est lue, son type reconnu (achat, vente, douane), puis les pièces d'une même opération
 * sont rapprochées en lots. Rien n'est enregistré avant « Créer ».
 */
export function ImportPieces({ societeId, initiaux, onFermer, onCrees }: {
  societeId: string;
  /** Pièces venues d'ailleurs (la Structuration) : leur lecture démarre d'office. */
  initiaux?: File[];
  onFermer: () => void;
  onCrees: (faits: StockMouvement[]) => void;
}) {
  const extractPages = useStock((s) => s.extractPages);
  const create = useStock((s) => s.create);
  const entree = useRef<HTMLInputElement>(null);
  const annule = useRef(false);
  const [etape, setEtape] = useState<Etape>("choix");
  const [survol, setSurvol] = useState(false);
  const [choisis, setChoisis] = useState<File[]>(() => (initiaux ?? []).slice(0, MAX_FICHIERS_LOT));
  const [fichiers, setFichiers] = useState<Fichier[]>([]);
  const [pieces, setPieces] = useState<PieceLot[]>([]);
  const [affectations, setAffectations] = useState<Record<string, TypeAffecte | undefined>>({});
  const [coches, setCoches] = useState<Record<string, boolean | undefined>>({});
  const [existants, setExistants] = useState<StockMouvement[]>([]);
  const [crees, setCrees] = useState<Set<string>>(new Set());
  const [enregistrement, setEnregistrement] = useState(false);
  const [apercu, setApercu] = useState<string | null>(null);

  const groupes = useMemo(() => regrouperPieces(pieces, affectations, existants), [pieces, affectations, existants]);
  const coche = (g: GroupeLot) => !crees.has(g.cle) && g.statut !== "doublon" && (coches[g.cle] ?? g.statut === "pret");
  const aCreer = groupes.filter(coche);
  const restants = groupes.filter((g) => !crees.has(g.cle));
  const nb = (s: GroupeLot["statut"]) => restants.filter((g) => g.statut === s).length;

  // La flèche du haut quitte l'écran pendant une lecture : la lecture s'arrête.
  useEffect(() => {
    annule.current = false;
    return () => {
      annule.current = true;
    };
  }, []);

  function fermer() {
    annule.current = true;
    if (!enregistrement) onFermer();
  }

  function choisir(liste: FileList | null) {
    if (!liste) return;
    const valides = [...liste].filter((f) => f.type === "application/pdf" || f.type.startsWith("image/"));
    if (valides.length < liste.length) toast.warning("Seuls les PDF et les images sont pris en compte.");
    const total = [...choisis, ...valides];
    if (total.length > MAX_FICHIERS_LOT) toast.warning(`Au plus ${MAX_FICHIERS_LOT} fichiers à la fois : les suivants sont ignorés.`);
    setChoisis(total.slice(0, MAX_FICHIERS_LOT));
    if (entree.current) entree.current.value = "";
  }

  // Pièces fournies : la lecture démarre une fois, à l'ouverture.
  const lance = useRef(false);
  useEffect(() => {
    if (lance.current || !initiaux?.length) return;
    lance.current = true;
    if (initiaux.length > MAX_FICHIERS_LOT) toast.warning(`Au plus ${MAX_FICHIERS_LOT} fichiers à la fois : les suivants sont ignorés.`);
    void lire();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function lire() {
    annule.current = false;
    setExistants([...useStock.getState().list]);
    setEtape("lecture");
    setFichiers(choisis.map((f) => ({ nom: f.name, etat: "attente", pages: 0, nonLues: 0, avertissements: [] })));
    const lues: PieceLot[] = [];
    const maj = (i: number, x: Partial<Fichier>) => setFichiers((prev) => prev.map((f, j) => (j === i ? { ...f, ...x } : f)));
    for (const [i, f] of choisis.entries()) {
      if (annule.current) break;
      maj(i, { etat: "lecture" });
      try {
        const { pages, avertissements } = await extractPages(societeId, await readFileAsDataUrl(f));
        for (const p of pages) {
          lues.push({ id: `${i}:${f.name}#${p.index}`, fichier: f.name, page: p.index, imageDataUrl: p.imageDataUrl, typeDevine: p.guessedType, confiance: p.confidence, champsByType: p.champsByType, ...(p.erreur ? { erreur: p.erreur } : {}) });
        }
        maj(i, { etat: "ok", pages: pages.length, nonLues: pages.filter((p) => p.erreur).length, avertissements });
      } catch {
        maj(i, { etat: "erreur" });
      }
      setPieces([...lues]);
    }
    if (annule.current) return;
    if (lues.length === 0) {
      toast.error("Aucune pièce n'a pu être lue.");
      setEtape("choix");
      return;
    }
    setEtape("resultat");
  }

  async function creer() {
    if (aCreer.length === 0) return;
    setEnregistrement(true);
    const faits: StockMouvement[] = [];
    const nouveaux = new Set(crees);
    let echecs = 0;
    try {
      for (const g of aCreer) {
        try {
          let m = avecCours(mouvementDuGroupe(g, societeId));
          for (const type of ["achat", "vente", "douane"] as const) {
            const image = g[type]?.imageDataUrl;
            if (image) m = { ...m, [DOC[type]]: await alleger(image) };
          }
          faits.push(await create(m));
          nouveaux.add(g.cle);
        } catch {
          echecs++;
        }
      }
    } finally {
      setCrees(nouveaux);
      setEnregistrement(false);
    }
    if (faits.length > 0) {
      onCrees(faits);
      toast.success(`${faits.length} lot${faits.length > 1 ? "s" : ""} créé${faits.length > 1 ? "s" : ""}${echecs ? `, ${echecs} en échec` : ""} : comparez-les avec leurs pièces.`);
    }
  }

  const lusFini = fichiers.filter((f) => f.etat === "ok" || f.etat === "erreur").length;
  const pied =
    etape === "choix" ? (
      <>
        <button type="button" className="efq-b" onClick={fermer}>Annuler</button>
        <button type="button" className="efq-b is-plein" disabled={choisis.length === 0} onClick={() => void lire()}>
          Lire {choisis.length ? `${choisis.length} fichier${choisis.length > 1 ? "s" : ""}` : "les pièces"}
        </button>
      </>
    ) : etape === "lecture" ? (
      <button type="button" className="efq-b" onClick={() => { annule.current = true; setEtape(pieces.length ? "resultat" : "choix"); }}>
        Arrêter la lecture
      </button>
    ) : (
      <>
        <button type="button" className="efq-b" onClick={fermer} disabled={enregistrement}>Fermer</button>
        <button type="button" className="efq-b is-plein" disabled={aCreer.length === 0 || enregistrement} onClick={() => void creer()}>
          {enregistrement && <Loader2 className="sk-tourne" aria-hidden="true" />}
          Créer {aCreer.length} lot{aCreer.length > 1 ? "s" : ""}
        </button>
      </>
    );

  return (
    <section className="sk-import" aria-label="Nouveaux lots depuis des pièces">
      <header className="sd-haut">
        <div className="sd-haut__titre">
          <h1>Lots depuis des pièces</h1>
          <p>
            {etape === "resultat"
              ? `${groupes.length} lot${groupes.length > 1 ? "s" : ""} proposé${groupes.length > 1 ? "s" : ""} : ${nb("pret")} prêt${nb("pret") > 1 ? "s" : ""} (cochés d'office), ${nb("verifier")} à vérifier${nb("doublon") > 0 ? `, ${nb("doublon")} refusé${nb("doublon") > 1 ? "s" : ""} car la facture existe déjà` : ""}`
              : "Rien n'est enregistré avant « Créer »."}
          </p>
        </div>
        <div className="sd-haut__gestes">{pied}</div>
      </header>
      {etape === "choix" && (
        <div className="sk-bloc">
          <input ref={entree} type="file" multiple accept="application/pdf,image/*" hidden onChange={(e) => choisir(e.target.files)} />
          <button
            type="button"
            className={cn("ef5-depot sk-depot", survol && "is-survol")}
            onClick={() => entree.current?.click()}
            onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
            onDragLeave={() => setSurvol(false)}
            onDrop={(e) => (e.preventDefault(), setSurvol(false), choisir(e.dataTransfer.files))}
          >
            <Upload aria-hidden="true" />
            <p>Déposez les PDF ou les images ici, ou cliquez pour les choisir ({MAX_FICHIERS_LOT} fichiers au plus).</p>
          </button>
          {choisis.length > 0 && (
            <ul className="sk-fichiers">
              {choisis.map((f, i) => (
                <li key={`${f.name}-${i}`}>
                  <span>{f.name}</span>
                  <button type="button" className="efq-b is-petit sk-rouge" aria-label={`Retirer ${f.name}`} onClick={() => setChoisis((x) => x.filter((_, j) => j !== i))}>
                    Retirer
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="sk-doux">Chaque page lue est un appel au moteur d'extraction, payant pour certaines sociétés.</p>
        </div>
      )}

      {etape === "lecture" && (
        <div className="sk-bloc">
          <p><b>Lecture : {lusFini} sur {fichiers.length}</b></p>
          <ul className="sk-fichiers">
            {fichiers.map((f, i) => (
              <li key={`${f.nom}-${i}`}>
                <span>{f.nom}</span>
                <span className={cn("efq-ton", f.etat === "erreur" ? "is-rouge" : f.etat === "ok" ? "sk-ton-vert" : "is-gris")}>
                  {f.etat === "lecture" && <Loader2 className="sk-tourne" aria-hidden="true" />}
                  {f.etat === "attente" ? "En attente" : f.etat === "lecture" ? "Lecture…" : f.etat === "ok" ? `${f.pages} page${f.pages > 1 ? "s" : ""}` : "Échec de lecture"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {etape === "resultat" && (
        <>
          {fichiers.some((f) => f.nonLues > 0 || f.avertissements.length > 0) && (
            <div className="sk-alerte" role="status">
              <AlertTriangle aria-hidden="true" />
              <span>
                <b>Lecture incomplète.</b>{" "}
                {fichiers.filter((f) => f.nonLues > 0 || f.avertissements.length > 0).map((f) => `${f.nom} : ${[f.nonLues ? `${f.nonLues} page${f.nonLues > 1 ? "s" : ""} non lue${f.nonLues > 1 ? "s" : ""}` : "", ...f.avertissements].filter(Boolean).join(", ")}`).join(" ; ")}
              </span>
            </div>
          )}
          <ol className="sk-groupes">
            {groupes.map((g, rang) => {
              const cree = crees.has(g.cle);
              const statut = cree ? "Créé" : g.statut === "pret" ? "Prêt" : g.statut === "doublon" ? "Refusé : doublon" : "À vérifier";
              return (
                <li key={g.cle} className={cn("sk-groupe", `is-${cree ? "cree" : g.statut}`)}>
                  <label className="sk-groupe__tete">
                    <input type="checkbox" checked={coche(g)} disabled={cree || g.statut === "doublon"} onChange={(e) => setCoches((x) => ({ ...x, [g.cle]: e.target.checked }))} />
                    <b>Lot {rang + 1}</b>
                    <span className={cn("efq-ton", cree || g.statut === "pret" ? "sk-ton-vert" : g.statut === "doublon" ? "is-rouge" : "is-ambre")}>{statut}</span>
                  </label>
                  <div className="sk-groupe__trois">
                    {(["achat", "vente", "douane"] as const).map((type) => {
                      const p = g[type];
                      const Icone = ICONE[type];
                      return (
                        <div key={type} className={cn("sk-groupe__piece", !p && "is-vide")}>
                          <span className="sk-groupe__type"><Icone aria-hidden="true" />{NOM_COTE[type]}</span>
                          {p ? (
                            <>
                              <Resume piece={p} type={type} />
                              {(g.anomalies[p.id] ?? []).map((a) => <small key={a} className="is-ambre"><AlertTriangle aria-hidden="true" />{a}</small>)}
                              <span className="sk-groupe__gestes">
                                <MenuEtats
                                  libelle={`Type de la page ${p.page + 1} de ${p.fichier}`}
                                  texte={NOM_COTE[type]}
                                  icone={ChevronDown}
                                  inverse
                                  choix={(["achat", "vente", "douane", "ignorer"] as const).map((t) => ({
                                    libelle: t === "ignorer" ? "Ignorer cette page" : NOM_COTE[t],
                                    icone: (affectations[p.id] ?? p.typeDevine ?? "ignorer") === t ? Check : ChevronDown,
                                    desactive: cree,
                                    onChoisir: () => setAffectations((x) => ({ ...x, [p.id]: t })),
                                  }))}
                                />
                                {p.imageDataUrl && (
                                  <button type="button" className="efq-b is-petit" aria-pressed={apercu === p.id} onClick={() => setApercu(apercu === p.id ? null : p.id)}>
                                    <Eye aria-hidden="true" />
                                    Voir
                                  </button>
                                )}
                              </span>
                              <small className="sk-doux">{p.fichier}, page {p.page + 1}</small>
                            </>
                          ) : (
                            <small className="sk-doux">Aucune</small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {(["achat", "vente", "douane"] as const).map((type) => {
                    const p = g[type];
                    return p && apercu === p.id && p.imageDataUrl ? <Document key={type} dataUrl={p.imageDataUrl} titre={`${p.fichier}, page ${p.page + 1}`} /> : null;
                  })}
                  {g.alertes.map((a) => <p key={a} className="sk-groupe__alerte"><AlertTriangle aria-hidden="true" />{a}</p>)}
                </li>
              );
            })}
          </ol>
          {pieces.every((p) => (affectations[p.id] ?? p.typeDevine ?? "ignorer") === "ignorer") && <p className="sk-doux">Toutes les pages sont ignorées.</p>}
        </>
      )}
    </section>
  );
}
