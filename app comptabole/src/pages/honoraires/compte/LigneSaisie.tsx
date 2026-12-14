import { useRef, useState } from "react";
import { toast } from "sonner";
import { Paperclip, X } from "lucide-react";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { formatTnd } from "@/lib/facturation";
import { suggestLibelle } from "@/lib/honoraires/labels";
import { cn } from "@/lib/utils";
import type { HonoraireLigneInput } from "@/store/honoraires";
import { HONORAIRE_TYPE_LABELS, type HonoraireLigne, type HonoraireType } from "@/types";
import { Champ } from "@/pages/etatsFinanciers/cloture/pieces";

/** Limite de la pièce jointe (base64 ≈ ×1,37 côté serveur, plafonné à ~8 Mo de fichier). */
const MAX_PIECE = 8 * 1024 * 1024;
const NATURES = ["TVA", "IS", "CNSS", "RS", "TCL"];
const texteMontant = (n: number) => (Math.abs(n) < 0.0005 ? "" : n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }));
const aujourdhui = () => new Date().toISOString().slice(0, 10);

/**
 * Une ligne de l'état client écrite sur place : le type, la nature et la période proposent le libellé (qu'on peut réécrire) ; montant
 * déclaré à reverser, honoraire, règlement reçu, quittance, pièce jointe. Le total et le solde se calculent côté serveur.
 */
