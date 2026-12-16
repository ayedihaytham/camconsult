import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, ClipboardPaste, Download, FileSpreadsheet, FileText, Plus, Trash2 } from "lucide-react";
import { MOIS, lireCoursCollés, moyenneAnnee } from "@/lib/coursChange";
import { apercuColle, bornesAnnees, casesDeLAnnee, changements, cleCase, devisesDuTableau, erreurCodeDevise, evolution, lireCours, moisAttendus, texteCours } from "@/lib/coursChangeGrille";
import { exportRows, type ExportFormat } from "@/lib/export";
import { AUTRE_CODE, DEVISES_CONNUES } from "@/lib/devisesConnues";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useCoursChange } from "@/store/coursChange";
import type { DeviseChange } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { Champ, CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./grille.css";

type Base = "TND" | "USD";

/** Coller un tableau : s'ouvre sous la barre d'outils, avec l'aperçu de ce qui sera écrit. */
function Coller({ devises, base, onFermer, onEcrire }: { devises: string[]; base: Base; onFermer: () => void; onEcrire: (liste: { devise: string; annee: number; mois: number; cours: number }[]) => Promise<void> }) {
  const [t, setT] = useState("");
  const [occupe, setOccupe] = useState(false);
  const lu = useMemo(() => lireCoursCollés(t, devises), [t, devises]);
  const inconnues = lu.devises.filter((d) => !devises.includes(d));
  const importables = lu.cours.filter((c) => devises.includes(c.devise));
  const groupes = apercuColle(importables);
  return (
    <section className="cc-panneau" aria-label="Coller un tableau de cours">
      <header>
        <h2>Coller un tableau de cours</h2>
        <p>
          Copiez le tableau du marché interbancaire : les en-têtes des devises, puis une ligne par fin de mois (« 31/01/2025 »), valeurs dans l'ordre des colonnes. Les cours sont écrits
          {base === "TND" ? " en dinars" : " en dollars"} ; ceux du même mois sont remplacés.
        </p>
      </header>
      <textarea
        value={t}
        onChange={(e) => setT(e.target.value)}
        rows={4}
        aria-label="Tableau copié"
        spellCheck={false}
        placeholder={"Dollar des USA (USD) Unité:1\tLivre Sterling (GBP) Unité:1\tEURO (EUR) Unité:1\n31/01/2025\t3,2000\t3,9556\t3,3167"}
      />
      {t.trim() && (
        <div className="cc-apercu" role="status">
          {groupes.length === 0 ? (
            <p>Aucun cours reconnu : vérifiez la ligne des devises et les dates.</p>
          ) : (
            <ul>
              {groupes.slice(0, 6).map((g) => (
                <li key={`${g.annee}-${g.mois}`}>
                  <b>
                    {MOIS[g.mois - 1].toLowerCase()} {g.annee}
                  </b>{" "}
                  : {g.cours.map((c) => `${c.devise} ${texteCours(c.cours)}`).join(", ")}
                </li>
              ))}
              {groupes.length > 6 && <li>et {groupes.length - 6} mois de plus</li>}
            </ul>
          )}
          {lu.ignorees > 0 && <p>{lu.ignorees > 1 ? `${lu.ignorees} lignes ignorées.` : "Une ligne ignorée."}</p>}
          {inconnues.length > 0 && <p className="cc-erreur">Devise{inconnues.length > 1 ? "s" : ""} à ajouter d'abord : {inconnues.join(", ")}.</p>}
        </div>
      )}
      <footer>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button
          type="button"
          className="efq-b is-petit is-plein"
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
      className="cc-panneau"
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
      <header>
        <h2>Ajouter une devise</h2>
        <p>Elle prend une ligne de plus dans la grille, pour toutes les années.</p>
      </header>
      <div className="cc-devise-champs">
        <Champ libelle="Code" erreur={autre ? null : erreur || null}>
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
            <input value={code} maxLength={3} onChange={(e) => setCode(e.target.value)} placeholder="XOF" autoFocus />
          </Champ>
        )}
        <Champ libelle="Libellé">
          <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Franc suisse" maxLength={80} />
        </Champ>
        <Champ libelle="Cours pour" aide="1 en général, 1000 pour le yen" erreur={uniteOk ? null : "Un nombre entier, 1 au moins."}>
          <input inputMode="numeric" value={unite} onChange={(e) => setUnite(e.target.value)} />
        </Champ>
      </div>
      <footer>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={!c || Boolean(erreur) || !uniteOk || occupe}>
          <Plus aria-hidden="true" />
          Ajouter {c && !erreur ? c : "la devise"}
        </button>
      </footer>
    </form>
  );
}

