import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ClipboardPaste, FileSpreadsheet, Plus, Trash2 } from "lucide-react";
import { MOIS, lireCoursCollés, moyenneAnnee } from "@/lib/coursChange";
import { apercuColle, bornesAnnees, casesDeLAnnee, changements, cleCase, devisesDuTableau, erreurCodeDevise, evolution, lireCours, moisAttendus, texteCours } from "@/lib/coursChangeGrille";
import { exportRows } from "@/lib/export";
import { AUTRE_CODE, DEVISES_CONNUES } from "@/lib/devisesConnues";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useCoursChange } from "@/store/coursChange";
import type { DeviseChange } from "@/types";
import { useEcran } from "@/pages/suiviDevise/releve/ecran";
import { Champ, CoinEtats, Confirmer } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/suiviDevise/releve/devise.css";
import "./grille.css";

type Base = "TND" | "USD";

const abrege = (nom: string) => (nom.length > 4 ? `${nom.slice(0, 3)}.` : nom);

/** Coller un tableau : son écran, avec l'aperçu de ce qui sera écrit. */
function Coller({ devises, base, onFermer, onEcrire }: { devises: string[]; base: Base; onFermer: () => void; onEcrire: (liste: { devise: string; annee: number; mois: number; cours: number }[]) => Promise<void> }) {
  const [t, setT] = useState("");
  const [occupe, setOccupe] = useState(false);
  const lu = useMemo(() => lireCoursCollés(t, devises), [t, devises]);
  const inconnues = lu.devises.filter((d) => !devises.includes(d));
  const importables = lu.cours.filter((c) => devises.includes(c.devise));
  const groupes = apercuColle(importables);
  return (
    <section aria-label="Coller un tableau de cours">
      <header className="sd-haut">
        <div className="sd-haut__titre">
          <h1>Coller un tableau</h1>
          <p>Cours {base === "TND" ? "en dinars" : "en dollars"} · ceux du même mois sont remplacés</p>
        </div>
      </header>
      <div className="sd-carte cc-coller">
        <label htmlFor="cc-colle">Tableau copié : les en-têtes des devises, puis une ligne par fin de mois</label>
        <textarea id="cc-colle" value={t} onChange={(e) => setT(e.target.value)} rows={6} aria-label="Tableau copié" spellCheck={false} autoFocus />
        {t.trim() && (
          <div className="cc-apercu" role="status">
            {groupes.length === 0 ? (
              <p>Aucun cours reconnu : vérifiez la ligne des devises et les dates.</p>
            ) : (
              <ul>
                {groupes.slice(0, 6).map((g) => (
                  <li key={`${g.annee}-${g.mois}`}>
                    <small>
                      {MOIS[g.mois - 1].toLowerCase()} {g.annee}
                    </small>
                    {g.cours.map((c) => `${c.devise} ${texteCours(c.cours)}`).join(", ")}
                  </li>
                ))}
                {groupes.length > 6 && <li>et {groupes.length - 6} mois de plus</li>}
              </ul>
            )}
            {lu.ignorees > 0 && <p>{lu.ignorees > 1 ? `${lu.ignorees} lignes ignorées.` : "Une ligne ignorée."}</p>}
            {inconnues.length > 0 && <p className="cc-erreur">Devise{inconnues.length > 1 ? "s" : ""} à ajouter d'abord : {inconnues.join(", ")}.</p>}
          </div>
        )}
      </div>
      <footer className="cc-pied-saisie">
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button
          type="button"
          className="efq-b is-plein"
          disabled={importables.length === 0 || occupe}
          onClick={async () => {
            setOccupe(true);
            try {
              await onEcrire(importables);
            } catch {
              setOccupe(false);
            }
          }}
        >
          {occupe ? "Écriture…" : `Écrire ${importables.length > 1 ? `les ${importables.length} cours` : importables.length === 1 ? "le cours" : "les cours"}`}
        </button>
      </footer>
    </section>
  );
}

/** Ajouter une devise : code, libellé et unité de cotation (1, ou 100 et 1000 pour le yen). */
function NouvelleDevise({ existantes, onFermer, onAjouter }: { existantes: string[]; onFermer: () => void; onAjouter: (d: { code: string; libelle: string; unite: number }) => Promise<void> }) {
  const [choix, setChoix] = useState("");
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [unite, setUnite] = useState("1");
  const [occupe, setOccupe] = useState(false);
  const proposees = DEVISES_CONNUES.filter((d) => !existantes.includes(d.code));
  const autre = choix === AUTRE_CODE;
  const c = code.trim().toUpperCase();
  const erreur = erreurCodeDevise(code, existantes);
  /** Une devise choisie dans la liste remplit son code, son libellé et son unité (modifiables ensuite). */
  const choisir = (v: string) => {
    setChoix(v);
    const d = DEVISES_CONNUES.find((x) => x.code === v);
    setCode(d?.code ?? "");
    setLibelle(d?.libelle ?? "");
    setUnite(String(d?.unite ?? 1));
  };
  const u = Number(unite);
  const uniteOk = Number.isInteger(u) && u >= 1;
  return (
    <form
      aria-label="Ajouter une devise"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!c || erreur || !uniteOk) return;
        setOccupe(true);
        try {
          await onAjouter({ code: c, libelle: libelle.trim(), unite: u });
        } catch {
          setOccupe(false);
        }
      }}
    >
      <header className="sd-haut">
        <div className="sd-haut__titre">
          <h1>Ajouter une devise</h1>
          <p>Une ligne de plus, pour toutes les années</p>
        </div>
      </header>
      <div className="sd-carte cc-devise-champs">
        <Champ libelle="Devise" erreur={autre ? null : erreur || null}>
          <select value={choix} onChange={(e) => choisir(e.target.value)} autoFocus>
            <option value="" disabled>Choisir une devise</option>
            {proposees.map((d) => (
              <option key={d.code} value={d.code}>
                {d.code}, {d.libelle}
              </option>
            ))}
            <option value={AUTRE_CODE}>Autre code…</option>
          </select>
        </Champ>
        {autre && (
          <Champ libelle="Autre code" erreur={erreur || null}>
            <input value={code} maxLength={3} onChange={(e) => setCode(e.target.value)} autoFocus />
          </Champ>
        )}
        <Champ libelle="Libellé">
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} maxLength={80} />
        </Champ>
        <Champ libelle="Cours pour (unités)" erreur={uniteOk ? null : "Un nombre entier, 1 au moins."}>
          <input inputMode="numeric" value={unite} onChange={(e) => setUnite(e.target.value)} />
        </Champ>
      </div>
      <footer className="cc-pied-saisie">
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-plein" disabled={!c || Boolean(erreur) || !uniteOk || occupe}>
          <Plus aria-hidden="true" />
          Ajouter {c && !erreur ? c : "la devise"}
        </button>
      </footer>
    </form>
  );
}

