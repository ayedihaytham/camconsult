import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { FileSpreadsheet, FileText, FolderOpen, Layers, Search } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { GrandeCarte, MenuCarte, ReposerCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { provisionnerArborescenceSociete } from "@/lib/classement";
import { exportRows } from "@/lib/export";
import { cheminDe, contenuTiroir, correspond, descendance, estExercice, majuscule, moisEcoules, moisSansPiece, plaqueExercice, sigle } from "@/lib/structuration/meuble";
import { anneeDuLibelle, comptesParMois, MOIS_COMPLETS } from "@/lib/structurationMois";
import { formatDate } from "@/lib/utils";
import { logJournal } from "@/store/journal";
import { useData, useNoeuds, useSocietes } from "@/store/data";
import { useSocieteActiveStore } from "@/store/societeActive";
import type { Noeud } from "@/types";
import { armoiresDe, COMMUN, fichiersDe, useGroupeAnnee } from "../useGroupeAnnee";
import { useActionsNoeud } from "./actions";
import { ApercuFichier, NouveauDossier } from "./Outils";
import { IconeFichier, TiroirOuvert, type DroitsMeuble } from "./TiroirOuvert";
import "./meuble.css";

const pluriel = (n: number, un: string, plusieurs = `${un}s`) => `${n} ${n > 1 ? plusieurs : un}`;

/**
 * La Structuration en « meuble » (docs/structuration-meuble.md) : pour la société choisie, un meuble par exercice (« Comptabilité
 * générale 2026 »), un tiroir par dossier ; chaque tiroir montre ses douze mois. On le tire pour voir ses pièces et y déposer.
 * Les dossiers sans année (dossier permanent) sont des chemises à part.
 */
export function MeublePage() {
  const { isAdmin, can, canSeeSociete, poste } = usePermissions();
  const client = poste === "societe_employe";
  const droits: DroitsMeuble = {
    creer: isAdmin || can("deposerFichiers"),
    deposer: isAdmin || can("deposerFichiers") || client,
    modifier: isAdmin || can("modifierSocietes"),
    supprimer: isAdmin || can("supprimer"),
  };
  const tous = useNoeuds();
  const societes = useSocietes();
  const nodes = useMemo(() => tous.filter((n) => canSeeSociete(n.societeId)), [tous, canSeeSociete]);
  const parId = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const roots = useMemo(() => nodes.filter((n) => n.parentId === null), [nodes]);
  const getSocieteById = useCallback((id: string | null | undefined) => societes.find((s) => s.id === id) ?? null, [societes]);
  const selection = useGroupeAnnee(nodes, roots, getSocieteById);
  const { groupe, groupes, annee, annees } = selection;
  const actions = useActionsNoeud();

  const [tire, setTire] = useState<{ id: string; depart?: string; initiaux?: File[] } | null>(null);
  const [apercu, setApercu] = useState<Noeud | null>(null);
  const [recherche, setRecherche] = useState("");
  const [preparer, setPreparer] = useState(false);

  // Les armoires de l'année : celles qui portent une année sont des meubles ; les autres (dossier permanent…) des chemises.
  const armoires = useMemo(() => armoiresDe(groupe, nodes, annee), [groupe, nodes, annee]);
  const meubles = armoires.filter((a) => estExercice(a.annuel));
  const chemises = armoires.filter((a) => !estExercice(a.annuel)).map((a) => a.annuel);
  const ecoules = moisEcoules(annee);
  const nbDocuments = meubles.reduce((t, a) => t + a.tiroirs.reduce((u, x) => u + x.fichiers.length, 0), 0);
  const nbTrous = meubles.reduce((t, a) => t + a.tiroirs.filter((x) => moisSansPiece(x.dossier.libelle, comptesParMois(x.dossier.id, nodes, annee), ecoules).length > 0).length, 0);
  const societe = groupe && groupe.cle !== COMMUN ? getSocieteById(groupe.cle) : null;

  // Ouvrir un nœud : choisir sa société et son exercice, tirer le tiroir qui le contient, et l'aperçu si c'est un fichier.
  const ouvrir = useCallback(
    (x: Noeud) => {
      const ch = cheminDe(x.id, parId);
      const racine = ch[0];
      if (!racine) return;
      selection.setChoix(racine.societeId ?? COMMUN);
      const exercice = ch[1] && estExercice(ch[1]) ? ch[1] : null;
      const a = exercice ? anneeDuLibelle(exercice.libelle) : null;
      if (a !== null) selection.setAnneeChoix(a);
      const tiroir = exercice ? ch[2] : ch[1];
      if (tiroir && tiroir.type === "dossier") {
        const dossier = x.type === "dossier" ? x : parId.get(x.parentId ?? "");
        setTire({ id: tiroir.id, depart: dossier && dossier.id !== tiroir.id ? dossier.id : undefined });
      }
      if (x.type === "fichier") setApercu(x);
      setRecherche("");
    },
    [parId, selection],
  );

  // Lien ?dossier= (depuis un autre module) : le tiroir s'ouvre sur ce dossier.
  const [params, setParams] = useSearchParams();
  const dossierParam = params.get("dossier");
  useEffect(() => {
    const d = dossierParam ? parId.get(dossierParam) : null;
    if (!d) return;
    ouvrir(d);
    const p = new URLSearchParams(params);
    p.delete("dossier");
    setParams(p, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dossierParam, parId.size]);

  const resultats = recherche.trim().length >= 2 ? nodes.filter((n) => correspond(n, recherche)).slice(0, 12) : [];
  const tiroirTire = tire ? parId.get(tire.id) : null;
  const anneeTiroir = tiroirTire ? (() => {
    const ex = cheminDe(tiroirTire.id, parId).find(estExercice);
    return ex ? anneeDuLibelle(ex.libelle) : null;
  })() : null;

  function exporter(format: "xlsx" | "pdf") {
    if (!groupe) return;
    const lignes = groupe.roots.flatMap((r) => descendance(r.id, nodes)).map((id) => parId.get(id)!).filter(Boolean);
    const chemin = (n: Noeud) => cheminDe(n.id, parId).slice(0, -1).map((x) => x.libelle).join(" › ");
    const nom = societe?.raisonSociale ?? groupe.label;
    if (format === "xlsx") {
      exportRows("structuration", lignes, [
        { header: "Libellé", value: (n) => n.libelle },
        { header: "Rangé dans", value: chemin },
        { header: "Type", value: (n) => (n.type === "dossier" ? "Dossier" : (n.format ?? "Fichier").toUpperCase()) },
        { header: "Déposé le", value: (n) => formatDate(n.creeLe) },
      ], "xlsx");
      toast.success(`Archives de ${nom} exportées en Excel`);
      return;
    }
    void import("@/lib/pdfTables")
      .then(({ downloadTablesPdf }) => downloadTablesPdf({
        title: "Archives",
        subtitle: nom,
        sheets: [{ name: "Archives", headerRow: true, rows: [["Libellé", "Rangé dans", "Type", "Déposé le"], ...lignes.map((n) => [n.libelle, chemin(n), n.type === "dossier" ? "Dossier" : (n.format ?? "Fichier").toUpperCase(), formatDate(n.creeLe)])] }],
        fileName: "archives.pdf",
        plain: true,
      }))
      .then(() => toast.success(`Archives de ${nom} exportées en PDF`), () => toast.error("PDF impossible"));
  }

  const phrase = !groupe
    ? selection.sansArborescence
      ? "Cette société n'a pas encore d'archives."
      : client
        ? "Le cabinet n'a pas encore préparé les dossiers de votre société : ils apparaîtront ici."
        : "Aucune archive pour l'instant."
    : `${client ? "Votre société" : (societe?.raisonSociale ?? groupe.label)}. Tirez un tiroir pour voir ses mois${droits.deposer ? " et y déposer" : ""}.`;
  const totaux = groupe
    ? [
        { cle: "documents", valeur: nbDocuments, libelle: `${nbDocuments > 1 ? "documents" : "document"}${annee ? ` en ${annee}` : ""}` },
        ...(nbTrous ? [{ cle: "trous", valeur: nbTrous, libelle: nbTrous > 1 ? "tiroirs avec des mois vides" : "tiroir avec des mois vides", alerte: true }] : []),
      ]
    : [];

  return (
    <div className="tt mb">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre={client ? "Vos archives" : "Les archives"}
          phrase={phrase}
          libelleTotaux="Les archives de la société"
          totaux={totaux}
          outils={
            <>
              <div className="mb-chercher">
                <label className="tt-recherche" data-tour="page-recherche">
                  <Search aria-hidden="true" />
                  <span className="sr-only">Chercher dans les archives</span>
                  <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un dossier, un fichier" />
                </label>
                {recherche.trim().length >= 2 && (
                  <ul className="mb-resultats tt-jetons" aria-label="Résultats">
                    {resultats.map((n) => (
                      <li key={n.id}>
                        <button type="button" onClick={() => ouvrir(n)}>
                          {n.type === "fichier" ? <IconeFichier f={n} /> : <FolderOpen aria-hidden="true" />}
                          <span><b>{n.libelle}</b><small>{cheminDe(n.id, parId).slice(0, -1).map((x) => x.libelle).join(" › ") || "Racine"}</small></span>
                        </button>
                      </li>
                    ))}
                    {resultats.length === 0 && <li className="mb-resultats__vide">Rien ne porte ce nom.</li>}
                  </ul>
                )}
              </div>
              {groupes.length > 1 && (
                <div className="mb-choix">
                  <label htmlFor="mb-societe">Société</label>
                  <ChoixTable
                    id="mb-societe"
                    ton="sombre"
                    value={groupe?.cle ?? ""}
                    placeholder={groupe ? undefined : "Choisir une société"}
                    onChange={(v) => (selection.setChoix(v), setTire(null))}
                    options={groupes.map((g) => ({ value: g.cle, label: g.label }))}
                  />
                </div>
              )}
            </>
          }
          actions={
            !client && (
              <>
                {groupe && (
                  <MenuCarte
                    sombre
                    libelle="Exporter les archives de la société"
                    actions={[
                      { libelle: "Classeur Excel", icone: FileSpreadsheet, onChoisir: () => exporter("xlsx") },
                      { libelle: "PDF", icone: FileText, onChoisir: () => exporter("pdf") },
                    ]}
                  />
                )}
                {isAdmin && (
                  <button type="button" className="em-b is-plein" onClick={() => setPreparer(true)}>
                    <Layers aria-hidden="true" />Préparer un exercice
                  </button>
                )}
              </>
            )
          }
        />

        {!groupe && <AucuneArchive droits={droits} sansArborescence={selection.sansArborescence} />}

        {meubles.map((m) => {
          const plaque = plaqueExercice(m.annuel.libelle);
          return (
            <section key={m.annuel.id} className="mb-meuble" aria-label={`${plaque} ${annee ?? ""}`} data-tour="structuration-meuble">
              <header className="mb-fronton">
                {annees.length > 1 ? (
                  <div className="mb-exercices" role="group" aria-label="Exercice">
                    {annees.map((a) => (
                      <button key={a} type="button" aria-pressed={a === annee} onClick={() => (selection.setAnneeChoix(a), setTire(null))}>{a}</button>
                    ))}
                  </div>
                ) : (
                  <span className="mb-exercices"><button type="button" aria-pressed="true">{annee}</button></span>
                )}
                <span className="mb-plaque">{plaque}</span>
              </header>
              <ul className="mb-tiroirs">
                {m.tiroirs.map(({ dossier: t, fichiers }) => {
                  const comptes = comptesParMois(t.id, nodes, annee);
                  const trous = moisSansPiece(t.libelle, comptes, ecoules);
                  return (
                    <li key={t.id}>
                      <Tiroir
                        t={t}
                        nombre={fichiers.length}
                        comptes={comptes}
                        trous={trous}
                        deposer={droits.deposer}
                        onTirer={(initiaux) => setTire({ id: t.id, initiaux })}
                      />
                    </li>
                  );
                })}
                {droits.creer && (
                  <li className="mb-ajout">
                    <NouveauDossier libelle="Ajouter un tiroir" onCreer={(nom) => actions.creerDossier(m.annuel, nom)} />
                  </li>
                )}
                {m.tiroirs.length === 0 && !droits.creer && <li className="mb-vide is-sombre">Ce meuble n'a pas encore de tiroir.</li>}
              </ul>
            </section>
          );
        })}

        {groupe && meubles.length === 0 && annee === null && chemises.length === 0 && (
          <p className="mb-vide is-sombre">Aucun exercice pour cette société : préparez-en un pour poser son meuble.</p>
        )}

        {chemises.length > 0 && (
          <section className="mb-chemises" aria-labelledby="mb-hors">
            <h2 id="mb-hors">Hors exercice</h2>
            <ul>
              {chemises.map((c) => (
                <li key={c.id}>
                  <button type="button" className="mb-chemise" onClick={() => setTire({ id: c.id })}>
                    <b>{c.libelle}</b>
                    <small>{pluriel(fichiersDe(c, nodes).length, "document")}</small>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <GrandeCarte ouverte={Boolean(tiroirTire)} onFermer={() => setTire(null)} titre={tiroirTire?.libelle ?? "Tiroir"} teinte="var(--cs-kraft)" className="mb-grande">
        {tiroirTire && (
          <TiroirOuvert
            key={tiroirTire.id}
            t={tiroirTire}
            depart={tire?.depart}
            nodes={nodes}
            annee={anneeTiroir}
            droits={droits}
            initiaux={tire?.initiaux}
            onInitiauxPris={() => setTire((x) => (x ? { ...x, initiaux: undefined } : x))}
            onApercu={setApercu}
            onFermer={() => setTire(null)}
          />
        )}
      </GrandeCarte>
      <GrandeCarte ouverte={Boolean(apercu)} onFermer={() => setApercu(null)} titre={apercu?.libelle ?? "Aperçu"} teinte="hsl(var(--primary))" className="mb-grande is-apercu">
        {apercu && <ApercuFichier f={apercu} chemin={cheminDe(apercu.id, parId).slice(0, -1).map((x) => x.libelle).join(" › ")} />}
      </GrandeCarte>
      <GrandeCarte ouverte={preparer} onFermer={() => setPreparer(false)} titre="Préparer un exercice" teinte="var(--cs-kraft)">
        {preparer && <PreparerExercice onFini={() => setPreparer(false)} />}
      </GrandeCarte>
    </div>
  );
}

/** Un tiroir fermé : sa plaque, ce qu'il contient, ses douze mois ; on y glisse des fichiers sans l'ouvrir. */
function Tiroir({ t, nombre, comptes, trous, deposer, onTirer }: {
  t: Noeud; nombre: number; comptes: number[]; trous: number[]; deposer: boolean; onTirer: (initiaux?: File[]) => void;
}) {
  const [survol, setSurvol] = useState(false);
  const contenu = contenuTiroir(t.libelle);
  return (
    <button
      type="button"
      className={`mb-tiroir${survol ? " is-survol" : ""}`}
      onClick={() => onTirer()}
      onDragOver={deposer ? (e) => (e.preventDefault(), setSurvol(true)) : undefined}
      onDragLeave={() => setSurvol(false)}
      onDrop={deposer ? (e) => {
        e.preventDefault();
        setSurvol(false);
        const f = Array.from(e.dataTransfer.files);
        if (f.length) onTirer(f);
      } : undefined}
      aria-label={`${t.libelle}, ${pluriel(nombre, "document")}${trous.length ? `, ${pluriel(trous.length, "mois", "mois")} sans pièce` : ""}`}
    >
      <span className="mb-tiroir__poignee" aria-hidden="true" />
      <span className="mb-tiroir__sigle" aria-hidden="true">{sigle(t.libelle)}</span>
      <span className="mb-tiroir__nom">
        <b>{majuscule(t.libelle)}</b>
        <small>{survol ? "Lâchez pour ranger ici" : (contenu ?? "Dossier")}</small>
      </span>
      <span className="mb-tiroir__compte" aria-hidden="true">{nombre}</span>
      <span className="mb-tiroir__mois" aria-hidden="true">
        {comptes.map((n, m) => (
          <i key={m} className={n ? "is-plein" : trous.includes(m) ? "is-trou" : undefined} title={`${MOIS_COMPLETS[m]} : ${n}`} style={{ "--mb-n": Math.min(n, 4) } as CSSProperties} />
        ))}
      </span>
    </button>
  );
}

function AucuneArchive({ droits, sansArborescence }: { droits: DroitsMeuble; sansArborescence: boolean }) {
  const noeuds = useData((s) => s.noeuds);
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const refreshNoeuds = useData((s) => s.refreshNoeuds);
  const societes = useSocietes();
  const { isAdmin } = usePermissions();
  const [occupe, setOccupe] = useState(false);
  const societeActive = useSocieteActiveId();
  const s = societes.find((x) => x.id === societeActive);
  if (!sansArborescence || !s || !(droits.modifier || isAdmin)) return null;
  const annee = new Date().getFullYear();
  return (
    <div className="mb-poser">
      <p>{s.raisonSociale} n'a pas encore de meuble. Le poser crée « Comptabilité générale {annee} » et ses tiroirs standard (achat, vente, banque, caisse, CNSS, Divers, DMI, juridique).</p>
      <button
        type="button"
        className="tt-b is-plein"
        disabled={occupe}
        onClick={() => {
          setOccupe(true);
          void provisionnerArborescenceSociete({ noeuds, addNoeud, updateNoeud, societeId: s.id, societeLibelle: s.raisonSociale, annee })
            .then((n) => {
              logJournal("creation", "dossier", `Arborescence ${annee} de ${s.raisonSociale}`);
              toast.success(`Meuble ${annee} posé pour ${s.raisonSociale} : ${pluriel(n, "dossier créé", "dossiers créés")}`);
              void refreshNoeuds();
            }, () => undefined)
            .finally(() => setOccupe(false));
        }}
      >
        <Layers aria-hidden="true" />Poser le meuble {annee}
      </button>
    </div>
  );
}

/** Préparer un exercice pour toutes les sociétés : idempotent, rien n'est recréé là où il existe déjà. */
function PreparerExercice({ onFini }: { onFini: () => void }) {
  const societes = useSocietes();
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const [annee, setAnnee] = useState(String(new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0)));
  const [occupe, setOccupe] = useState(false);
  async function preparer() {
    const a = Number(annee);
    if (!a || occupe) return;
    setOccupe(true);
    let touchees = 0;
    let crees = 0;
    try {
      for (const s of societes) {
        const n = await provisionnerArborescenceSociete({ noeuds: useData.getState().noeuds, addNoeud, updateNoeud, societeId: s.id, societeLibelle: s.raisonSociale, annee: a });
        if (n > 0) (touchees++, (crees += n));
      }
      logJournal("creation", "dossier", `Arborescence standard ${a} instanciée pour ${touchees} société(s)`);
      toast.success(touchees ? `Exercice ${a} préparé pour ${pluriel(touchees, "société")} : ${pluriel(crees, "dossier créé", "dossiers créés")}` : `Toutes les sociétés ont déjà leur exercice ${a}`);
      onFini();
    } catch {
      toast.error("La préparation s'est arrêtée avant la fin ; relancez-la, rien ne sera créé en double.");
    } finally {
      setOccupe(false);
    }
  }
  return (
    <form className="mb-preparer" onSubmit={(e) => (e.preventDefault(), void preparer())}>
      <header className="mb-carte__tete">
        <div>
          <h2>Préparer un exercice</h2>
          <p>Pour chacune des {pluriel(societes.length, "société")} : « Comptabilité générale {annee || "…"} » et ses tiroirs standard. Ce qui existe déjà est retrouvé, jamais recréé.</p>
        </div>
        <ReposerCarte libelle="Annuler" />
      </header>
      <div className="mb-carte__corps">
        <label className="mb-champ">
          Exercice
          <input type="number" inputMode="numeric" min={2000} max={2100} value={annee} autoFocus onChange={(e) => setAnnee(e.target.value)} />
        </label>
        <span className="mb-preparer__pied">
          <button type="submit" className="tt-b is-plein" disabled={!Number(annee) || occupe}>
            <Layers aria-hidden="true" />{occupe ? "Préparation…" : `Préparer ${annee} pour toutes`}
          </button>
        </span>
      </div>
    </form>
  );
}

function useSocieteActiveId() {
  return useSocieteActiveStore((s) => s.societeId);
}
