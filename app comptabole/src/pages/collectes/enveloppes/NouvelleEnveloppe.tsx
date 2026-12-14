import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Check, FilePen, Search, Send } from "lucide-react";
import { ReposerCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { periodesSuggerees } from "@/lib/collecte/periodes";
import { COLLECTE_TABS, TAB_BY_KEY, familleTableau } from "@/lib/collecte/tabs";
import { useCollectes } from "@/store/collectes";
import { useSocietes } from "@/store/data";
import { useCreerCollecte } from "../useCreerCollecte";

const norm = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const DEVISES = [
  { valeur: "TND", libelle: "DT" },
  { valeur: "EUR", libelle: "EUR" },
  { valeur: "USD", libelle: "USD" },
];
const dansJours = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Nouvelle collecte : le client, la période, les tableaux (repris de sa dernière collecte), l'échéance et la consigne. Par défaut le
 * cabinet la prépare d'abord : le classeur s'ouvre pour remplir les tableaux (import du grand-livre), puis sa page de garde les envoie
 * au client. Les tableaux peuvent aussi être demandés aussitôt, vides.
 */
export function NouvelleEnveloppe({ societeInitiale, onCree }: { societeInitiale?: string; onCree: (id: string, suite: { envoyee: boolean; importer: boolean }) => void }) {
  const { isAdmin, canManageCollaborateurs, canSeeSociete } = usePermissions();
  const peutDemander = isAdmin || canManageCollaborateurs;
  const societes = useSocietes();
  const list = useCollectes((s) => s.list);
  const update = useCollectes((s) => s.update);
  const demander = useCollectes((s) => s.sendRecapSection);
  const creer = useCreerCollecte();
  const derniere = (id: string) => list.filter((c) => c.societeId === id).sort((a, b) => b.creeLe.localeCompare(a.creeLe))[0];
  const [societeId, setSocieteId] = useState(societeInitiale ?? "");
  const [periode, setPeriode] = useState(periodesSuggerees(new Date())[1]);
  const [onglets, setOnglets] = useState<string[]>(() => (societeInitiale ? (derniere(societeInitiale)?.onglets ?? []) : []));
  const [echeance, setEcheance] = useState(dansJours(15));
  const [consigne, setConsigne] = useState("");
  const [aussitot, setAussitot] = useState(false);
  const [devise, setDevise] = useState("TND");
  const [cadence, setCadence] = useState(3);
  const [parLignes, setParLignes] = useState(false);
  const [importer, setImporter] = useState(false);
  const [q, setQ] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const clients = useMemo(
    () =>
      societes
        .filter((s) => s.statut !== "inactif" && canSeeSociete(s.id))
        .filter((s) => !q || norm(`${s.code} ${s.raisonSociale}`).includes(norm(q)))
        .sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr")),
    [societes, q, canSeeSociete],
  );
  const familles = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const t of COLLECTE_TABS) m.set(familleTableau(t.key), [...(m.get(familleTableau(t.key)) ?? []), t.key]);
    return [...m];
  }, []);
  const precedente = societeId ? derniere(societeId) : undefined;
  const choisir = (id: string) => {
    setSocieteId(id);
    setOnglets(derniere(id)?.onglets ?? []);
    setErreur("");
  };

  async function valider(e: FormEvent) {
    e.preventDefault();
    if (occupe) return;
    if (!societeId) return setErreur("Choisissez le client.");
    if (!periode.trim()) return setErreur("Indiquez la période : elle identifie la collecte.");
    if (onglets.length === 0) return setErreur("Choisissez au moins un tableau.");
    if (list.some((c) => c.societeId === societeId && c.periode.trim().toLowerCase() === periode.trim().toLowerCase()))
      return setErreur(`Ce client a déjà une collecte pour « ${periode.trim()} ».`);
    setOccupe(true);
    try {
      const c = await creer({ societeId, periode: periode.trim(), onglets, devise, echeance: echeance || null, relanceCadenceJours: cadence, envoiParLignes: parLignes });
      if (consigne.trim()) await update(c.id, { consigne: consigne.trim() });
      if (aussitot) {
        for (const o of onglets) {
          const def = TAB_BY_KEY[o];
          if (def?.cabinetSeul || def?.module || o === "souche_cheques") continue;
          await demander(c.id, o, 1);
        }
      }
      toast.success(aussitot ? "Collecte créée et demandée au client" : "Collecte créée : remplissez ses tableaux, puis envoyez-les au client depuis la page de garde");
      onCree(c.id, { envoyee: aussitot, importer: !aussitot && importer });
    } catch {
      // Le store affiche l'erreur ; le formulaire reste rempli.
    } finally {
      setOccupe(false);
    }
  }

  return (
    <>
      <header className="ev-grande__tete">
        <div>
          <h2>Nouvelle collecte</h2>
          <p>Un client, une période, et les tableaux qu'il doit remplir.</p>
        </div>
        <ReposerCarte libelle="Fermer" />
      </header>
      <form className="ev-nouvelle" onSubmit={(e) => void valider(e)} noValidate>
        <fieldset>
          <legend>Pour quel client ?</legend>
          <label className="ev-chercher">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher un client</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher un client" />
          </label>
          <span className="ev-choix is-clients" role="radiogroup" aria-label="Client">
            {clients.map((s) => (
              <button key={s.id} type="button" role="radio" aria-checked={societeId === s.id} onClick={() => choisir(s.id)}>
                {s.code && <b>{s.code}</b>}
                {s.raisonSociale}
              </button>
            ))}
            {clients.length === 0 && <span className="ev-aide">Aucun client ne correspond.</span>}
          </span>
        </fieldset>
        <fieldset>
          <legend>Quelle période ?</legend>
          <span className="ev-choix" role="radiogroup" aria-label="Période proposée">
            {periodesSuggerees(new Date()).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={periode === p} onClick={() => setPeriode(p)}>{p}</button>
            ))}
          </span>
          <label className="ev-champ is-court">
            Ou une autre période
            <input value={periode} onChange={(e) => setPeriode(e.target.value)} />
          </label>
        </fieldset>
        <fieldset>
          <legend>
            Quels tableaux ?
            <small>{precedente ? `Repris de sa collecte « ${precedente.periode} » ; modifiez librement.` : `${onglets.length} choisi${onglets.length > 1 ? "s" : ""}.`}</small>
          </legend>
          {familles.map(([famille, cles]) => (
            <div key={famille} className="ev-famille">
              <span>{famille}</span>
              <span className="ev-choix">
                {cles.map((k) => {
                  const on = onglets.includes(k);
                  return (
                    <button key={k} type="button" aria-pressed={on} onClick={() => setOnglets((l) => (on ? l.filter((x) => x !== k) : [...l, k]))}>
                      {on && <Check aria-hidden="true" />}
                      {TAB_BY_KEY[k].label}
                    </button>
                  );
                })}
              </span>
            </div>
          ))}
        </fieldset>
        <div className="ev-nouvelle__deux">
          <label className="ev-champ">
            À rendre avant le
            <input type="date" value={echeance} onChange={(e) => setEcheance(e.target.value)} />
          </label>
          <span className="ev-champ">
            Devise
            <span className="ev-choix" role="radiogroup" aria-label="Devise">
              {DEVISES.map((d) => (
                <button key={d.valeur} type="button" role="radio" aria-checked={devise === d.valeur} onClick={() => setDevise(d.valeur)}>{d.libelle}</button>
              ))}
            </span>
          </span>
        </div>
        <div className="ev-nouvelle__deux">
          {echeance && (
            <label className="ev-champ">
              Relances automatiques tous les (jours, échéance dépassée)
              <input type="number" min={1} max={30} value={cadence} onChange={(e) => setCadence(Math.min(30, Math.max(1, Number(e.target.value) || 3)))} />
            </label>
          )}
          <label className="ev-champ">
            Consigne au client (facultative)
            <input value={consigne} onChange={(e) => setConsigne(e.target.value)} placeholder="Par exemple : joignez les relevés des deux banques." />
          </label>
        </div>
        <label className="ev-case">
          <input type="checkbox" checked={parLignes} onChange={(e) => setParLignes(e.target.checked)} />
          Envoi par lignes : chaque ligne complétée par le client part au cabinet dès l'enregistrement ; il peut la reprendre en cas d'erreur
        </label>
        {!aussitot && (
          <label className="ev-case">
            <input type="checkbox" checked={importer} onChange={(e) => setImporter(e.target.checked)} />
            Importer le grand-livre juste après la création, pour pré-remplir les tableaux
          </label>
        )}
        {peutDemander && (
          <label className="ev-case">
            <input type="checkbox" checked={aussitot} onChange={(e) => setAussitot(e.target.checked)} />
            Envoyer tout de suite les tableaux vides au client, sans les préparer
          </label>
        )}
        {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
        <div className="ev-verdict">
          <span className="ev-verdict__reste" />
          <button type="submit" className="tt-b is-plein" disabled={occupe}>
            {aussitot ? <Send aria-hidden="true" /> : <FilePen aria-hidden="true" />}
            {aussitot ? "Créer et envoyer au client" : "Créer et préparer"}
          </button>
        </div>
      </form>
    </>
  );
}
