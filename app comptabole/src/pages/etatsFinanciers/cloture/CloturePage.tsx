import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { AlertTriangle, ArrowLeft, ArrowRight, Check, ChevronDown, LayoutList, FileText, Plus, Printer, Trash2, Upload, X } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import {
  chiffresCles,
  exercicePret,
  lignesDuPoste,
  montant,
  pluriel,
  posteDeLigne,
  ROWS_ETAT,
  variation,
  type CleEtape,
  type Controle,
  type EtatAnnexe,
  type EtatCle,
} from "@/lib/etatsFinanciers/cloture";
import { suggestAffectatFromCompte } from "@/lib/etatsFinanciers/pcgClassement";
import { cn } from "@/lib/utils";
import { useBalances } from "@/store/balances";
import { useImmobilisations } from "@/store/immobilisations";
import type { BalanceLigne, ImmoBien } from "@/types";
import { exporterBalance, exporterClasseur, exporterFeuille, NOM_FEUILLE, soldeCredit, soldeDebit, type CleFeuille } from "./exports";
import { Feuille, TableEtat } from "./feuilles";
import { ChoixExercice, CoinEtats, Confirmer, Exporter, MenuEtats, Vide, type ChoixMenu } from "./pieces";
import { PagesRegistre } from "@/components/layout/tapis/RegistreSocietes";
import { useParPage } from "./useParPage";
import { FormBien, FormCession, FormExercice, FormImport, FormImportBiens, FormLigne } from "./saisies";
import { useCloture, type Cloture } from "./useCloture";

type CarteOuverte =
  | { t: "ligne"; l?: BalanceLigne }
  | { t: "import" }
  | { t: "exercice" }
  | { t: "suppr-exercice" }
  | { t: "bien"; b?: ImmoBien }
  | { t: "cession"; b: ImmoBien }
  | { t: "import-biens" }
  | { t: "suppr-bien"; b: ImmoBien };

export type ActionBien = "ajouter" | "modifier" | "ceder" | "annuler-cession" | "supprimer" | "importer";

/**
 * Une société, son exercice : « la clôture, du compte au poste » (docs/etats-financiers-cloture.md). Cinq étapes qui s'ouvrent sur
 * place ; un exercice prêt montre d'abord ses états.
 */
