import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { SlidersHorizontal } from "lucide-react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { usePermissions } from "@/hooks/usePermissions";
import { BAREMES, DT, type Bareme, type CleBareme, type CorrectionBareme, type Tranche } from "@/lib/paie/baremes";
import { paieApi, useBaremes, useCorrectionsPaie } from "@/lib/paie/donnees";
import { enDinars, versMillimes } from "@/lib/paie/saisie";
import { cn } from "@/lib/utils";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { CataloguePrimes } from "./CataloguePrimes";
import "@/components/layout/tapis/tapis.css";
import "./paie.css";

type Genre = "taux" | "montant" | "nombre" | "tranches";

interface Regle {
  cle: CleBareme;
  libelle: string;
  genre: Genre;
  /** Valeur affichée et saisie. */
  lire: (b: Bareme) => number | null | Tranche[];
  source: (annee: number) => string;
  aConfirmer: (annee: number) => boolean;
  /** Une valeur vide est permise (aucune exonération, SMIG inconnu). */
  vide?: string;
}

const REGLES: Regle[] = [
  { cle: "cnssSalarieBp", libelle: "CNSS salarié (taux total)", genre: "taux", lire: (b) => b.cnssSalarieBp, source: (a) => (a >= 2025 ? "Décret 74-499 modifié, LF 2025 art. 17" : "Décret 74-499 modifié"), aConfirmer: () => false },
  { cle: "cnssPatronaleBp", libelle: "CNSS employeur (taux total)", genre: "taux", lire: (b) => b.cnssPatronaleBp, source: (a) => (a >= 2025 ? "Décret 74-499 modifié, LF 2025 art. 17" : "Décret 74-499 modifié"), aConfirmer: () => false },
  {
    cle: "fondsPerteEmploiBp",
    libelle: "Fonds perte d'emploi sur une ligne à part du bulletin",
    genre: "taux",
    lire: (b) => b.fondsPerteEmploiBp,
    source: () => "Facultatif : 0 = inclus dans la CNSS, sans ligne à part",
    aConfirmer: () => false,
  },
  { cle: "cssBp", libelle: "CSS", genre: "taux", lire: (b) => b.cssBp, source: (a) => (a >= 2027 ? "Fin du taux réduit (LF 2027)" : a >= 2023 ? "Taux réduit 2023-2026" : "LF 2018"), aConfirmer: (a) => a >= 2027 },
  { cle: "cssSeuilExoneration", libelle: "CSS, revenu annuel exonéré jusqu'à", genre: "montant", lire: (b) => b.cssSeuilExoneration, source: () => "LF 2023", aConfirmer: () => false, vide: "aucune exonération" },
  { cle: "tranches", libelle: "Barème IRPP", genre: "tranches", lire: (b) => b.tranches, source: (a) => (a >= 2025 ? "LF 2025, art. 36" : "Code IRPP, art. 44"), aConfirmer: () => false },
  { cle: "fraisProBp", libelle: "Frais professionnels", genre: "taux", lire: (b) => b.fraisProBp, source: () => "Code IRPP, art. 26", aConfirmer: () => false },
  { cle: "fraisProPlafond", libelle: "Frais professionnels, plafond annuel", genre: "montant", lire: (b) => b.fraisProPlafond, source: () => "Code IRPP, art. 26", aConfirmer: () => false },
  { cle: "deductionChefFamille", libelle: "Chef de famille", genre: "montant", lire: (b) => b.deductionChefFamille, source: () => "Code IRPP, art. 40", aConfirmer: () => false },
  { cle: "deductionParEnfant", libelle: "Par enfant à charge", genre: "montant", lire: (b) => b.deductionParEnfant, source: () => "Code IRPP, art. 40", aConfirmer: () => false },
  { cle: "enfantsMax", libelle: "Enfants pris en compte au plus", genre: "nombre", lire: (b) => b.enfantsMax, source: () => "Code IRPP, art. 40", aConfirmer: () => false },
  { cle: "smigMensuel48h", libelle: "SMIG mensuel, régime 48 h", genre: "montant", lire: (b) => b.smigMensuel48h, source: (a) => `Décret SMIG ${a}`, aConfirmer: () => true, vide: "inconnu, contrôle sauté" },
  { cle: "smigMensuel40h", libelle: "SMIG mensuel, régime 40 h", genre: "montant", lire: (b) => b.smigMensuel40h, source: (a) => `Décret SMIG ${a}`, aConfirmer: () => true, vide: "inconnu, contrôle sauté" },
];

