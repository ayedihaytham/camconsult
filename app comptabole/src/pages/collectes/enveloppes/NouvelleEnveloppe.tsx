import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, FileText, LoaderCircle, Search, Send, Upload, X } from "lucide-react";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { dateCourte, pluriel } from "@/lib/collecte/enveloppes";
import { lignesParTableau, lireGrandLivre, type EcritureLivre } from "@/lib/collecte/grandLivre";
import { COLLECTE_TABS, TAB_BY_KEY, etatDeTableau, familleTableau } from "@/lib/collecte/tabs";
import { lireFichierPdf, nombreDeCaracteres, reconstruireTableau } from "@/lib/pdfToTables";
import { useCollectes } from "@/store/collectes";
import { useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { useCreerCollecte } from "../useCreerCollecte";
import { parCodeClient } from "@/lib/societes/ordre";

type Etape = 1 | 2 | 3;
const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Devises d'une collecte (création, et modification dans le classeur). */
export const DEVISES = [
  { valeur: "TND", code: "DT", libelle: "dinar tunisien" },
  { valeur: "EUR", code: "EUR", libelle: "euro" },
  { valeur: "USD", code: "USD", libelle: "dollar US" },
];
const codeDevise = (v: string) => DEVISES.find((d) => d.valeur === v)?.code ?? v;
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dansJours = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const finDuMois = () => {
  const d = new Date();
  return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
};
function initiales(nom: string) {
  const mots = nom.replace(/\(.*?\)/g, "").replace(/\b(SARL|SA|SUARL|SAS|Ste|Société)\b/gi, "").trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? mots[0]?.[1] ?? "")).toUpperCase() || "—";
}
const detailSociete = (s: Societe) => [s.code, s.theme].filter(Boolean).join(" · ");
/** Code court des familles qui ne sont pas des « états » (CHQ, VRT, TR viennent de COLLECTE_ETATS). */
const CODES_FAMILLE: Record<string, string> = { "Factures & notes": "FN", "Clients & fournisseurs": "CF", "Trésorerie & banque": "TB" };

function LigneSociete({ s, actif, onClick, seule = false }: { s: Societe; actif: boolean; onClick: () => void; seule?: boolean }) {
  return (
    <button type="button" className={`nv-societe__option${actif ? " is-actif" : ""}${seule ? " is-seule" : ""}`} onClick={onClick}>
      <span className="nv-mono" aria-hidden="true">{initiales(s.raisonSociale)}</span>
      <span className="nv-societe__nom">
        <b>{s.raisonSociale}</b>
        {detailSociete(s) && <small>{detailSociete(s)}</small>}
      </span>
      {actif && <Check aria-hidden="true" />}
    </button>
  );
}

/** Recherche de la société : suggestions à la frappe, liste complète avec la flèche (comme l'assistant d'origine). */
function ChoixSociete({ societes, valeur, onChange }: { societes: Societe[]; valeur: string; onChange: (id: string) => void }) {
  const [texte, setTexte] = useState("");
  const [ouvert, setOuvert] = useState(!valeur);
  const choisie = societes.find((s) => s.id === valeur);
  const q = norm(texte.trim());
  const liste = q ? societes.filter((s) => norm([s.raisonSociale, s.code, s.theme].filter(Boolean).join(" ")).includes(q)) : societes;
  const choisir = (id: string) => {
    onChange(id);
    setTexte("");
    setOuvert(false);
  };
  return (
    <div className="nv-societe">
      <div className={`nv-societe__champ${ouvert ? " is-ouvert" : ""}`}>
        <Search aria-hidden="true" />
        <input
          role="combobox"
          aria-expanded={ouvert}
          aria-controls="nv-societes"
          aria-label="Société cliente"
          autoComplete="off"
          value={texte}
          placeholder={choisie ? `${choisie.raisonSociale} — chercher une autre société` : "Rechercher une société"}
          onChange={(e) => {
            setTexte(e.target.value);
            setOuvert(true);
          }}
          onFocus={() => setOuvert(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && ouvert) {
              e.stopPropagation();
              setOuvert(false);
            }
            if (e.key === "Enter" && ouvert && liste[0]) {
              e.preventDefault();
              choisir(liste[0].id);
            }
          }}
        />
        <button type="button" aria-label={ouvert ? "Masquer les sociétés" : "Afficher toutes les sociétés"} onClick={() => setOuvert((o) => !o)}>
          {ouvert ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
        </button>
      </div>
      {ouvert ? (
        <div className="nv-societe__panneau">
          <p>{q ? pluriel(liste.length, "résultat") : `Toutes les sociétés (${societes.length}) · tapez pour filtrer`}</p>
          <ul id="nv-societes" role="listbox" aria-label="Sociétés">
            {liste.length === 0 && <li className="nv-vide">Aucune société ne correspond.</li>}
            {liste.map((s) => (
              <li key={s.id} role="option" aria-selected={s.id === valeur}>
                <LigneSociete s={s} actif={s.id === valeur} onClick={() => choisir(s.id)} />
              </li>
            ))}
          </ul>
        </div>
      ) : (
        choisie && <LigneSociete s={choisie} actif seule onClick={() => setOuvert(true)} />
      )}
    </div>
  );
}

