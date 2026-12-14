import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, Lock, Pencil, Plus, Receipt, Send, X } from "lucide-react";
import { api } from "@/lib/api";
import { plageNumeros } from "@/lib/collecte/souche";
import { complet, manques, montantDe, nomPeriode, talonDepuis, talonsPourPlage, totalTalons, versLigne, type Talon } from "@/lib/soucheCarnets";
import { fmtDate, fmtMontant } from "@/lib/soucheCheques/model";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById } from "@/store/data";
import type { CollecteLigne, SectionStatut } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { CarteSaisie, Champ } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./carnets.css";

interface SoucheCollecte {
  collecteId: string;
  periode: string;
  devise: string;
  statut: SectionStatut;
  motifRenvoi: string;
  lignes: CollecteLigne[];
}

const OUVERTS: SectionStatut[] = ["brouillon", "a_corriger"];
const STATUT: Record<SectionStatut, { libelle: string; ton: string; aide: string }> = {
  brouillon: { libelle: "En cours de saisie", ton: "is-ambre", aide: "Remplissez les chèques puis transférez la souche au cabinet ; elle s'enregistre avant l'envoi." },
  a_corriger: { libelle: "Renvoyée par le cabinet", ton: "is-rouge", aide: "Corrigez ce que le cabinet demande, puis transférez à nouveau." },
  transmis: { libelle: "Transférée au cabinet", ton: "is-bleu", aide: "Le cabinet l'examine : elle ne se modifie plus tant qu'il ne l'a pas validée ou renvoyée." },
  valide: { libelle: "Validée par le cabinet", ton: "is-vert", aide: "Lecture seule." },
  archive: { libelle: "Archivée", ton: "is-gris", aide: "Lecture seule." },
};

const talonsDe = (s: SoucheCollecte | null) => (s ? [...s.lignes].sort((a, b) => a.ordre - b.ordre).map(talonDepuis) : []);

/**
 * « Ma souche » du responsable ou délégué de société (docs/souche-carnets.md) : le carnet de la période, talon par talon dans l'ordre des n°.
 * Un talon s'ouvre sur place pour être rempli ; « Chèque suivant » enregistre et passe au talon d'après. Le seul geste qui compte ensuite :
 * transférer au cabinet. Même tableau que l'onglet « Souche de chèques » de la collecte.
 */