export function CloturePage() {
  const { societeId = "", balanceId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAdmin } = usePermissions();
  const c = useCloture(societeId, balanceId);
  const base = `/etats-financiers/${societeId}`;
  const [carte, setCarte] = useState<CarteOuverte | null>(null);
  // Le parcours par étapes (21/12/2026) : une étape à la fois, ou « Les états » ; null = l'étape à faire (ou les états si tout est prêt).
  const [ouverte, setOuverte] = useState<CleEtape | "etats" | null>(null);
  const [feuille, setFeuille] = useState<CleFeuille | null>(null);
  const [annexe, setAnnexe] = useState<EtatAnnexe["cle"] | null>(null);
  const fermer = () => setCarte(null);
  const pret = exercicePret(c.etapes);

  useEffect(() => {
    setOuverte(null);
    setAnnexe(null);
    setFeuille(null);
  }, [c.exercice]);

  const suivante = c.etapes.find((x) => !x.fait);
  const cle: CleEtape | "etats" = ouverte ?? (pret ? "etats" : (suivante?.cle ?? "balance"));
  const ordre: (CleEtape | "etats")[] = [...c.etapes.map((x) => x.cle), "etats"];
  const rang = ordre.indexOf(cle);
  const etapeCourante = c.etapes.find((x) => x.cle === cle) ?? null;
  // « Les états » s'ouvre sur le bilan actif plutôt que sur un panneau vide.
  useEffect(() => {
    if (cle === "etats") setFeuille((f) => f ?? "actif");
  }, [cle]);
  const vide = c.lignes.length === 0;
  const ko = c.controles.filter((x) => !x.ok);
  const nom = c.societe?.raisonSociale ?? "Société";
  const choisirExercice = (ex: string) => {
    const b = c.exercices.find((x) => x.exercice === ex);
    if (b) navigate(`${base}/${b.id}`, { replace: true });
  };
  const ouvrirEtape = (k: CleEtape, annexeVoulue?: EtatAnnexe["cle"]) => {
    if (annexeVoulue) setAnnexe(annexeVoulue);
    setOuverte(k);
  };
  const imprimer = () => navigate(`/etats-financiers/${societeId}/imprimer${c.balance ? `?balance=${c.balance.id}` : ""}`, { state: { retour: location.pathname } });

  const onBien = (a: ActionBien, b?: ImmoBien) => {
    if (a === "ajouter") setCarte({ t: "bien" });
    else if (a === "importer") setCarte({ t: "import-biens" });
    else if (!b) return;
    else if (a === "modifier") setCarte({ t: "bien", b });
    else if (a === "ceder") setCarte({ t: "cession", b });
    else if (a === "supprimer") setCarte({ t: "suppr-bien", b });
    else if (a === "annuler-cession") void annulerCession(b);
  };
  const updateBien = useImmobilisations((s) => s.updateBien);
  const annulerCession = async (b: ImmoBien) => {
    await updateBien(b.id, { dateCession: null, valeurCession: 0 });
    toast.success(`Cession de ${b.libelle} annulée`);
  };

  if (!c.societe && !c.chargementListe) {
    return (
      <div className="tt ef">
        <div className="tt__large">
          <CoinEtats retour={{ libelle: "États financiers", to: "/etats-financiers" }} />
          <div className="ef5-rien" role="alert">
            <p>Ce dossier est introuvable ou hors de votre périmètre.</p>
          </div>
        </div>
      </div>
    );
  }

  const phrase = c.chargementListe
    ? "Les exercices arrivent…"
    : !c.balance
      ? "Aucun exercice : créez le premier pour importer sa balance."
      : pret
        ? `Exercice ${c.exercice} prêt : contrôles justes, la liasse peut s'imprimer.`
        : `Exercice ${c.exercice} : prochaine étape, ${suivante?.titre.toLowerCase() ?? "la liasse"}.`;
  const outilsExercice = (
    <>
      {c.exercices.length > 0 && (
        <ChoixExercice
          sombre
          exercices={c.exercices.map((x) => x.exercice)}
          courant={c.exercice}
          onChoisir={choisirExercice}
          onNouveau={c.lecture ? undefined : () => setCarte({ t: "exercice" })}
        />
      )}
      {c.balance && (
        <Exporter
          section="Classeur"
          nom="Classeur"
          sombre
          onClasseur={() => void exporterClasseur("xlsx", c)}
          onPdf={() => void exporterClasseur("pdf", c)}
          onImprimer={imprimer}
        />
      )}
      {c.balance && !c.lecture && (
        <MenuEtats
          sombre
          libelle={`Plus d'actions sur l'exercice ${c.exercice}`}
          choix={[{ libelle: `Supprimer l'exercice ${c.exercice}`, icone: Trash2, rouge: true, onChoisir: () => setCarte({ t: "suppr-exercice" }) }]}
        />
      )}
    </>
  );
  const enTete = (
    <EnteteModule
      dataTour="finance-identity"
      surtitre={`${c.societe?.code ? `${c.societe.code}, ` : ""}États financiers`}
      titre={nom}
      phrase={phrase}
      tours={{ actions: "finance-tools" }}
      actions={(c.exercices.length > 0 || c.balance) && outilsExercice}
    />
  );

  const chiffres = chiffresCles(c.postes, c.avant);

  return (
    <div className="tt ef">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "États financiers", to: "/etats-financiers" }} />
        {enTete}

        {!c.chargementListe && !c.balance && (
          <div className="ef5-rien">
            <p>{c.erreurListe ?? "Aucun exercice pour cette société."}</p>
            {!c.lecture && !c.erreurListe && (
              <button type="button" className="efq-b is-petit is-plein" onClick={() => setCarte({ t: "exercice" })}>
                <Plus aria-hidden="true" />
                Créer le premier exercice
              </button>
            )}
          </div>
        )}

        {c.balance && (
          <>
            <div className="ef3-chiffres" aria-live="polite">
              {(chiffres.length ? chiffres : [{ libelle: "Chiffre d'affaires" }, { libelle: "Résultat net" }, { libelle: "Total du bilan" }]).map((x) => (
                <div key={x.libelle} className="ef3-chiffre">
                  <span>{x.libelle}</span>
                  <b>{"n" in x && !vide ? montant(x.n) : "–"}</b>
                  {vide ? (
                    <small>Balance à importer</small>
                  ) : (
                    "n" in x && x.m != null && <small>{`${variation(x.n, x.m) || "Stable"} sur ${c.avant?.exercice}`}</small>
                  )}
                </div>
              ))}
            </div>

            <nav className="ef7-parcours" aria-label="Parcours de clôture">
              <ol data-tour="finance-etapes" aria-label={`Clôture de l'exercice ${c.exercice}`}>
                {c.etapes.map((x, i) => (
                  <li key={x.cle} id={`ef4-${x.cle}`} className={cn(x.fait && "is-fait", cle === x.cle && "is-ouverte")}>
                    <button type="button" aria-current={cle === x.cle ? "step" : undefined} onClick={() => setOuverte(x.cle)}>
                      <span className="ef3-num" aria-hidden="true">
                        {x.fait ? <Check /> : i + 1}
                      </span>
                      <span>
                        <b>{x.titre}</b>
                        <small>{x.dit}</small>
                      </span>
                      <span className="sr-only">{x.fait ? "fait" : "à faire"}</span>
                    </button>
                  </li>
                ))}
                <li className={cn(pret && "is-fait", cle === "etats" && "is-ouverte")}>
                  <button type="button" aria-current={cle === "etats" ? "step" : undefined} onClick={() => setOuverte("etats")}>
                    <span className="ef3-num" aria-hidden="true">
                      {pret ? <Check /> : <LayoutList />}
                    </span>
                    <span>
                      <b>Les états</b>
                      <small>{pret ? "Exercice prêt" : "Bilan, résultat, annexes"}</small>
                    </span>
                  </button>
                </li>
              </ol>
            </nav>

            <section className={cn("ef7-panneau", cle === "etats" && "is-etats")} aria-label={etapeCourante?.titre ?? `Les états de ${c.exercice}`}>
              {cle === "etats" ? (
                <>
                  {pret && (
                    <p className="ef7-pret">
                      <Check aria-hidden="true" />
                      <span>
                        <b>Exercice prêt.</b> Balance affectée, annexes saisies, {pluriel(c.controles.length, "contrôle juste", "contrôles justes")}.
                      </span>
                    </p>
                  )}
                  <LesEtats c={c} avant={pret} f={feuille} setF={setFeuille} onBien={onBien} />
                </>
              ) : (
                <>
                  <header className="ef7-panneau__tete">
                    <h2>{etapeCourante?.titre}</h2>
                  </header>
                  <div className="ef3-travail ef4-travail ef7-travail">
                        {cle === "balance" && (
                          <EtapeBalance
                            c={c}
                            onImporter={() => setCarte({ t: "import" })}
                            onLigne={(l) => setCarte({ t: "ligne", l })}
                          />
                        )}
                        {cle === "affecter" &&
                          (vide ? (
                            <Vide>Importez d'abord la balance.</Vide>
                          ) : (
                            <>
                              <Affecter c={c} />
                              {isAdmin && (
                                <button type="button" className="efq-lien ef5-vers-grille" onClick={() => navigate("/grille-affectat")}>
                                  Un code manque ou renvoie au mauvais poste ? Ouvrir la grille AFFECTAT
                                </button>
                              )}
                            </>
                          ))}
                        {cle === "annexes" &&
                          (vide ? <Vide>Importez d'abord la balance.</Vide> : <Annexes c={c} a={annexe} setA={setAnnexe} onBien={onBien} />)}
                        {cle === "controle" &&
                          (vide ? (
                            <Vide>Importez d'abord la balance.</Vide>
                          ) : (
                            <Controler c={c} onAller={(k) => (k === "affecter" ? ouvrirEtape("affecter") : ouvrirEtape("annexes", k))} />
                          ))}
                        {cle === "liasse" && (
                          <div className="ef3-liasse">
                            <p>
                              La liasse réunit la page de garde, le sommaire, le bilan, l'état de résultat, les flux, les notes et les annexes
                              {c.avant ? `, comparés à ${c.avant.exercice}` : ""}.
                            </p>
                            <div className="ef3-outils">
                              <button type="button" className="efq-b is-petit is-plein" disabled={vide} onClick={imprimer}>
                                <Printer aria-hidden="true" />
                                Préparer la liasse
                              </button>
                              {ko.length > 0 && (
                                <small className="efq-doux">
                                  {ko.length > 1 ? `${ko.length} contrôles sont` : "Un contrôle est"} encore en écart : la liasse les reprendra tels quels.
                                </small>
                              )}
                            </div>
                          </div>
                        )}
                  </div>
                </>
              )}
              <footer className="ef7-panneau__pied">
                {rang > 0 ? (
                  <button type="button" className="efq-b is-petit" onClick={() => setOuverte(ordre[rang - 1])}>
                    <ArrowLeft aria-hidden="true" />
                    Étape précédente
                  </button>
                ) : (
                  <span />
                )}
                {rang < ordre.length - 1 && (
                  <button type="button" className="efq-b is-petit is-plein" onClick={() => setOuverte(ordre[rang + 1])}>
                    {ordre[rang + 1] === "etats" ? "Voir les états" : "Étape suivante"}
                    <ArrowRight aria-hidden="true" />
                  </button>
                )}
              </footer>
            </section>
          </>
        )}
      </div>

      {carte?.t === "ligne" && <FormLigne c={c} ligne={carte.l} onFermer={fermer} />}
      {carte?.t === "import" && <FormImport c={c} onFermer={fermer} />}
      {carte?.t === "exercice" && (
        <FormExercice
          c={c}
          onFermer={fermer}
          onCree={(id) => {
            fermer();
            navigate(`${base}/${id}`, { replace: true });
          }}
        />
      )}
      {carte?.t === "suppr-exercice" && c.balance && (
        <SupprimerExercice
          c={c}
          onFermer={fermer}
          onSupprime={() => {
            const reste = c.exercices.find((x) => x.id !== c.balance?.id);
            navigate(reste ? `${base}/${reste.id}` : base, { replace: true });
          }}
        />
      )}
      {carte?.t === "bien" && <FormBien c={c} bien={carte.b} onFermer={fermer} />}
      {carte?.t === "cession" && <FormCession bien={carte.b} onFermer={fermer} />}
      {carte?.t === "import-biens" && <FormImportBiens c={c} onFermer={fermer} />}
      {carte?.t === "suppr-bien" && <SupprimerBien bien={carte.b} onFermer={fermer} />}
    </div>
  );
}

