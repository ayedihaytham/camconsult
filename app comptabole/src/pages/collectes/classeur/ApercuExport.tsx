import { useEffect, useMemo, useState } from "react";
import { Download, FileWarning, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { GrandeCarte, ReposerCarte } from "@/components/layout/tapis/Cartes";
import { PdfPages } from "@/components/common/PdfPages";
import { apercuCollecteSectionPdf, downloadCollecteSectionPdf, exportCollecteSectionXlsx, sectionReport } from "@/lib/collecte/exportXlsx";
import { cn } from "@/lib/utils";
import type { CollecteFull } from "@/types";

export interface DemandeApercu {
  format: "pdf" | "excel";
  section: string;
}

/**
 * Aperçu d'un tableau avant de le télécharger (comme app comptabole) : le PDF page par page, tel qu'il sera enregistré,
 * ou le tableau que reprend l'Excel (titre, en-têtes, lignes, total). Rien n'est téléchargé tant que l'on ne clique pas sur « Télécharger ».
 */
export function ApercuExport({ demande, c, societeNom, onFermer }: { demande: DemandeApercu | null; c: CollecteFull; societeNom: string; onFermer: () => void }) {
  const [pdf, setPdf] = useState<string | null>(null);
  const [erreur, setErreur] = useState(false);
  const rapport = useMemo(() => (demande ? sectionReport(c, demande.section, societeNom) : null), [demande, c, societeNom]);

  useEffect(() => {
    setPdf(null);
    setErreur(false);
    if (!demande || demande.format !== "pdf") return;
    let annule = false;
    apercuCollecteSectionPdf(c, demande.section, societeNom)
      .then((url) => {
        if (annule) return;
        if (url) setPdf(url);
        else setErreur(true);
      })
      .catch(() => !annule && setErreur(true));
    return () => {
      annule = true;
    };
  }, [demande, c, societeNom]);

  async function telecharger() {
    if (!demande) return;
    const d = demande;
    onFermer();
    if (d.format === "pdf") await downloadCollecteSectionPdf(c, d.section, societeNom).catch(() => toast.error("PDF impossible"));
    else await exportCollecteSectionXlsx(c, d.section, societeNom).catch(() => toast.error("Export impossible"));
  }

  const nom = demande?.format === "pdf" ? "PDF" : "Excel";
  return (
    <GrandeCarte ouverte={demande !== null} onFermer={onFermer} titre={`Aperçu ${nom}`} teinte="var(--cs-kraft)" className="cl-apx">
      <header className="cl-apx__tete">
        <div>
          <h2>Aperçu {nom}</h2>
          <p>
            {rapport?.title ?? "Export"} ·{" "}
            {demande?.format === "pdf"
              ? "le document tel qu'il sera téléchargé. Rien n'est enregistré avant « Télécharger »."
              : "les données du tableau exporté, que l'Excel reprend avec la mise en forme du cabinet."}
          </p>
        </div>
        <button type="button" className="tt-b is-petit is-plein" disabled={!rapport} onClick={() => void telecharger()}>
          <Download aria-hidden="true" />
          Télécharger
        </button>
        <ReposerCarte libelle="Fermer l'aperçu" />
      </header>
      <div className="cl-apx__corps">
        {!rapport ? (
          <p className="cl-apx__message"><FileWarning aria-hidden="true" />Ce tableau ne peut pas être exporté.</p>
        ) : demande?.format === "pdf" ? (
          erreur ? (
            <p className="cl-apx__message" role="alert"><FileWarning aria-hidden="true" />L'aperçu n'a pas pu être préparé. Vous pouvez tout de même télécharger le PDF.</p>
          ) : !pdf ? (
            <p className="cl-apx__message" role="status"><LoaderCircle className="cl-apx__tourne" aria-hidden="true" />Préparation de l'aperçu…</p>
          ) : (
            <PdfPages dataUrl={pdf} titre={rapport.title} />
          )
        ) : (
          <div className="cl-apx__feuille">
            <h3>{rapport.title}</h3>
            <p>{rapport.subtitle}</p>
            <div className="cl-apx__defile">
              <table aria-label={`Aperçu de l'export Excel : ${rapport.title}`}>
                <thead>
                  <tr>
                    {rapport.header.map((titre, i) => (
                      <th key={i} scope="col" className={cn(rapport.align[i] === "right" && "is-droite")}>{titre}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rapport.rows.length === 0 ? (
                    <tr><td colSpan={rapport.header.length} className="is-vide">Aucune ligne saisie.</td></tr>
                  ) : (
                    rapport.rows.map((ligne, r) => (
                      <tr key={r} className={cn(rapport.totalRow && r === rapport.rows.length - 1 && "is-total")}>
                        {ligne.map((cellule, i) => (
                          <td key={i} className={cn(rapport.align[i] === "right" && "is-droite")}>{cellule}</td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </GrandeCarte>
  );
}
