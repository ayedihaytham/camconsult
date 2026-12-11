import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight, Download, FileWarning, LoaderCircle } from "lucide-react";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { PdfPages } from "@/components/common/PdfPages";
import { contenuNoeud, noeudADuContenu } from "@/lib/contenus";
import { downloadDataUrl } from "@/lib/file";
import { cheminDe, descendance } from "@/lib/structuration/meuble";
import { formatDate } from "@/lib/utils";
import type { Noeud } from "@/types";

const IMAGES = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"];
const TEXTES = ["txt", "csv", "md", "json", "xml", "log"];

/** L'aperçu d'un fichier, en grand : image, PDF page par page, texte ; sinon on le télécharge. Le contenu est chargé à l'ouverture. */
export function ApercuFichier({ f, chemin }: { f: Noeud; chemin: string }) {
  const [dataUrl, setDataUrl] = useState<string>();
  const [chargement, setChargement] = useState(noeudADuContenu(f));
  useEffect(() => {
    if (!noeudADuContenu(f)) return;
    let annule = false;
    contenuNoeud(f)
      .then((d) => !annule && setDataUrl(d))
      .catch(() => undefined)
      .finally(() => !annule && setChargement(false));
    return () => {
      annule = true;
    };
  }, [f]);
  const ext = (f.format ?? "").toLowerCase();
  let texte = "";
  if (TEXTES.includes(ext) && dataUrl) {
    try {
      texte = decodeURIComponent(escape(atob(dataUrl.split(",")[1] ?? "")));
    } catch {
      texte = "";
    }
  }
  return (
    <>
      <header className="mb-carte__tete">
        <div>
          <h2>{f.libelle}</h2>
          <p>{chemin} · déposé le {formatDate(f.creeLe)}{f.taille ? ` · ${f.taille}` : ""}</p>
        </div>
        {dataUrl && (
          <button type="button" className="tt-b is-petit is-plein" onClick={() => downloadDataUrl(dataUrl, f.libelle)}>
            <Download aria-hidden="true" />Télécharger
          </button>
        )}
        <ReposerCarte libelle="Fermer l'aperçu" />
      </header>
      {f.description && <p className="mb-carte__note">{f.description}</p>}
      <div className="mb-apercu">
        {chargement ? (
          <p className="mb-apercu__message" role="status"><LoaderCircle className="mb-tourne" aria-hidden="true" />Ouverture du document…</p>
        ) : !dataUrl ? (
          <p className="mb-apercu__message"><FileWarning aria-hidden="true" />Ce fichier a été classé sans son contenu (trop volumineux). Déposez-le à nouveau, 8 Mo au plus, pour le lire.</p>
        ) : IMAGES.includes(ext) ? (
          <img src={dataUrl} alt={f.libelle} />
        ) : ext === "pdf" ? (
          <PdfPages dataUrl={dataUrl} titre={f.libelle} />
        ) : TEXTES.includes(ext) ? (
          <pre>{texte || "(fichier vide)"}</pre>
        ) : (
          <p className="mb-apercu__message"><FileWarning aria-hidden="true" />Pas d'aperçu pour ce format ({ext || "inconnu"}) : téléchargez-le pour l'ouvrir.</p>
        )}
      </div>
    </>
  );
}

