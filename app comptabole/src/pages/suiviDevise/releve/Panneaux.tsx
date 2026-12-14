import { useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, Upload, X } from "lucide-react";
import { lireTamponClasseur, messageImport } from "@/lib/fichierImport";
import { cleNumero, doublonsFactures } from "@/lib/facturesDoublons";
import { lireFacturesClasseur } from "@/lib/suiviDevise/importFactures";
import { montantDevise } from "@/lib/suiviDeviseReleve";
import { cn, formatDate } from "@/lib/utils";
import type { FactureInput } from "@/store/suiviDevise";
import type { SuiviDeviseFull, SuiviDeviseStockVente } from "@/types";

/* Les deux panneaux posés sous les gestes d'une fiche : reprendre les ventes du stock, importer des factures (docs/suivi-devise-releve.md). */

function Panneau({ titre, sous, onFermer, children }: { titre: string; sous: string; onFermer: () => void; children: React.ReactNode }) {
  return (
    <section className="sd-panneau" aria-label={titre}>
      <header>
        <div>
          <h4>{titre}</h4>
          <p>{sous}</p>
        </div>
        <button type="button" className="efq-lien" onClick={onFermer} aria-label={`Fermer : ${titre}`}>
          <X aria-hidden="true" />
        </button>
      </header>
      {children}
    </section>
  );
}

/** Ventes de la gestion de stock (même client, devise et exercice) à reprendre : une par une, ou toutes. Un n° déjà dans la fiche est signalé. */
export function RepriseStock({ full, ventes, onFermer, onReprendre }: { full: SuiviDeviseFull; ventes: SuiviDeviseStockVente[]; onFermer: () => void; onReprendre: (ids: string[]) => Promise<void> }) {
  const [occupe, setOccupe] = useState<string | null>(null);
  const dejaLa = new Set(full.factures.map((f) => cleNumero(f.nFacture)).filter(Boolean));
  const entreElles = doublonsFactures(ventes.map((v) => ({ id: v.mouvementId, numero: v.nFacture })));
  const enDoublon = (v: SuiviDeviseStockVente) => entreElles.has(v.mouvementId) || dejaLa.has(cleNumero(v.nFacture));
  const dev = full.devise;

  async function reprendre(ids: string[], cle: string) {
    setOccupe(cle);
    try {
      await onReprendre(ids);
      toast.success(ids.length > 1 ? `${ids.length} ventes reprises du stock` : "Vente reprise du stock");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(null);
    }
  }

  return (
    <Panneau
      titre="Ventes du stock pas encore reprises"
      sous={`Ventes à ${full.client} en ${dev}${full.exercice ? ` sur ${full.exercice}` : ""}, enregistrées dans le stock. Reprises, elles deviennent des factures de la fiche et suivent le stock : le montant, la quantité ou la date s'y corrigent.`}
      onFermer={onFermer}
    >
      {ventes.length === 0 ? (
        <p className="efq-doux">Toutes les ventes du stock de ce client sont reprises.</p>
      ) : (
        <>
          <ul className="sd-reprises">
            {ventes.map((v) => (
              <li key={v.mouvementId}>
                <span>
                  <b className={cn(enDoublon(v) && "is-doublon")}>
                    {enDoublon(v) && <AlertTriangle aria-label="Numéro déjà utilisé" />}
                    {v.nFacture}
                  </b>
                  <small>
                    {v.dateFacture ? formatDate(v.dateFacture) : "sans date"}
                    {v.designationProduit ? `, ${v.designationProduit}` : ""}
                    {v.qteTonnes ? `, ${v.qteTonnes.toLocaleString("fr-FR")} t` : ""}
                    {v.achatNumFacture ? `, achat ${v.achatNumFacture}` : ""}
                  </small>
                </span>
                <span className="sd-mt">
                  {montantDevise(v.montantTotal, dev)}
                  <small>{dev}</small>
                </span>
                <button type="button" className="efq-b is-petit" disabled={occupe !== null} onClick={() => void reprendre([v.mouvementId], v.mouvementId)}>
                  <Check aria-hidden="true" />
                  {occupe === v.mouvementId ? "Reprise…" : "Reprendre"}
                </button>
              </li>
            ))}
          </ul>
          {ventes.some(enDoublon) && (
            <p role="alert" className="sd-alerte">
              <AlertTriangle aria-hidden="true" />
              Un n° marqué est déjà dans la fiche, ou deux fois dans le stock : le reprendre compterait deux fois la même vente. Vérifiez le stock.
            </p>
          )}
          {ventes.length > 1 && (
            <div className="sd-panneau__pied">
              <button type="button" className="efq-b is-petit is-plein" disabled={occupe !== null} onClick={() => void reprendre(ventes.map((v) => v.mouvementId), "toutes")}>
                {occupe === "toutes" ? "Reprise…" : `Reprendre les ${ventes.length} ventes`}
              </button>
            </div>
          )}
        </>
      )}
    </Panneau>
  );
}