function Evolution({ p, annee }: { p: number | null; annee: number }) {
  if (p === null) return null;
  const Icone = p >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="cc-evol" title={`Par rapport à la moyenne ${annee - 1}`}>
      <Icone aria-hidden="true" />
      {p > 0 ? "+" : p < 0 ? "−" : ""}
      {String(Math.abs(p)).replace(".", ",")} %<small> sur {annee - 1}</small>
    </span>
  );
}

/**
 * Cours de change, « la grille » (docs/cours-change-grille.md) : moyennes mensuelles du marché interbancaire, l'année en une feuille, devises
 * en lignes et mois en colonnes. Toute l'équipe consulte ; l'admin et le responsable des collaborateurs tapent les cases, collent un tableau,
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
  const [panneau, setPanneau] = useState<"coller" | "devise" | null>(null);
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

  function exporter(format: ExportFormat) {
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
      format,
    );
  }

  const courant = (i: number) => annee === anneeCourante && i + 1 === moisCourant;
  const nbModifs = ch.liste.length + ch.invalides;

  return (
    <div className="tt ef cc">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Banque et devises, marché interbancaire"
          titre={
            <>
              Cours de change <span className="cc-annee">{annee}</span>
            </>
          }
          titreReplie={`Cours de change ${annee}`}
          phrase={`Les moyennes mensuelles ${base === "TND" ? "en dinars" : "en dollars"}, devises en lignes et mois en colonnes.${peutModifier ? " Une case se tape directement." : ""}`}
          libelleTotaux={`Les cours ${annee}`}
          chargement={!charge}
          totaux={[
            { cle: "devises", valeur: lignes.length, libelle: lignes.length > 1 ? "devises suivies" : "devise suivie" },
            {
              cle: "saisis",
              valeur: (
                <>
                  {saisis}
                  <small className="cc-sur">/{lignes.length * 12}</small>
                </>
              ),
              libelle: `cours ${annee} saisis`,
              alerte: saisis < attendus,
            },
            ...(moyPhare !== undefined ? [{ cle: "eur", valeur: texteCours(moyPhare), libelle: `moyenne EUR ${annee}` }] : []),
          ]}
          tours={{ outils: "page-recherche", actions: "cours-actions" }}
          outils={
            <>
              <div className="cc-annees" role="group" aria-label="Année">
                <button type="button" aria-label="Année précédente" disabled={annee <= min || retenu} title={pourquoi} onClick={() => setAnnee((a) => a - 1)}>
                  <ChevronLeft aria-hidden="true" />
                </button>
                <b aria-live="polite">{annee}</b>
                <button type="button" aria-label="Année suivante" disabled={annee >= max || retenu} title={pourquoi} onClick={() => setAnnee((a) => a + 1)}>
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
              <div className="ef2-choix is-sombre" role="group" aria-label="Tableau de cours">
                <button type="button" aria-pressed={base === "TND"} disabled={retenu && base !== "TND"} title={pourquoi} onClick={() => setBase("TND")}>
                  En dinars
                </button>
                <button type="button" aria-pressed={base === "USD"} disabled={retenu && base !== "USD"} title={pourquoi} onClick={() => setBase("USD")}>
                  En dollars
                </button>
              </div>
            </>
          }
          actions={
            <>
              <MenuEtats
                libelle="Exporter la grille"
                texte="Exporter"
                icone={Download}
                classe="em-b"
                choix={[
                  { libelle: `Fichier CSV (${annee})`, icone: FileText, onChoisir: () => exporter("csv"), desactive: lignes.length === 0 },
                  { libelle: `Classeur Excel (${annee})`, icone: FileSpreadsheet, onChoisir: () => exporter("xlsx"), desactive: lignes.length === 0 },
                ]}
              />
              {peutModifier && (
                <>
                  <button type="button" className="em-b" aria-expanded={panneau === "coller"} onClick={() => setPanneau((p) => (p === "coller" ? null : "coller"))}>
                    <ClipboardPaste aria-hidden="true" />
                    Coller un tableau
                  </button>
                  <button type="button" data-tour="page-primary-action" className="em-b is-plein" aria-expanded={panneau === "devise"} onClick={() => setPanneau((p) => (p === "devise" ? null : "devise"))}>
                    <Plus aria-hidden="true" />
                    Ajouter une devise
                  </button>
                </>
              )}
            </>
          }
        />

        {peutModifier && panneau === "coller" && (
          <Coller
            devises={lignes.map((d) => d.code)}
            base={base}
            onFermer={() => setPanneau(null)}
            onEcrire={async (liste) => {
              const parAnnee = new Map<number, { devise: string; mois: number; cours: number }[]>();
              for (const c of liste) parAnnee.set(c.annee, [...(parAnnee.get(c.annee) ?? []), { devise: c.devise, mois: c.mois, cours: c.cours }]);
              for (const [a, valeurs] of parAnnee) await saveAnnee(a, valeurs, base);
              const derniere = [...parAnnee.keys()].sort((x, y) => y - x)[0];
              if (derniere) setAnnee(derniere);
              setPanneau(null);
              toast.success(`${liste.length > 1 ? `${liste.length} cours écrits` : "Un cours écrit"}`);
            }}
          />
        )}
        {peutModifier && panneau === "devise" && (
          <NouvelleDevise
            existantes={devises.map((d) => d.code)}
            onFermer={() => setPanneau(null)}
            onAjouter={async (d) => {
              await addDevise(d);
              setPanneau(null);
              toast.success(`${d.code} ajoutée : une ligne de plus pour toutes les années`);
            }}
          />
        )}

        {!charge ? (
          <p className="cc-attente">Les cours arrivent sur la table…</p>
        ) : lignes.length === 0 ? (
          <div className="ef5-rien">
            <p>{base === "USD" && devises.length > 0 ? "Aucune devise autre que le dollar : ajoutez-en une pour saisir ses cours en dollars." : "Aucune devise suivie. Ajoutez-en une pour saisir ses cours."}</p>
            {peutModifier && (
              <button type="button" className="efq-b is-petit" onClick={() => setPanneau("devise")}>
                <Plus aria-hidden="true" />
                Ajouter une devise
              </button>
            )}
          </div>
        ) : (
          <section className="cc-feuille" aria-label={`Cours ${annee} ${base === "TND" ? "en dinars" : "en dollars"}`} data-tour="cours-grille">
            <div className="cc-defile">
              <table className={cn("cc-grille", !peutModifier && "is-lecture")}>
                <thead>
                  <tr>
                    <th scope="col" className="cc-grille__devise">
                      Devise
                    </th>
                    {MOIS.map((nom, i) => (
                      <th key={nom} scope="col" className={cn(courant(i) && "is-courant")} title={nom}>
                        {nom.length > 4 ? `${nom.slice(0, 3)}.` : nom}
                      </th>
                    ))}
                    <th scope="col" className="cc-grille__moy">
                      Moyenne
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lignes.map((d) => {
                    const moy = moyenneAnnee(cours, d.code, annee);
                    return (
                      <tr key={d.code}>
                        <th scope="row" className="cc-grille__devise">
                          <span className="cc-devise">
                            <span>
                              <b>{d.code}</b>
                              <small>
                                {d.libelle || d.code}
                                {d.unite > 1 ? `, pour ${d.unite}` : ""}
                              </small>
                            </span>
                            {peutModifier && (
                              <button type="button" className="cc-retirer" aria-label={`Retirer la devise ${d.code}`} title={`Retirer ${d.code}`} onClick={() => setARetirer(d)}>
                                <Trash2 aria-hidden="true" />
                              </button>
                            )}
                          </span>
                        </th>
                        {MOIS.map((nom, i) => {
                          const k = cleCase(d.code, i + 1);
                          const v = saisie[k] ?? "";
                          const faux = lireCours(v) === "invalide";
                          return (
                            <td key={nom} className={cn(courant(i) && "is-courant")}>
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="cc-pied">
              Cours {base === "TND" ? "en dinars" : "en dollars"} pour une unité de devise (ou pour l'unité indiquée, comme 1000 yens). Un mois laissé vide n'a pas de cours proposé ; les factures du stock et les règlements fournisseurs proposent le cours du mois de leur date.
            </p>
          </section>
        )}

        {peutModifier && nbModifs > 0 && (
          <div className="cc-enregistrer" role="region" aria-label="Cours modifiés">
            <p>
              <b>
                {nbModifs} cours modifié{nbModifs > 1 ? "s" : ""}
              </b>
              {ch.invalides > 0 && <em>, dont {ch.invalides} à corriger (un nombre positif, par exemple 3,3167)</em>}
            </p>
            <button type="button" className="efq-lien" onClick={() => setSaisie(casesDeLAnnee(cours, annee))}>
              Annuler
            </button>
            <button type="button" className="efq-b is-petit is-plein" disabled={ch.invalides > 0 || occupe} onClick={() => void enregistrer()}>
              {occupe ? "Enregistrement…" : `Enregistrer ${annee}`}
            </button>
          </div>
        )}
      </div>

      {aRetirer && (
        <Confirmer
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
