import { useState } from "react";
import { CircleCheck, FileSpreadsheet, FileText, FlaskConical, Layers, Lock, Trash2, TriangleAlert, type LucideIcon } from "lucide-react";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { CONVERSIONS_MOCK_ACTIF } from "@/mocks/conversions"; // [mock]
import { useAuth } from "@/store/auth";
import { ExcelVersPdf } from "./conversions/ExcelVersPdf";
import { PdfVersExcel } from "./conversions/PdfVersExcel";
import { STATS_VIDES, type StatsConversion } from "./conversions/types";
import "./conversions/conversions.css";

type Sens = "excel-pdf" | "pdf-excel";

const SENS: { value: Sens; titre: string; detail: string; icone: LucideIcon }[] = [
  { value: "pdf-excel", titre: "PDF vers Excel", detail: "PDF contenant du texte en Excel (.xlsx) ou en texte (.txt)", icone: FileSpreadsheet },
  { value: "excel-pdf", titre: "Excel vers PDF", detail: "Classeurs .xlsx / .xls en PDF mis en page, ou en texte (.txt)", icone: FileText },
];

/** « Jeudi 3 Décembre 2026 » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}

export function ConversionsPage() {
  const [sens, setSens] = useState<Sens>("excel-pdf");
  // Chaque sens garde ses propres fichiers (ils sont remis à zéro quand on change de sens) ; le bandeau affiche ceux du sens courant.
  const [stats, setStats] = useState<StatsConversion>(STATS_VIDES);
  const [demandeDemo, setDemandeDemo] = useState(0);
  const [demandeVider, setDemandeVider] = useState(0);
  const cabinetNom = useAuth((st) => st.session?.cabinetNom ?? "");

  function changerSens(s: Sens) {
    setStats(STATS_VIDES);
    setSens(s);
  }

  return (
    <div className="conv-page entete-module">
      <PageHeaderBar
        presentation="cartes"
        title="Conversions"
        eyebrow={dateDuJour()}
        eyebrowSuite={`${stats.fichiers} fichier${stats.fichiers > 1 ? "s" : ""}${cabinetNom ? ` · cabinet ${cabinetNom}` : ""}`}
        description="Convertit des fichiers Excel en PDF, ou des PDF en Excel, directement dans votre navigateur."
        metrics={[
          { label: "Fichiers", value: stats.fichiers, icon: FileText },
          { label: "Convertis", value: stats.convertis, icon: CircleCheck, tone: stats.convertis > 0 ? "success" : "default" },
          ...(stats.erreurs > 0 ? [{ label: "En erreur", value: stats.erreurs, icon: TriangleAlert, tone: "destructive" as const }] : []),
          { label: stats.libelleElements, value: stats.elements, icon: Layers },
        ]}
        exerciceSocieteId={null}
      />

      <section className="conv-carte conv-barre2" aria-label="Sens de la conversion">
        <div role="group" aria-label="Sens de la conversion" className="conv-sens">
          {SENS.map((s) => (
            <button key={s.value} type="button" aria-label={s.titre} aria-pressed={sens === s.value} title={s.detail} onClick={() => changerSens(s.value)}>
              <s.icone aria-hidden="true" />
              {s.titre}
            </button>
          ))}
        </div>
        <div className="conv-barre2__droite">
          <span className="conv-local" title="Aucun fichier n'est envoyé au serveur">
            <Lock aria-hidden="true" />
            Traitement 100 % local
          </span>
          {CONVERSIONS_MOCK_ACTIF && (
            <button type="button" className="conv-bouton" onClick={() => setDemandeDemo((n) => n + 1)}>
              <FlaskConical aria-hidden="true" className="text-accent-ink" />
              Démonstration
            </button>
          )}
          {stats.fichiers > 0 && (
            <button type="button" className="conv-bouton" onClick={() => setDemandeVider((n) => n + 1)}>
              <Trash2 aria-hidden="true" />
              Vider
            </button>
          )}
        </div>
      </section>

      {sens === "pdf-excel" ? (
        <PdfVersExcel onStats={setStats} demandeDemo={demandeDemo} demandeVider={demandeVider} />
      ) : (
        <ExcelVersPdf onStats={setStats} demandeDemo={demandeDemo} demandeVider={demandeVider} />
      )}
    </div>
  );
}
