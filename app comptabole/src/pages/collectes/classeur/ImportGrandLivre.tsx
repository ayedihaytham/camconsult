import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { dateCourte, pluriel } from "@/lib/collecte/enveloppes";
import { dejaPresente, ligneDepuisEcriture, lireGrandLivre, TABLEAU_PAR_NATURE, virementDepuisLigne, virementSwiftDejaPresent, type EcritureLivre, type GrandLivre } from "@/lib/collecte/grandLivre";
import { TAB_BY_KEY, type TabRow } from "@/lib/collecte/tabs";
import { lireFichierPdf, nombreDeCaracteres, reconstruireTableau } from "@/lib/pdfToTables";
import { useCollectes } from "@/store/collectes";
import { useEtatSwift } from "@/store/etatSwift";
import type { CollecteFull } from "@/types";

type Etat = "prete" | "doublon" | "absent" | "ferme" | "report" | "aclasser";
const RAISON: Record<Exclude<Etat, "prete">, string> = {
  doublon: "Déjà dans le tableau",
  absent: "Tableau pas dans cette collecte",
  ferme: "Tableau fermé à la modification",
  report: "Solde antérieur, à justifier",
  aclasser: "À classer à la main",
};
const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

/**
 * Le grand-livre (PDF Sage 100) rangé dans la collecte : chaque écriture est proposée dans le tableau que dit son libellé ; celles déjà
 * saisies, d'un tableau fermé ou du solde antérieur sont écartées. Le document est lu dans le navigateur, jamais envoyé au serveur ;
 * seules les lignes choisies sont enregistrées, à la suite de celles du tableau.
 */
