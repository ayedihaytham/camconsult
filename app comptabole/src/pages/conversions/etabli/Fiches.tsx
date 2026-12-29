import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowRight, Check, ChevronDown, Columns3, Copy, Download, FileSpreadsheet, FileText, Loader2, Printer, RotateCcw, Trash2, TriangleAlert } from "lucide-react";
import { download } from "@/lib/export";
import { modeDePdf } from "@/lib/pdfToTables";
import { texteEcritures } from "@/lib/ecrituresReleve";
import { cn } from "@/lib/utils";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Colonnes } from "./Colonnes";
import { ApercuFeuille, ChoixFeuille, ChoixVue, Reglage, type Vue } from "./pieces";
import { pluriel, retenuesClasseur, unitesClasseur, type Etabli, type Fichier, type FichierClasseur, type FichierPdf } from "./useConversions";

const APERCU = "#navpanes=0&view=FitH";
const taille = (o: number) => (o < 1024 * 1024 ? `${Math.max(1, Math.round(o / 1024))} Ko` : `${(o / 1024 / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`);
const sortie = (f: Fichier) => (f.sorte === "pdf" ? `${f.baseName}.xlsx` : `${f.baseName}.pdf`);

/** La fiche d'un fichier déposé : sa tête dit ce qu'il devient ; ouverte, elle porte ses réglages, son aperçu et ses téléchargements. */
export function Fiche({ f, e }: { f: Fichier; e: Etabli }) {
  const ouverte = e.ouvert === f.id && f.status !== "cours";
  const Icone = f.sorte === "pdf" ? FileText : FileSpreadsheet;
  return (
    <li className={cn("cv-fiche", ouverte && "is-ouverte", f.status === "erreur" && "is-erreur")}>
      <button type="button" className="cv-fiche__tete" aria-expanded={ouverte} disabled={f.status === "cours"} onClick={() => e.setOuvert(ouverte ? null : f.id)}>
        <Icone aria-hidden="true" />
        <span className="cv-fiche__nom">
          <b>{f.name}</b>
          <small>
            {taille(f.file.size)}
            <ArrowRight aria-hidden="true" />
            {f.status === "erreur" ? "non converti" : sortie(f)}
          </small>
        </span>
        <Etat f={f} />
        <ChevronDown className="cv-fiche__fleche" aria-hidden="true" />
      </button>
      {ouverte && (f.status === "erreur" ? <Probleme f={f} e={e} /> : f.sorte === "pdf" ? <CorpsPdf f={f} e={e} /> : <CorpsClasseur f={f} e={e} />)}
    </li>
  );
}

/** Les réglages tiennent sur une ligne ; les questions s'ouvrent à la demande. */
function Reglages({ resume, children }: { resume: string; children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false);
  return (
    <div className="cv-bande">
      <div className="cv-resume">
        <p><b>Réglages :</b> {resume}.</p>
        <button type="button" className="efq-b is-petit" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
          {ouvert ? "Masquer les réglages" : "Modifier les réglages"}
        </button>
      </div>
      {ouvert && children}
    </div>
  );
}

function Etat({ f }: { f: Fichier }) {
  if (f.status === "cours") return <span className="efq-ton is-gris cv-etat"><Loader2 className="cv-tourne" aria-hidden="true" />{f.detail}</span>;
  if (f.status === "erreur") return <span className="efq-ton is-rouge cv-etat"><TriangleAlert aria-hidden="true" />{f.detail}</span>;
  return <span className={cn("efq-ton cv-etat", f.sorte === "pdf" && f.ocr ? "is-ambre" : "cv-ton-vert")}><Check aria-hidden="true" />{f.detail}</span>;
}

