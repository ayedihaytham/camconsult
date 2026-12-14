import { useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, FlaskConical, RotateCcw, Upload } from "lucide-react";
import { CONVERSIONS_MOCK_ACTIF, fichiersExcelDemo, fichiersPdfDemo } from "@/mocks/conversions"; // [mock]
import { cn } from "@/lib/utils";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Fiche } from "./Fiches";
import { MAX_FICHIERS, pluriel, useConversions } from "./useConversions";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./etabli.css";

/** Conversions, « l'établi » (docs/conversions-etabli.md) : chaque fichier déposé devient une fiche, qui s'ouvre sur place. */
export function EtabliPage() {
  const e = useConversions();
  const [survol, setSurvol] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  const prets = e.fichiers.filter((f) => f.status === "ok");
  const occupe = e.fichiers.some((f) => f.status === "cours");
  const tri = [...e.fichiers].sort((a, b) => b.ordre - a.ordre);

  return (
    <div className="tt ef cv">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Conversions"
          phrase="Un PDF devient un classeur Excel, un classeur devient un PDF. Tout se fait dans votre navigateur : aucun fichier ne part sur le serveur."
          totaux={
            e.fichiers.length
              ? [
                  { cle: "fichiers", valeur: e.fichiers.length, libelle: e.fichiers.length > 1 ? "fichiers sur l'établi" : "fichier sur l'établi" },
                  { cle: "prets", valeur: prets.length, libelle: prets.length > 1 ? "prêts" : "prêt" },
                ]
              : []
          }
          fixe
          actions={
            (prets.length > 1 || CONVERSIONS_MOCK_ACTIF || e.fichiers.length > 0) && (
              <>
                {prets.length > 1 && (
                  <MenuEtats
                    classe="em-b is-plein"
                    libelle="Tout télécharger"
                    texte={`Tout télécharger (${prets.length})`}
                    icone={Download}
                    choix={[
                      { libelle: "Chacun dans son format : Excel pour les PDF, PDF pour les classeurs", icone: FileSpreadsheet, onChoisir: () => void e.toutTelecharger("naturel") },
                      { libelle: "Tout en texte brut (.txt)", icone: FileText, onChoisir: () => void e.toutTelecharger("txt") },
                    ]}
                  />
                )}
                <MenuEtats
                  sombre
                  libelle="Plus d'actions"
                  choix={[
                    CONVERSIONS_MOCK_ACTIF && { libelle: "Déposer les fichiers d'exemple", icone: FlaskConical, desactive: occupe, onChoisir: () => void Promise.all([fichiersPdfDemo(), fichiersExcelDemo()]).then(([a, b]) => e.deposer([...a, ...b])) },
                    e.fichiers.length > 0 && { libelle: "Vider l'établi", icone: RotateCcw, rouge: true, onChoisir: e.vider },
                  ]}
                />
              </>
            )
          }
        />

        <label
          className={cn("cv-depot", survol && "is-survol", e.fichiers.length > 0 && "is-compact")}
          data-tour="conversions-upload"
          onDragOver={(ev) => (ev.preventDefault(), setSurvol(true))}
          onDragLeave={() => setSurvol(false)}
          onDrop={(ev) => {
            ev.preventDefault();
            setSurvol(false);
            void e.deposer(Array.from(ev.dataTransfer.files));
          }}
        >
          <Upload aria-hidden="true" />
          <span>
            <b>{e.fichiers.length ? "Déposer d'autres fichiers" : "Déposez des PDF ou des classeurs Excel"}</b>
            <small>ou cliquez pour les choisir, jusqu'à {MAX_FICHIERS} à la fois (.pdf, .xlsx, .xls).</small>
          </span>
          <input
            ref={entree}
            type="file"
            multiple
            accept=".pdf,application/pdf,.xlsx,.xls"
            className="sr-only"
            onChange={(ev) => {
              const liste = Array.from(ev.target.files ?? []);
              ev.target.value = "";
              void e.deposer(liste);
            }}
          />
        </label>

        {e.fichiers.length > 0 && (
          <section className="cv-pile" aria-labelledby="cv-pile-titre">
            <h2 id="cv-pile-titre">
              Sur l'établi <small>{pluriel(e.fichiers.length, "fichier")}{prets.length < e.fichiers.length ? `, ${prets.length} prêt${prets.length > 1 ? "s" : ""}` : ""}</small>
            </h2>
            <ul className="cv-fiches">
              {tri.map((f) => (
                <Fiche key={f.id} f={f} e={e} />
              ))}
            </ul>
          </section>
        )}
        {e.fichiers.length === 0 && (
          <p className="cv-rien">
            Un relevé bancaire en PDF devient un classeur que l'on peut trier et additionner, avec ses totaux contrôlés et, si vous le voulez, le fichier d'écritures du compte de banque.
            Un classeur devient un PDF aux couleurs du cabinet, avec seulement les tableaux que vous gardez.
          </p>
        )}
      </div>
    </div>
  );
}
