import { useMemo, useState, type ChangeEvent } from "react";
import { toast } from "sonner";
import { ArrowRight, Check, ChevronDown, ChevronUp, LoaderCircle, Search, Send, Upload } from "lucide-react";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { pluriel } from "@/lib/collecte/enveloppes";
import { initiales } from "@/lib/initiales";
import { lignesParTableau, lireGrandLivre, type EcritureLivre } from "@/lib/collecte/grandLivre";
import { COLLECTE_TABS, TAB_BY_KEY } from "@/lib/collecte/tabs";
import { lireFichierPdf, nombreDeCaracteres, reconstruireTableau } from "@/lib/pdfToTables";
import { useCollectes } from "@/store/collectes";
import { useSocietes } from "@/store/data";
import type { Societe } from "@/types";
import { useCreerCollecte } from "../useCreerCollecte";
import { parCodeClient } from "@/lib/societes/ordre";

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Devises d'une collecte (création, et modification dans le classeur). */
export const DEVISES = [
  { valeur: "TND", code: "DT", libelle: "dinar tunisien" },
  { valeur: "EUR", code: "EUR", libelle: "euro" },
  { valeur: "USD", code: "USD", libelle: "dollar US" },
];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dansJours = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
const detailSociete = (s: Societe) => [s.code, s.theme].filter(Boolean).join(" · ");
function LigneSociete({ s, actif, onClick }: { s: Societe; actif: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`nv-societe__option${actif ? " is-actif" : ""}`} onClick={onClick}>
      <span className="nv-mono" aria-hidden="true">{initiales(s.raisonSociale)}</span>
      <span className="nv-societe__nom">
        <b>{s.raisonSociale}</b>
        {detailSociete(s) && <small>{detailSociete(s)}</small>}
      </span>
      {actif && <Check aria-hidden="true" />}
    </button>
  );
}