function Probleme({ f, e }: { f: Fichier; e: Etabli }) {
  const d = f.sorte === "pdf" ? f.diagnostic : undefined;
  return (
    <div className="cv-corps is-seul">
      {d ? (
        <div className="cv-probleme">
          <p><b>Ce qui bloque</b>{d.cause}</p>
          <div>
            <b>Que faire</b>
            <ol>{d.solutions.map((s) => <li key={s}>{s}</li>)}</ol>
          </div>
        </div>
      ) : (
        <p className="cv-probleme">{f.detail}</p>
      )}
      <div className="cv-gestes">
        <button type="button" className="efq-b is-petit" onClick={() => e.retirer(f.id)}><Trash2 aria-hidden="true" />Retirer</button>
        <span className="cv-reste" />
        {d && f.sorte === "pdf" && <button type="button" className="efq-b is-petit" onClick={() => void e.copierDetail(f)}><Copy aria-hidden="true" />Copier le détail</button>}
        <button type="button" className="efq-b is-petit is-plein" onClick={() => e.reessayer(f)}><RotateCcw aria-hidden="true" />Relire le fichier</button>
      </div>
    </div>
  );
}

function CorpsPdf({ f, e }: { f: FichierPdf; e: Etabli }) {
  const r = e.reglagesPdf;
  const set = (patch: Partial<typeof r>) => e.setReglagesPdf((x) => ({ ...x, ...patch }));
  const [vue, setVue] = useState<Vue>("resultat");
  const [index, setIndex] = useState(0);
  const [colonnesOuvertes, setColonnesOuvertes] = useState(false);
  const [voirEcritures, setVoirEcritures] = useState(false);
  const colonnes = e.colonnes[f.id];
  // feuillesPdf dépend des réglages et des colonnes de ce fichier.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const feuilles = useMemo(() => e.feuillesPdf(f), [f, r.tableauSeul, r.nombres, r.uneSeuleFeuille, colonnes]);
  const feuille = feuilles[Math.min(index, Math.max(0, feuilles.length - 1))] ?? null;
  const controle = feuilles.find((x) => x.name === "Contrôle") ?? null;
  const controleOk = controle ? controle.rows.slice(1).every((l) => l[4] === "OK") : false;
  // Une balance (Sage…) se contrôle sur les totaux qu'elle imprime, un relevé sur les siens.
  const balance = feuilles[0]?.name === "Balance";
  const mode = r.tableauSeul ? modeDePdf(f.pages, { nombres: r.nombres, uneSeuleFeuille: r.uneSeuleFeuille }) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const ecritures = useMemo(() => (r.tableauSeul ? e.ecrituresPdf(f) : null), [f, r.tableauSeul, r.nombres, r.compte, colonnes]);

  const resume = [
    r.tableauSeul ? "les tableaux" : "tout le document",
    r.uneSeuleFeuille ? "toutes les pages dans une feuille" : "une feuille par page",
    r.nombres ? "montants en nombres" : "montants tels qu'imprimés",
    r.modele ? "présentation du cabinet" : "sans présentation",
    r.compte.trim() && `compte ${r.compte.trim()}`,
  ].filter(Boolean).join(", ");

  return (
    <>
      <div className="cv-principal">
        <button type="button" className="efq-b is-petit is-plein" onClick={() => void e.telechargerPdf(f, "xlsx")}>
          <Download aria-hidden="true" />
          Télécharger l'Excel
        </button>
        <MenuEtats
          libelle={`Autres formats pour ${f.name}`}
          texte="Autres formats"
          icone={ChevronDown}
          inverse
          choix={[
            { libelle: "En PDF du cabinet", icone: FileText, onChoisir: () => void e.telechargerPdf(f, "pdf") },
            { libelle: "En texte brut (.txt)", icone: FileText, onChoisir: () => void e.telechargerPdf(f, "txt") },
            { libelle: "Écritures du relevé (.txt)", icone: FileText, onChoisir: () => void e.telechargerPdf(f, "ecritures") },
          ]}
        />
      </div>
    <div className="cv-corps">
        <div className="cv-alertes">
          {controle && (
            <div className={cn("cv-alerte", controleOk ? "is-ok" : "is-rouge")} role="status">
              <p><b>{balance
                ? controleOk ? "Balance contrôlée : les totaux calculés sont ceux imprimés." : "Les totaux calculés ne sont pas ceux imprimés : il manque une page ou une ligne."
                : controleOk ? "Relevé contrôlé : les totaux calculés sont ceux du relevé." : "Les totaux calculés ne sont pas ceux du relevé : vérifiez les lignes concernées."}</b></p>
              <ul>
                {controle.rows.slice(1).map((l) =>
                  String(l[0]).startsWith("Lignes dont") ? (
                    <li key={String(l[0])}>{String(l[0])} : {Number(l[1]) === 0 ? "aucune" : `${Number(l[1])} à vérifier`}</li>
                  ) : (
                    <li key={String(l[0])}>
                      {String(l[0])} : {Number(l[1]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "attendu" : "calculé"}, {Number(l[2]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })} {String(l[0]).startsWith("Ligne ") ? "lu" : balance ? "imprimé" : "au relevé"}
                      {l[4] === "OK" ? ", juste" : `, écart ${Number(l[3]).toLocaleString("fr-FR", { minimumFractionDigits: 3 })}`}
                    </li>
                  ),
                )}
              </ul>
            </div>
          )}
          {!controle && mode === "mouvements" && (
            <p className="cv-alerte is-ambre" role="alert">Non vérifiable : ce relevé n'imprime ni totaux, ni soldes, ni colonne de solde. Comparez les montants au PDF avant de les utiliser.</p>
          )}
          {f.ocr && (
            <p className={cn("cv-alerte", controleOk ? "" : "is-ambre")} role={controleOk ? "status" : "alert"}>
              {controleOk
                ? "Texte lu par reconnaissance de caractères : les montants sont confirmés par les totaux du relevé. Relisez seulement les libellés."
                : "Texte lu par reconnaissance de caractères : un chiffre peut être mal lu (un 5 pour un 6). Comparez chaque montant au PDF."}
            </p>
          )}
          {mode === "complet" && <p className="cv-alerte is-rouge" role="alert">Aucun tableau reconnu : le document passe en entier. Choisissez « Tout le document » si c'est voulu.</p>}
        </div>

      <Reglages resume={resume}>
      <div className="cv-reglages">
        <p className="cv-reglages__note">Ces réglages valent pour tous les PDF déposés.</p>
        <Reglage titre="Ce qui passe dans l'Excel" valeur={r.tableauSeul} onChange={(v) => set({ tableauSeul: v })} reponses={[
          { v: true, texte: "Les tableaux", aide: "Titres, adresses et pieds de page restent sur le PDF." },
          { v: false, texte: "Tout le document", aide: "Chaque ligne du PDF est reprise, texte compris." },
        ]} />
        <Reglage titre="Les pages" valeur={r.uneSeuleFeuille} onChange={(v) => set({ uneSeuleFeuille: v })} reponses={[
          { v: false, texte: "Une feuille chacune", aide: "Le classeur a autant de feuilles que le PDF a de pages." },
          { v: true, texte: "Toutes dans une feuille", aide: "Les pages se suivent dans une seule feuille." },
        ]} />
        <Reglage titre="Les montants" valeur={r.nombres} onChange={(v) => set({ nombres: v })} reponses={[
          { v: true, texte: "Des nombres", aide: "« 1 234,500 » devient un nombre qu'Excel additionne." },
          { v: false, texte: "Tels qu'imprimés", aide: "Gardés en texte, à l'identique du PDF." },
        ]} />
        <Reglage titre="La présentation" valeur={r.modele} onChange={(v) => set({ modele: v })} reponses={[
          { v: true, texte: "Celle du cabinet", aide: "Titre, en-têtes, dates et montants mis en forme." },
          { v: false, texte: "Aucune", aide: "Les données commencent en A1, sans mise en forme." },
        ]} />
        <label className="ef5-champ cv-compte">
          <span>Compte des écritures</span>
          <input value={r.compte} inputMode="numeric" placeholder="Facultatif" onChange={(ev) => set({ compte: ev.target.value })} />
        </label>
      </div>
      </Reglages>

      <div className="cv-resultat" data-tour="conversions-results">
        <div className="cv-barre">
          <ChoixVue vue={vue} onVue={setVue} resultat="L'Excel" origine="Le PDF" />
          {vue !== "origine" && <ChoixFeuille feuilles={feuilles} index={index} onChoisir={setIndex} />}
          <span className="cv-reste" />
          {r.tableauSeul && !colonnesOuvertes && (
            <button type="button" className="efq-lien" onClick={() => setColonnesOuvertes(true)}>
              <Columns3 aria-hidden="true" />
              {colonnes ? "Changer les colonnes" : "Colonnes mal rangées ?"}
            </button>
          )}
          {colonnes && !colonnesOuvertes && (
            <button type="button" className="efq-lien" onClick={() => e.setColonnes((c) => Object.fromEntries(Object.entries(c).filter(([id]) => id !== f.id)))}>
              Revenir à la lecture automatique
            </button>
          )}
        </div>

        {colonnesOuvertes && (
          <Colonnes
            pages={f.pages}
            onFermer={() => setColonnesOuvertes(false)}
            onValider={(choix) => {
              e.setColonnes((c) => ({ ...c, [f.id]: choix }));
              setColonnesOuvertes(false);
            }}
          />
        )}

        <div className={cn("cv-vues", vue === "deux" && "is-deux")}>
          {vue !== "origine" && <ApercuFeuille feuille={feuille} />}
          {vue !== "resultat" && <Origine url={f.pdfUrl} titre={f.name} onTelecharger={() => download(f.file, f.name)} />}
        </div>

        {ecritures && (
          <div className="cv-ecritures">
            <button type="button" className="efq-lien" aria-expanded={voirEcritures} onClick={() => setVoirEcritures((x) => !x)}>
              <ChevronDown aria-hidden="true" className={cn(voirEcritures && "is-tourne")} />
              Fichier d'écritures : {pluriel(ecritures.length / 2, "mouvement")}, deux lignes chacun
            </button>
            {voirEcritures && <pre aria-label="Contenu du fichier d'écritures">{texteEcritures(ecritures)}</pre>}
          </div>
        )}
      </div>

      <div className="cv-gestes">
        <button type="button" className="efq-b is-petit" onClick={() => e.retirer(f.id)}><Trash2 aria-hidden="true" />Retirer</button>
      </div>
    </div>
    </>
  );
}

function CorpsClasseur({ f, e }: { f: FichierClasseur; e: Etabli }) {
  const r = e.reglagesClasseur;
  const set = (patch: Partial<typeof r>) => e.setReglagesClasseur((x) => ({ ...x, ...patch }));
  const [vue, setVue] = useState<Vue>("resultat");
  const [index, setIndex] = useState(0);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfErreur, setPdfErreur] = useState(false);
  const unites = unitesClasseur(f, r.seulementTableaux);
  const feuille = unites[Math.min(index, Math.max(0, unites.length - 1))] ?? null;
  const gardees = retenuesClasseur(f, r.seulementTableaux);
  const aucunTableau = r.seulementTableaux && f.tableaux.length === 0;
  const { pdfDeClasseurs } = e;

  // Le PDF produit se refait à chaque changement de réglage ou de tableau gardé, seulement quand on le regarde.
  useEffect(() => {
    if (vue === "resultat") return;
    let annule = false;
    let courante: string | null = null;
    setPdfErreur(false);
    void pdfDeClasseurs([f])
      .then((doc) => {
        if (annule) return;
        courante = doc ? URL.createObjectURL(doc.output("blob")) : null;
        setPdfUrl(courante);
      })
      .catch(() => !annule && setPdfErreur(true));
    return () => {
      annule = true;
      if (courante) URL.revokeObjectURL(courante);
    };
  }, [f, vue, pdfDeClasseurs]);

  const tableaux = r.seulementTableaux && !aucunTableau;
  const resume = [
    tableaux ? "les tableaux" : "les feuilles entières",
    gardees.length < unites.length && `${gardees.length} sur ${unites.length} ${tableaux ? "tableaux gardés" : "feuilles gardées"}`,
    r.modele ? "Excel à la présentation du cabinet" : "Excel sans présentation",
  ].filter(Boolean).join(", ");

  return (
    <>
      <div className="cv-principal">
        <button type="button" className="efq-b is-petit is-plein" disabled={gardees.length === 0} onClick={() => void e.telechargerClasseur(f, "pdf")}>
          <Download aria-hidden="true" />
          Télécharger le PDF
        </button>
        <MenuEtats
          libelle={`Autres formats pour ${f.name}`}
          texte="Autres formats"
          icone={ChevronDown}
          inverse
          choix={[
            { libelle: "En Excel", icone: FileSpreadsheet, onChoisir: () => void e.telechargerClasseur(f, "xlsx") },
            { libelle: "En texte brut (.txt)", icone: FileText, onChoisir: () => void e.telechargerClasseur(f, "txt") },
          ]}
        />
      </div>
    <div className="cv-corps">
      {aucunTableau && <p className="cv-alerte is-ambre" role="status">Aucun tableau repéré dans ce classeur : les feuilles entières passent dans le PDF.</p>}

      <Reglages resume={resume}>
      <div className="cv-reglages">
        <p className="cv-reglages__note">Ces réglages valent pour tous les classeurs déposés.</p>
        <Reglage titre="Ce qui passe dans le PDF" valeur={r.seulementTableaux} onChange={(v) => set({ seulementTableaux: v })} reponses={[
          { v: true, texte: "Les tableaux", aide: "Titres, adresses et mentions autour des tableaux restent dans le classeur." },
          { v: false, texte: "Les feuilles entières", aide: "Tout le classeur passe tel quel, les nombres tels qu'Excel les affiche." },
        ]} />
        {unites.length > 1 && (
          <fieldset className="cv-gardes">
            <legend>{r.seulementTableaux && !aucunTableau ? "Tableaux gardés" : "Feuilles gardées"}</legend>
            {unites.map((u) => (
              <label key={u.name}>
                <input type="checkbox" checked={!f.exclues.includes(u.name)} onChange={() => e.basculerTableau(f, u.name)} />
                {u.name}
              </label>
            ))}
          </fieldset>
        )}
        <Reglage titre="Si vous le voulez en Excel" valeur={r.modele} onChange={(v) => set({ modele: v })} reponses={[
          { v: true, texte: "Présentation du cabinet", aide: "Titre, en-têtes, dates et montants mis en forme." },
          { v: false, texte: "Sans présentation", aide: "Les données commencent en A1." },
        ]} />
      </div>
      </Reglages>

      <div className="cv-resultat" data-tour="conversions-results">
        <div className="cv-barre">
          <ChoixVue vue={vue} onVue={setVue} resultat="Le tableau" origine="Le PDF" />
          {vue !== "origine" && <ChoixFeuille feuilles={unites} index={index} onChoisir={setIndex} libelle="Tableau affiché" />}
        </div>
        <div className={cn("cv-vues", vue === "deux" && "is-deux")}>
          {vue !== "origine" && <ApercuFeuille feuille={feuille} />}
          {vue !== "resultat" &&
            (pdfErreur ? (
              <p className="cv-alerte is-rouge" role="alert">Le PDF n'a pas pu être préparé.</p>
            ) : gardees.length === 0 ? (
              <p className="ef5-vide">Aucun tableau gardé : rien ne passe dans le PDF.</p>
            ) : (
              <Origine url={pdfUrl} titre={`${f.baseName}.pdf`} />
            ))}
        </div>
      </div>

      <div className="cv-gestes">
        <button type="button" className="efq-b is-petit" onClick={() => e.retirer(f.id)}><Trash2 aria-hidden="true" />Retirer</button>
      </div>
    </div>
    </>
  );
}

/** Un PDF dans la fiche : le document d'origine, ou celui que l'on va produire. */
function Origine({ url, titre, onTelecharger }: { url: string | null; titre: string; onTelecharger?: () => void }) {
  const [cadre, setCadre] = useState<HTMLIFrameElement | null>(null);
  return (
    <figure className="cv-pdf">
      <figcaption>
        <b>{titre}</b>
        <button type="button" className="efq-menu__bouton" aria-label={`Imprimer ${titre}`} disabled={!url} onClick={() => cadre?.contentWindow?.print()}>
          <Printer aria-hidden="true" />
        </button>
        {onTelecharger && (
          <button type="button" className="efq-menu__bouton" aria-label={`Télécharger ${titre} d'origine`} onClick={onTelecharger}>
            <Download aria-hidden="true" />
          </button>
        )}
      </figcaption>
      {url ? <iframe ref={setCadre} src={`${url}${APERCU}`} title={titre} /> : <p className="cv-attente"><Loader2 className="cv-tourne" aria-hidden="true" />Préparation du PDF…</p>}
    </figure>
  );
}