function SupprimerExercice({ c, onFermer, onSupprime }: { c: Cloture; onFermer: () => void; onSupprime: () => void }) {
  const remove = useBalances((s) => s.remove);
  const fetchPostes = useBalances((s) => s.fetchPostes);
  const ex = c.exercice;
  return (
    <Confirmer
      titre={`Supprimer l'exercice ${ex} ?`}
      action="Supprimer l'exercice"
      texte={`Sa balance (${pluriel(c.lignes.length, "ligne")}) et ses saisies propres (variation des immobilisations, financement, TDRF, notes de l'exercice) seront supprimées. Cette suppression ne peut pas être annulée.`}
      onFermer={onFermer}
      onOui={async () => {
        if (!c.balance) return;
        await remove(c.balance.id);
        toast.success(`Exercice ${ex} supprimé`);
        onSupprime();
        void fetchPostes(c.societe?.id ?? "", { silencieux: true }).catch(() => undefined);
      }}
    />
  );
}

function SupprimerBien({ bien, onFermer }: { bien: ImmoBien; onFermer: () => void }) {
  const removeBien = useImmobilisations((s) => s.removeBien);
  return (
    <Confirmer
      titre={`Supprimer ${bien.libelle} ?`}
      action="Supprimer le bien"
      texte="Le bien disparaît du registre et du tableau de variation, pour tous les exercices. Cette suppression ne peut pas être annulée."
      onFermer={onFermer}
      onOui={async () => {
        await removeBien(bien.id);
        toast.success(`${bien.libelle} supprimé`);
      }}
    />
  );
}