export function ImportGrandLivre({ c, modifiable, onFermer }: { c: CollecteFull; modifiable: (onglet: string) => boolean; onFermer: () => void }) {
  const saveLignes = useCollectes((s) => s.saveLignes);
  const virementsSwift = useEtatSwift((s) => s.virements);
  useEffect(() => {
    void useEtatSwift.getState().fetch(c.societeId).catch(() => undefined);
  }, [c.societeId]);
  const [livre, setLivre] = useState<GrandLivre | null>(null);
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState("");
  const [lecture, setLecture] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [choix, setChoix] = useState<Set<number>>(new Set());

  const lignesDe = (onglet: string): TabRow[] => c.lignes.filter((l) => l.onglet === onglet).sort((a, b) => a.ordre - b.ordre).map((l) => l.data as TabRow);
  const classer = (l: GrandLivre) =>
    l.ecritures.map((e): { e: EcritureLivre; table: string | null; etat: Etat } => {
      const table = TABLEAU_PAR_NATURE[e.nature];
      if (e.nature === "report") return { e, table: null, etat: "report" };
      if (!table) return { e, table: null, etat: "aclasser" };
      if (!c.onglets.includes(table)) return { e, table, etat: "absent" };
      if (!modifiable(table)) return { e, table, etat: "ferme" };
      const deja = table === "etat_swift" ? virementSwiftDejaPresent(e, virementsSwift) : dejaPresente(table, e, lignesDe(table));
      return { e, table, etat: deja ? "doublon" : "prete" };
    });
  const lignes = livre ? classer(livre) : [];
  const selection = lignes.filter((l, i) => choix.has(i) && l.etat === "prete");
  const parTable = useMemo(() => {
    const m = new Map<string, { n: number; total: number }>();
    for (const l of selection) {
      const t = m.get(l.table!) ?? { n: 0, total: 0 };
      m.set(l.table!, { n: t.n + 1, total: t.total + l.e.montant });
    }
    return m;
  }, [selection]);
  const attente = useMemo(() => {
    const ec = livre?.ecritures.filter((e) => e.classe === "attente") ?? [];
    const report = ec.filter((e) => e.nature === "report").reduce((s, e) => s + e.credit - e.debit, 0);
    if (report <= 0) return null;
    const recus = ec.filter((e) => e.nature !== "report").reduce((s, e) => s + e.credit, 0);
    const payes = ec.filter((e) => e.nature !== "report").reduce((s, e) => s + e.debit, 0);
    return { report, fin: report + recus - payes };
  }, [livre]);

  async function lire(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setLecture(true);
    setErreur("");
    setLivre(null);
    try {
      if (!/\.pdf$/i.test(f.name)) throw new Error("Choisissez le grand-livre exporté en PDF depuis Sage 100.");
      const pages = await lireFichierPdf(f);
      if (nombreDeCaracteres(pages) === 0) throw new Error("PDF scanné (image) : il ne contient pas de texte à lire.");
      const lu = lireGrandLivre(pages.map((p) => reconstruireTableau(p, { nombres: false }) as string[][]));
      if (!lu) throw new Error("Document non reconnu : seul le grand-livre PDF de Sage 100 est lu (Date, Journal, N° pièce, Libellé, Débit, Crédit).");
      setNom(f.name);
      setLivre(lu);
      setChoix(new Set(classer(lu).flatMap((l, i) => (l.etat === "prete" ? [i] : []))));
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Fichier illisible.");
    } finally {
      setLecture(false);
    }
  }

  async function ranger() {
    if (!selection.length || envoi) return;
    setEnvoi(true);
    const echecs: string[] = [];
    let n = 0;
    for (const [table] of parTable) {
      const def = TAB_BY_KEY[table];
      const ici = selection.filter((x) => x.table === table);
      try {
        if (def.module) {
          // Virements SWIFT : créés dans leur module, en brouillons à vérifier.
          for (const l of ici) await useEtatSwift.getState().create(c.societeId, virementDepuisLigne(ligneDepuisEcriture(table, l.e)));
        } else {
          const base = Object.fromEntries(def.columns.map((col) => [col.key, col.defaut ?? ""]));
          const toutes = [...lignesDe(table), ...ici.map((l) => ({ ...base, ...ligneDepuisEcriture(table, l.e) }))];
          const sortie = def.derive ? def.derive(toutes) : toutes;
          await saveLignes(c.id, table, sortie.map((data, ordre) => ({ data, ordre })));
        }
        n += ici.length;
      } catch {
        echecs.push(def.label);
      }
    }
    setEnvoi(false);
    if (n) toast.success(`${pluriel(n, "ligne rangée", "lignes rangées")} dans les tableaux`);
    if (echecs.length) toast.error(`Import impossible dans : ${echecs.join(", ")}`);
    else onFermer();
  }

  return (
    <>
      <header className="ev-grande__tete">
        <div>
          <h2>Importer le grand-livre</h2>
          <p>Chaque écriture est proposée dans le tableau que dit son libellé ; rien n'est rangé avant votre accord.</p>
        </div>
        <ReposerCarte libelle="Fermer" />
      </header>
      <div className="ev-grande__corps">
        <label className="cl-depot">
          <Upload aria-hidden="true" />
          <span>{lecture ? "Lecture du PDF…" : nom ? `${nom} : choisir un autre fichier` : "Choisir le grand-livre (PDF de Sage 100)"}</span>
          <input type="file" accept=".pdf,application/pdf" className="sr-only" disabled={lecture} onChange={(e) => void lire(e)} />
        </label>
        {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
        {livre && (
          <>
            <p className="ev-aide">
              {livre.comptes.length > 1 ? `${livre.comptes.length} comptes` : `Compte ${livre.compte || "—"}`} de {livre.societe || "—"}, {pluriel(livre.ecritures.length, "écriture")}.
              {livre.controle === true && " Les totaux du document sont retrouvés."}
              {livre.controle === false && <b className="is-rouge"> Les écritures lues ne retrouvent pas les totaux imprimés : une ligne a pu être mal lue.</b>}
            </p>
            {attente && (
              <p className="ev-motif">
                <b>Solde antérieur à justifier : {nf.format(attente.report)} {c.devise}.</b> Il n'est pas importé ; reste à justifier en fin de période :{" "}
                {nf.format(attente.fin)} {c.devise}.
              </p>
            )}
            {parTable.size > 0 && (
              <ul className="cl-parts">
                {[...parTable].map(([t, v]) => <li key={t}><b>{TAB_BY_KEY[t].label}</b> {pluriel(v.n, "ligne")}, {nf.format(v.total)}</li>)}
              </ul>
            )}
            <div className="ev-cadre">
              <table className="ev-table">
                <caption className="sr-only">Écritures du grand-livre</caption>
                <thead>
                  <tr>
                    <th scope="col"><span className="sr-only">Importer</span></th>
                    <th scope="col">Date</th>
                    <th scope="col">Libellé</th>
                    <th scope="col" className="is-nombre">Montant</th>
                    <th scope="col">Vers</th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((l, i) => (
                    <tr key={i} className={l.etat === "prete" ? "" : "cl-ecartee"}>
                      <td>
                        <input
                          type="checkbox"
                          className="cl-coche"
                          checked={choix.has(i)}
                          disabled={l.etat !== "prete"}
                          aria-label={`Importer ${l.e.libelle}`}
                          onChange={(e) => setChoix((s) => {
                            const n = new Set(s);
                            if (e.target.checked) n.add(i);
                            else n.delete(i);
                            return n;
                          })}
                        />
                      </td>
                      <td>{dateCourte(l.e.date)}</td>
                      <td className="cl-libelle"><b>{l.e.libelle}</b><small>{l.e.sousType}</small></td>
                      <td className="is-nombre">{nf.format(l.e.montant)}</td>
                      <td>{l.etat === "prete" ? TAB_BY_KEY[l.table!].label : RAISON[l.etat]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="ev-verdict">
          <span className="ev-verdict__reste" />
          <button type="button" className="tt-b is-petit" onClick={onFermer} disabled={envoi}>Annuler</button>
          <button type="button" className="tt-b is-petit is-plein" disabled={!selection.length || envoi} onClick={() => void ranger()}>
            {envoi ? "Rangement…" : `Ranger ${pluriel(selection.length, "ligne")}`}
          </button>
        </div>
      </div>
    </>
  );
}
