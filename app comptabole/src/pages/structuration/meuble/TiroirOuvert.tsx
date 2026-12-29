import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Boxes, CheckSquare, ChevronRight, Copy, FileImage, FileSpreadsheet, FileText, FolderInput, FolderOpen, Pencil, Trash2 } from "lucide-react";
import { ConfirmationCarte, MenuCarte, MenuPoints, ReposerCarte, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { cheminDe, descendance, majuscule, moisEcoules, moisSansPiece, rangementDuMois } from "@/lib/structuration/meuble";
import { comptesParMois, MOIS_COMPLETS, MOIS_COURTS } from "@/lib/structurationMois";
import { formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import type { Noeud } from "@/types";
import { fichiersDe } from "../useGroupeAnnee";
import { useActionsNoeud } from "./actions";
import { DepotFichiers } from "./DepotFichiers";
import { NouveauDossier, RangerAilleurs, Renommer } from "./Outils";

export interface DroitsMeuble {
  creer: boolean;
  deposer: boolean;
  modifier: boolean;
  supprimer: boolean;
}
/** Pièces que le Stock sait lire (extraction des factures et déclarations) : PDF et images. */
const LISIBLES_STOCK = ["pdf", "png", "jpg", "jpeg", "webp", "gif", "bmp"];
export const lisibleParStock = (f: Noeud) => f.type === "fichier" && LISIBLES_STOCK.includes((f.format ?? "").toLowerCase());
/** Ce que la Structuration passe au Stock : les pièces à lire, et où revenir une fois les lots créés. */
export interface DepuisStructuration {
  fichiers: string[];
  retour: string;
}

/** Case « Avant 2027 » (ou « Autre année ») de la rangée des mois. */
const AUTRE_ANNEE = -1;

type Geste = { quoi: "renommer" | "supprimer" | "ranger"; x: Noeud } | null;

export const IconeFichier = ({ f }: { f: Noeud }) => {
  const ext = (f.format ?? "").toLowerCase();
  if (["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg"].includes(ext)) return <FileImage aria-hidden="true" />;
  if (["xlsx", "xls", "csv", "ods"].includes(ext)) return <FileSpreadsheet aria-hidden="true" />;
  return <FileText aria-hidden="true" />;
};

/**
 * Le tiroir tiré : ses douze mois (le fichier est rangé au mois de son dépôt), la zone de dépôt, ses sous-dossiers et ses pièces.
 * On descend dans un sous-dossier sans quitter le tiroir ; le fil en haut y ramène.
 */
export function TiroirOuvert({ t, depart, nodes, annee, droits, initiaux, onInitiauxPris, onApercu, onFermer }: {
  t: Noeud;
  /** Sous-dossier où ouvrir le tiroir (résultat de recherche, lien ?dossier=). */
  depart?: string;
  nodes: Noeud[];
  /** Année de l'exercice du tiroir ; null hors exercice (dossier permanent…) : pas de mois. */
  annee: number | null;
  droits: DroitsMeuble;
  initiaux?: File[];
  onInitiauxPris: () => void;
  onApercu: (f: Noeud) => void;
  onFermer: () => void;
}) {
  const actions = useActionsNoeud();
  const navigate = useNavigate();
  const { poste } = usePermissions();
  // Le Stock est un module du cabinet : pas pour les comptes société.
  const versStock = poste !== "societe_employe" && Boolean(t.societeId);
  const parId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const [courantId, setCourantId] = useState(depart ?? t.id);
  const courant = parId.get(courantId) ?? t;
  const [mois, setMois] = useState<number | null>(null);
  const [geste, setGeste] = useState<Geste>(null);
  const [occupe, setOccupe] = useState(false);
  // Sélection de plusieurs pièces pour les supprimer d'un coup ; vidée quand on change de dossier ou de mois.
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [confirmerLot, setConfirmerLot] = useState(false);
  useEffect(() => {
    setSelection(null);
    setConfirmerLot(false);
  }, [courantId, mois]);

  const fil = cheminDe(courant.id, parId);
  const dansTiroir = fil.slice(fil.findIndex((n) => n.id === t.id));
  const sous = nodes.filter((n) => n.parentId === courant.id && n.type === "dossier").sort((a, b) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true }));
  const tous = useMemo(() => fichiersDe(courant, nodes), [courant, nodes]);
  const comptes = useMemo(() => (annee !== null ? comptesParMois(courant.id, nodes, annee) : []), [annee, courant.id, nodes]);
  const trous = annee !== null ? moisSansPiece(t.libelle, comptes, moisEcoules(annee)) : [];
  // Un mois passé choisi : ce qui est déposé y est rangé (pas de verrou sur les mois précédents).
  const rangement = rangementDuMois(annee, mois === AUTRE_ANNEE ? null : mois);
  // Pièces déposées une autre année que celle de l'exercice (ex. des factures 2027 déposées en décembre 2026) : sans leur case, elles
  // comptaient dans « Tout » mais dans aucun mois.
  const autres = annee === null ? [] : tous.filter(({ fichier }) => new Date(fichier.creeLe).getFullYear() !== annee);
  const nomAutres = autres.every(({ fichier }) => new Date(fichier.creeLe).getFullYear() < (annee ?? 0)) ? `Avant ${annee}` : "Autre année";
  const periode = mois === null ? "" : mois === AUTRE_ANNEE ? nomAutres.toLowerCase() : `en ${MOIS_COMPLETS[mois].toLowerCase()}`;
  // Les pièces en ordre croissant de nom (« FAC 2 » avant « FAC 10 »).
  const montres = (mois === null ? tous : mois === AUTRE_ANNEE ? autres : tous.filter(({ fichier }) => {
    const d = new Date(fichier.creeLe);
    return d.getMonth() === mois && d.getFullYear() === annee;
  })).slice().sort((a, b) => a.fichier.libelle.localeCompare(b.fichier.libelle, "fr", { numeric: true, sensitivity: "base" }));
  const choisis = montres.filter(({ fichier }) => selection?.has(fichier.id)).map(({ fichier }) => fichier);
  const pourStock = choisis.filter(lisibleParStock);
  const extraire = (xs: Noeud[]) => {
    if (!t.societeId || xs.length === 0) return;
    const depuis: DepuisStructuration = { fichiers: xs.map((x) => x.id), retour: `/structuration?dossier=${courant.id}` };
    navigate(`/stock/${t.societeId}`, { state: { depuisStructuration: depuis } });
  };
  const toutChoisi = montres.length > 0 && choisis.length === montres.length;
  const basculer = (id: string) =>
    setSelection((s) => {
      const n = new Set(s ?? []);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  async function faire(f: () => Promise<unknown>) {
    if (occupe) return;
    setOccupe(true);
    try {
      await f();
      setGeste(null);
    } catch {
      // Le store a affiché l'erreur ; le geste reste ouvert pour réessayer.
    } finally {
      setOccupe(false);
    }
  }
  const gestes = (x: Noeud): ActionCarte[] => [
    ...(versStock && lisibleParStock(x) ? [{ libelle: "Extraire vers le stock", icone: Boxes, onChoisir: () => extraire([x]) }] : []),
    ...(droits.modifier
      ? [
          { libelle: "Renommer", icone: Pencil, onChoisir: () => setGeste({ quoi: "renommer", x }) },
          { libelle: "Ranger ailleurs", icone: FolderInput, onChoisir: () => setGeste({ quoi: "ranger", x }) },
          ...(x.type === "dossier" ? [{ libelle: "Dupliquer avec son contenu", icone: Copy, onChoisir: () => void faire(() => actions.dupliquer(x)) }] : []),
        ]
      : []),
    ...(droits.supprimer ? [{ libelle: "Supprimer", icone: Trash2, rouge: true, onChoisir: () => setGeste({ quoi: "supprimer", x }) }] : []),
  ];

  if (geste?.quoi === "ranger")
    return (
      <RangerAilleurs
        x={geste.x}
        nodes={nodes}
        onAnnuler={() => setGeste(null)}
        onRanger={(vers) => void faire(async () => {
          await actions.ranger(geste.x, vers);
          if (geste.x.id === t.id) onFermer();
        })}
      />
    );

  const supprime = geste?.quoi === "supprimer" ? geste.x : null;
  const contenu = supprime ? descendance(supprime.id, nodes).length - 1 : 0;
  return (
    <>
      <header className="mb-carte__tete is-tiroir">
        <div>
          <h2>{majuscule(courant.libelle)}</h2>
          <nav className="mb-fil" aria-label="Chemin dans le tiroir">
            <span>{fil.slice(0, fil.length - dansTiroir.length).map((n) => n.libelle).join(" › ")}</span>
            {dansTiroir.map((n, i) => (
              <span key={n.id}>
                <ChevronRight aria-hidden="true" />
                {i < dansTiroir.length - 1 ? <button type="button" className="tt-lien" onClick={() => (setCourantId(n.id), setMois(null))}>{n.libelle}</button> : <b>{n.libelle}</b>}
              </span>
            ))}
          </nav>
        </div>
        <MenuCarte libelle={`Actions sur ${courant.libelle}`} actions={gestes(courant)} />
        <MenuPoints libelle={`Menu de ${courant.libelle}`} actions={gestes(courant)} />
        <ReposerCarte libelle="Refermer le tiroir" />
      </header>

      {geste?.quoi === "renommer" && (
        <div className="mb-carte__geste">
          <Renommer x={geste.x} onAnnuler={() => setGeste(null)} onRenommer={(nom) => faire(() => actions.renommer(geste.x, nom))} />
        </div>
      )}
      {supprime && (
        <div className="mb-carte__geste">
          <ConfirmationCarte
            titre={`Supprimer « ${supprime.libelle} » ?`}
            confirmer="Supprimer définitivement"
            occupe={occupe}
            onAnnuler={() => setGeste(null)}
            onConfirmer={() => void faire(async () => {
              await actions.supprimer(supprime);
              if (supprime.id === courant.id) {
                if (courant.id === t.id) onFermer();
                else setCourantId(courant.parentId ?? t.id);
              }
            })}
          >
            <p>{contenu > 0 ? `Avec ${contenu} élément${contenu > 1 ? "s" : ""} qu'il contient. ` : ""}Rien ne se récupère ensuite.</p>
          </ConfirmationCarte>
        </div>
      )}

      {annee !== null && (
        <div className="mb-mois" role="group" aria-label={`Mois de ${annee}`}>
          <button type="button" aria-pressed={mois === null} onClick={() => setMois(null)}>Tout<small>{tous.length}</small></button>
          {autres.length > 0 && (
            <button type="button" aria-pressed={mois === AUTRE_ANNEE} aria-label={`${nomAutres} : ${autres.length} déposé${autres.length > 1 ? "s" : ""}`} onClick={() => setMois(AUTRE_ANNEE)}>
              {nomAutres}<small>{autres.length}</small>
            </button>
          )}
          {MOIS_COURTS.map((m, i) => (
            <button
              key={m}
              type="button"
              aria-pressed={mois === i}
              className={trous.includes(i) ? "is-trou" : undefined}
              aria-label={`${MOIS_COMPLETS[i]} : ${comptes[i] ?? 0} déposé${(comptes[i] ?? 0) > 1 ? "s" : ""}${trous.includes(i) ? ", aucune pièce" : ""}`}
              onClick={() => setMois(i)}
            >
              {m}<small>{comptes[i] || "–"}</small>
            </button>
          ))}
        </div>
      )}

      <div className="mb-carte__corps">
        {droits.deposer && <DepotFichiers parent={courant} initiaux={initiaux} onInitiauxPris={onInitiauxPris} rangement={rangement} />}

        {(sous.length > 0 || droits.creer) && (
          <div className="mb-sous">
            {sous.map((s) => (
              <button key={s.id} type="button" className="mb-sous__dossier" onClick={() => (setCourantId(s.id), setMois(null))}>
                <FolderOpen aria-hidden="true" />{s.libelle}<small>{fichiersDe(s, nodes).length}</small>
              </button>
            ))}
            {droits.creer && <NouveauDossier libelle="Nouveau sous-dossier" onCreer={(nom) => actions.creerDossier(courant, nom)} />}
          </div>
        )}

        {(droits.supprimer || versStock) && montres.length > 0 && (
          <div className="mb-lot" role="group" aria-label="Sélection des pièces">
            {selection === null ? (
              <button type="button" className="tt-b is-petit" onClick={() => setSelection(new Set())}>
                <CheckSquare aria-hidden="true" />
                Sélectionner
              </button>
            ) : (
              <>
                <label className="mb-lot__tout">
                  <input type="checkbox" checked={toutChoisi} onChange={() => setSelection(toutChoisi ? new Set() : new Set(montres.map(({ fichier }) => fichier.id)))} />
                  Tout sélectionner ({montres.length})
                </label>
                {versStock && (
                  <button type="button" className="tt-b is-petit is-plein" disabled={pourStock.length === 0} onClick={() => extraire(pourStock)}>
                    <Boxes aria-hidden="true" />
                    Extraire vers le stock{pourStock.length > 0 ? ` (${pourStock.length})` : ""}
                  </button>
                )}
                {droits.supprimer && (
                  <button type="button" className="tt-b is-petit is-rouge" disabled={choisis.length === 0} onClick={() => setConfirmerLot(true)}>
                    <Trash2 aria-hidden="true" />
                    Supprimer la sélection{choisis.length > 0 ? ` (${choisis.length})` : ""}
                  </button>
                )}
                <button type="button" className="tt-lien" onClick={() => (setSelection(null), setConfirmerLot(false))}>
                  Annuler
                </button>
              </>
            )}
          </div>
        )}
        {confirmerLot && choisis.length > 0 && (
          <ConfirmationCarte
            titre={choisis.length > 1 ? `Supprimer ces ${choisis.length} pièces ?` : `Supprimer « ${choisis[0].libelle} » ?`}
            confirmer="Supprimer définitivement"
            occupe={occupe}
            onAnnuler={() => setConfirmerLot(false)}
            onConfirmer={() => void faire(async () => {
              await actions.supprimerPlusieurs(choisis);
              setSelection(null);
              setConfirmerLot(false);
            })}
          >
            <p>Rien ne se récupère ensuite.</p>
          </ConfirmationCarte>
        )}

        <ul className="mb-fichiers" aria-label={mois === null ? "Pièces" : `Pièces déposées ${periode}`}>
          {montres.map(({ fichier: f, sous: s }) => (
            <li key={f.id} className={selection?.has(f.id) ? "is-choisi" : undefined}>
              {selection !== null && (
                <input type="checkbox" className="mb-fichiers__case" checked={selection.has(f.id)} onChange={() => basculer(f.id)} aria-label={`Sélectionner ${f.libelle}`} />
              )}
              <button type="button" className="mb-fichier" onClick={() => (selection !== null ? basculer(f.id) : onApercu(f))}>
                <IconeFichier f={f} />
                <span>
                  <b>{f.libelle}</b>
                  <small>
                    Déposé le {formatDate(f.creeLe)}{f.taille ? ` · ${f.taille}` : ""}{s ? ` · ${s.libelle}` : ""}
                  </small>
                </span>
              </button>
              {selection === null && (
                <>
                  <MenuCarte libelle={`Actions sur ${f.libelle}`} actions={gestes(f)} />
                  <MenuPoints libelle={`Menu de ${f.libelle}`} actions={gestes(f)} />
                </>
              )}
            </li>
          ))}
          {montres.length === 0 && (
            <li className="mb-vide">
              {mois !== null
                ? `Rien de déposé ${periode}${mois === AUTRE_ANNEE ? "" : ` ${annee}`}.`
                : droits.deposer
                  ? "Tiroir vide : déposez-y les premières pièces."
                  : "Tiroir vide."}
            </li>
          )}
        </ul>
      </div>
    </>
  );
}
