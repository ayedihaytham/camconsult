import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Activity,
  Boxes,
  Building2,
  Calculator,
  ClipboardList,
  Database,
  FileSpreadsheet,
  FileText,
  FolderTree,
  KeyRound,
  Landmark,
  ListChecks,
  MessageSquare,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  ShieldAlert,
  UserRound,
  Users,
  Download,
  type LucideIcon,
} from "lucide-react";
import { exportRows, type ExportColumn, type ExportFormat } from "@/lib/export";
import { printTable } from "@/lib/print";
import { compteurs, garde, initiales, libelleAction, libelleSujet, nomJour, parJour, sensible, type FiltreJournal } from "@/lib/journalMainCourante";
import { cn, formatDate, formatTime } from "@/lib/utils";
import { useJournal, type JournalEntry } from "@/store/journal";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./journal.css";

const ICONE_SUJET: Record<string, LucideIcon> = {
  compte: KeyRound,
  societe: Building2,
  employe: Users,
  employe_societe: UserRound,
  tache: ListChecks,
  collecte: ClipboardList,
  bordereau: Landmark,
  stock: Boxes,
  balance: Calculator,
  dossier: FolderTree,
  fichier: FileText,
  message: MessageSquare,
  donnees: Database,
  facture: Receipt,
};
const TON_ACTION: Record<string, string> = {
  creation: "is-vert",
  modification: "is-bleu",
  duplication: "is-bleu",
  import: "is-bleu",
  suppression: "is-rouge",
  reinitialisation: "is-rouge",
  acces: "is-ambre",
  connexion: "is-gris",
  deconnexion: "is-gris",
};

const COLONNES: ExportColumn<JournalEntry>[] = [
  { header: "Date", value: (e) => `${formatDate(e.at)} ${formatTime(e.at)}` },
  { header: "Utilisateur", value: (e) => e.actor },
  { header: "Action", value: (e) => libelleAction(e.action) },
  { header: "Sujet", value: (e) => libelleSujet(e.entity) },
  { header: "Élément", value: (e) => e.label },
];

function Geste({ e }: { e: JournalEntry }) {
  const Icone = ICONE_SUJET[e.entity] ?? Activity;
  const s = sensible(e);
  const systeme = !e.actor || e.actor === "Système";
  return (
    <li className={cn("jo-geste", s && "is-sensible")}>
      <time dateTime={e.at}>{formatTime(e.at)}</time>
      <span className={cn("jo-auteur", systeme && "is-systeme")} aria-hidden="true">
        {systeme ? "–" : initiales(e.actor)}
      </span>
      <p>
        <b>{e.actor || "Système"}</b>
        <span className={cn("efq-ton jo-action", TON_ACTION[e.action] ?? "is-gris")}>
          {s && <ShieldAlert aria-hidden="true" />}
          {libelleAction(e.action)}
          {s && <span className="sr-only">, geste sensible</span>}
        </span>
        <span className="jo-libelle">{e.label}</span>
      </p>
      <small className="jo-sujet">
        <Icone aria-hidden="true" />
        {libelleSujet(e.entity)}
      </small>
    </li>
  );
}