/**
 * Nouvelle collecte, en trois étapes comme l'assistant d'origine : le client et la période, les tableaux (repris de sa dernière
 * collecte, pré-remplis par le grand-livre s'il est déposé), puis l'échéance et l'envoi. Le récapitulatif reste visible ; on peut créer
 * à n'importe quelle étape dès que c'est complet. Par défaut le cabinet prépare d'abord (le classeur s'ouvre) ; les tableaux peuvent
 * aussi être envoyés tout de suite au client.
 */
export function NouvelleEnveloppe({ societeInitiale, onCree }: { societeInitiale?: string; onCree: (id: string, suite: { envoyee: boolean; importer: boolean }) => void }) {
  const { isAdmin, canManageCollaborateurs, canSeeSociete } = usePermissions();
  const peutDemander = isAdmin || canManageCollaborateurs;
  const toutes = useSocietes();
  const list = useCollectes((s) => s.list);
  const update = useCollectes((s) => s.update);
  const demander = useCollectes((s) => s.sendRecapSection);
  const creer = useCreerCollecte();
  const derniere = (id: string) => list.filter((c) => c.societeId === id).sort((a, b) => b.creeLe.localeCompare(a.creeLe))[0];
  const [etape, setEtape] = useState<Etape>(1);
  const [societeId, setSocieteId] = useState(societeInitiale ?? "");
  const [periode, setPeriode] = useState("");
  const [onglets, setOnglets] = useState<string[]>(() => (societeInitiale ? (derniere(societeInitiale)?.onglets ?? []) : []));
  const [echeance, setEcheance] = useState(dansJours(15));
  const [cadence, setCadence] = useState(3);
  const [consigne, setConsigne] = useState("");
  const [devise, setDevise] = useState("TND");
  const [parLignes, setParLignes] = useState(false);
  const [aussitot, setAussitot] = useState(false);
  const [filtre, setFiltre] = useState("");
  const [livres, setLivres] = useState<{ nom: string; ecritures: EcritureLivre[] }[]>([]);
  const [lecture, setLecture] = useState(false);
  const [erreurLivre, setErreurLivre] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [voirRecap, setVoirRecap] = useState(false);
  const corps = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    corps.current?.scrollTo?.({ top: 0 });
  }, [etape]);

  const societes = useMemo(
    () => toutes.filter((s) => s.statut !== "inactif" && canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)),
    [toutes, canSeeSociete],
  );
  const societe = toutes.find((s) => s.id === societeId);
  const precedente = societeId ? derniere(societeId) : undefined;
  const familles = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of COLLECTE_TABS) m.set(familleTableau(t.key), [...(m.get(familleTableau(t.key)) ?? []), t.key]);
    return [...m].map(([nom, cles]) => ({ nom, code: etatDeTableau(cles[0])?.code ?? CODES_FAMILLE[nom] ?? "", cles }));
  }, []);
  // Une écriture lue deux fois (même fichier choisi deux fois) ne compte qu'une fois.
  const ecritures = useMemo(() => [...new Map(livres.flatMap((l) => l.ecritures).map((e) => [e.origine, e])).values()], [livres]);
  const detectes = useMemo(() => lignesParTableau(ecritures), [ecritures]);
  const nbLignes = (k: string) => detectes[k]?.length ?? 0;
  const prerempli = onglets.filter((k) => nbLignes(k) > 0).length;
  const enDouble = Boolean(societeId && periode.trim()) && list.some((c) => c.societeId === societeId && c.periode.trim().toLowerCase() === periode.trim().toLowerCase());
  const manque = !societeId
    ? "Choisissez le client."
    : !periode.trim()
      ? "Indiquez la période pour pouvoir créer la collecte."
      : enDouble
        ? `Ce client a déjà une collecte pour « ${periode.trim()} ».`
        : onglets.length === 0
          ? "Choisissez au moins un tableau."
          : null;
  const etapeManque: Etape = !societeId || !periode.trim() || enDouble ? 1 : 2;

  const choisirSociete = (id: string) => {
    setSocieteId(id);
    // Les tableaux de sa dernière collecte sont repris ; ceux détectés dans un grand-livre déjà déposé restent cochés.
    setOnglets([...new Set([...(derniere(id)?.onglets ?? []), ...Object.keys(detectes)])]);
    setErreur("");
  };
  const basculer = (k: string) => setOnglets((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
  const basculerTous = (cles: string[]) => {
    const tous = cles.every((k) => onglets.includes(k));
    setOnglets((l) => (tous ? l.filter((k) => !cles.includes(k)) : [...new Set([...l, ...cles])]));
  };
  const allerA = (n: Etape) => {
    setEtape(n);
    setErreur("");
  };

  async function lireLivres(e: ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!fichiers.length) return;
    setLecture(true);
    setErreurLivre("");
    const lus: { nom: string; ecritures: EcritureLivre[] }[] = [];
    for (const f of fichiers) {
      try {
        if (!/\.pdf$/i.test(f.name)) throw new Error("choisissez le grand-livre exporté en PDF depuis Sage 100.");
        const pages = await lireFichierPdf(f);
        if (nombreDeCaracteres(pages) === 0) throw new Error("PDF scanné (image) : il ne contient pas de texte à lire.");
        const lu = lireGrandLivre(pages.map((p) => reconstruireTableau(p, { nombres: false }) as string[][]));
        if (!lu) throw new Error("document non reconnu : seul le grand-livre PDF de Sage 100 est lu.");
        lus.push({ nom: f.name, ecritures: lu.ecritures });
      } catch (err) {
        setErreurLivre(`${f.name} : ${err instanceof Error ? err.message : "fichier illisible."}`);
      }
    }
    setLecture(false);
    if (!lus.length) return;
    setLivres((l) => [...l, ...lus]);
    // Les tableaux que le grand-livre remplit sont cochés d'office ; la sélection reste modifiable.
    const trouves = Object.keys(lignesParTableau(lus.flatMap((l) => l.ecritures)));
    setOnglets((l) => [...new Set([...l, ...trouves])]);
  }

  async function valider() {
    if (occupe) return;
    if (manque) {
      setErreur(manque);
      setEtape(etapeManque);
      return;
    }
    setErreur("");
    setOccupe(true);
    try {
      const donnees = { societeId, periode: periode.trim(), onglets, devise, echeance: echeance || null, relanceCadenceJours: cadence, envoiParLignes: parLignes };
      // Seuls les tableaux finalement demandés sont pré-remplis.
      const lignes = lignesParTableau(ecritures, onglets);
      const c = await creer(donnees, Object.keys(lignes).length ? lignes : undefined);
      if (consigne.trim()) await update(c.id, { consigne: consigne.trim() });
      if (aussitot) {
        for (const o of onglets) {
          const def = TAB_BY_KEY[o];
          if (def?.cabinetSeul || def?.module) continue;
          await demander(c.id, o, 1);
        }
      }
      toast.success(aussitot ? "Collecte créée et envoyée au client" : "Collecte créée : complétez ses tableaux, puis envoyez-les au client depuis la page de garde");
      onCree(c.id, { envoyee: aussitot, importer: false });
    } catch {
      // Le store affiche l'erreur ; le formulaire reste rempli.
    } finally {
      setOccupe(false);
    }
  }

  const creerBouton = (
    <button type="button" className={`tt-b is-plein nv-creer${manque ? " is-incomplet" : ""}`} disabled={occupe} aria-busy={occupe} onClick={() => void valider()}>
      {occupe ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : aussitot ? <Send aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
      {aussitot ? "Créer et envoyer" : "Créer et préparer"}
    </button>
  );
  const suivantBouton = (
    <button type="button" className="tt-b nv-suivant" onClick={() => allerA((etape + 1) as Etape)}>
      <ArrowRight aria-hidden="true" />
      {etape === 1 ? "Choisir les tableaux" : "Échéance et envoi"}
    </button>
  );
  const etapes: { n: Etape; titre: string; detail: string; fait: boolean }[] = [
    { n: 1, titre: "Client et période", detail: [societe?.raisonSociale ?? "Choisir le client", periode.trim()].filter(Boolean).join(" · "), fait: Boolean(societeId && periode.trim()) && !enDouble },
    { n: 2, titre: "Tableaux demandés", detail: `${pluriel(onglets.length, "tableau")}${prerempli ? ` · ${prerempli} pré-rempli${prerempli > 1 ? "s" : ""}` : ""}`, fait: onglets.length > 0 },
    { n: 3, titre: "Échéance et envoi", detail: [echeance ? `Avant le ${dateCourte(echeance)}` : "Sans échéance", codeDevise(devise)].join(" · "), fait: false },
  ];
  const tableauxFiltres = (cles: string[]) => (filtre.trim() ? cles.filter((k) => norm(TAB_BY_KEY[k].label).includes(norm(filtre.trim()))) : cles);

  const recapitulatif = (
    <>
      <div className="nv-recap__societe">
        <span className="nv-mono is-grand" aria-hidden="true">{societe ? initiales(societe.raisonSociale) : "—"}</span>
        <span className="nv-societe__nom">
          <b>{societe?.raisonSociale ?? "Aucun client"}</b>
          <small>{societe ? detailSociete(societe) || "—" : "Choisissez le client"}</small>
        </span>
      </div>
      <dl className="nv-recap__grille">
        <div><dt>Période</dt><dd>{periode.trim() || "—"}</dd></div>
        <div><dt>Devise</dt><dd>{codeDevise(devise)}</dd></div>
        <div><dt>Échéance</dt><dd>{echeance ? dateCourte(echeance) : "Aucune"}</dd></div>
        <div><dt>Envoi</dt><dd>{parLignes ? "Par lignes" : "Global"}</dd></div>
      </dl>
      <div className="nv-recap__tete">
        <h4>Tableaux demandés ({onglets.length})</h4>
        {etape !== 2 && <button type="button" className="tt-lien" onClick={() => allerA(2)}>Modifier</button>}
      </div>
      {onglets.length === 0 ? (
        <p className="nv-vide">Aucun tableau pour l'instant.</p>
      ) : (
        <ul className="nv-recap__liste">
          {onglets.map((k) => (
            <li key={k}>
              <span>
                {TAB_BY_KEY[k]?.label ?? k}
                {nbLignes(k) > 0 && <small> · {pluriel(nbLignes(k), "ligne")}</small>}
              </span>
              <button type="button" aria-label={`Retirer ${TAB_BY_KEY[k]?.label ?? k}`} onClick={() => basculer(k)}>
                <X aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return (
    <div className="nv">
      <header className="nv-tete">
        <div className="nv-tete__titre">
          <div>
            <h2>Nouvelle collecte</h2>
            <p>Trois étapes : le client et la période, les tableaux, puis l'échéance et l'envoi.</p>
          </div>
          <ReposerCarte libelle="Fermer" />
        </div>
        <nav className="nv-etapes" aria-label="Étapes">
          {etapes.map((e) => {
            const fait = e.fait && etape !== e.n;
            return (
              <button key={e.n} type="button" aria-current={etape === e.n ? "step" : undefined} className={`nv-etape${etape === e.n ? " is-actif" : ""}${fait ? " is-fait" : ""}`} onClick={() => allerA(e.n)}>
                <span className="nv-etape__n" aria-hidden="true">{fait ? <Check /> : e.n}</span>
                <span className="nv-etape__texte">
                  <b>{e.n}. {e.titre}</b>
                  <small>{e.detail}</small>
                </span>
              </button>
            );
          })}
        </nav>
        <div className="nv-etapes-mobile">
          <span className="nv-etapes-mobile__barre" aria-hidden="true">
            {([1, 2, 3] as const).map((n) => <i key={n} className={n < etape ? "is-fait" : n === etape ? "is-actif" : undefined} />)}
          </span>
          <b>Étape {etape} sur 3 · {etapes[etape - 1].titre}</b>
        </div>
      </header>

      <div className="nv-corps">
        <div className="nv-principal" ref={corps}>
          {etape === 1 && (
            <>
              <section className="nv-section" aria-labelledby="nv-client">
                <div>
                  <h3 id="nv-client">Pour quel client ?</h3>
                  <p className="nv-sous">Tapez le nom ou le code ; la flèche affiche toutes les sociétés.</p>
                </div>
                <ChoixSociete societes={societes} valeur={societeId} onChange={choisirSociete} />
                {precedente && (
                  <p className="nv-info">
                    <FileText aria-hidden="true" />
                    <span>
                      Dernière collecte de ce client : <b>{precedente.periode}</b>. Ses {pluriel(precedente.onglets.length, "tableau")} sont repris à l'étape suivante ; vous pourrez les modifier.
                    </span>
                  </p>
                )}
              </section>
              <section className="nv-section" aria-labelledby="nv-periode">
                <h3 id="nv-periode">Quelle période ?</h3>
                <input
                  className={`nv-champ nv-periode${enDouble ? " is-invalide" : ""}`}
                  aria-labelledby="nv-periode"
                  aria-invalid={enDouble || undefined}
                  value={periode}
                  onChange={(e) => {
                    setPeriode(e.target.value);
                    setErreur("");
                  }}
                />
                {enDouble && <p className="ct-erreur" role="alert">Ce client a déjà une collecte pour « {periode.trim()} ».</p>}
              </section>
            </>
          )}

          {etape === 2 && (
            <section className="nv-section" aria-labelledby="nv-tableaux">
              <div>
                <h3 id="nv-tableaux">Quels tableaux demander ?</h3>
                <p className="nv-sous">{precedente ? `Repris de la collecte « ${precedente.periode} ». Cochez ou décochez librement.` : "Cochez les tableaux que le client doit remplir."}</p>
              </div>
              <div className="nv-livre">
                <span className="nv-livre__texte">
                  <b>Pré-remplir avec le grand-livre <small>(facultatif)</small></b>
                  {livres.length > 0 ? (
                    <span role="status">
                      {livres.map((l) => l.nom).join(", ")} ·{" "}
                      {Object.keys(detectes).length
                        ? `tableaux détectés et cochés : ${Object.entries(detectes).map(([k, l]) => `${TAB_BY_KEY[k]?.label ?? k} (${l.length})`).join(", ")}.`
                        : "aucune écriture ne correspond à un tableau de la collecte."}
                    </span>
                  ) : (
                    <span>Déposez le grand-livre PDF de Sage 100 : les tableaux qu'il remplit sont détectés et cochés.</span>
                  )}
                  {erreurLivre && <span className="is-rouge" role="alert">{erreurLivre}</span>}
                </span>
                <label className="tt-b is-petit nv-livre__bouton">
                  {lecture ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Upload aria-hidden="true" />}
                  {lecture ? "Lecture en cours…" : livres.length ? "Ajouter un grand-livre" : "Choisir un grand-livre (.pdf)"}
                  <input type="file" accept=".pdf,application/pdf" multiple className="sr-only" disabled={lecture} onChange={(e) => void lireLivres(e)} />
                </label>
              </div>
              <div className="nv-outils">
                <label className="nv-filtre">
                  <Search aria-hidden="true" />
                  <span className="sr-only">Filtrer un tableau</span>
                  <input type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Filtrer un tableau" />
                </label>
                <span className="nv-compte" role="status"><b>{onglets.length}</b> sur {COLLECTE_TABS.length} cochés</span>
                <button type="button" className="tt-b is-petit" onClick={() => basculerTous(COLLECTE_TABS.map((t) => t.key))}>
                  {onglets.length === COLLECTE_TABS.length ? "Tout décocher" : "Tout cocher"}
                </button>
              </div>
              {familles.map(({ nom, code, cles }) => {
                const vus = tableauxFiltres(cles);
                if (!vus.length) return null;
                const n = cles.filter((k) => onglets.includes(k)).length;
                const tous = n === cles.length;
                return (
                  <div key={nom} className="nv-famille" role="group" aria-label={nom}>
                    <div className="nv-famille__tete">
                      <span>
                        {code && <span className="nv-code">{code}</span>}
                        {nom}
                        <small>{n} / {cles.length}</small>
                      </span>
                      <button type="button" className="tt-lien" onClick={() => basculerTous(cles)} aria-label={`${tous ? "Tout décocher" : "Tout cocher"} : ${nom}`}>
                        {tous ? "Tout décocher" : "Tout cocher"}
                      </button>
                    </div>
                    <div className="nv-tuiles">
                      {vus.map((k) => {
                        const on = onglets.includes(k);
                        return (
                          <label key={k} className={`nv-tuile${on ? " is-coche" : ""}`}>
                            <input type="checkbox" className="sr-only" checked={on} onChange={() => basculer(k)} />
                            <span className="nv-tuile__case" aria-hidden="true">{on && <Check />}</span>
                            <span className="nv-tuile__texte">
                              {TAB_BY_KEY[k].label}
                              {nbLignes(k) > 0 && <small>{pluriel(nbLignes(k), "ligne")} du grand-livre</small>}
                              {TAB_BY_KEY[k].cabinetSeul && <small className="is-gris">Tenu par le cabinet</small>}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {familles.every(({ cles }) => tableauxFiltres(cles).length === 0) && <p className="nv-vide">Aucun tableau ne correspond à « {filtre.trim()} ».</p>}
            </section>
          )}

          {etape === 3 && (
            <>
              <section className="nv-section" aria-labelledby="nv-quand">
                <h3 id="nv-quand">Pour quand ?</h3>
                <div className="nv-ligne">
                  <input type="date" className="nv-champ nv-date" aria-label="À rendre avant le" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
                  {[
                    { lib: "+ 7 jours", val: dansJours(7) },
                    { lib: "+ 15 jours", val: dansJours(15) },
                    { lib: "Fin du mois", val: finDuMois() },
                    { lib: "Aucune", val: "" },
                  ].map((r) => (
                    <button key={r.lib} type="button" className="nv-pastille" aria-pressed={echeance === r.val} onClick={() => setEcheance(r.val)}>
                      {r.lib}
                    </button>
                  ))}
                </div>
                {echeance && (
                  <label className="nv-relance">
                    Relancer automatiquement tous les
                    <input type="number" min={1} max={30} className="nv-champ" value={cadence} onChange={(e) => setCadence(Math.min(30, Math.max(1, Number(e.target.value) || 3)))} />
                    jours, une fois l'échéance dépassée.
                  </label>
                )}
              </section>
              <section className="nv-section" aria-labelledby="nv-mot">
                <h3 id="nv-mot">Le mot au client <small>facultatif</small></h3>
                <textarea className="nv-champ" rows={3} aria-labelledby="nv-mot" value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Par exemple : joignez les relevés des deux banques." />
              </section>
              <section className="nv-deux">
                <div className="nv-section">
                  <span className="nv-label" id="nv-devise">Devise</span>
                  <div className="nv-ligne" role="radiogroup" aria-labelledby="nv-devise">
                    {DEVISES.map((d) => (
                      <button key={d.valeur} type="button" role="radio" aria-checked={devise === d.valeur} className="nv-devise" onClick={() => setDevise(d.valeur)}>
                        <b>{d.code}</b>
                        <small>{d.libelle}</small>
                      </button>
                    ))}
                  </div>
                </div>
                <div className="nv-section">
                  <span className="nv-label">Saisie du client</span>
                  <label className={`nv-option${parLignes ? " is-actif" : ""}`}>
                    <input type="checkbox" checked={parLignes} onChange={(e) => setParLignes(e.target.checked)} />
                    <span>
                      <b>Envoi par lignes</b>
                      <small>Chaque ligne complétée part au cabinet dès l'enregistrement ; le client peut la reprendre en cas d'erreur.</small>
                    </span>
                  </label>
                </div>
              </section>
              <section className="nv-section" aria-labelledby="nv-ensuite">
                <h3 id="nv-ensuite">Et ensuite ?</h3>
                <div className="nv-deux" role="radiogroup" aria-labelledby="nv-ensuite">
                  <label className={`nv-option${!aussitot ? " is-actif" : ""}`}>
                    <input type="radio" name="nv-suite" checked={!aussitot} onChange={() => setAussitot(false)} />
                    <span>
                      <b><FileText aria-hidden="true" />Préparer d'abord</b>
                      <small>Le classeur s'ouvre : vous complétez les tableaux, puis vous les envoyez depuis la page de garde.</small>
                    </span>
                  </label>
                  {peutDemander && (
                    <label className={`nv-option${aussitot ? " is-actif" : ""}`}>
                      <input type="radio" name="nv-suite" checked={aussitot} onChange={() => setAussitot(true)} />
                      <span>
                        <b><Send aria-hidden="true" />Envoyer tout de suite au client</b>
                        <small>Les tableaux partent au client tels quels (vides ou pré-remplis).</small>
                      </span>
                    </label>
                  )}
                </div>
              </section>
            </>
          )}

          {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
          <div className="nv-nav">
            {etape > 1 ? (
              <button type="button" className="tt-b" onClick={() => allerA((etape - 1) as Etape)}>
                <ArrowLeft aria-hidden="true" />
                Étape précédente
              </button>
            ) : (
              <span />
            )}
            {etape < 3 ? suivantBouton : creerBouton}
          </div>
        </div>

        <aside className="nv-recap" aria-label="Récapitulatif">
          <h3>Récapitulatif</h3>
          {recapitulatif}
          <div className="nv-recap__pied">
            {manque ? (
              <p className="nv-manque">{manque}</p>
            ) : (
              <p className="nv-pret">
                <Check aria-hidden="true" />
                Tout est prêt : vous pouvez créer dès maintenant.
              </p>
            )}
            <div className="nv-recap__boutons">
              <DialogPrimitive.Close className="tt-b">Annuler</DialogPrimitive.Close>
              {creerBouton}
            </div>
          </div>
        </aside>
      </div>

      <div className="nv-pied-mobile">
        <button type="button" className="nv-pied-mobile__resume" aria-expanded={voirRecap} onClick={() => setVoirRecap((v) => !v)}>
          <span>
            <b>{societe?.raisonSociale ?? "Aucun client"}</b> · {periode.trim() || "période à saisir"} · <b>{pluriel(onglets.length, "tableau")}</b>
          </span>
          <span className="nv-pied-mobile__lien">
            Récapitulatif {voirRecap ? <ChevronDown aria-hidden="true" /> : <ChevronUp aria-hidden="true" />}
          </span>
        </button>
        {voirRecap && <div className="nv-pied-mobile__recap">{recapitulatif}</div>}
        {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
        <div className={`nv-pied-mobile__boutons${etape > 1 ? " is-deux" : ""}`}>
          {etape > 1 && (
            <button type="button" className="tt-b" onClick={() => allerA((etape - 1) as Etape)}>
              <ArrowLeft aria-hidden="true" />
              Retour
            </button>
          )}
          {etape < 3 ? suivantBouton : creerBouton}
        </div>
      </div>
    </div>
  );
}
