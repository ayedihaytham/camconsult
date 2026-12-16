import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { joursDuRegime, VARIABLES_VIDES, type VariablesMois } from "@/lib/paie/bulletin";
import { paieApi, nomComplet } from "@/lib/paie/donnees";
import { actifDansMois, decalerMois, libelleMois } from "@/lib/paie/mois";
import { enDinars, versMillimes } from "@/lib/paie/saisie";
import { cn } from "@/lib/utils";
import type { ContextePaie } from "./contexte";
import { versSaisie } from "./Dialogues";
import { FilPaie } from "./PaieSociete";
import { AideEtape, PageEtape, PiedEtape, etatParcours } from "./Parcours";

type Saisie = Record<keyof VariablesMois, string>;

const COLONNES: { cle: keyof VariablesMois; titre: [string, string]; aria: string; montant?: boolean }[] = [
  { cle: "jours", titre: ["Jours", "travaillés"], aria: "Jours travaillés" },
  { cle: "absences", titre: ["Absences", "(jours)"], aria: "Absences" },
  { cle: "hsHeures", titre: ["Heures sup.", "(heures)"], aria: "Heures sup." },
  { cle: "hsMontant", titre: ["Heures sup.", "montant"], aria: "Montant heures sup.", montant: true },
  { cle: "prime", titre: ["Prime", "du mois"], aria: "Prime", montant: true },
  { cle: "panier", titre: ["Panier", ""], aria: "Panier", montant: true },
  { cle: "avance", titre: ["Avance", "ou prêt"], aria: "Avance", montant: true },
  { cle: "congesPris", titre: ["Congés", "pris"], aria: "Congés" },
];

const versTexte = (v: VariablesMois): Saisie =>
  Object.fromEntries(COLONNES.map((c) => [c.cle, c.montant ? versSaisie(v[c.cle]) : String(v[c.cle]).replace(".", ",")])) as Saisie;