function Evolution({ p, annee }: { p: number | null; annee: number }) {
  if (p === null) return null;
  return (
    <span className="cc-evol" title={`Par rapport à la moyenne ${annee - 1}`}>
      {p > 0 ? "+" : p < 0 ? "−" : ""}
      {String(Math.abs(p)).replace(".", ",")} %<small> sur {annee - 1}</small>
    </span>
  );
}

/**
 * Cours de change, « la grille » (docs/cours-change-grille.md) : moyennes mensuelles du marché interbancaire, l'année en une carte, devises
 * en lignes et mois en colonnes (une carte par devise sur les écrans étroits). Toute l'équipe consulte ; l'admin et le responsable des collaborateurs tapent les cases, collent un tableau,
 * ajoutent ou retirent une devise. Les factures du stock et les règlements fournisseurs proposent le cours du mois de leur date.
 */
export function GrilleCours() {
  const devises = useCoursChange((s) => s.devises);
  const coursTnd = useCoursChange((s) => s.cours);
  const coursUsd = useCoursChange((s) => s.coursUsd);
  const charge = useCoursChange((s) => s.charge);
  const fetch = useCoursChange((s) => s.fetch);
  const saveAnnee = useCoursChange((s) => s.saveAnnee);
  const addDevise = useCoursChange((s) => s.addDevise);
  const removeDevise = useCoursChange((s) => s.removeDevise);
  const { canManageCollaborateurs: peutModifier } = usePermissions();

  const anneeCourante = new Date().getFullYear();
  const moisCourant = new Date().getMonth() + 1;
  const [annee, setAnnee] = useState(anneeCourante);
  const [base, setBase] = useState<Base>("TND");
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const { params, aller, fermer } = useEcran();
  const demande = params.get("saisie");
  const [aRetirer, setARetirer] = useState<DeviseChange | null>(null);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    void fetch(true);
  }, [fetch]);

  const cours = base === "TND" ? coursTnd : coursUsd;
  const lignes = useMemo(() => devisesDuTableau(devises, base), [devises, base]);
  // On repart des valeurs enregistrées quand l'année, le tableau ou les données changent.
  useEffect(() => setSaisie(casesDeLAnnee(cours, annee)), [cours, annee]);

  const { min, max } = useMemo(() => bornesAnnees([...coursTnd, ...coursUsd]), [coursTnd, coursUsd]);
  const ch = useMemo(() => changements(saisie, cours, annee, lignes.map((d) => d.code)), [saisie, cours, annee, lignes]);
  const saisis = cours.filter((c) => c.annee === annee && lignes.some((d) => d.code === c.devise)).length;
  const attendus = lignes.length * moisAttendus(annee);
  const phare = lignes.find((d) => d.code === "EUR");
  const moyPhare = phare ? moyenneAnnee(cours, phare.code, annee) : undefined;
  // Des cases changées retiennent l'année et le tableau : on enregistre ou on annule d'abord.
  const retenu = ch.liste.length + ch.invalides > 0;
  const pourquoi = retenu ? "Enregistrez ou annulez d'abord les cours modifiés" : undefined;

  async function enregistrer() {
    if (ch.invalides > 0) return;
    setOccupe(true);
    try {
      await saveAnnee(annee, ch.liste, base);
      toast.success(`${ch.liste.length > 1 ? `${ch.liste.length} cours ${annee} enregistrés` : `Cours ${annee} enregistré`}`);
    } catch {
      // déjà signalé par le store
    } finally {
      setOccupe(false);
    }
  }

  function exporter() {
    const enregistres = casesDeLAnnee(cours, annee);
    exportRows(
      `cours-change-${base}-${annee}`,
      lignes,
      [
        { header: "Devise", value: (d) => d.code },
        { header: "Libellé", value: (d) => d.libelle },
        ...MOIS.map((nom, i) => ({ header: nom, value: (d: DeviseChange) => enregistres[cleCase(d.code, i + 1)] ?? "" })),
        { header: `Moyenne ${annee}`, value: (d) => texteCours(moyenneAnnee(cours, d.code, annee)) },
      ],
      "xlsx",
    );
  }

  const courant = (i: number) => annee === anneeCourante && i + 1 === moisCourant;
  const nbModifs = ch.liste.length + ch.invalides;
  const panneau = peutModifier && charge && (demande === "coller" || demande === "devise") ? demande : null;
  const fermerSaisie = () => fermer({ saisie: null });

  return (
    <div className="tt ef cc sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={panneau ? { libelle: "Cours de change", to: "/cours-change" } : { libelle: "Accueil", to: "/" }} />

        {panneau === "coller" ? (
          <Coller
            devises={lignes.map((d) => d.code)}
            base={base}
            onFermer={fermerSaisie}
            onEcrire={async (liste) => {
              const parAnnee = new Map<number, { devise: string; mois: number; cours: number }[]>();
              for (const c of liste) parAnnee.set(c.annee, [...(parAnnee.get(c.annee) ?? []), { devise: c.devise, mois: c.mois, cours: c.cours }]);
              for (const [a, valeurs] of parAnnee) await saveAnnee(a, valeurs, base);
              const derniere = [...parAnnee.keys()].sort((x, y) => y - x)[0];
              if (derniere) setAnnee(derniere);
              fermerSaisie();
              toast.success(`${liste.length > 1 ? `${liste.length} cours écrits` : "Un cours écrit"}`);
            }}
          />
        ) : panneau === "devise" ? (
          <NouvelleDevise
            existantes={devises.map((d) => d.code)}
            onFermer={fermerSaisie}
            onAjouter={async (d) => {
              await addDevise(d);
              fermerSaisie();
              toast.success(`${d.code} ajoutée : une ligne de plus pour toutes les années`);
            }}
          />
        ) : (
          <>
            <header className="sd-haut" data-tour="page-identity">
              <div className="sd-haut__titre">
                <h1>Cours de change</h1>
                <p>Moyennes mensuelles du marché interbancaire</p>
              </div>
              <div className="sd-haut__gestes" data-tour="cours-actions">
                <button type="button" className="efq-b" disabled={lignes.length === 0} onClick={exporter}>
                  <FileSpreadsheet aria-hidden="true" />
                  Exporter en Excel
                </button>
                {peutModifier && (
                  <>
                    <button type="button" className="efq-b" onClick={() => aller({ saisie: "coller" })}>
                      <ClipboardPaste aria-hidden="true" />
                      Coller un tableau
                    </button>
                    <button type="button" data-tour="page-primary-action" className="efq-b is-plein" onClick={() => aller({ saisie: "devise" })}>
                      <Plus aria-hidden="true" />
                      Ajouter une devise
                    </button>
                  </>
                )}
              </div>
            </header>

            <section className="sd-carte cc-feuille" aria-label={`Cours ${annee} ${base === "TND" ? "en dinars" : "en dollars"}`} data-tour="cours-grille">
              <div className="sd-barre" data-tour="page-recherche">
                <div className="cc-annees" role="group" aria-label="Année">
                  <button type="button" className="sd-b" aria-label="Année précédente" disabled={annee <= min || retenu} title={pourquoi} onClick={() => setAnnee((a) => a - 1)}>
                    <ChevronLeft aria-hidden="true" />
                  </button>
                  <b aria-live="polite">{annee}</b>
                  <button type="button" className="sd-b" aria-label="Année suivante" disabled={annee >= max || retenu} title={pourquoi} onClick={() => setAnnee((a) => a + 1)}>
                    <ChevronRight aria-hidden="true" />
                  </button>
                </div>
                <div className="ef2-choix" role="group" aria-label="Tableau de cours">
                  <button type="button" aria-pressed={base === "TND"} disabled={retenu && base !== "TND"} title={pourquoi} onClick={() => setBase("TND")}>
                    En dinars
                  </button>
                  <button type="button" aria-pressed={base === "USD"} disabled={retenu && base !== "USD"} title={pourquoi} onClick={() => setBase("USD")}>
                    En dollars
                  </button>
                </div>
                {charge && (
                  <div className="cc-comptes">
                    <p className={cn("sd-dus", saisis < attendus && "is-manque")}>
                      Cours saisis{" "}
                      <b>
                        {saisis} / {lignes.length * 12}
                      </b>
                    </p>
                    {moyPhare !== undefined && (
                      <p className="sd-dus">
                        Moyenne EUR <b>{texteCours(moyPhare)}</b>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {!charge ? (
                <p className="sd-vide">Les cours arrivent…</p>
              ) : lignes.length === 0 ? (
                <div className="sd-vide">
                  <p>{base === "USD" && devises.length > 0 ? "Aucune devise autre que le dollar." : "Aucune devise suivie."}</p>
                </div>
              ) : (
                <table className={cn("cc-grille", !peutModifier && "is-lecture")}>
                  <thead>
                    <tr>
                      <th scope="col" className="cc-grille__devise">
                        Devise
                      </th>
                      {MOIS.map((nom, i) => (
                        <th key={nom} scope="col" className={cn(courant(i) && "is-courant")} title={nom}>
                          {abrege(nom)}
                        </th>
                      ))}
                      <th scope="col" className="cc-grille__moy">
                        Moyenne
                      </th>
                      {peutModifier && (
                        <th scope="col" className="cc-grille__geste">
                          <span className="sr-only">Retirer</span>
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {lignes.map((d) => {
                      const moy = moyenneAnnee(cours, d.code, annee);
                      return (
                        <tr key={d.code}>
                          <th scope="row" className="cc-grille__devise">
                            <b>{d.code}</b>
                            <small>
                              {d.libelle || d.code}
                              {d.unite > 1 ? `, pour ${d.unite}` : ""}
                            </small>
                          </th>
                          {MOIS.map((nom, i) => {
                            const k = cleCase(d.code, i + 1);
                            const v = saisie[k] ?? "";
                            const faux = lireCours(v) === "invalide";
                            return (
                              <td key={nom} className={cn("cc-mois", courant(i) && "is-courant")} data-mois={abrege(nom)}>
                                {peutModifier ? (
                                  <input
                                    className={cn("cc-case", ch.modifiees.has(k) && "is-modifie", faux && "is-faux")}
                                    inputMode="decimal"
                                    value={v}
                                    placeholder="–"
                                    aria-label={`${d.code}, ${nom} ${annee}`}
                                    aria-invalid={faux || undefined}
                                    onChange={(e) => setSaisie((s) => ({ ...s, [k]: e.target.value }))}
                                  />
                                ) : (
                                  <span className={cn("cc-valeur", !v && "is-vide")}>{v || "–"}</span>
                                )}
                              </td>
                            );
                          })}
                          <td className="cc-grille__moy">
                            <b>{texteCours(moy) || "–"}</b>
                            <Evolution p={evolution(cours, d.code, annee)} annee={annee} />
                          </td>
                          {peutModifier && (
                            <td className="cc-grille__geste">
                              <button type="button" className="efq-b is-petit ef5-danger" aria-label={`Retirer la devise ${d.code}`} onClick={() => setARetirer(d)}>
                                <Trash2 aria-hidden="true" />
                                Retirer
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              {peutModifier && nbModifs > 0 && (
                <div className="cc-enregistrer" role="region" aria-label="Cours modifiés">
                  <p>
                    <b>
                      {nbModifs} cours modifié{nbModifs > 1 ? "s" : ""}
                    </b>
                    {ch.invalides > 0 && <em>, dont {ch.invalides} à corriger (un nombre positif, par exemple 3,3167)</em>}
                  </p>
                  <button type="button" className="efq-b" onClick={() => setSaisie(casesDeLAnnee(cours, annee))}>
                    Annuler
                  </button>
                  <button type="button" className="efq-b is-plein" disabled={ch.invalides > 0 || occupe} onClick={() => void enregistrer()}>
                    {occupe ? "Enregistrement…" : `Enregistrer ${annee}`}
                  </button>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      {aRetirer && (
        <Confirmer
          className="sd-sombre sd-fen"
          titre={`Retirer la devise ${aRetirer.code} ?`}
          texte={`${aRetirer.libelle || aRetirer.code} et tous ses cours, toutes années et les deux tableaux, seront supprimés. Les factures déjà enregistrées gardent leur cours.`}
          action={`Retirer ${aRetirer.code}`}
          onFermer={() => setARetirer(null)}
          onOui={async () => {
            await removeDevise(aRetirer.code);
            toast.success(`${aRetirer.code} retirée avec ses cours`);
          }}
        />
      )}
    </div>
  );
}