export function JournalMainCourante() {
  const entries = useJournal((s) => s.entries);
  const loading = useJournal((s) => s.loading);
  const erreur = useJournal((s) => s.error);
  const fetchJournal = useJournal((s) => s.fetch);
  const [aCharge, setACharge] = useState(false);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<FiltreJournal | null>(null);
  const [sansConnexions, setSansConnexions] = useState(true);

  const charger = () => {
    let courant = true;
    void fetchJournal().finally(() => courant && setACharge(true));
    return () => {
      courant = false;
    };
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(charger, [fetchJournal]);

  const c = useMemo(() => compteurs(entries), [entries]);
  const affiches = useMemo(() => entries.filter((e) => garde(e, { q, filtre, sansConnexions })), [entries, q, filtre, sansConnexions]);
  const jours = useMemo(() => parJour(affiches), [affiches]);
  const basculer = (f: FiltreJournal) => setFiltre(filtre === f ? null : f);

  const exporter = (format: ExportFormat) => {
    exportRows("journal", affiches, COLONNES, format);
    toast.success(`journal.${format} : ${affiches.length} ligne${affiches.length > 1 ? "s" : ""}`);
  };
  const totaux: TotalEntete[] = [
        { cle: "aujourdhui", valeur: c.aujourdhui, libelle: c.aujourdhui > 1 ? "gestes aujourd'hui" : "geste aujourd'hui", actif: filtre === "aujourdhui", onChoisir: () => basculer("aujourdhui") },
        { cle: "sensibles", valeur: c.sensibles, libelle: "accès, suppressions et réinitialisations", alerte: c.sensibles > 0, actif: filtre === "sensibles", onChoisir: () => basculer("sensibles") },
        { cle: "personnes", valeur: c.personnes, libelle: c.personnes > 1 ? "personnes actives aujourd'hui" : "personne active aujourd'hui" },
      ];

  return (
    <div className="tt ef bq jo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, qui a fait quoi"
          titre="Journal"
          phrase="Chaque geste fait dans l'application, à l'heure près, du plus récent au plus ancien. Les gestes sensibles portent un bouclier."
          libelleTotaux="Le journal"
          chargement={!aCharge}
          totaux={totaux}
          tours={{ outils: "journal-filters", actions: "journal-actions" }}
          outils={
            <>
              <label className="tt-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher dans le journal</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Personne, société, n°, mot" />
              </label>
              <span className="jo-choix" role="group" aria-label="Connexions">
                <button type="button" aria-pressed={sansConnexions} onClick={() => setSansConnexions(true)}>
                  Sans les connexions
                </button>
                <button type="button" aria-pressed={!sansConnexions} onClick={() => setSansConnexions(false)}>
                  Avec
                </button>
              </span>
            </>
          }
          actions={
            <MenuEtats
              sombre
              classe="em-b"
              libelle="Exporter le journal"
              texte="Exporter"
              icone={Download}
              choix={[
                { libelle: "Excel (ce qui est affiché)", icone: FileSpreadsheet, onChoisir: () => exporter("xlsx"), desactive: !affiches.length },
                { libelle: "CSV", icone: FileText, onChoisir: () => exporter("csv"), desactive: !affiches.length },
                {
                  libelle: "Imprimer",
                  icone: Printer,
                  desactive: !affiches.length,
                  onChoisir: () =>
                    printTable({ title: "Journal d'activité", subtitle: filtre === "sensibles" ? "Gestes sensibles" : filtre === "aujourdhui" ? "Aujourd'hui" : undefined, columns: COLONNES, rows: affiches }),
                },
              ]}
            />
          }
        />

        {!aCharge && loading ? (
          <p className="bq-attente is-sombre">Le journal arrive sur la table…</p>
        ) : erreur && entries.length === 0 ? (
          <div className="bq-vide">
            <Activity aria-hidden="true" />
            <h2>Le journal n'a pas pu être lu</h2>
            <p>Le serveur n'a pas répondu. Les gestes restent enregistrés ; relancez la lecture.</p>
            <button type="button" className="efq-b" onClick={charger}>
              <RotateCcw aria-hidden="true" />
              Relire le journal
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="bq-vide">
            <Activity aria-hidden="true" />
            <h2>Aucun geste enregistré</h2>
            <p>Chaque création, modification, suppression ou connexion s'inscrit ici d'elle-même.</p>
          </div>
        ) : (
          <section className="jo-feuille" aria-label="Main courante" data-tour="journal-register">
            {jours.length === 0 ? (
              <p className="ef5-vide jo-vide">
                Rien ne répond{q.trim() ? ` à « ${q.trim()} »` : ""}.{sansConnexions && filtre !== "sensibles" ? " Les connexions sont masquées." : ""}{" "}
                <button type="button" className="efq-lien" onClick={() => (setQ(""), setFiltre(null), setSansConnexions(false))}>
                  Tout afficher
                </button>
              </p>
            ) : (
              jours.map((j) => (
                <section key={j.jour} className="jo-jour" aria-labelledby={`jo-${j.jour}`}>
                  <h2 id={`jo-${j.jour}`}>
                    {nomJour(j.jour)}{" "}
                    <small>
                      {j.entrees.length} geste{j.entrees.length > 1 ? "s" : ""}
                    </small>
                  </h2>
                  <ol className="jo-gestes">
                    {j.entrees.map((e) => (
                      <Geste key={e.id} e={e} />
                    ))}
                  </ol>
                </section>
              ))
            )}
          </section>
        )}
        {aCharge && entries.length > 0 && (
          <p className="jo-fin">
            Le journal montre ici les 500 gestes les plus récents{entries.length ? `, depuis le ${formatDate(entries[entries.length - 1].at)}` : ""} ; l'export reprend ce qui est affiché.
          </p>
        )}
      </div>
    </div>
  );
}