/* ---------- Étape 1 : la balance ---------- */
function EtapeBalance({ c, onImporter, onLigne }: { c: Cloture; onImporter: () => void; onLigne: (l?: BalanceLigne) => void }) {
  const removeLigne = useBalances((s) => s.removeLigne);
  const addLigne = useBalances((s) => s.addLigne);
  const vide = c.lignes.length === 0;
  const parPage = useParPage();
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const cherche = q.trim().toLocaleLowerCase("fr-FR");
  const trouvees = [...c.lignes]
    .sort((a, b) => a.compte.localeCompare(b.compte))
    .filter((l) => `${l.compte} ${l.libelle}`.toLocaleLowerCase("fr-FR").includes(cherche));
  const p = Math.min(page, Math.max(0, Math.ceil(trouvees.length / parPage) - 1));
  const retirer = async (l: BalanceLigne) => {
    if (!c.balance) return;
    const id = c.balance.id;
    await removeLigne(id, l.id);
    c.rafraichirPostes();
    toast.success(`Ligne ${l.compte} supprimée`, {
      action: {
        label: "Annuler",
        onClick: () =>
          void addLigne(id, { compte: l.compte, libelle: l.libelle, debit: l.debit, credit: l.credit, affectat: l.affectat })
            .then(c.rafraichirPostes)
            .catch(() => undefined),
      },
    });
  };
  if (c.chargementBalance) return <div className="ef-chargement" aria-busy="true" aria-label="Chargement de la balance" />;
  return (
    <>
      {(!c.lecture || !vide) && (
        <div className="ef3-outils">
          {!vide && (
            <input
              type="search"
              className="ef8-cherche"
              aria-label="Chercher un compte"
              placeholder="Chercher un compte"
              value={q}
              onChange={(e) => (setQ(e.target.value), setPage(0))}
            />
          )}
          {!c.lecture && (
            <>
          <button type="button" className={cn("efq-b is-petit", vide && "is-plein")} onClick={onImporter}>
            <Upload aria-hidden="true" />
            {vide ? "Importer la balance" : "Réimporter"}
          </button>
          <button type="button" className="efq-b is-petit" onClick={() => onLigne()}>
            <Plus aria-hidden="true" />
            Ajouter une ligne
          </button>
          {!vide && (
            <Exporter
              section="la balance"
              nom="Balance"
              onExcel={() => void exporterBalance("xlsx", c)}
              onPdf={() => void exporterBalance("pdf", c)}
              onImprimer={() => void exporterBalance("imprimer", c)}
              libelleImprimer="Imprimer la balance"
            />
          )}
            </>
          )}
        </div>
      )}
      {c.erreurBalance ? (
        <Vide>{c.erreurBalance}</Vide>
      ) : vide ? (
        <Vide>
          L'exercice {c.exercice} n'a pas encore de balance. Importez l'export Excel du logiciel comptable, ou saisissez les lignes une à une.
        </Vide>
      ) : (
        <>
          <div className="ef-defile">
            <TableBalance
              c={c}
              lignes={c.lignes}
              montrees={trouvees.slice(p * parPage, (p + 1) * parPage)}
              onLigne={c.lecture ? undefined : (a, l) => (a === "modifier" ? onLigne(l) : void retirer(l))}
            />
          </div>
          {!trouvees.length && <Vide>Aucun compte ne correspond à cette recherche.</Vide>}
          <PagesRegistre page={p} total={trouvees.length} parPage={parPage} unite="comptes" onPage={setPage} />
        </>
      )}
    </>
  );
}