/** Ranger ailleurs : les dossiers de la même société en arbre plié ; un clic range l'élément dans le dossier choisi. */
export function RangerAilleurs({ x, nodes, onRanger, onAnnuler }: { x: Noeud; nodes: Noeud[]; onRanger: (vers: Noeud) => void; onAnnuler: () => void }) {
  const parId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const chemin = cheminDe(x.id, parId);
  const racine = chemin[0];
  const interdits = useMemo(() => new Set(descendance(x.id, nodes)), [x.id, nodes]);
  const [ouverts, setOuverts] = useState(() => new Set(chemin.map((n) => n.id)));
  const enfants = (p: string) =>
    nodes.filter((n) => n.parentId === p && n.type === "dossier" && !interdits.has(n.id)).sort((a, b) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true }));
  const ligne = (n: Noeud, niveau: number) => {
    const sous = enfants(n.id);
    const ouvert = ouverts.has(n.id);
    return (
      <li key={n.id}>
        <span className="mb-arbre__ligne" style={{ paddingLeft: niveau * 18 }}>
          {sous.length > 0 ? (
            <button
              type="button"
              className="mb-arbre__plier"
              aria-expanded={ouvert}
              aria-label={`${ouvert ? "Replier" : "Déplier"} ${n.libelle}`}
              onClick={() => setOuverts((s) => {
                const t = new Set(s);
                if (t.has(n.id)) t.delete(n.id);
                else t.add(n.id);
                return t;
              })}
            >
              <ChevronRight aria-hidden="true" />
            </button>
          ) : (
            <span className="mb-arbre__plier" aria-hidden="true" />
          )}
          <button type="button" className="mb-arbre__nom" disabled={n.id === x.parentId} onClick={() => onRanger(n)}>
            {n.libelle}{n.id === x.parentId && <small> (déjà ici)</small>}
          </button>
        </span>
        {ouvert && sous.length > 0 && <ul>{sous.map((s) => ligne(s, niveau + 1))}</ul>}
      </li>
    );
  };
  if (!racine) return null;
  return (
    <>
      <header className="mb-carte__tete">
        <div>
          <h2>Ranger « {x.libelle} »</h2>
          <p>Choisissez le dossier de {racine.libelle} qui le reçoit.</p>
        </div>
        <button type="button" className="tt-b is-petit" onClick={onAnnuler}>Annuler</button>
      </header>
      <ul className="mb-arbre">{ligne(racine, 0)}</ul>
    </>
  );
}

/** Renommer sur place : le nom (et, pour un dossier racine, rien d'autre ne change). */
export function Renommer({ x, onRenommer, onAnnuler }: { x: Noeud; onRenommer: (nom: string) => Promise<void>; onAnnuler: () => void }) {
  const [nom, setNom] = useState(x.libelle);
  const [occupe, setOccupe] = useState(false);
  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!nom.trim() || occupe) return;
    setOccupe(true);
    try {
      await onRenommer(nom.trim());
    } finally {
      setOccupe(false);
    }
  }
  return (
    <form className="mb-renommer" onSubmit={(e) => void envoyer(e)}>
      <label htmlFor={`renommer-${x.id}`}>Nouveau nom de « {x.libelle} »</label>
      <input id={`renommer-${x.id}`} autoFocus value={nom} onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onAnnuler())} />
      <button type="button" className="tt-b is-petit" onClick={onAnnuler}>Annuler</button>
      <button type="submit" className="tt-b is-petit is-plein" disabled={!nom.trim() || nom.trim() === x.libelle || occupe}>Renommer</button>
    </form>
  );
}

/** Créer un dossier : un champ, Entrée crée. */
export function NouveauDossier({ libelle, onCreer }: { libelle: string; onCreer: (nom: string) => Promise<unknown> }) {
  const [ouvert, setOuvert] = useState(false);
  const [nom, setNom] = useState("");
  const [occupe, setOccupe] = useState(false);
  if (!ouvert)
    return <button type="button" className="tt-lien mb-nouveau__ouvrir" onClick={() => setOuvert(true)}>{libelle}</button>;
  return (
    <form
      className="mb-nouveau"
      onSubmit={(e) => {
        e.preventDefault();
        if (!nom.trim() || occupe) return;
        setOccupe(true);
        void onCreer(nom.trim())
          .then(() => (setNom(""), setOuvert(false)), () => undefined)
          .finally(() => setOccupe(false));
      }}
    >
      <label className="sr-only" htmlFor={`nouveau-${libelle}`}>Nom du dossier</label>
      <input id={`nouveau-${libelle}`} autoFocus value={nom} placeholder="Nom du dossier" onChange={(e) => setNom(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setOuvert(false))} />
      <button type="submit" className="tt-b is-petit is-plein" disabled={!nom.trim() || occupe}>Créer</button>
    </form>
  );
}