export function MaSouche() {
  const { societeIds } = usePermissions();
  const societeId = societeIds?.[0] ?? "";
  const societe = useSocieteById(societeId);
  const [souches, setSouches] = useState<SoucheCollecte[] | null>(null);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [talons, setTalons] = useState<Talon[]>([]);
  const [sale, setSale] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  /** Le curseur va dans le talon ouvert seulement après un geste (pas à l'arrivée : la page resterait sur l'en-tête et le circuit). */
  const [focaliser, setFocaliser] = useState(false);
  const [plage, setPlage] = useState(false);
  const [transfert, setTransfert] = useState(false);
  const [occupe, setOccupe] = useState(false);
  /** Le n° du talon à ouvrir quand le carnet revient du serveur (null : aucun ; absent : le premier à remplir). */
  const viser = useRef<string | null | undefined>(undefined);

  const charger = useCallback(async () => {
    if (!societeId) return setSouches([]);
    try {
      const liste = await api.get<SoucheCollecte[]>(`/collectes/souche?societeId=${societeId}`);
      setSouches(liste);
      setChoisie((c) => (c && liste.some((s) => s.collecteId === c) ? c : ((liste.find((s) => OUVERTS.includes(s.statut)) ?? liste[0])?.collecteId ?? null)));
    } catch {
      setSouches([]);
      toast.error("La souche n'a pas pu être chargée.");
    }
  }, [societeId]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const souche = souches?.find((s) => s.collecteId === choisie) ?? null;
  const ouverte = Boolean(souche && OUVERTS.includes(souche.statut));
  const devise = souche?.devise || "TND";

  // Une autre période, ou la même relue du serveur : le carnet repart des lignes enregistrées, le premier talon à remplir ouvert.
  useEffect(() => {
    const ts = talonsDe(souche);
    setTalons(ts);
    setSale(false);
    const v = viser.current;
    viser.current = undefined;
    const cible = v === undefined ? ts.find((t) => !t.envoyeeLe && !complet(t)) : v === null ? null : ts.find((t) => t.num === v && !t.envoyeeLe);
    setOuvert(souche && OUVERTS.includes(souche.statut) ? (cible?.cle ?? null) : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [souche?.collecteId, souche?.lignes]);

  const moisCourant = nomPeriode(new Date().toLocaleDateString("fr-FR", { month: "long", year: "numeric" }));
  const moisOuvert = souches?.some((s) => s.periode.toLowerCase() === moisCourant.toLowerCase()) ?? true;
  const incomplets = useMemo(() => talons.filter((t) => !complet(t)), [talons]);
  const remplis = talons.length - incomplets.length;
  const total = totalTalons(talons);
  const banques = [...new Set(talons.map((t) => t.banque.trim()).filter(Boolean))];

  function majSouche(id: string, patch: Partial<SoucheCollecte>) {
    setSouches((l) => (l ?? []).map((s) => (s.collecteId === id ? { ...s, ...patch } : s)));
  }

  /** Enregistre tout le carnet (le serveur garde les lignes envoyées telles quelles). */
  async function enregistrer(liste = talons): Promise<boolean> {
    if (!souche) return false;
    setOccupe(true);
    try {
      const r = await api.put<{ lignes: CollecteLigne[] }>(`/collectes/${souche.collecteId}/lignes/souche_cheques`, { lignes: liste.map((t, i) => versLigne(t, i)) });
      majSouche(souche.collecteId, { lignes: r.lignes });
      return true;
    } catch {
      toast.error("La souche n'a pas pu être enregistrée.");
      return false;
    } finally {
      setOccupe(false);
    }
  }

  function maj(cle: string, patch: Partial<Talon>) {
    setTalons((ts) => ts.map((t) => (t.cle === cle ? { ...t, ...patch } : t)));
    setSale(true);
  }

  async function suivant(t: Talon) {
    setFocaliser(true);
    const i = talons.findIndex((x) => x.cle === t.cle);
    const prochain = talons.slice(i + 1).find((x) => !x.envoyeeLe && !complet(x)) ?? null;
    if (sale) {
      // Après l'enregistrement les talons reviennent avec leur id serveur : le suivant est retrouvé par son n°.
      viser.current = prochain?.num ?? null;
      if (!(await enregistrer())) {
        viser.current = undefined;
        return;
      }
    } else setOuvert(prochain?.cle ?? null);
    if (!prochain) toast.success(incomplets.length <= 1 && complet(t) ? "Tous les chèques sont remplis : la souche peut partir au cabinet." : "Fin du carnet.");
  }

  async function ouvrirSouche() {
    setOccupe(true);
    try {
      const r = await api.post<{ collecteId: string; periode: string; creee: boolean }>("/collectes/souche", { societeId });
      await charger();
      setChoisie(r.collecteId);
      toast.success(r.creee ? `Souche de ${nomPeriode(r.periode)} ouverte` : `La souche de ${nomPeriode(r.periode)} existe déjà`);
    } catch {
      toast.error("La souche n'a pas pu être ouverte.");
    } finally {
      setOccupe(false);
    }
  }

  async function ajouterPlage(numeros: string[], banque: string) {
    const neufs = talonsPourPlage(talons, numeros, banque);
    setPlage(false);
    if (neufs.length === 0) return toast.info("Ces chèques sont déjà dans la souche.");
    if (await enregistrer([...talons, ...neufs])) toast.success(`${neufs.length} chèque${neufs.length > 1 ? "s" : ""} ajouté${neufs.length > 1 ? "s" : ""} à la souche`);
  }

  async function transferer(incomplet: boolean) {
    if (!souche) return;
    setTransfert(false);
    if (sale && !(await enregistrer())) return;
    setOccupe(true);
    try {
      await api.post(`/collectes/${souche.collecteId}/sections/souche_cheques/transmettre`, { incomplet });
      majSouche(souche.collecteId, { statut: "transmis", motifRenvoi: "" });
      setOuvert(null);
      toast.success(`Souche de ${nomPeriode(souche.periode)} transférée au cabinet`);
    } catch {
      toast.error("La souche n'a pas pu être transférée.");
    } finally {
      setOccupe(false);
    }
  }

  const st = souche ? STATUT[souche.statut] : null;
  const chargement = souches === null;

  return (
    <div className="tt ef bq sc">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          surtitre={`Votre espace, ${societe?.raisonSociale ?? "votre société"}`}
          titre="Ma souche de chèques"
          phrase="Votre carnet, talon par talon, dans l'ordre des n°. Un talon vide s'ouvre d'un clic ; « Chèque suivant » enregistre et passe au talon d'après."
          libelleTotaux="La souche de la période"
          chargement={chargement}
          totaux={
            souche
              ? [
                  { cle: "nb", valeur: talons.length, libelle: `chèque${talons.length > 1 ? "s" : ""} dans la souche de ${souche.periode.toLowerCase() || "la période"}` },
                  { cle: "remplis", valeur: remplis, libelle: remplis > 1 ? "remplis" : "rempli", alerte: ouverte && incomplets.length > 0 },
                  { cle: "total", valeur: fmtMontant(total), libelle: `${devise} émis` },
                ]
              : []
          }
          outils={
            souches && souches.length > 1 ? (
              <div className="ef2-choix is-sombre" role="group" aria-label="Période">
                {souches.map((s) => (
                  <button key={s.collecteId} type="button" aria-pressed={s.collecteId === choisie} onClick={() => setChoisie(s.collecteId)}>
                    {nomPeriode(s.periode)}
                  </button>
                ))}
              </div>
            ) : undefined
          }
          actions={
            <>
              {ouverte && (
                <button type="button" className="em-b" onClick={() => setPlage(true)}>
                  <Plus aria-hidden="true" />
                  Ajouter des n° de chèque
                </button>
              )}
              {souches && !moisOuvert && (
                <button type="button" data-tour="page-primary-action" className="em-b is-plein" disabled={occupe} onClick={() => void ouvrirSouche()}>
                  <Plus aria-hidden="true" />
                  Ouvrir la souche de {moisCourant}
                </button>
              )}
            </>
          }
        />

        {chargement ? (
          <p className="bq-attente is-sombre">La souche arrive sur la table…</p>
        ) : !souche ? (
          <div className="bq-vide">
            <Receipt aria-hidden="true" />
            <h2>Aucune souche à remplir</h2>
            <p>Ouvrez la souche du mois pour saisir vos chèques, ou attendez que le cabinet l'ouvre avec la prochaine collecte de pièces.</p>
            <button type="button" className="efq-b is-plein" disabled={occupe || !societeId} onClick={() => void ouvrirSouche()}>
              <Plus aria-hidden="true" />
              {occupe ? "Ouverture…" : `Ouvrir la souche de ${moisCourant}`}
            </button>
          </div>
        ) : (
          <>
            {st && (
              <section className={cn("sc-circuit", souche.statut === "a_corriger" && "is-renvoi")} aria-label="Transfert au cabinet">
                <div>
                  <span className={cn("efq-ton", st.ton)}>
                    {!ouverte && <Lock aria-hidden="true" />}
                    {st.libelle}
                  </span>
                  <p>{st.aide}</p>
                  {souche.statut === "a_corriger" && souche.motifRenvoi && <blockquote>« {souche.motifRenvoi} »</blockquote>}
                </div>
                {ouverte && (
                  <button
                    type="button"
                    className="efq-b is-plein"
                    disabled={occupe || talons.length === 0}
                    onClick={() => (incomplets.length ? setTransfert(true) : void transferer(false))}
                  >
                    <Send aria-hidden="true" />
                    Transférer au cabinet
                  </button>
                )}
              </section>
            )}

            <section className="sc-carnet" aria-labelledby="sc-periode" data-tour="cheques-register">
              <header className="sc-carnet__couv">
                <div>
                  <h2 id="sc-periode">{nomPeriode(souche.periode)}</h2>
                  <small>{banques.length ? banques.join(", ") : "Aucun n° de chèque pour l'instant"}</small>
                </div>
                <p>
                  <span>
                    <b>{fmtMontant(total)}</b> {devise} émis
                  </span>
                </p>
              </header>
              {talons.length === 0 ? (
                <p className="sc-carnet__vide">
                  Indiquez d'abord les n° de votre carnet : un talon est créé par chèque, à remplir ensuite avec la date, le bénéficiaire et le montant.
                </p>
              ) : (
                <ol className="sc-talons">
                  {talons.map((t) => {
                    const fige = Boolean(t.envoyeeLe);
                    const edite = ouverte && !fige && ouvert === t.cle;
                    const mt = montantDe(t);
                    return (
                      <li key={t.cle} className={cn("sc-talon", !complet(t) && "is-vide", edite && "is-edition")}>
                        <span className="sc-talon__num">{t.num || "–"}</span>
                        {edite ? (
                          <Remplir talon={t} devise={devise} occupe={occupe} focaliser={focaliser} onMaj={(p) => maj(t.cle, p)} onSuivant={() => void suivant(t)} onFermer={() => setOuvert(null)} />
                        ) : (
                          <>
                            <span className="sc-talon__date">{t.date ? fmtDate(t.date) : "–"}</span>
                            <span className="sc-talon__qui">
                              <b>{t.beneficiaire || (complet(t) ? "" : "À remplir")}</b>
                              {(t.motif || t.observations) && <small>{[t.motif, t.observations].filter(Boolean).join(", ")}</small>}
                            </span>
                            <b className={cn("sc-talon__mt", mt == null && "is-vide")}>
                              {mt != null ? (
                                <>
                                  {fmtMontant(mt)} <small>{devise}</small>
                                </>
                              ) : (
                                "–"
                              )}
                            </b>
                            {ouverte && !fige ? (
                              <button type="button" className="efq-b is-petit sc-talon__remplir" aria-label={`${complet(t) ? "Modifier" : "Remplir"} le chèque ${t.num}`} onClick={() => (setFocaliser(true), setOuvert(t.cle))}>
                                <Pencil aria-hidden="true" />
                                {complet(t) ? "Modifier" : "Remplir"}
                              </button>
                            ) : fige ? (
                              <span className="efq-ton is-gris sc-talon__remplir">
                                <Lock aria-hidden="true" />
                                Envoyé
                              </span>
                            ) : (
                              <span />
                            )}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
              {ouverte && (
                <button type="button" className="sc-ajout" onClick={() => setPlage(true)}>
                  <Plus aria-hidden="true" />
                  Ajouter des n° de chèque
                </button>
              )}
            </section>
            {sale && ouverte && (
              <p className="sc-sale" role="status">
                Des talons ne sont pas encore enregistrés.{" "}
                <button type="button" className="efq-lien-sombre" disabled={occupe} onClick={() => void enregistrer().then((ok) => ok && toast.success("Souche enregistrée"))}>
                  Enregistrer maintenant
                </button>
              </p>
            )}
          </>
        )}
      </div>

      {plage && souche && <AjoutPlage banqueParDefaut={talons[talons.length - 1]?.banque ?? ""} onAjouter={(n, b) => void ajouterPlage(n, b)} onFermer={() => setPlage(false)} />}
      {transfert && (
        <CarteSaisie
          titre="Transférer une souche incomplète ?"
          onFermer={() => setTransfert(false)}
          pied={
            <>
              <button type="button" className="efq-b" onClick={() => setTransfert(false)}>
                Continuer la saisie
              </button>
              <button type="button" className="efq-b is-plein" onClick={() => void transferer(true)}>
                <Send aria-hidden="true" />
                Transférer quand même
              </button>
            </>
          }
        >
          <p className="sc-texte-carte">
            {incomplets.length} chèque{incomplets.length > 1 ? "s" : ""} sans {[...new Set(incomplets.flatMap(manques))].join(", ")} : n° {incomplets.map((t) => t.num).join(", ")}. Le cabinet les verra
            vides et pourra vous renvoyer la souche.
          </p>
        </CarteSaisie>
      )}
    </div>
  );
}

/** Un talon à remplir, ouvert à sa place. */
function Remplir({
  talon: t,
  devise,
  occupe,
  focaliser,
  onMaj,
  onSuivant,
  onFermer,
}: {
  talon: Talon;
  devise: string;
  occupe: boolean;
  focaliser: boolean;
  onMaj: (p: Partial<Talon>) => void;
  onSuivant: () => void;
  onFermer: () => void;
}) {
  const ch = (cle: keyof Talon) => ({ value: String(t[cle] ?? ""), onChange: (e: { target: { value: string } }) => onMaj({ [cle]: e.target.value }) });
  return (
    <form
      className="sc-remplir"
      aria-label={`Remplir le chèque ${t.num}`}
      onSubmit={(e) => (e.preventDefault(), onSuivant())}
      onKeyDown={(e) => e.key === "Escape" && onFermer()}
    >
      <Champ libelle="Émis le">
        <input type="date" {...ch("date")} autoFocus={focaliser} />
      </Champ>
      <Champ libelle="Bénéficiaire">
        <input {...ch("beneficiaire")} />
      </Champ>
      <Champ libelle="Motif">
        <input {...ch("motif")} placeholder="Facture, objet du paiement" />
      </Champ>
      <Champ libelle={`Montant (${devise})`}>
        <input
          className="is-n"
          {...ch("montant")}
          inputMode="decimal"
          onBlur={() => {
            const m = montantDe(t);
            if (m != null) onMaj({ montant: fmtMontant(m) });
          }}
        />
      </Champ>
      <Champ libelle="Observations" large>
        <input {...ch("observations")} />
      </Champ>
      <span className="sc-remplir__gestes">
        <button type="button" className="efq-b" onClick={onFermer} aria-label={`Fermer le chèque ${t.num}`}>
          <X aria-hidden="true" />
        </button>
        <button type="submit" className="efq-b is-plein" disabled={occupe}>
          <Check aria-hidden="true" />
          {occupe ? "Enregistrement…" : "Chèque suivant"}
        </button>
      </span>
    </form>
  );
}

/** « Ajouter des n° de chèque » : du premier au dernier chèque du carnet, un talon par chèque. */
function AjoutPlage({ banqueParDefaut, onAjouter, onFermer }: { banqueParDefaut: string; onAjouter: (numeros: string[], banque: string) => void; onFermer: () => void }) {
  const [du, setDu] = useState("");
  const [au, setAu] = useState("");
  const [banque, setBanque] = useState(banqueParDefaut);
  const p = du.trim() && au.trim() ? plageNumeros(du, au) : null;
  const ok = Boolean(p?.ok && banque.trim());
  const nb = p?.ok ? p.numeros.length : 0;
  return (
    <CarteSaisie
      titre="Ajouter des n° de chèque"
      sous="Du premier au dernier chèque de votre carnet : un talon est créé par chèque, à remplir ensuite."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={!ok} onClick={() => p?.ok && onAjouter(p.numeros, banque.trim())}>
            <Plus aria-hidden="true" />
            {ok ? `Ajouter ${nb} chèque${nb > 1 ? "s" : ""}` : "Ajouter"}
          </button>
        </>
      }
    >
      <div className="sc-plage">
        <Champ libelle="Du n°" erreur={p && !p.ok ? p.erreur : null}>
          <input value={du} onChange={(e) => setDu(e.target.value)} inputMode="numeric" placeholder="ex. 4001015" autoFocus />
        </Champ>
        <Champ libelle="Au n°">
          <input value={au} onChange={(e) => setAu(e.target.value)} inputMode="numeric" placeholder="ex. 4001025" />
        </Champ>
        <Champ libelle="Banque" aide="La même pour tous ces chèques.">
          <input value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="ex. BIAT" />
        </Champ>
      </div>
    </CarteSaisie>
  );
}
