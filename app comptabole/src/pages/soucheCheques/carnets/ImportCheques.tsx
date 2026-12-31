import { useState } from "react";
import { toast } from "sonner";
import { FileSpreadsheet, Upload } from "lucide-react";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { doublon } from "@/lib/soucheCarnets";
import { parseRows } from "@/lib/soucheCheques/importRows";
import { fmtDate, fmtMontant } from "@/lib/soucheCheques/model";
import { useSoucheCheques, type SoucheChequeInput } from "@/store/soucheCheques";
import type { SoucheCheque } from "@/types";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";

/** L'import : le fichier choisi, puis ce qui sera ajouté ; un n° déjà dans la souche (même banque) est marqué « ignoré », comme sur le serveur. */
export function ImportCheques({ societeId, liste, onFermer }: { societeId: string; liste: SoucheCheque[]; onFermer: () => void }) {
  const importLignes = useSoucheCheques((s) => s.importLignes);
  const [lignes, setLignes] = useState<SoucheChequeInput[] | null>(null);
  const [nom, setNom] = useState("");
  const [occupe, setOccupe] = useState(false);

  const lire = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fichier = e.target.files?.[0];
    e.target.value = "";
    if (!fichier) return;
    try {
      const XLSX = await import("xlsx");
      // cellDates : les dates Excel arrivent en Date (et non en numéro de série).
      const classeur = XLSX.read(await lireTamponClasseur(fichier), { type: "array", cellDates: true });
      const brut = XLSX.utils.sheet_to_json(classeur.Sheets[classeur.SheetNames[0]], { header: 1, raw: true, defval: "" }) as unknown[][];
      const lues = parseRows(brut);
      if (lues.length === 0) {
        toast.error("Aucun chèque reconnu : il faut au moins une colonne « N° de chèque ».");
        return;
      }
      setLignes(lues);
      setNom(fichier.name);
    } catch (err) {
      toast.error(messageImport(err, "Fichier illisible : un export Excel (.xlsx) ou CSV est attendu."));
    }
  };

  const nouveaux = (lignes ?? []).filter((l) => !doublon(liste, l.banque, l.numCheque));

  const importer = async () => {
    if (!lignes) return;
    setOccupe(true);
    try {
      const { importes, ignores } = await importLignes(societeId, lignes);
      toast.success(ignores > 0 ? `${importes} chèque${importes > 1 ? "s" : ""} importé${importes > 1 ? "s" : ""}, ${ignores} déjà dans la souche ignoré${ignores > 1 ? "s" : ""}` : `${importes} chèque${importes > 1 ? "s" : ""} importé${importes > 1 ? "s" : ""}`);
      onFermer();
    } catch {
      // Message déjà affiché par le store.
    } finally {
      setOccupe(false);
    }
  };

  return (
    <CarteSaisie
      className="sc-fen"
      titre="Importer des chèques"
      sous="Modèle du cabinet : Banque, N° de chèque, Date d'émission, Bénéficiaire, Motif, Montant, Débité (Oui/Non), Date de débit, Devise (TND si absente)."
      onFermer={onFermer}
      large
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={!lignes || nouveaux.length === 0 || occupe} onClick={() => void importer()}>
            <Upload aria-hidden="true" />
            {occupe ? "Import…" : lignes ? `Importer ${nouveaux.length} chèque${nouveaux.length > 1 ? "s" : ""}` : "Importer"}
          </button>
        </>
      }
    >
      {!lignes ? (
        <label className="sc-depot">
          <Upload aria-hidden="true" />
          <b>Choisir un fichier</b>
          <span>.xlsx, .xls ou .csv</span>
          <input type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => void lire(e)} />
        </label>
      ) : (
        <>
          <p className="sc-import__nom">
            <FileSpreadsheet aria-hidden="true" />
            <b>{nom}</b> : {lignes.length} chèque{lignes.length > 1 ? "s" : ""} lu{lignes.length > 1 ? "s" : ""}, {nouveaux.length} nouveau{nouveaux.length > 1 ? "x" : ""}.
          </p>
          <div className="ef-defile">
            <table className="bq-table sc-import">
              <thead>
                <tr>
                  <th scope="col">Banque</th>
                  <th scope="col">N°</th>
                  <th scope="col">Émis le</th>
                  <th scope="col">Bénéficiaire</th>
                  <th scope="col" className="is-n">
                    Montant
                  </th>
                  <th scope="col">
                    <span className="sr-only">Sort à l'import</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((l, i) => {
                  const ignore = doublon(liste, l.banque, l.numCheque);
                  return (
                    <tr key={i} className={ignore ? "is-ignore" : undefined}>
                      <td>{l.banque || "–"}</td>
                      <td className="sc-num">{l.numCheque || "–"}</td>
                      <td>{fmtDate(l.dateEmission) || "–"}</td>
                      <td>{l.beneficiaire || "–"}</td>
                      <td className="is-n">
                        {fmtMontant(l.montant)} {l.devise}
                      </td>
                      <td>{ignore ? <span className="efq-ton is-gris">Déjà dans la souche, ignoré</span> : <span className="efq-ton is-vert">Nouveau</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </CarteSaisie>
  );
}