/** Importer des factures d'un classeur : aperçu d'abord, rien n'est écrit avant « Importer ». Les factures s'ajoutent, ne remplacent rien. */
export function ImportFactures({ full, onFermer, onImporter }: { full: SuiviDeviseFull; onFermer: () => void; onImporter: (lignes: FactureInput[]) => Promise<void> }) {
  const [lignes, setLignes] = useState<FactureInput[] | null>(null);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [survol, setSurvol] = useState(false);
  const dev = full.devise;

  async function lire(file?: File) {
    if (!file) return;
    setErreur("");
    try {
      const buf = await lireTamponClasseur(file);
      const XLSX = await import("xlsx");
      const wb = XLSX.read(buf, { type: "array" });
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" }) as unknown[][];
      const lues = lireFacturesClasseur(raw, full.lots);
      if (lues.length === 0) {
        setErreur("Aucune ligne reconnue : le classeur doit avoir une colonne « Montant ».");
        return;
      }
      setLignes(lues);
      setNom(file.name);
    } catch (e) {
      setErreur(messageImport(e, "Fichier illisible : classeur Excel (.xlsx) ou CSV attendu."));
    }
  }

  async function importer() {
    if (!lignes) return;
    setOccupe(true);
    try {
      await onImporter(lignes);
      toast.success(`${lignes.length} facture${lignes.length > 1 ? "s" : ""} importée${lignes.length > 1 ? "s" : ""}`);
      onFermer();
    } catch {
      setOccupe(false);
    }
  }

  const total = lignes ? Math.round(lignes.reduce((t, l) => t + l.montantTotal, 0) * 100) / 100 : 0;
  return (
    <Panneau
      titre="Importer des factures"
      sous="Colonnes reconnues : N° facture, N° secondaire, Date facture, Mode de paiement, Désignation, Fournisseur, Qté (T), PU, Montant, Lot (le nom d'un lot de la fiche). Les factures s'ajoutent à la fiche, rien n'est remplacé."
      onFermer={onFermer}
    >
      {!lignes ? (
        <label
          className={cn("ef5-depot sd-depot", survol && "is-survol")}
          onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
          onDragLeave={() => setSurvol(false)}
          onDrop={(e) => {
            e.preventDefault();
            setSurvol(false);
            void lire(e.dataTransfer.files?.[0]);
          }}
        >
          <Upload aria-hidden="true" />
          <p>
            <b>Déposez le classeur ici</b> ou choisissez-le (.xlsx, .xls, .csv).
          </p>
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              void lire(f);
            }}
          />
        </label>
      ) : (
        <>
          <p>
            <b>{nom}</b> : {lignes.length} facture{lignes.length > 1 ? "s" : ""} reconnue{lignes.length > 1 ? "s" : ""}, {montantDevise(total, dev)} {dev}.{" "}
            <button type="button" className="efq-lien" onClick={() => setLignes(null)}>
              Choisir un autre fichier
            </button>
          </p>
          <ol className="sd-apercu">
            {lignes.slice(0, 40).map((l, i) => (
              <li key={i}>
                <b>{l.nFacture || "Sans n°"}</b>
                <span>
                  {l.dateFacture ? formatDate(l.dateFacture) : "sans date"}
                  {l.designationProduit ? `, ${l.designationProduit}` : ""}
                  {l.lotId ? `, ${full.lots.find((x) => x.id === l.lotId)?.libelle ?? "lot"}` : ""}
                </span>
                <span className="sd-mt">{montantDevise(l.montantTotal, dev)}</span>
              </li>
            ))}
            {lignes.length > 40 && <li className="efq-doux">Et {lignes.length - 40} autres factures.</li>}
          </ol>
          <div className="sd-panneau__pied">
            <button type="button" className="efq-b is-petit" onClick={onFermer}>
              Annuler
            </button>
            <button type="button" className="efq-b is-petit is-plein" disabled={occupe} onClick={() => void importer()}>
              {occupe ? "Import…" : `Importer ${lignes.length} facture${lignes.length > 1 ? "s" : ""}`}
            </button>
          </div>
        </>
      )}
      {erreur && (
        <p role="alert" className="sd-erreur">
          {erreur}
        </p>
      )}
    </Panneau>
  );
}