/** La balance : comptes, débit, crédit, solde, code (et son poste). */
function TableBalance({
  c,
  lignes,
  montrees,
  dense,
  onLigne,
  affecter,
}: {
  c: Cloture;
  lignes: BalanceLigne[];
  /** La page affichée ; les totaux du pied portent toujours sur `lignes`. */
  montrees?: BalanceLigne[];
  dense?: boolean;
  onLigne?: (a: "modifier" | "supprimer", l: BalanceLigne) => void;
  affecter?: (l: BalanceLigne) => ChoixMenu[];
}) {
  const td = lignes.reduce((t, l) => t + l.debit, 0);
  const tc = lignes.reduce((t, l) => t + l.credit, 0);
  const tri = montrees ?? [...lignes].sort((a, b) => a.compte.localeCompare(b.compte));
  return (
    <table className={cn("ef-balance", dense && "is-dense", montrees && "ef8-balance")}>
      <caption className="sr-only">Balance {c.exercice}</caption>
      <thead>
        <tr>
          <th scope="col">Numéro de compte</th>
          <th scope="col">Intitulé des comptes</th>
          {!dense ? (
            <>
              <th scope="col">Mouvements débit</th>
              <th scope="col">Mouvements crédit</th>
              <th scope="col">Soldes débit</th>
              <th scope="col">Soldes crédit</th>
            </>
          ) : (
            <th scope="col">Solde</th>
          )}
          <th scope="col">Code</th>
          {onLigne && (
            <th scope="col">
              <span className="sr-only">Actions</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {tri.map((l) => {
          const poste = posteDeLigne(l, c.codes);
          const code = l.affectat ? c.codes.get(l.affectat) : undefined;
          return (
            <tr key={l.id} className={cn(!poste && "is-libre")}>
              <td className="ef-compte">{l.compte}</td>
              <td>{l.libelle || "–"}</td>
              {!dense ? (
                <>
                  <td data-l="Mouvement débit">{montant(l.debit)}</td>
                  <td data-l="Mouvement crédit">{montant(l.credit)}</td>
                  <td data-l="Solde débit">{montant(soldeDebit(l))}</td>
                  <td data-l="Solde crédit">{montant(soldeCredit(l))}</td>
                </>
              ) : (
                <td>{montant(l.solde)}</td>
              )}
              <td className="ef-poste">
                {poste ? (
                  <span title={code?.libelle}>{l.affectat}</span>
                ) : affecter ? (
                  <MenuEtats libelle={`Affecter le compte ${l.compte}`} texte="Affecter" icone={ChevronDown} inverse choix={affecter(l)} />
                ) : (
                  <span className="efq-ton is-rouge">{l.affectat ? `${l.affectat} sans poste` : "À affecter"}</span>
                )}
              </td>
              {onLigne && (
                <td className="ef5-actions">
                  <button type="button" className="efq-b is-petit" aria-label={`Modifier la ligne ${l.compte}`} onClick={() => onLigne("modifier", l)}>
                    Modifier
                  </button>
                  <button type="button" className="efq-b is-petit ef8-rouge" aria-label={`Supprimer la ligne ${l.compte}`} onClick={() => onLigne("supprimer", l)}>
                    Supprimer
                  </button>
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
      {!dense && (
        <tfoot>
          <tr>
            <th scope="row" colSpan={2}>
              {pluriel(lignes.length, "compte")}
            </th>
            <td>{montant(td)}</td>
            <td>{montant(tc)}</td>
            <td>{montant(lignes.reduce((t, l) => t + soldeDebit(l), 0))}</td>
            <td>{montant(lignes.reduce((t, l) => t + soldeCredit(l), 0))}</td>
            <td />
            {onLigne && <td />}
          </tr>
        </tfoot>
      )}
    </table>
  );
}

/* ---------- Étape 2 : affecter ---------- */
/** Les comptes sans poste à gauche, l'état à droite ; une ligne de l'état montre ses comptes. */
function Affecter({ c }: { c: Cloture }) {
  const updateLigne = useBalances((s) => s.updateLigne);
  const [etat, setEtat] = useState<EtatCle>("actif");
  const [ligneEtat, setLigneEtat] = useState<string | null>(null);
  const row = ligneEtat ? ROWS_ETAT[etat].find((r) => r.id === ligneEtat) : undefined;
  const comptes = row?.posteKeys ? lignesDuPoste(c.lignes, c.codes, row.posteKeys) : [];
  const avecPoste = c.grilleCodes.filter((g) => g.poste);

  const choixPour = (l: BalanceLigne): ChoixMenu[] => {
    if (c.lecture || !c.balance) return [];
    const id = c.balance.id;
    const famille = /^[67]/.test(l.compte) ? "cpc." : /^[1-5]/.test(l.compte) ? "bilan" : "";
    const suggere = suggestAffectatFromCompte(l.compte);
    const rang = (g: (typeof avecPoste)[number]) =>
      g.code === suggere ? 0 : famille === "cpc." ? (g.poste.startsWith("cpc.") ? 1 : 2) : famille === "bilan" ? (g.poste.startsWith("cpc.") ? 2 : 1) : 1;
    return [...avecPoste]
      .sort((a, b) => rang(a) - rang(b) || a.code.localeCompare(b.code))
      .map((g) => ({
        libelle: `${g.code}, ${g.libelle}${g.code === suggere ? " (suggéré)" : ""}`,
        icone: g.code === suggere ? Check : ArrowRight,
        onChoisir: () =>
          void updateLigne(id, l.id, { affectat: g.code })
            .then(() => {
              c.rafraichirPostes();
              toast.success(`${l.compte} affecté au code ${g.code}`);
            })
            .catch(() => undefined),
      }));
  };

  return (
    <div className="ef4-cote">
      <div className="ef4-cote__g">
        <h3>{c.sansPoste.length ? `${pluriel(c.sansPoste.length, "compte")} sans poste` : "Chaque compte a son poste"}</h3>
        {c.sansPoste.length ? (
          <div className="ef-defile">
            <TableBalance c={c} lignes={c.sansPoste} dense affecter={c.lecture ? undefined : choixPour} />
          </div>
        ) : (
          <p className="efq-doux">Rien à affecter. Choisissez une ligne de l'état pour relire ses comptes.</p>
        )}
        <div className="ef2-trace" aria-live="polite">
          {row ? (
            <>
              <h4>
                {row.label} <small>{pluriel(comptes.length, "compte")}</small>
              </h4>
              {comptes.length ? (
                <ul>
                  {comptes.map((l) => (
                    <li key={l.id}>
                      <span>
                        {l.compte}, {l.libelle} <em>{l.affectat}</em>
                      </span>
                      <b>{montant(l.solde)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Aucun compte de {c.exercice} sur cette ligne.</p>
              )}
            </>
          ) : (
            <p>Choisissez une ligne de l'état : ses comptes s'affichent ici.</p>
          )}
        </div>
      </div>
      <div className="ef4-cote__d">
        <div className="ef2-choix" role="group" aria-label="État à relire">
          {(["actif", "passif", "resultat"] as const).map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={etat === k}
              onClick={() => {
                setEtat(k);
                setLigneEtat(null);
              }}
            >
              {k === "actif" ? "Actif" : k === "passif" ? "Passif" : "Résultat"}
            </button>
          ))}
        </div>
        <div className="ef-defile">
          <TableEtat etat={etat} c={c} choisi={ligneEtat} onChoisir={(id) => setLigneEtat((x) => (x === id ? null : id))} />
        </div>
      </div>
    </div>
  );
}

/* ---------- Étape 4 : contrôler ---------- */
function Controler({ c, onAller }: { c: Cloture; onAller: (k: NonNullable<Controle["aller"]>) => void }) {
  const [vu, setVu] = useState<string | null>(() => c.controles.find((x) => !x.ok)?.cle ?? null);
  const comptesEnCause = (x: Controle) =>
    x.cle === "impot"
      ? lignesDuPoste(c.lignes, c.codes, ["cpc.impot_societes"])
      : x.cle === "tresorerie"
        ? lignesDuPoste(c.lignes, c.codes, ["actif.liquidites", "passif.concours_bancaires"])
        : x.cle === "equilibre"
          ? []
          : c.sansPoste;
  return (
    <ul className="ef4-ctrl">
      {c.controles.map((x) => {
        const comptes = comptesEnCause(x);
        return (
          <li key={x.cle} className={x.ok ? "is-ok" : "is-ko"}>
            {x.ok ? (
              <div className="ef4-ctrl__ligne">
                <Check aria-hidden="true" />
                <span>
                  <b>{x.libelle}</b>
                  <small>{x.detail}</small>
                </span>
                <span className="sr-only">juste</span>
              </div>
            ) : (
              <>
                <button type="button" className="ef4-ctrl__ligne" aria-expanded={vu === x.cle} onClick={() => setVu((v) => (v === x.cle ? null : x.cle))}>
                  <AlertTriangle aria-hidden="true" />
                  <span>
                    <b>{x.libelle}</b>
                    <small>
                      {x.cle === "postes" ? x.detail : `Écart ${montant(x.ecart)}, ${x.detail}`}
                    </small>
                  </span>
                  <span className="sr-only">en écart</span>
                  <ChevronDown aria-hidden="true" className="ef3-fleche" />
                </button>
                {vu === x.cle && (
                  <div className="ef4-ctrl__cause">
                    <p>{x.cause}</p>
                    {comptes.length > 0 && (
                      <ul>
                        {comptes.map((l) => (
                          <li key={l.id}>
                            <span>
                              {l.compte}, {l.libelle}
                            </span>
                            <b>{montant(l.solde)}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                    {x.aller === "tdrf" || x.aller === "flux" ? (
                      <button type="button" className="efq-b is-petit" onClick={() => onAller(x.aller!)}>
                        <FileText aria-hidden="true" />
                        Ouvrir {x.aller === "tdrf" ? "le TDRF" : "les flux"}
                      </button>
                    ) : (
                      x.aller === "affecter" &&
                      c.sansPoste.length > 0 && (
                        <button type="button" className="efq-b is-petit is-plein" onClick={() => onAller("affecter")}>
                          <ArrowRight aria-hidden="true" />
                          Affecter ces comptes
                        </button>
                      )
                    )}
                  </div>
                )}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- Étape 3 : les annexes, travaillées sur place ---------- */
function Annexes({
  c,
  a,
  setA,
  onBien,
}: {
  c: Cloture;
  a: EtatAnnexe["cle"] | null;
  setA: (k: EtatAnnexe["cle"]) => void;
  onBien: (a: ActionBien, b?: ImmoBien) => void;
}) {
  const liste = c.annexes;
  const courant = a ?? liste.find((x) => x.aFaire)?.cle ?? "registre";
  const cur = liste.find((x) => x.cle === courant) ?? liste[0];
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    const t = el?.querySelector<HTMLElement>(`#ef6-tab-${courant}`);
    if (!el || !t) return;
    const bc = el.getBoundingClientRect();
    const bt = t.getBoundingClientRect();
    if (el.scrollWidth > el.clientWidth && (bt.left < bc.left || bt.right > bc.right)) el.scrollLeft += bt.left - bc.left - 8;
    if (bc.top < 0) el.parentElement?.scrollIntoView({ block: "start" });
  }, [courant]);
  const clavier = (ev: KeyboardEvent) => {
    const i = liste.findIndex((x) => x.cle === courant);
    const n = ev.key === "ArrowRight" ? i + 1 : ev.key === "ArrowLeft" ? i - 1 : ev.key === "Home" ? 0 : ev.key === "End" ? liste.length - 1 : null;
    if (n === null) return;
    ev.preventDefault();
    const k = liste[(n + liste.length) % liste.length].cle;
    setA(k);
    requestAnimationFrame(() => ref.current?.querySelector<HTMLElement>(`#ef6-tab-${k}`)?.focus());
  };
  return (
    <div className="ef6-classeur">
      <div className="ef6-intercalaires" role="tablist" aria-label="Annexes" ref={ref} onKeyDown={clavier}>
        {liste.map((x) => (
          <button
            key={x.cle}
            id={`ef6-tab-${x.cle}`}
            type="button"
            role="tab"
            aria-selected={courant === x.cle}
            aria-controls="ef6-feuille"
            tabIndex={courant === x.cle ? 0 : -1}
            className={cn(x.aFaire && "is-afaire")}
            onClick={() => setA(x.cle)}
          >
            <b>{x.onglet}</b>
            <small>
              {x.aFaire && <span className="ef6-point" aria-hidden="true" />}
              {x.dit}
            </small>
          </button>
        ))}
      </div>
      <section id="ef6-feuille" className="ef6-feuille" role="tabpanel" aria-labelledby={`ef6-tab-${courant}`}>
        <header>
          <h3>{cur.nom}</h3>
          <Exporter section={cur.nom} onExcel={() => void exporterFeuille(courant, "xlsx", c)} onPdf={() => void exporterFeuille(courant, "pdf", c)} />
        </header>
        <div className="ef-defile">
          <Feuille f={courant} c={c} onBien={onBien} />
        </div>
      </section>
    </div>
  );
}

/* ---------- Les états de l'exercice ---------- */
const LES_ETATS: [string, CleFeuille[]][] = [
  ["États", ["actif", "passif", "resultat", "flux"]],
  ["Analyses", ["sig", "tdrf", "synthese"]],
  ["Annexes", ["notes", "immo", "registre"]],
];
const COURT: Partial<Record<CleFeuille, string>> = { sig: "SIG", tdrf: "TDRF", flux: "Flux de trésorerie", notes: "Notes" };

/** Les états de l'exercice : une rangée de feuilles ; la feuille choisie s'ouvre juste dessous. */
function LesEtats({
  c,
  avant,
  f,
  setF,
  onBien,
}: {
  c: Cloture;
  avant?: boolean;
  f: CleFeuille | null;
  setF: (f: CleFeuille | null) => void;
  onBien: (a: ActionBien, b?: ImmoBien) => void;
}) {
  const comparees = new Set<CleFeuille>(["actif", "passif", "resultat", "flux", "sig"]);
  return (
    <section id="ef4-etats" className={cn("ef4-etats", avant && "is-avant")} aria-labelledby="ef4-etats-t" data-tour="finance-surface">
      <h2 id="ef4-etats-t">Les états de {c.exercice}</h2>
      <div className="ef4-etats__liste">
        {LES_ETATS.map(([g, l]) => (
          <div key={g} role="group" aria-label={g}>
            <span aria-hidden="true">{g}</span>
            {l.map((k) => (
              <button key={k} type="button" aria-pressed={f === k} onClick={() => setF(f === k ? null : k)}>
                {COURT[k] ?? NOM_FEUILLE[k]}
              </button>
            ))}
          </div>
        ))}
      </div>
      {f && (
        <article className="ef4-feuille" aria-label={NOM_FEUILLE[f]}>
          <header>
            <div>
              <h3>{NOM_FEUILLE[f]}</h3>
              <p>
                {c.societe?.raisonSociale}, exercice {c.exercice}
                {c.avant && comparees.has(f) ? `, comparé à ${c.avant.exercice}` : ""}
              </p>
            </div>
            <span className="ef4-feuille__outils">
              <Exporter section={NOM_FEUILLE[f]} onExcel={() => void exporterFeuille(f, "xlsx", c)} onPdf={() => void exporterFeuille(f, "pdf", c)} />
              <button type="button" className="efq-menu__bouton" aria-label={`Fermer ${NOM_FEUILLE[f]}`} onClick={() => setF(null)}>
                <X aria-hidden="true" />
              </button>
            </span>
          </header>
          <div className="ef-defile">
            <Feuille f={f} c={c} onBien={onBien} />
          </div>
        </article>
      )}
    </section>
  );
}