export function LigneSaisie({
  societeId,
  ligne,
  onEnregistrer,
  onFermer,
  onOuvrirPiece,
}: {
  societeId: string;
  ligne?: HonoraireLigne | null;
  onEnregistrer: (data: HonoraireLigneInput) => Promise<void>;
  onFermer: () => void;
  onOuvrirPiece?: (l: HonoraireLigne) => void;
}) {
  const [type, setType] = useState<HonoraireType>(ligne?.type ?? "mensuelle");
  const [nature, setNature] = useState(ligne?.nature ?? "");
  const [periode, setPeriode] = useState(ligne?.periode ?? "");
  const [libelle, setLibelle] = useState(ligne?.libelle ?? "");
  // Le libellé suit le type, la nature et la période tant qu'on ne l'a pas réécrit.
  const [libre, setLibre] = useState(Boolean(ligne && ligne.libelle && ligne.libelle !== suggestLibelle(ligne.type, ligne.nature, ligne.periode)));
  const [cnss, setCnss] = useState(ligne?.cnss ?? "");
  const [quittance, setQuittance] = useState(ligne?.numQuittance ?? "");
  const [declare, setDeclare] = useState(texteMontant(ligne?.montantDeclaration ?? 0));
  const [honoraire, setHonoraire] = useState(texteMontant(ligne?.honoraire ?? 0));
  const [reglement, setReglement] = useState(texteMontant(ligne?.reglement ?? 0));
  const [dateReglement, setDateReglement] = useState(ligne?.dateReglement ?? "");
  const [note, setNote] = useState(ligne?.note ?? "");
  // Pièce : undefined = inchangée, null = retirée, objet = nouveau fichier.
  const [piece, setPiece] = useState<{ dataUrl: string; nom: string; format: string; taille: string } | null | undefined>(undefined);
  const [envoi, setEnvoi] = useState(false);
  const champ = useRef<HTMLInputElement>(null);

  const propose = suggestLibelle(type, nature, periode);
  const lib = libre ? libelle : propose;
  const d = lireMontant(declare);
  const h = lireMontant(honoraire);
  const r = lireMontant(reglement);
  const lisibles = d !== null && h !== null && r !== null;
  const total = (d ?? 0) + (h ?? 0);
  const pret = lisibles && Math.abs(total) + Math.abs(r ?? 0) > 0.0005 && Boolean(lib.trim()) && !envoi;
  const pieceActuelle = piece === null ? null : piece ? { nom: piece.nom, taille: piece.taille } : ligne?.aPiece ? { nom: ligne.pieceNom || "Pièce jointe", taille: ligne.pieceTaille } : null;

  async function choisir(file: File | undefined) {
    if (!file) return;
    if (file.size > MAX_PIECE) return void toast.error("Fichier trop volumineux (8 Mo au plus).");
    try {
      setPiece({ dataUrl: await readFileAsDataUrl(file), nom: file.name, format: fileExtension(file.name), taille: formatFileSize(file.size) });
    } catch {
      toast.error("Fichier illisible.");
    }
  }

  async function enregistrer() {
    if (!pret) return;
    setEnvoi(true);
    try {
      await onEnregistrer({
        societeId,
        type,
        nature: nature.trim(),
        periode: periode.trim(),
        libelle: lib.trim(),
        cnss: cnss.trim(),
        numQuittance: quittance.trim(),
        montantDeclaration: d ?? 0,
        honoraire: h ?? 0,
        reglement: r ?? 0,
        dateReglement: (r ?? 0) > 0 ? dateReglement || aujourdhui() : null,
        note: note.trim(),
        ...(piece === null ? { pieceDataUrl: null, pieceNom: "", pieceFormat: "", pieceTaille: "" } : piece ? { pieceDataUrl: piece.dataUrl, pieceNom: piece.nom, pieceFormat: piece.format, pieceTaille: piece.taille } : {}),
      });
      onFermer();
    } catch {
      // Le magasin a affiché l'erreur ; la saisie est conservée.
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form
      className="hb-saisie"
      aria-label={ligne ? `Modifier la ligne ${ligne.libelle || ""}` : "Nouvelle déclaration"}
      onSubmit={(e) => {
        e.preventDefault();
        void enregistrer();
      }}
    >
      <h4>{ligne ? ligne.libelle || "Ligne sans libellé" : "Nouvelle déclaration"}</h4>
      <div className="ef5-champ">
        <span id={`hb-type-${ligne?.id ?? "n"}`}>Type</span>
        <div className="hb-choix" role="group" aria-labelledby={`hb-type-${ligne?.id ?? "n"}`}>
          {(Object.keys(HONORAIRE_TYPE_LABELS) as HonoraireType[]).map((k) => (
            <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(k)}>
              {HONORAIRE_TYPE_LABELS[k]}
            </button>
          ))}
        </div>
      </div>
      <div className="hb-saisie__champs">
        <div className="ef5-champ">
          <span id={`hb-nat-${ligne?.id ?? "n"}`}>Nature</span>
          <div className="hb-nature">
            <div className="hb-choix" role="group" aria-labelledby={`hb-nat-${ligne?.id ?? "n"}`}>
              {NATURES.map((n) => (
                <button key={n} type="button" aria-pressed={nature.trim().toUpperCase() === n} onClick={() => setNature(n)}>
                  {n}
                </button>
              ))}
            </div>
            <input aria-label="Autre nature" value={NATURES.includes(nature.trim().toUpperCase()) ? "" : nature} placeholder="Autre" onChange={(e) => setNature(e.target.value)} />
          </div>
        </div>
        <Champ libelle="Période" aide="Avril 2026, T1 2026, 2025…">
          <input value={periode} onChange={(e) => setPeriode(e.target.value)} />
        </Champ>
        <Champ
          libelle="Libellé"
          aide={
            libre ? (
              <button type="button" className="efq-lien" onClick={() => setLibre(false)}>
                Reprendre « {propose || "le libellé proposé"} »
              </button>
            ) : (
              "Proposé d'après le type, la nature et la période."
            )
          }
        >
          <input
            value={lib}
            onChange={(e) => {
              setLibre(true);
              setLibelle(e.target.value);
            }}
          />
        </Champ>
        <Champ libelle="Montant déclaré, à reverser (TND)" erreur={d === null ? "Montant illisible." : null}>
          <input inputMode="decimal" className="hb-n" value={declare} placeholder="0,000" onChange={(e) => setDeclare(e.target.value)} />
        </Champ>
        <Champ libelle="Honoraire (TND)" erreur={h === null ? "Montant illisible." : null}>
          <input inputMode="decimal" className="hb-n" value={honoraire} placeholder="0,000" onChange={(e) => setHonoraire(e.target.value)} />
        </Champ>
        <Champ libelle="N° de quittance">
          <input value={quittance} onChange={(e) => setQuittance(e.target.value)} />
        </Champ>
        <Champ libelle="Règlement reçu sur cette ligne (TND)" erreur={r === null ? "Montant illisible." : null} aide="Facultatif : un règlement à part a son bouton.">
          <input inputMode="decimal" className="hb-n" value={reglement} placeholder="0,000" onChange={(e) => setReglement(e.target.value)} />
        </Champ>
        {(r ?? 0) > 0 && (
          <Champ libelle="Reçu le">
            <input type="date" value={dateReglement || aujourdhui()} onChange={(e) => setDateReglement(e.target.value)} />
          </Champ>
        )}
        <Champ libelle="Réf. CNSS">
          <input value={cnss} onChange={(e) => setCnss(e.target.value)} />
        </Champ>
        <Champ libelle="Note" large>
          <input value={note} onChange={(e) => setNote(e.target.value)} />
        </Champ>
      </div>
      <div className="hb-piece">
        <input ref={champ} type="file" className="sr-only" aria-label="Joindre une pièce (PDF ou image, 8 Mo au plus)" onChange={(e) => (void choisir(e.target.files?.[0]), (e.target.value = ""))} />
        {pieceActuelle ? (
          <>
            <Paperclip aria-hidden="true" />
            {piece === undefined && ligne && onOuvrirPiece ? (
              <button type="button" className="efq-lien" onClick={() => onOuvrirPiece(ligne)}>
                {pieceActuelle.nom}
              </button>
            ) : (
              <b>{pieceActuelle.nom}</b>
            )}
            {pieceActuelle.taille && <small>{pieceActuelle.taille}</small>}
            <button type="button" className="efq-lien" onClick={() => champ.current?.click()}>
              Remplacer
            </button>
            <button type="button" className="efq-lien hb-rouge" onClick={() => setPiece(null)}>
              <X aria-hidden="true" />
              Retirer
            </button>
          </>
        ) : (
          <button type="button" className="hb-joindre" onClick={() => champ.current?.click()}>
            <Paperclip aria-hidden="true" />
            Joindre la quittance (PDF ou image)
          </button>
        )}
      </div>
      <footer className="hb-saisie__pied">
        <span className={cn("hb-total", !lisibles && "is-erreur")}>
          Total dû <b>{lisibles ? formatTnd(total) : "–"}</b>
          {(r ?? 0) > 0 && lisibles && <small>, {formatTnd(r ?? 0)} reçus</small>}
        </span>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={!pret}>
          {envoi ? "Enregistrement…" : ligne ? "Enregistrer" : "Ajouter la ligne"}
        </button>
      </footer>
    </form>
  );
}