const LIBELLES = Object.fromEntries(REGLES.map((r) => [r.cle, r.libelle])) as Record<CleBareme, string>;
const pc = (bp: number) => `${(bp / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
const dateFr = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");

function afficher(r: Regle, v: number | null | Tranche[]): string {
  if (v === null) return r.vide ?? "—";
  if (Array.isArray(v)) return `${v.length} tranches`;
  if (r.genre === "taux") return pc(v);
  if (r.genre === "montant") return `${enDinars(v)} DT`;
  return String(v);
}

/** Valeur en texte de saisie. Tranches : « 5000:0 ; 10000:15 ; … ; :40 » (borne haute en dinars, taux en %). */
function versSaisie(r: Regle, v: number | null | Tranche[]): string {
  if (v === null) return "";
  if (Array.isArray(v)) return v.map((t) => `${t.jusqua === null ? "" : t.jusqua / DT}:${String(t.tauxBp / 100).replace(".", ",")}`).join(" ; ");
  if (r.genre === "taux") return String(v / 100).replace(".", ",");
  if (r.genre === "montant") return (v / DT).toFixed(3).replace(".", ",");
  return String(v);
}

const nombre = (s: string) => Number(s.trim().replace(/\s/g, "").replace(",", "."));

function lireSaisie(r: Regle, s: string): { valeur: number | null | Tranche[] } | { erreur: string } {
  const t = s.trim();
  if (!t) return r.vide ? { valeur: null } : { erreur: "Valeur requise" };
  if (r.genre === "tranches") {
    const tranches = t.split(";").map((p) => {
      const [j, taux] = p.split(":");
      return { jusqua: j?.trim() ? Math.round(nombre(j) * DT) : null, tauxBp: Math.round(nombre(taux ?? "") * 100) };
    });
    const ok = tranches.every((x, i) => Number.isFinite(x.tauxBp) && x.tauxBp >= 0 && (i === tranches.length - 1 ? x.jusqua === null : Number.isFinite(x.jusqua) && (x.jusqua ?? 0) > 0));
    return ok ? { valeur: tranches } : { erreur: "Tranches : « borne:taux » séparées par « ; », la dernière sans borne (« :40 »)." };
  }
  const n = nombre(t);
  if (!Number.isFinite(n) || n < 0) return { erreur: "Nombre positif attendu" };
  if (r.genre === "taux") return { valeur: Math.round(n * 100) };
  if (r.genre === "montant") return { valeur: versMillimes(t) };
  return { valeur: Math.trunc(n) };
}

/** Paramètres › Paie : l'administrateur corrige une règle du barème, datée et sourcée ; les mois clôturés ne changent pas. */
export function ParametresPaie() {
  const { isAdmin, canManageCollaborateurs } = usePermissions();
  const baremes = useBaremes();
  const corrections = useCorrectionsPaie((s) => s.corrections);
  const recharger = useCorrectionsPaie((s) => s.charger);
  const annees = useMemo(() => [...new Set(BAREMES.map((b) => b.annee))].filter((a) => a >= 2025), []);
  const [annee, setAnnee] = useState(() => Math.min(Math.max(new Date().getFullYear(), annees[0]), annees[annees.length - 1]));
  const [choisie, setChoisie] = useState<Regle | null>(null);
  const [saisie, setSaisie] = useState({ valeur: "", date: "", source: "" });
  const [envoi, setEnvoi] = useState(false);
  const [retour, setRetour] = useState(false);

  useEffect(() => {
    void recharger(true);
  }, [recharger]);

  const bareme = useMemo(() => baremes.filter((b) => b.annee === annee).sort((a, b) => a.dateEffet.localeCompare(b.dateEffet)).at(-1), [baremes, annee]);
  const derniere = (cle: CleBareme) => [...corrections].filter((c) => c.cle === cle && c.dateEffet.startsWith(String(annee))).sort((a, b) => a.dateEffet.localeCompare(b.dateEffet)).at(-1);

  // Barèmes : administrateur et responsable des collaborateurs (20/12/2026).
  if (!isAdmin && !canManageCollaborateurs) return <Navigate to="/paie" replace />;

  function choisir(r: Regle) {
    if (!bareme) return;
    setChoisie(r);
    setSaisie({ valeur: versSaisie(r, r.lire(bareme)), date: `${annee}-01-01`, source: "" });
  }

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    if (!choisie || !bareme) return;
    const lu = lireSaisie(choisie, saisie.valeur);
    if ("erreur" in lu) return void toast.error(lu.erreur);
    if (!saisie.date.startsWith(String(annee))) return void toast.error(`La date d'effet doit tomber en ${annee}.`);
    // La CNSS se saisit au taux total (9,68 %). Le fonds n'est qu'une part de ce total, détachée sur sa propre ligne du bulletin :
    // le saisir ne change ni la CNSS totale ni le net.
    const v = lu.valeur;
    if (choisie.cle === "fondsPerteEmploiBp" && typeof v === "number" && v > Math.min(bareme.cnssSalarieBp, bareme.cnssPatronaleBp))
      return void toast.error("Le fonds ne peut pas dépasser le taux de la CNSS.");
    const envois: CorrectionBareme[] = [{ dateEffet: saisie.date, source: saisie.source.trim(), cle: choisie.cle, valeur: v }];
    setEnvoi(true);
    try {
      for (const c of envois) await paieApi.corriger(c);
      toast.success(`${choisie.libelle} corrigé à partir du ${dateFr(saisie.date)}`);
      setChoisie(null);
      await recharger(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Correction impossible");
    } finally {
      setEnvoi(false);
    }
  }

  const historique = [...corrections].sort((a, b) => String(b.creeLe ?? "").localeCompare(String(a.creeLe ?? "")));

  return (
    <div className="tt pa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Paie", to: "/paie" }} />
        <nav className="pa-fil" aria-label="Fil d'Ariane">
          <Link to="/parametres">Paramètres</Link>
          <span aria-hidden="true">›</span>
          <span aria-current="page">Paie</span>
        </nav>
        <header className="em is-fixe pa-capsule">
          <span className="em__icone" aria-hidden="true">
            <SlidersHorizontal />
          </span>
          <div className="em__texte">
            <h1>Paramètres de paie</h1>
            <p className="em__surtitre">Réservé à l'administrateur. Chaque correction est datée, sourcée et inscrite au Journal.</p>
          </div>
          <div className="pa-annees" role="group" aria-label="Année">
            {annees.map((a) => (
              <button
                key={a}
                type="button"
                aria-pressed={a === annee}
                onClick={() => {
                  setAnnee(a);
                  setChoisie(null);
                }}
              >
                {a}
              </button>
            ))}
          </div>
        </header>

        <div className="pa-corps">
          <section className="pa-principal pa-carte pa-verre" aria-label={`Valeurs ${annee}`}>
            <div className="pa-defile">
              <table className="pa-table pa-regles">
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "32%" }}>
                      Règle
                    </th>
                    <th scope="col" style={{ width: "18%" }}>
                      Valeur
                    </th>
                    <th scope="col" style={{ width: "28%" }}>
                      Source
                    </th>
                    <th scope="col" style={{ width: "12%" }}>
                      Certitude
                    </th>
                    <th scope="col" style={{ width: "10%" }}>
                      <span className="sr-only">Action</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {bareme
                    ? REGLES.map((r) => {
                        const c = derniere(r.cle);
                        const v = r.lire(bareme);
                        return (
                          <tr key={r.cle} className={cn(choisie?.cle === r.cle && "is-choisie")}>
                            <th scope="row">{r.libelle}</th>
                            <td>
                              {afficher(r, v)}
                              {r.cle === "smigMensuel48h" && typeof v === "number" ? <small>{enDinars(Math.round(v / 208))} DT de l'heure</small> : null}
                              {r.cle === "smigMensuel40h" && typeof v === "number" ? <small>{enDinars(Math.round((v * 3) / 520))} DT de l'heure</small> : null}
                              {r.cle === "tranches" && Array.isArray(v) ? <small>{v.map((t) => pc(t.tauxBp)).join(" · ")}</small> : null}
                            </td>
                            <td className="pa-note">{c ? `${c.source} (corrigé le ${dateFr(c.creeLe ?? c.dateEffet)})` : r.source(annee)}</td>
                            <td>
                              <span className={cn("pa-certitude", c ? "is-moyenne" : r.aConfirmer(annee) ? "is-confirmer" : "is-moyenne")}>
                                {c ? "Corrigé" : r.aConfirmer(annee) ? "À confirmer" : "Moyenne"}
                              </span>
                            </td>
                            <td>
                              <button type="button" className={cn("pa-cb is-petit", choisie?.cle === r.cle && "is-plein")} aria-pressed={choisie?.cle === r.cle} onClick={() => choisir(r)}>
                                Corriger
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    : null}
                  <tr>
                    <th scope="row">TFP · FOPROLOS · accident du travail</th>
                    <td>Par société</td>
                    <td className="pa-note">Paramètres employeur de chaque société, dans sa paie</td>
                    <td>
                      <span className="pa-certitude is-confirmer">À confirmer</span>
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <aside className="pa-cote pa-volet" aria-label={choisie ? `Corriger : ${choisie.libelle}` : "Historique"}>
            {choisie && bareme ? (
              <form className="pa-carte is-pad" onSubmit={enregistrer}>
                <h2 className="mb-1">Corriger : {choisie.libelle}</h2>
                <p className="pa-note mb-3.5">
                  Valeur actuelle : {afficher(choisie, choisie.lire(bareme))} depuis le {dateFr(bareme.dateEffet)}
                </p>
                <div className="grid gap-3">
                  <label className="pa-champ">
                    Nouvelle valeur{choisie.genre === "taux" ? " (%)" : choisie.genre === "montant" ? " (DT)" : ""}
                    <input value={saisie.valeur} onChange={(e) => setSaisie({ ...saisie, valeur: e.target.value })} placeholder={choisie.vide ? `Vide : ${choisie.vide}` : undefined} />
                    {choisie.genre === "tranches" ? <small className="font-normal">Borne haute en dinars et taux en %, séparés par « ; » ; la dernière tranche sans borne.</small> : null}
                    {choisie.cle === "cnssSalarieBp" || choisie.cle === "cnssPatronaleBp" ? <small className="font-normal">Taux total, fonds d'assurance perte d'emploi compris.</small> : null}
                    {choisie.cle === "fondsPerteEmploiBp" ? (
                      <small className="font-normal">
                        Par exemple 0,5 : le bulletin affiche alors CNSS {pc(bareme.cnssSalarieBp - 50)} et fonds 0,5 % (total inchangé, {pc(bareme.cnssSalarieBp)}). 0 : une seule ligne CNSS.
                      </small>
                    ) : null}
                  </label>
                  <label className="pa-champ">
                    En vigueur à partir du
                    <input type="date" required min={`${annee}-01-01`} max={`${annee}-12-31`} value={saisie.date} onChange={(e) => setSaisie({ ...saisie, date: e.target.value })} />
                  </label>
                  <label className="pa-champ">
                    Texte légal ou source
                    <input required minLength={3} value={saisie.source} onChange={(e) => setSaisie({ ...saisie, source: e.target.value })} placeholder="Ex. : LF 2027, art. …, JORT n° …" />
                  </label>
                </div>
                <p className="pa-encart">Les mois ouverts et la Simulation de paie seront recalculés. Les mois clôturés ne changent pas.</p>
                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  <button type="button" className="pa-cb" onClick={() => setChoisie(null)}>
                    Annuler
                  </button>
                  <button type="submit" className="pa-cb is-plein" disabled={envoi}>
                    Enregistrer
                  </button>
                </div>
              </form>
            ) : null}
            <section className="pa-sombre">
              <h2>Historique</h2>
              {historique.length ? (
                <ul className="pa-historique">
                  {historique.map((c) => (
                    <li key={c.id ?? `${c.cle}${c.dateEffet}${c.creeLe}`}>
                      <b>{dateFr(c.creeLe ?? c.dateEffet)}</b> · {LIBELLES[c.cle]} au {dateFr(c.dateEffet)} : {afficher(REGLES.find((r) => r.cle === c.cle) ?? REGLES[0], c.valeur)} · {c.source}
                      {c.creePar ? ` · ${c.creePar}` : ""}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-0 text-sm">Aucune correction : le barème d'origine de l'application s'applique.</p>
              )}
              <button type="button" className="pa-b is-nu mt-3" disabled={!historique.length} onClick={() => setRetour(true)}>
                Revenir au barème d'origine
              </button>
            </section>
          </aside>
        </div>
        <CataloguePrimes />
      </div>
      <ConfirmDialog
        open={retour}
        onOpenChange={setRetour}
        title="Revenir au barème d'origine ?"
        description={`Les ${historique.length} corrections sont retirées. Les mois ouverts et la Simulation de paie reprennent les valeurs de l'application ; les mois clôturés ne changent pas.`}
        confirmLabel="Revenir au barème d'origine"
        destructive
        onConfirm={async () => {
          await paieApi.revenirOrigine();
          toast.success("Barème d'origine rétabli");
          await recharger(true);
        }}
      />
    </div>
  );
}