const versNombre = (s: string) => {
  const n = Number(String(s).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

const versVariables = (s: Saisie): VariablesMois =>
  Object.fromEntries(COLONNES.map((c) => [c.cle, c.montant ? versMillimes(s[c.cle]) : versNombre(s[c.cle])])) as unknown as VariablesMois;

/** Variables du mois : ce qui change d'un mois à l'autre, saisi pour tous les salariés puis enregistré en une fois. */
export function VueVariables({ ctx }: { ctx: ContextePaie }) {
  const navigate = useNavigate();
  const { societe, mois, dossier } = ctx;
  const salaries = useMemo(() => dossier.salaries.filter((s) => actifDansMois(s, mois)), [dossier.salaries, mois]);
  const initiales = useMemo(() => {
    const parId = new Map(dossier.variables.map((v) => [v.salarieId, v]));
    return Object.fromEntries(salaries.map((s) => [s.id, versTexte({ ...VARIABLES_VIDES, jours: joursDuRegime(s.regime), ...(parId.get(s.id) ?? {}) })]));
  }, [dossier.variables, salaries]);
  const [saisies, setSaisies] = useState<Record<string, Saisie>>(initiales);
  const [envoi, setEnvoi] = useState(false);
  const [edite, setEdite] = useState<string | null>(null);
  const precedent = decalerMois(mois, -1);
  const fige = dossier.mois.statut === "cloture";

  useEffect(() => setSaisies(initiales), [initiales]);

  const maj = (id: string, cle: keyof VariablesMois, v: string) =>
    setSaisies((p) => {
      const avant = p[id] ?? versTexte(VARIABLES_VIDES);
      const n = { ...avant, [cle]: v };
      // Les absences retirent leurs jours des jours travaillés, tant que ceux-ci suivaient le mois complet (26 moins les absences d'avant).
      const mois = joursDuRegime(salaries.find((s) => s.id === id)?.regime ?? 48);
      if (cle === "absences" && versNombre(avant.jours) === mois - versNombre(avant.absences)) {
        n.jours = String(Math.max(0, mois - versNombre(v))).replace(".", ",");
      }
      return { ...p, [id]: n };
    });

  async function reprendre() {
    try {
      const prec = await paieApi.dossier(societe.id, precedent);
      const parId = new Map(prec.variables.map((v) => [v.salarieId, v]));
      if (!parId.size) {
        toast.info(`Aucune variable enregistrée en ${libelleMois(precedent)}`);
        return;
      }
      setSaisies((p) => {
        const n = { ...p };
        for (const s of salaries) {
          const v = parId.get(s.id);
          if (v) n[s.id] = versTexte({ ...VARIABLES_VIDES, ...v });
        }
        return n;
      });
      toast.success(`Variables de ${libelleMois(precedent)} reprises : vérifiez-les puis enregistrez`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reprise impossible");
    }
  }

  async function enregistrer() {
    setEnvoi(true);
    try {
      await paieApi.enregistrerVariables(
        societe.id,
        mois,
        salaries.map((s) => ({ salarieId: s.id, ...versVariables(saisies[s.id] ?? versTexte(VARIABLES_VIDES)) })),
      );
      toast.success("Variables enregistrées, paie recalculée");
      await ctx.recharger();
      // Le cabinet passe à l'étape suivante ; le responsable de la société revient à sa paie.
      navigate(ctx.lien(ctx.cabinet ? "calcul" : undefined));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setEnvoi(false);
    }
  }

  const salarieEdite = salaries.find((s) => s.id === edite) ?? null;
  const saisisIds = new Set(ctx.calcul.lignes.filter((l) => l.variablesSaisies).map((l) => l.salarieId));
  const restants = salaries.filter((s) => !saisisIds.has(s.id));

  const tableau = (etat: boolean) => (
    <div className="pa-defile pa-large">
        <table className="pa-table is-saisie">
          <thead>
            <tr>
              <th scope="col" className="is-g" style={{ width: "22%" }}>
                Salarié
              </th>
              {COLONNES.map((c) => (
                <th key={c.cle} scope="col">
                  {c.titre[0]}
                  {c.titre[1] ? (
                    <>
                      <br />
                      {c.titre[1]}
                    </>
                  ) : null}
                </th>
              ))}
              {etat ? (
                <th scope="col" className="is-g">
                  État
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {salaries.map((s) => {
              const nom = nomComplet(s);
              return (
                <tr key={s.id}>
                  <th scope="row" className="is-g">
                    <b>{nom}</b>
                    <small>
                      Base {enDinars(s.base)}
                      {s.netConvenu ? ` · net convenu ${enDinars(s.netConvenu)}` : ""}
                    </small>
                  </th>
                  {COLONNES.map((c) => {
                    const v = saisies[s.id]?.[c.cle] ?? "";
                    return (
                      <td key={c.cle}>
                        <input
                          aria-label={`${c.aria}, ${nom}`}
                          inputMode="decimal"
                          className={cn(v !== initiales[s.id]?.[c.cle] && "is-modifie")}
                          value={v}
                          onChange={(e) => maj(s.id, c.cle, e.target.value)}
                        />
                      </td>
                    );
                  })}
                  {etat ? (
                    <td className="is-g">{saisisIds.has(s.id) ? <span className="pa-pastille is-vert">Saisies</span> : <span className="pa-pastille is-ambre">À saisir</span>}</td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
    </div>
  );

  const listeMobile = (etat: boolean) => (
    <ul className={cn("pa-liste pa-mobile", etat && "is-dans-carte")} aria-label="Variables par salarié">
        {salaries.map((s) => {
          const v = versVariables(saisies[s.id] ?? versTexte(VARIABLES_VIDES));
          const resume = [
            `${v.jours} j`,
            v.absences ? `${v.absences} j d'absence` : "",
            v.hsHeures ? `${v.hsHeures} h sup.` : "",
            v.prime ? `prime ${enDinars(v.prime)}` : "",
            v.panier ? `panier ${enDinars(v.panier)}` : "",
            v.avance ? `avance ${enDinars(v.avance)}` : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={s.id}>
              <button type="button" onClick={() => setEdite(s.id)}>
                <span className="pa-liste__l1">
                  <b>{nomComplet(s)}</b>
                  {etat ? (
                    saisisIds.has(s.id) ? (
                      <span className="pa-pastille is-vert">Saisies</span>
                    ) : (
                      <span className="pa-pastille is-ambre">À saisir</span>
                    )
                  ) : (
                    <span aria-hidden="true">›</span>
                  )}
                </span>
                <small className="pa-liste__l2">
                  <span>{resume}</span>
                </small>
              </button>
            </li>
          );
        })}
    </ul>
  );

  const feuille = (
    <Sheet open={Boolean(salarieEdite)} onOpenChange={(o) => !o && setEdite(null)}>
      <SheetContent side="bottom">
        {salarieEdite ? (
          <>
            <SheetHeader>
              <SheetTitle>{nomComplet(salarieEdite)}</SheetTitle>
              <SheetDescription>
                {libelleMois(mois)} · base {enDinars(salarieEdite.base)}
              </SheetDescription>
            </SheetHeader>
            <SheetBody>
              <div className="grid grid-cols-2 gap-3">
                {COLONNES.map((c) => (
                  <label key={c.cle} className="pa-champ">
                    {c.titre.join(" ").trim()}
                    <input inputMode="decimal" value={saisies[salarieEdite.id]?.[c.cle] ?? ""} onChange={(e) => maj(salarieEdite.id, c.cle, e.target.value)} />
                  </label>
                ))}
              </div>
            </SheetBody>
            <SheetFooter>
              <Button type="button" onClick={() => setEdite(null)}>
                Valider
              </Button>
            </SheetFooter>
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );

  const notes = (
    <>
      <p>
        <b>Heures supplémentaires.</b> Le nombre d'heures et le montant sont saisis. Le calcul automatique des majorations (jour, nuit, dimanche) attend la validation de
        l'expert-comptable.
      </p>
      <p>
        <b>Panier</b> : soumis à la CNSS, exonéré d'impôt. <b>Avance ou prêt</b> : retirés du net, sans effet sur la CNSS ni l'impôt. <b>Congés pris</b> : décomptés du solde.
      </p>
    </>
  );

  // Cabinet : l'étape 1 du parcours du mois.
  if (ctx.cabinet) {
    const parcours = etatParcours(ctx);
    return (
      <PageEtape
        ctx={ctx}
        parcours={parcours}
        cle="variables"
        titre="Variables du mois"
        outils={
          !fige && salaries.length ? (
            <>
              <span className="pa-etape__compte">
                {salaries.length - restants.length} sur {salaries.length} salarié{salaries.length > 1 ? "s saisis" : " saisi"}
              </span>
              <button type="button" className="pa-cb" onClick={() => void reprendre()}>
                Reprendre {libelleMois(precedent, false)}
              </button>
            </>
          ) : null
        }
        aide={
          <AideEtape
            gestes={[
              `Reprenez ${libelleMois(precedent, false)} ou partez du mois complet pour chacun.`,
              "Saisissez absences, heures supplémentaires, primes, panier et avances du mois.",
              "Enregistrez : le calcul se fait aussitôt.",
            ]}
          >
            {notes}
          </AideEtape>
        }
        pied={
          <PiedEtape
            retour={{ to: ctx.lien(), libelle: "Retour au mois" }}
            statut={
              fige
                ? "Mois clôturé : les variables ne changent plus"
                : !salaries.length
                  ? "Aucun salarié pour ce mois"
                  : restants.length
                    ? `Encore ${restants.length} salarié${restants.length > 1 ? "s" : ""} à saisir : ${restants.map(nomComplet).join(", ")}`
                    : "Variables saisies pour tous les salariés"
            }
          >
            {fige || !salaries.length ? (
              <Link className="pa-cb is-plein" to={ctx.lien(fige ? "calcul" : undefined)}>
                {fige ? "Continuer : Calcul →" : "Ajouter un salarié →"}
              </Link>
            ) : (
              <button type="button" className="pa-cb is-plein" disabled={envoi} onClick={() => void enregistrer()}>
                Enregistrer et calculer →
              </button>
            )}
          </PiedEtape>
        }
      >
        {fige ? (
          <p className="pa-note is-pied">La paie de {libelleMois(mois)} est clôturée : ses variables ne changent plus.</p>
        ) : salaries.length === 0 ? (
          <p className="pa-note is-pied">Aucun salarié pour ce mois. Ajoutez la fiche du premier salarié depuis la paie du mois.</p>
        ) : (
          <>
            {tableau(true)}
            {listeMobile(true)}
            <p className="pa-note is-pied">Montants en dinars. Le salaire de base, le transport et les primes fixes viennent de la fiche du salarié.</p>
          </>
        )}
        {feuille}
      </PageEtape>
    );
  }

  // Responsable de la société : la saisie seule.
  return (
    <>
      <FilPaie ctx={ctx} ici={`Variables de ${libelleMois(mois)}`} />
      <header className="pa-tete">
        <div>
          <h1>Variables du mois</h1>
          <p>Ce qui change d'un mois à l'autre. Le salaire de base, le transport et les primes fixes viennent de la fiche du salarié.</p>
        </div>
        {!fige && salaries.length ? (
          <div className="pa-actions">
            <button type="button" className="pa-b" onClick={() => void reprendre()}>
              Reprendre {libelleMois(precedent, false)}
            </button>
            <button type="button" className="pa-b is-clair" disabled={envoi} onClick={() => void enregistrer()}>
              Enregistrer et calculer
            </button>
          </div>
        ) : null}
      </header>

      {fige ? (
        <p className="pa-vide">
          La paie de {libelleMois(mois)} est clôturée : ses variables ne changent plus. <Link to={ctx.lien()}>Revenir au mois</Link>
        </p>
      ) : salaries.length === 0 ? (
        <p className="pa-vide">
          Aucun salarié pour ce mois. <Link to={ctx.lien()}>Ajoutez une fiche depuis la paie du mois.</Link>
        </p>
      ) : (
        <>
          <section className="pa-carte pa-large" aria-label="Grille des variables">
            {tableau(false)}
          </section>
          {listeMobile(false)}
          <div className="pa-notes">{notes}</div>
        </>
      )}

      {feuille}
    </>
  );
}
