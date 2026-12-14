import { useRef, useState } from "react";
import { ArrowLeftRight, Download, FileSpreadsheet, FileText, Lock, RotateCcw, Upload } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Fiche } from "./Fiches";
import { MAX_FICHIERS, pluriel, useConversions } from "./useConversions";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./etabli.css";

type Sens = "tous" | "pdf" | "xls";
const SENS: { v: Sens; titre: string; detail: string; depot: string; types: string; accept: string; icone: typeof FileText }[] = [
  { v: "tous", titre: "Les deux", detail: "PDF et classeurs ensemble : chacun devient l'autre", depot: "Déposez des PDF ou des classeurs Excel", types: ".pdf, .xlsx, .xls", accept: ".pdf,application/pdf,.xlsx,.xls", icone: ArrowLeftRight },
  { v: "pdf", titre: "PDF vers Excel", detail: "PDF contenant du texte en Excel (.xlsx) ou en texte (.txt)", depot: "Déposez des PDF à mettre en Excel", types: ".pdf", accept: ".pdf,application/pdf", icone: FileSpreadsheet },
  { v: "xls", titre: "Excel vers PDF", detail: "Classeurs .xlsx / .xls en PDF mis en page, ou en texte (.txt)", depot: "Déposez des classeurs Excel à mettre en PDF", types: ".xlsx, .xls", accept: ".xlsx,.xls", icone: FileText },
];

/** Conversions, « l'établi » (docs/conversions-etabli.md) : chaque fichier déposé devient une fiche, qui s'ouvre sur place. */
export function EtabliPage() {
  const e = useConversions();
  const [survol, setSurvol] = useState(false);
  const entree = useRef<HTMLInputElement>(null);
  // Sens de la conversion, comme app comptabole : PDF vers Excel ou Excel vers PDF ; « Les deux » garde l'établi mixte.
  const [sens, setSens] = useState<Sens>("tous");
  const duSens = e.fichiers.filter((f) => sens === "tous" || f.sorte === sens);
  const prets = duSens.filter((f) => f.status === "ok");
  const erreurs = duSens.filter((f) => f.status === "erreur").length;
  const tri = [...duSens].sort((a, b) => b.ordre - a.ordre);
  const nb = (s: Sens) => e.fichiers.filter((f) => s === "tous" || f.sorte === s).length;
  const S = SENS.find((x) => x.v === sens)!;
  const deposer = (liste: File[]) => {
    if (sens === "tous") return void e.deposer(liste);
    const ext = (f: File) => f.name.split(".").pop()?.toLowerCase() ?? "";
    const bons = liste.filter((f) => (sens === "pdf" ? ext(f) === "pdf" : ext(f) === "xlsx" || ext(f) === "xls"));
    const autres = liste.length - bons.length;
    if (autres > 0) toast.error(`${pluriel(autres, "fichier")} laissé${autres > 1 ? "s" : ""} de côté : « ${S.titre} » ne prend que ${sens === "pdf" ? "des PDF" : "des classeurs Excel"}. Choisissez « Les deux » pour tout déposer.`);
    if (bons.length) void e.deposer(bons);
  };

  return (
    <div className="tt ef cv">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Conversions"
          phrase="Un PDF devient un classeur Excel, un classeur devient un PDF. Tout se fait dans votre navigateur : aucun fichier ne part sur le serveur."
          totaux={
            duSens.length
              ? [
                  { cle: "fichiers", valeur: duSens.length, libelle: duSens.length > 1 ? "fichiers sur l'établi" : "fichier sur l'établi" },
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

        <div className="cv-sens">
          <div className="ef2-choix is-sombre" role="group" aria-label="Sens de la conversion">
            {SENS.map((x) => (
              <button key={x.v} type="button" aria-pressed={sens === x.v} title={x.detail} onClick={() => setSens(x.v)}>
                <x.icone aria-hidden="true" />
                {x.titre}
                {nb(x.v) > 0 && <span className="cv-sens__nb">{nb(x.v)}</span>}
              </button>
            ))}
          </div>
          <span className="cv-local" title="Aucun fichier n'est envoyé au serveur"><Lock aria-hidden="true" />Traitement 100 % local</span>
        </div>

        <label
          className={cn("cv-depot", survol && "is-survol", e.fichiers.length > 0 && "is-compact")}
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
            <b>{duSens.length ? "Déposer d'autres fichiers" : S.depot}</b>
            <small>ou cliquez pour les choisir, jusqu'à {MAX_FICHIERS} à la fois ({S.types}).</small>
          </span>
          <input
            ref={entree}
            type="file"
            multiple
            accept={S.accept}
            className="sr-only"
            onChange={(ev) => {
              const liste = Array.from(ev.target.files ?? []);
              ev.target.value = "";
              deposer(liste);
            }}
          />
        </label>

        {duSens.length > 0 && (
          <section className="cv-pile" aria-labelledby="cv-pile-titre">
            <h2 id="cv-pile-titre">
              Sur l'établi <small>{pluriel(duSens.length, "fichier")}{prets.length < duSens.length ? `, ${prets.length} prêt${prets.length > 1 ? "s" : ""}` : ""}</small>
            </h2>
            <ul className="cv-fiches">
              {tri.map((f) => (
                <Fiche key={f.id} f={f} e={e} />
              ))}
            </ul>
          </section>
        )}
        {duSens.length === 0 && e.fichiers.length > 0 && (
          <p className="cv-rien">Aucun fichier dans ce sens : {pluriel(e.fichiers.length, "fichier")} attend{e.fichiers.length > 1 ? "ent" : ""} dans « Les deux ».</p>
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
