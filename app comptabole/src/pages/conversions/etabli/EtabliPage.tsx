import { useRef, useState } from "react";
import { ArrowRight, Download, FileSpreadsheet, FileText, RotateCcw, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Fiche } from "./Fiches";
import { MAX_FICHIERS, pluriel, useConversions } from "./useConversions";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./etabli.css";

/** Un seul dépôt pour les deux sens : un PDF devient un classeur Excel, un classeur devient un PDF. */
const DEPOT = { titre: "Déposez des PDF ou des classeurs Excel", types: ".pdf, .xlsx, .xls", accept: ".pdf,application/pdf,.xlsx,.xls" };

/** L'établi vide montre ce qu'il sait faire ; chaque carte ouvre le même sélecteur de fichiers. */
const SAIT = [
  { cle: "releve", de: "PDF", vers: "Excel", titre: "Relevé bancaire", texte: "Un classeur contrôlé sur les totaux du relevé, et les écritures du compte de banque si vous les voulez." },
  { cle: "balance", de: "PDF", vers: "Excel", titre: "Balance", texte: "Comptes et soldes en nombres, comparés aux totaux imprimés." },
  { cle: "classeur", de: "Excel", vers: "PDF", titre: "Classeur Excel", texte: "Un PDF aux couleurs du cabinet, avec seulement les tableaux que vous gardez." },
] as const;

/** Conversions, « l'établi » (docs/conversions-etabli.md) : chaque fichier déposé devient une fiche, qui s'ouvre sur place. */
export function EtabliPage() {
  const e = useConversions();
  const [survol, setSurvol] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const fichiers = e.fichiers;
  const prets = fichiers.filter((f) => f.status === "ok");
  const erreurs = fichiers.filter((f) => f.status === "erreur").length;
  const tri = [...fichiers].sort((a, b) => b.ordre - a.ordre);
  const deposer = (liste: File[]) => void e.deposer(liste);

  return (
    <div className="tt ef cv">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Conversions"
          phrase="Un PDF devient un classeur Excel, un classeur devient un PDF. Tout se fait dans votre navigateur : aucun fichier ne part sur le serveur."
          totaux={
            fichiers.length
              ? [
                  { cle: "fichiers", valeur: fichiers.length, libelle: fichiers.length > 1 ? "fichiers sur l'établi" : "fichier sur l'établi" },
                  { cle: "prets", valeur: prets.length, libelle: prets.length > 1 ? "convertis" : "converti" },
                  ...(erreurs ? [{ cle: "erreurs", valeur: erreurs, libelle: "en erreur", alerte: true }] : []),
                ]
              : []
          }
          fixe
          actions={
            (prets.length > 1 || e.fichiers.length > 0) && (
              <>
                {prets.length > 1 && (
                  <MenuEtats
                    classe="em-b is-plein"
                    libelle="Tout télécharger"
                    texte={`Tout télécharger (${prets.length})`}
                    icone={Download}
                    choix={[
                      { libelle: "Chacun dans son format : Excel pour les PDF, PDF pour les classeurs", icone: FileSpreadsheet, onChoisir: () => void e.toutTelecharger("naturel") },
                      { libelle: "Tout en Excel", icone: FileSpreadsheet, onChoisir: () => void e.toutTelecharger("xlsx") },
                      { libelle: "Tout en PDF", icone: FileText, onChoisir: () => void e.toutTelecharger("pdf") },
                      { libelle: "Tout en texte brut (.txt)", icone: FileText, onChoisir: () => void e.toutTelecharger("txt") },
                    ]}
                  />
                )}
                <MenuEtats
                  sombre
                  libelle="Plus d'actions"
                  choix={[
                    e.fichiers.length > 0 && { libelle: "Vider l'établi", icone: RotateCcw, rouge: true, onChoisir: e.vider },
                  ]}
                />
              </>
            )
          }
        />

        <label
          className={cn("cv-depot", survol && "is-survol", e.fichiers.length > 0 ? "is-compact" : "is-vide")}
          data-tour="conversions-upload"
          onDragOver={(ev) => (ev.preventDefault(), setSurvol(true))}
          onDragLeave={() => setSurvol(false)}
          onDrop={(ev) => {
            ev.preventDefault();
            setSurvol(false);
            deposer(Array.from(ev.dataTransfer.files));
          }}
        >
          <Upload aria-hidden="true" />
          <span>
            <b>{fichiers.length ? "Déposer d'autres fichiers" : DEPOT.titre}</b>
            <small>ou cliquez pour les choisir, jusqu'à {MAX_FICHIERS} à la fois ({DEPOT.types}).</small>
          </span>
          {fichiers.length === 0 && <span className="cv-depot__bouton" aria-hidden="true">Choisir des fichiers</span>}
          <input
            ref={entree}
            type="file"
            multiple
            accept={DEPOT.accept}
            className="sr-only"
            onChange={(ev) => {
              const liste = Array.from(ev.target.files ?? []);
              ev.target.value = "";
              deposer(liste);
            }}
          />
        </label>

        {fichiers.length > 0 && (
          <section className="cv-pile" aria-labelledby="cv-pile-titre">
            <h2 id="cv-pile-titre">
              Sur l'établi <small>{pluriel(fichiers.length, "fichier")}{prets.length < fichiers.length ? `, ${prets.length} prêt${prets.length > 1 ? "s" : ""}` : ""}</small>
            </h2>
            <ul className="cv-fiches">
              {tri.map((f) => (
                <Fiche key={f.id} f={f} e={e} />
              ))}
            </ul>
          </section>
        )}
        {e.fichiers.length === 0 && (
          <ul className="cv-sait" aria-label="Ce que l'établi convertit">
            {SAIT.map((c) => {
              const De = c.de === "PDF" ? FileText : FileSpreadsheet;
              const Vers = c.vers === "PDF" ? FileText : FileSpreadsheet;
              return (
                <li key={c.cle}>
                  <button type="button" className="cv-sait__carte" onClick={() => entree.current?.click()}>
                    <span className="cv-sait__sens" aria-hidden="true">
                      <span className={cn("cv-sait__format", c.de === "PDF" ? "is-pdf" : "is-xls")}><De />{c.de}</span>
                      <ArrowRight />
                      <span className={cn("cv-sait__format", c.vers === "PDF" ? "is-pdf" : "is-xls")}><Vers />{c.vers}</span>
                    </span>
                    <b>{c.titre}</b>
                    <small>{c.texte}</small>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
