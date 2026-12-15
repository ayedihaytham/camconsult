import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { estZip, lireZip, nomDossierZip } from "@/lib/archiveZip";
import { LIBELLE_LIMITE_STRUCTURATION, MAX_FICHIER_STRUCTURATION_BYTES, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { logJournal } from "@/store/journal";
import { useData } from "@/store/data";
import type { Noeud } from "@/types";

interface Lu {
  libelle: string;
  format: string;
  taille: string;
  dataUrl?: string;
  /** Dossiers d'une archive .zip décompressée, créés sous la destination. */
  dossiers?: string[];
}
type Avancement = { phase: "lecture" | "envoi"; fait: number; total: number; courant: string };

/**
 * Déposer dans un tiroir : glisser des fichiers sur la zone, les choisir, ou les coller (Ctrl+V) tant que le tiroir est ouvert.
 * Une archive .zip est décompressée dans un dossier du même nom ; au-delà de la limite, le fichier est classé sans son contenu.
 * `initiaux` : fichiers glissés sur le tiroir fermé, envoyés dès l'ouverture.
 */
export function DepotFichiers({
  parent,
  initiaux,
  onInitiauxPris,
  rangement,
}: {
  parent: Noeud;
  initiaux?: File[];
  onInitiauxPris?: () => void;
  /** Mois passé choisi dans le tiroir : les fichiers y sont rangés (date AAAA-MM-JJ et libellé « mars 2026 »). */
  rangement?: { date: string; libelle: string };
}) {
  const addNoeud = useData((s) => s.addNoeud);
  const refreshNoeuds = useData((s) => s.refreshNoeuds);
  const [survol, setSurvol] = useState(false);
  const [avancement, setAvancement] = useState<Avancement | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const occupe = useRef(false);

  async function deposer(fichiers: File[]) {
    if (fichiers.length === 0 || occupe.current) return;
    occupe.current = true;
    const lus: Lu[] = [];
    let sansContenu = 0;
    const lire = async (blob: Blob, nom: string, dossiers?: string[]) => {
      let dataUrl: string | undefined;
      if (blob.size <= MAX_FICHIER_STRUCTURATION_BYTES) dataUrl = await readFileAsDataUrl(blob).catch(() => undefined);
      else sansContenu++;
      lus.push({ libelle: nom, format: fileExtension(nom), taille: formatFileSize(blob.size), dataUrl, ...(dossiers ? { dossiers } : {}) });
    };
    try {
      for (const [i, f] of fichiers.entries()) {
        setAvancement({ phase: "lecture", fait: i, total: fichiers.length, courant: f.name });
        if (!estZip(f.name)) {
          await lire(f, f.name);
          continue;
        }
        try {
          const racine = nomDossierZip(f.name);
          const entrees = await lireZip(f);
          if (entrees.length === 0) toast.warning(`« ${f.name} » ne contient aucun fichier.`);
          for (const e of entrees) await lire(e.blob, e.nom, [racine, ...e.dossiers]);
        } catch (err) {
          toast.error(`« ${f.name} » : ${err instanceof Error ? err.message : "lecture impossible."}`);
        }
      }
      // Les dossiers d'une archive sont créés une seule fois, sous la destination, avant leurs fichiers.
      const crees = new Map<string, string>();
      const dossierDe = async (chemin: string[]) => {
        let parentId = parent.id;
        for (let i = 0; i < chemin.length; i++) {
          const cle = chemin.slice(0, i + 1).join("/");
          let id = crees.get(cle);
          if (!id) {
            id = (await addNoeud({ libelle: chemin[i], description: "", type: "dossier", societeId: parent.societeId, parentId })).id;
            crees.set(cle, id);
          }
          parentId = id;
        }
        return parentId;
      };
      let ajoutes = 0;
      for (const [i, f] of lus.entries()) {
        setAvancement({ phase: "envoi", fait: i, total: lus.length, courant: f.libelle });
        try {
          const parentId = f.dossiers?.length ? await dossierDe(f.dossiers) : parent.id;
          await addNoeud({ libelle: f.libelle, description: "", type: "fichier", societeId: parent.societeId, parentId, format: f.format || undefined, taille: f.taille, dataUrl: f.dataUrl, ...(rangement ? { creeLe: rangement.date } : {}) });
          ajoutes++;
        } catch {
          // Le store a déjà dit pourquoi ce fichier est refusé ; on continue avec les suivants.
        }
      }
      void refreshNoeuds();
      if (ajoutes > 0) {
        logJournal("creation", "fichier", ajoutes > 1 ? `${ajoutes} fichiers dans « ${parent.libelle} »` : lus[0].libelle);
        const mois = rangement ? ` en ${rangement.libelle}` : "";
        toast.success(ajoutes > 1 ? `${ajoutes} fichiers rangés dans « ${parent.libelle} »${mois}` : `« ${lus[0].libelle} » rangé dans « ${parent.libelle} »${mois}`);
      }
      if (ajoutes < lus.length) toast.warning(`${lus.length - ajoutes} fichier(s) n'ont pas pu être rangés.`);
      if (ajoutes > 0 && sansContenu > 0)
        toast.warning(`${sansContenu > 1 ? `${sansContenu} fichiers dépassent` : "Un fichier dépasse"} ${LIBELLE_LIMITE_STRUCTURATION}`, {
          description: "Ils sont classés sans leur contenu : déposez une version allégée pour pouvoir les lire.",
        });
    } finally {
      occupe.current = false;
      setAvancement(null);
    }
  }

  // Fichiers glissés sur le tiroir fermé : ils partent dès l'ouverture.
  useEffect(() => {
    if (!initiaux?.length) return;
    onInitiauxPris?.();
    void deposer(initiaux);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initiaux]);

  // Coller (Ctrl+V) : les fichiers copiés dans l'explorateur, ou une capture d'écran ; le texte collé dans un champ n'est pas touché.
  useEffect(() => {
    const surColler = (e: ClipboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))) return;
      const colles = Array.from(e.clipboardData?.files ?? []);
      if (colles.length === 0) return;
      e.preventDefault();
      void deposer(colles);
    };
    document.addEventListener("paste", surColler);
    return () => document.removeEventListener("paste", surColler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parent.id]);

  return (
    <div
      className={`mb-depot${survol ? " is-survol" : ""}`}
      onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
      onDragLeave={() => setSurvol(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSurvol(false);
        void deposer(Array.from(e.dataTransfer.files));
      }}
    >
      {avancement ? (
        <span className="mb-depot__avance" role="status" aria-live="polite">
          <b>{avancement.phase === "lecture" ? "Lecture" : "Rangement"} {avancement.fait + 1} sur {avancement.total}</b>
          <small>{avancement.courant}</small>
          <i aria-hidden="true"><i style={{ width: `${Math.round(((avancement.fait + 1) / avancement.total) * 100)}%` }} /></i>
        </span>
      ) : (
        <span>
          {rangement && <b className="mb-depot__mois">Rangés en {rangement.libelle}. </b>}
          Glissez des fichiers ici ou collez-les (Ctrl+V). Une archive .zip est décompressée dans un dossier du même nom.
        </span>
      )}
      <button type="button" className="tt-b is-petit" disabled={Boolean(avancement)} onClick={() => input.current?.click()}>
        <Upload aria-hidden="true" />Déposer des fichiers
      </button>
      <input
        ref={input}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-label={`Fichiers à ranger dans ${parent.libelle}${rangement ? ` en ${rangement.libelle}` : ""}`}
        onChange={(e) => {
          const f = Array.from(e.target.files ?? []);
          e.target.value = "";
          void deposer(f);
        }}
      />
    </div>
  );
}