/** Le client : un seul champ. On l'ouvre, on tape quelques lettres, on choisit. */
function ChoixSociete({ societes, valeur, onChange }: { societes: Societe[]; valeur: string; onChange: (id: string) => void }) {
  const [texte, setTexte] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const choisie = societes.find((s) => s.id === valeur);
  const q = norm(texte.trim());
  const liste = q ? societes.filter((s) => norm([s.raisonSociale, s.code, s.theme].filter(Boolean).join(" ")).includes(q)) : societes;
  const fermer = () => {
    setTexte("");
    setOuvert(false);
  };
  const choisir = (id: string) => {
    onChange(id);
    fermer();
  };
  return (
    <div className="nv-societe">
      <button type="button" className={`nv2-choix${choisie ? "" : " is-vide"}`} aria-haspopup="listbox" aria-expanded={ouvert} aria-labelledby="nv-client nv-choisi" onClick={() => (ouvert ? fermer() : setOuvert(true))}>
        <span id="nv-choisi">{choisie ? choisie.raisonSociale : "Choisir un client"}</span>
        {ouvert ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
      </button>
      {ouvert && (
        <div className="nv-societe__panneau">
          <label className="nv-filtre">
            <Search aria-hidden="true" />
            <input
              role="combobox"
              aria-expanded="true"
              aria-controls="nv-societes"
              aria-label="Société cliente"
              autoComplete="off"
              autoFocus
              value={texte}
              placeholder="Chercher une société"
              onChange={(e) => setTexte(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault();
                  e.stopPropagation();
                  fermer();
                }
                if (e.key === "Enter" && liste[0]) {
                  e.preventDefault();
                  choisir(liste[0].id);
                }
              }}
            />
          </label>
          <ul id="nv-societes" role="listbox" aria-label="Sociétés">
            {liste.length === 0 && <li className="nv-vide">Aucune société ne correspond.</li>}
            {liste.map((s) => (
              <li key={s.id} role="option" aria-selected={s.id === valeur}>
                <LigneSociete s={s} actif={s.id === valeur} onClick={() => choisir(s.id)} />
              </li>
            ))}
          </ul>
        </div>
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
  const [plus, setPlus] = useState(false);
  const [tousVus, setTousVus] = useState(false);

  const societes = useMemo(
    () => toutes.filter((s) => s.statut !== "inactif" && canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)),
    [toutes, canSeeSociete],
  );
  const precedente = societeId ? derniere(societeId) : undefined;
  // Une écriture lue deux fois (même fichier choisi deux fois) ne compte qu'une fois.
  const ecritures = useMemo(() => [...new Map(livres.flatMap((l) => l.ecritures).map((e) => [e.origine, e])).values()], [livres]);
  const detectes = useMemo(() => lignesParTableau(ecritures), [ecritures]);
  const nbLignes = (k: string) => detectes[k]?.length ?? 0;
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

  const choisirSociete = (id: string) => {
    setSocieteId(id);
    // Les tableaux de sa dernière collecte sont repris ; ceux détectés dans un grand-livre déjà déposé restent cochés.
    setOnglets([...new Set([...(derniere(id)?.onglets ?? []), ...Object.keys(detectes)])]);
    setErreur("");
  };
  const basculer = (k: string) => setOnglets((l) => (l.includes(k) ? l.filter((x) => x !== k) : [...l, k]));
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

  async function valider(envoyer: boolean) {
    if (occupe) return;
    if (manque) {
      setErreur(manque);
      return;
    }
    setErreur("");
    setOccupe(true);
    setAussitot(envoyer);
    try {
      const donnees = { societeId, periode: periode.trim(), onglets, devise, echeance: echeance || null, relanceCadenceJours: cadence, envoiParLignes: parLignes };
      // Seuls les tableaux finalement demandés sont pré-remplis.
      const lignes = lignesParTableau(ecritures, onglets);
      const c = await creer(donnees, Object.keys(lignes).length ? lignes : undefined);
      if (consigne.trim()) await update(c.id, { consigne: consigne.trim() });
      if (envoyer) {
        for (const o of onglets) {
          const def = TAB_BY_KEY[o];
          if (def?.cabinetSeul || def?.module) continue;
          await demander(c.id, o, 1);
        }
      }
      toast.success(envoyer ? "Collecte créée et envoyée au client" : "Collecte créée : complétez ses tableaux, puis envoyez-les au client depuis la page de garde");
      onCree(c.id, { envoyee: envoyer, importer: false });
    } catch {
      // Le store affiche l'erreur ; le formulaire reste rempli.
    } finally {
      setOccupe(false);
    }
  }

  const cherche = filtre.trim();
  // D'emblée : les tableaux déjà choisis et les plus demandés ; les autres à la demande (ou par la recherche).
  const COURANTS = ["detail_achats", "etat_caisse", "souche_cheques", "bordereaux_remise_cheques", "virements_recus", "virements_emis", "traites_emises", "etat_clients"];
  const visibles = COLLECTE_TABS.filter((t) => (cherche ? norm(t.label).includes(norm(cherche)) : tousVus || onglets.includes(t.key) || COURANTS.includes(t.key)));

  return (
    <div className="nv nv2">
      <header className="nv2-tete">
        <h2>Nouvelle collecte</h2>
        <ReposerCarte libelle="Fermer" />
      </header>
      <div className="nv2-deux">
        <section className="nv2-carte" aria-label="Client, période et échéance">
          <h3 id="nv-client">Client</h3>
          <ChoixSociete societes={societes} valeur={societeId} onChange={choisirSociete} />
          <h3 id="nv-periode">Période</h3>
          <input
            className={`nv-champ${enDouble ? " is-invalide" : ""}`}
            aria-labelledby="nv-periode"
            aria-invalid={enDouble || undefined}
            value={periode}
            placeholder="Mois, trimestre ou exercice"
            onChange={(e) => (setPeriode(e.target.value), setErreur(""))}
          />
          {enDouble && <p className="ct-erreur" role="alert">Ce client a déjà une collecte pour « {periode.trim()} ».</p>}
          <h3 id="nv-quand">À rendre avant le</h3>
          <input type="date" className="nv-champ" aria-labelledby="nv-quand" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
          <button type="button" className="nv2-plus" aria-expanded={plus} onClick={() => setPlus((v) => !v)}>
            <span>
              <b>Plus d'options</b>
            </span>
            {plus ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
          </button>
          {plus && (
            <div className="nv2-options">
              <span className="nv-label" id="nv-devise">Devise</span>
              <div className="nv-ligne" role="radiogroup" aria-labelledby="nv-devise">
                {DEVISES.map((d) => (
                  <button key={d.valeur} type="button" role="radio" aria-checked={devise === d.valeur} className="nv-devise" onClick={() => setDevise(d.valeur)}>
                    <b>{d.code}</b>
                    <small>{d.libelle}</small>
                  </button>
                ))}
              </div>
              {echeance && (
                <label className="nv-relance">
                  Relancer tous les
                  <input type="number" min={1} max={30} className="nv-champ" value={cadence} onChange={(e) => setCadence(Math.min(30, Math.max(1, Number(e.target.value) || 3)))} />
                  jours
                </label>
              )}
              <span className="nv-label" id="nv-mot">Le mot au client (facultatif)</span>
              <textarea className="nv-champ" rows={3} aria-labelledby="nv-mot" value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Par exemple : joignez les relevés des deux banques." />
              <label className={`nv-option${parLignes ? " is-actif" : ""}`}>
                <input type="checkbox" checked={parLignes} onChange={(e) => setParLignes(e.target.checked)} />
                <span>
                  <b>Envoi par lignes</b>
                </span>
              </label>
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
            </div>
          )}
        </section>

        <section className="nv2-carte" aria-label="Tableaux demandés">
          <div className="nv2-titre">
            <h3 role="status">Tableaux demandés ({onglets.length} choisi{onglets.length > 1 ? "s" : ""})</h3>
            {precedente && <button type="button" className="nv2-second" onClick={() => setOnglets([...new Set([...precedente.onglets, ...Object.keys(detectes)])])}>Reprendre ceux de « {precedente.periode} »</button>}
          </div>
          <label className="nv-filtre">
            <Search aria-hidden="true" />
            <span className="sr-only">Filtrer un tableau</span>
            <input type="search" value={filtre} onChange={(e) => setFiltre(e.target.value)} placeholder="Chercher un tableau" />
          </label>
          <div className="nv2-tuiles">
            {visibles.map((t) => {
              const on = onglets.includes(t.key);
              return (
                <label key={t.key} className={`nv-tuile${on ? " is-coche" : ""}`}>
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => basculer(t.key)} />
                  <span className="nv-tuile__case" aria-hidden="true">{on && <Check />}</span>
                  <span className="nv-tuile__texte">
                    {t.label}
                    {nbLignes(t.key) > 0 && <small>{pluriel(nbLignes(t.key), "ligne")} du grand-livre</small>}
                    {t.cabinetSeul && <small className="is-gris">Tenu par le cabinet</small>}
                  </span>
                </label>
              );
            })}
          </div>
          {visibles.length === 0 && <p className="nv-vide">Aucun tableau ne correspond à « {cherche} ».</p>}
          {!cherche && (
            <button type="button" className="nv2-second nv2-autres" aria-expanded={tousVus} onClick={() => setTousVus((v) => !v)}>
              {tousVus ? "Voir moins de tableaux" : "Voir les autres tableaux"}
            </button>
          )}
          <div className="nv2-bas">
            <p className={manque ? "nv-manque" : "nv-pret"} role={erreur ? "alert" : undefined}>{erreur || manque || "Tout est prêt."}</p>
            <button type="button" className="tt-b" disabled={occupe} aria-busy={occupe} onClick={() => void valider(false)}>
              {occupe && !aussitot ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
              Créer et préparer les tableaux
            </button>
            {peutDemander && (
              <button type="button" className="tt-b is-vif" disabled={occupe} aria-busy={occupe} onClick={() => void valider(true)}>
                {occupe && aussitot ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
                Créer et envoyer au client
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
