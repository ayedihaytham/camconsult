import { useEffect, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { aujourdhui, estConnexion, garde, initiales, jourDe, libelleAction, libelleElement, libelleSujet, nomAuteur, nomJour, parJour, sensible, type FiltreJournal } from "@/lib/journalMainCourante";
import { cn, formatTime } from "@/lib/utils";
import { useJournal, type JournalEntry } from "@/store/journal";
import { ChoixListe } from "@/components/layout/tapis/ChoixListe";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
/* La carte d'en-tête, les onglets et les filtres sont ceux des bordereaux (préfixe bo-). */
import "@/pages/bordereaux/liasse/liasse.css";
import "./journal.css";

const TOUT = "tout";
/** Gestes montrés d'abord, puis ajoutés à chaque « Afficher la suite ». */
const PAQUET = 50;
const TON_ACTION: Record<string, string> = {
  creation: "is-vert",
  modification: "is-bleu",
  duplication: "is-bleu",
  import: "is-bleu",
  suppression: "is-rouge",
  reinitialisation: "is-ambre",
  acces: "is-ambre",
};
const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const nomDuMois = (m: string) => `${MOIS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const nombre = (n: number) => n.toLocaleString("fr-FR");
const gestes = (n: number) => `${nombre(n)} geste${n > 1 ? "s" : ""}`;

function Geste({ e }: { e: JournalEntry }) {
  const s = sensible(e);
  const systeme = !e.actor || e.actor === "Système";
  return (
    <li className="jo-geste">
      <time dateTime={e.at}>{formatTime(e.at)}</time>
      <span className={cn("jo-auteur", systeme && "is-systeme")} aria-hidden="true">
        {systeme ? "–" : initiales(e.actor)}
      </span>
      <b className="jo-nom">{nomAuteur(e)}</b>
      <span className={cn("jo-action", TON_ACTION[e.action])}>
        {libelleAction(e.action)}
        {s && <span className="sr-only">, geste sensible</span>}
      </span>
      <span className="jo-libelle">{libelleElement(e)}</span>
      <small className="jo-sujet">{libelleSujet(e.entity)}</small>
    </li>
  );
}

export function JournalMainCourante() {
  const listeMois = useJournal((s) => s.mois);
  const parMoisLus = useJournal((s) => s.parMois);
  const erreur = useJournal((s) => s.error);
  const fetchMois = useJournal((s) => s.fetchMois);
  const fetchDuMois = useJournal((s) => s.fetchDuMois);
  const moisCourant = aujourdhui().slice(0, 7);
  const [mois, setMois] = useState(moisCourant);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<FiltreJournal | null>(null);
  const [sansConnexions, setSansConnexions] = useState(true);
  const [personne, setPersonne] = useState(TOUT);
  const [module, setModule] = useState(TOUT);
  const [montres, setMontres] = useState(PAQUET);

  useEffect(() => void fetchMois(), [fetchMois]);
  useEffect(() => void fetchDuMois(mois), [fetchDuMois, mois]);
  // Tout changement de filtre reprend la liste au début.
  useEffect(() => setMontres(PAQUET), [mois, q, filtre, sansConnexions, personne, module]);

  const relire = () => (void fetchMois(), void fetchDuMois(mois));
  const lues = parMoisLus[mois];
  const duMois = useMemo(() => (lues ?? []).filter((e) => !sansConnexions || !estConnexion(e)), [lues, sansConnexions]);
  const retenus = useMemo(
    () => duMois.filter((e) => (personne === TOUT || nomAuteur(e) === personne) && (module === TOUT || libelleSujet(e.entity) === module)),
    [duMois, personne, module],
  );
  const affiches = useMemo(() => retenus.filter((e) => garde(e, { q, filtre, sansConnexions: false })), [retenus, q, filtre]);
  const parJourComplet = useMemo(() => parJour(affiches), [affiches]);
  const jours = useMemo(() => parJour(affiches.slice(0, montres)), [affiches, montres]);

  const duJour = retenus.filter((e) => jourDe(e.at) === aujourdhui() && !estConnexion(e));
  const actives = new Set(duJour.filter((e) => e.actor && e.actor !== "Système").map((e) => e.actor)).size;
  const sensibles = retenus.filter(sensible).length;

  /** Les choix d'un filtre : « tout », puis chaque valeur du mois avec son nombre de gestes, les plus actives d'abord. */
  const choix = (tout: string, cle: (e: JournalEntry) => string, choisi: string) => {
    const n = new Map<string, number>();
    for (const e of duMois) n.set(cle(e), (n.get(cle(e)) ?? 0) + 1);
    if (choisi !== TOUT && !n.has(choisi)) n.set(choisi, 0);
    return [
      { valeur: TOUT, libelle: tout, detail: nombre(duMois.length) },
      ...[...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr")).map(([v, k]) => ({ valeur: v, libelle: v, detail: nombre(k) })),
    ];
  };
  const optionsMois = useMemo(() => {
    const liste = listeMois.some((m) => m.mois === moisCourant) ? listeMois : [{ mois: moisCourant, total: 0, sansConnexions: 0 }, ...listeMois];
    return liste.map((m) => ({ valeur: m.mois, libelle: nomDuMois(m.mois), detail: nombre(sansConnexions ? m.sansConnexions : m.total) }));
  }, [listeMois, sansConnexions, moisCourant]);

  const toutAfficher = () => (setQ(""), setFiltre(null), setPersonne(TOUT), setModule(TOUT), setSansConnexions(false));
  const onglets = [
    { cle: null, nom: "Tous les gestes", court: "Tous", n: retenus.length, sous: mois === moisCourant ? "ce mois" : "sur le mois" },
    { cle: "aujourdhui" as const, nom: "Aujourd'hui", court: "Aujourd'hui", n: mois === moisCourant ? duJour.length : null, sous: mois === moisCourant ? `${actives} personne${actives > 1 ? "s" : ""}` : "ce mois-ci" },
    { cle: "sensibles" as const, nom: "Gestes sensibles", court: "Sensibles", n: sensibles, sous: "accès, suppressions" },
  ];

  return (
    <div className="tt ef bq bo jo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="bo-haut" data-tour="page-identity">
          <div className="bo-haut__titre">
            <h1>Journal</h1>
            <p>Qui a fait quoi · {nomDuMois(mois)}</p>
          </div>
          <label className="tt-recherche bo-haut__recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher dans le journal</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Personne, société, n°, mot" />
          </label>
        </header>

        <div className="bo-carte">
          <div className="bo-onglets" role="group" aria-label="Gestes">
            {onglets.map((o) => (
              <button
                key={o.nom}
                type="button"
                className="bo-onglet"
                aria-pressed={filtre === o.cle}
                onClick={() => {
                  setFiltre(filtre === o.cle ? null : o.cle);
                  if (o.cle === "aujourdhui") setMois(moisCourant);
                }}
              >
                <b>
                  <span className="jo-long">{o.nom}</span>
                  <span className="jo-court">{o.court}</span>
                </b>
                <em>{o.n === null ? "–" : nombre(o.n)}</em>
                <small>{o.sous}</small>
              </button>
            ))}
          </div>
          <div className="bo-outils" data-tour="journal-filters">
            <div className="bo-filtres jo-connexions" role="group" aria-label="Connexions">
              <button type="button" aria-pressed={sansConnexions} onClick={() => setSansConnexions(true)}>
                Sans les connexions
              </button>
              <button type="button" aria-pressed={!sansConnexions} onClick={() => setSansConnexions(false)}>
                Avec les connexions
              </button>
            </div>
            <div className="jo-choix">
              <ChoixListe nom="Mois" valeur={mois} options={optionsMois} onChoisir={setMois} />
              <ChoixListe nom="Personne" valeur={personne} options={choix("Toute l'équipe", nomAuteur, personne)} onChoisir={setPersonne} />
              <ChoixListe nom="Module" valeur={module} options={choix("Tous les modules", (e) => libelleSujet(e.entity), module)} onChoisir={setModule} />
            </div>
          </div>

          <section aria-label="Main courante" data-tour="journal-register">
            {erreur && !lues ? (
              <p className="bo-vide">
                Le journal n'a pas pu être lu.{" "}
                <button type="button" className="bo-b" onClick={relire}>
                  Relire le journal
                </button>
              </p>
            ) : !lues ? (
              <p className="bo-vide">Le journal arrive…</p>
            ) : affiches.length === 0 ? (
              <p className="bo-vide">
                {lues.length === 0 ? "Aucun geste ce mois-ci." : "Rien ne répond."}{" "}
                {lues.length > 0 && (
                  <button type="button" className="bo-b" onClick={toutAfficher}>
                    Tout afficher
                  </button>
                )}
              </p>
            ) : (
              jours.map((j) => (
                <section key={j.jour} aria-labelledby={`jo-${j.jour}`}>
                  <div className="bo-mois">
                    <h2 id={`jo-${j.jour}`}>{nomJour(j.jour)}</h2>
                    <span>{gestes(parJourComplet.find((x) => x.jour === j.jour)?.entrees.length ?? j.entrees.length)}</span>
                  </div>
                  <ol className="jo-gestes">
                    {j.entrees.map((e) => (
                      <Geste key={e.id} e={e} />
                    ))}
                  </ol>
                </section>
              ))
            )}
            {affiches.length > montres && (
              <div className="jo-suite">
                <button type="button" className="bo-b" onClick={() => setMontres((n) => n + PAQUET * 2)}>
                  Afficher la suite ({gestes(affiches.length - montres)})
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
