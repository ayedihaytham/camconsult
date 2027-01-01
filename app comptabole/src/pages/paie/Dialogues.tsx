import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { baremeApplicable } from "@/lib/paie/baremes";
import { ETATS_CIVILS, joursDuRegime, netConvenuDepasse, totaliser, type EtatCivil } from "@/lib/paie/bulletin";
import { ecriturePaie } from "@/lib/paie/declarations";
import { PARAMETRES_DEFAUT, paieApi, primesDuSalarie, type Declaration, type DonneesBulletin, type DossierPaie, type ParametresSociete, type Salarie, type SaisieSalarie } from "@/lib/paie/donnees";
import { enDinars, versMillimes } from "@/lib/paie/saisie";
import { exportToXlsx } from "@/lib/export";

/** Millimes vers la saisie en dinars (« 1450,000 »). */
export const versSaisie = (millimes: number) => (millimes / 1000).toFixed(3).replace(".", ",");

const messageErreur = (e: unknown) => (e instanceof Error ? e.message : "Enregistrement impossible");

function Champ({ label, aide, className, children }: { label: string; aide?: string; className?: string; children: ReactNode }) {
  return (
    <label className={className ? `pa-champ ${className}` : "pa-champ"}>
      {label}
      {children}
      {aide ? <small className="font-normal">{aide}</small> : null}
    </label>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

const FICHE_VIDE: SaisieSalarie = {
  nom: "",
  prenom: "",
  fonction: "",
  cin: "",
  cnssMatricule: "",
  cnssCle: "",
  dateEntree: null,
  dateSortie: null,
  chefFamille: false,
  etatCivil: "",
  enfants: 0,
  base: 0,
  transport: 0,
  primeFixe: 0,
  regime: 48,
  banque: "",
  rib: "",
  groupeId: null,
  primes: [],
};

type PrimesDossier = Partial<Pick<DossierPaie, "catalogue" | "primesChoisies" | "groupes" | "parametres">>;

/** Fiche d'un salarié : création, modification, sortie ; suppression tant qu'il n'a aucun bulletin. */
export function DialogueSalarie({
  societeId,
  salarie,
  primes,
  ouvert,
  onOuvert,
  onEnregistre,
}: {
  societeId: string;
  salarie: Salarie | null;
  /** Catalogue, primes choisies et groupes de la société (section « Primes et indemnités »). */
  primes?: PrimesDossier;
  ouvert: boolean;
  onOuvert: (o: boolean) => void;
  onEnregistre: () => void | Promise<void>;
}) {
  const [f, setF] = useState<SaisieSalarie>(FICHE_VIDE);
  const [montants, setMontants] = useState({ base: "", transport: "", primeFixe: "", netConvenu: "" });
  const [envoi, setEnvoi] = useState(false);
  // Fiche d'un salarié existant : l'identité et les montants fixes sont résumés ; « Modifier les informations » les ouvre.
  const [infosOuvertes, setInfosOuvertes] = useState(false);
  // Indemnités individuelles du salarié : montant saisi en dinars par prime du catalogue.
  const [indiv, setIndiv] = useState<{ primeId: string; saisie: string }[]>([]);

  useEffect(() => {
    if (!ouvert) return;
    setInfosOuvertes(false);
    const v = salarie ?? { ...FICHE_VIDE };
    setF({ ...FICHE_VIDE, ...v });
    setIndiv((v.primes ?? []).map((p) => ({ primeId: p.primeId, saisie: versSaisie(p.montant) })));
    setMontants({ base: v.base ? versSaisie(v.base) : "", transport: v.transport ? versSaisie(v.transport) : "", primeFixe: v.primeFixe ? versSaisie(v.primeFixe) : "", netConvenu: v.netConvenu ? versSaisie(v.netConvenu) : "" });
  }, [ouvert, salarie]);

  // Net convenu déjà dépassé par la fiche (mois complet, sans complément) : avertissement et base proposée, calculés comme le bulletin.
  const depasse = useMemo(() => {
    const netConvenu = versMillimes(montants.netConvenu);
    const bareme = baremeApplicable(new Date().toISOString().slice(0, 7));
    if (netConvenu <= 0 || !bareme) return null;
    const lesPrimes = primesDuSalarie({ groupeId: f.groupeId ?? null, primes: indiv.map((p) => ({ primeId: p.primeId, montant: versMillimes(p.saisie) })).filter((p) => p.montant > 0) }, primes ?? {});
    const fiche = { base: versMillimes(montants.base), transport: versMillimes(montants.transport), primeFixe: versMillimes(montants.primeFixe), enfants: f.enfants, chefFamille: f.chefFamille, regime: f.regime, primes: lesPrimes, netConvenu };
    return netConvenuDepasse(fiche, bareme, primes?.parametres ?? PARAMETRES_DEFAUT);
  }, [montants, f.groupeId, f.enfants, f.chefFamille, f.regime, indiv, primes]);

  const maj = <K extends keyof SaisieSalarie>(k: K, v: SaisieSalarie[K]) => setF((p) => ({ ...p, [k]: v }));

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    const corps = {
      ...f,
      base: versMillimes(montants.base),
      transport: versMillimes(montants.transport),
      primeFixe: versMillimes(montants.primeFixe),
      netConvenu: versMillimes(montants.netConvenu) || null,
      primes: indiv.map((p) => ({ primeId: p.primeId, montant: versMillimes(p.saisie) })).filter((p) => p.montant > 0),
    };
    try {
      if (salarie) await paieApi.modifierSalarie(salarie.id, corps);
      else await paieApi.creerSalarie(societeId, corps);
      toast.success(salarie ? "Fiche enregistrée" : "Salarié ajouté");
      onOuvert(false);
      await onEnregistre();
    } catch (err) {
      toast.error(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  async function supprimer() {
    if (!salarie || !window.confirm(`Supprimer la fiche de ${f.prenom} ${f.nom} ?`)) return;
    setEnvoi(true);
    try {
      await paieApi.supprimerSalarie(salarie.id);
      toast.success("Fiche supprimée");
      onOuvert(false);
      await onEnregistre();
    } catch (err) {
      toast.error(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Dialog open={ouvert} onOpenChange={onOuvert}>
      <DialogContent className="pa-dlg pa-fs max-w-3xl" aria-describedby={undefined}>
        <form onSubmit={enregistrer} className="pa-fs__form">
          <DialogHeader className="pa-fs__tete">
            <DialogTitle>{salarie ? "Fiche du salarié" : "Nouveau salarié"}</DialogTitle>
          </DialogHeader>
          <div className="pa-fs__corps">
          {salarie && !infosOuvertes ? (
            <section className="pa-infos" aria-label="Informations du salarié">
              <dl>
                <div>
                  <dt>Salarié</dt>
                  <dd>{[f.prenom, f.nom].filter(Boolean).join(" ") || "–"}</dd>
                </div>
                <div>
                  <dt>Fonction</dt>
                  <dd>{f.fonction || "–"}</dd>
                </div>
                <div>
                  <dt>CIN · CNSS</dt>
                  <dd>
                    {f.cin || "–"} · {f.cnssMatricule ? `${f.cnssMatricule}-${f.cnssCle}` : "–"}
                  </dd>
                </div>
                <div>
                  <dt>Régime · entrée</dt>
                  <dd>
                    {f.regime} heures · {f.dateEntree ? new Date(`${f.dateEntree}T00:00:00`).toLocaleDateString("fr-FR") : "–"}
                    {f.dateSortie ? ` · sortie le ${new Date(`${f.dateSortie}T00:00:00`).toLocaleDateString("fr-FR")}` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Base · transport · prime fixe</dt>
                  <dd>
                    {enDinars(versMillimes(montants.base))} · {enDinars(versMillimes(montants.transport))} · {enDinars(versMillimes(montants.primeFixe))}
                  </dd>
                </div>
              </dl>
              <Button type="button" variant="outline" size="sm" onClick={() => setInfosOuvertes(true)}>
                Modifier les informations
              </Button>
            </section>
          ) : (
            <>
              <section className="pa-gr" aria-label="Identité">
                <h3>Identité</h3>
                <Champ className="pa-c3" label="Nom">
                  <input required value={f.nom} onChange={(e) => maj("nom", e.target.value)} />
                </Champ>
                <Champ className="pa-c3" label="Prénom">
                  <input value={f.prenom} onChange={(e) => maj("prenom", e.target.value)} />
                </Champ>
                <Champ className="pa-c3" label="N° de CIN (8 chiffres)">
                  <input inputMode="numeric" maxLength={8} value={f.cin} onChange={(e) => maj("cin", e.target.value.replace(/\D/g, ""))} />
                </Champ>
                <Champ className="pa-c2 pa-cnss" label="N° CNSS (8 chiffres)">
                  <input inputMode="numeric" maxLength={8} value={f.cnssMatricule} onChange={(e) => maj("cnssMatricule", e.target.value.replace(/\D/g, ""))} />
                </Champ>
                <Champ className="pa-c1 pa-cle" label="Clé">
                  <input inputMode="numeric" maxLength={2} value={f.cnssCle} onChange={(e) => maj("cnssCle", e.target.value.replace(/\D/g, ""))} />
                </Champ>
              </section>
              <section className="pa-gr" aria-label="Contrat">
                <h3>Contrat</h3>
                <Champ className="pa-c3" label="Fonction">
                  <input value={f.fonction} onChange={(e) => maj("fonction", e.target.value)} />
                </Champ>
                <Champ className="pa-c3" label="Régime horaire">
                  <select value={f.regime} onChange={(e) => maj("regime", Number(e.target.value) === 40 ? 40 : 48)}>
                    <option value={48}>48 heures</option>
                    <option value={40}>40 heures</option>
                  </select>
                </Champ>
                <Champ className="pa-c3" label="Date d'entrée">
                  <input type="date" value={f.dateEntree ?? ""} onChange={(e) => maj("dateEntree", e.target.value || null)} />
                </Champ>
                <Champ className="pa-c3" label="Date de sortie" aide="Le salarié ne figure plus dans la paie après ce mois">
                  <input type="date" value={f.dateSortie ?? ""} onChange={(e) => maj("dateSortie", e.target.value || null)} />
                </Champ>
              </section>
            </>
          )}
          <section className="pa-gr" aria-label="Salaire mensuel">
            <h3>Salaire mensuel (DT)</h3>
            {salarie && !infosOuvertes ? null : (
              <>
                <Champ className="pa-c2" label="Salaire de base">
                  <input inputMode="decimal" value={montants.base} onChange={(e) => setMontants((m) => ({ ...m, base: e.target.value }))} />
                </Champ>
                <Champ className="pa-c2" label="Transport">
                  <input inputMode="decimal" value={montants.transport} onChange={(e) => setMontants((m) => ({ ...m, transport: e.target.value }))} />
                </Champ>
                <Champ className="pa-c2" label="Prime fixe">
                  <input inputMode="decimal" value={montants.primeFixe} onChange={(e) => setMontants((m) => ({ ...m, primeFixe: e.target.value }))} />
                </Champ>
              </>
            )}
            <Champ className="pa-c6" label="Net convenu (facultatif)" aide="Net convenu : un complément est ajouté pour atteindre ce montant.">
              <input inputMode="decimal" value={montants.netConvenu} onChange={(e) => setMontants((m) => ({ ...m, netConvenu: e.target.value }))} />
            </Champ>
            {depasse && (
                <p className="pa-gr__alerte pa-c6" role="status">
                  Avec cette fiche, le net d'un mois complet est déjà de <b className="whitespace-nowrap">{enDinars(depasse.netMoisComplet)}</b> : aucun
                  complément ne sera versé et le net restera au-dessus de <b className="whitespace-nowrap">{enDinars(versMillimes(montants.netConvenu))}</b>. Pour
                  l'atteindre, le salaire de base mensuel serait d'environ <b className="whitespace-nowrap">{enDinars(depasse.baseProposee)}</b> (
                  <span className="whitespace-nowrap">{enDinars(Math.floor(depasse.baseProposee / joursDuRegime(f.regime)))} par jour</span> sur {joursDuRegime(f.regime)}{" "}
                  jours), sans descendre sous le SMIG. À appliquer seulement si c'est le salaire convenu.{" "}
                  <Button type="button" size="sm" variant="outline" className="mt-2 flex w-fit" onClick={() => setMontants((m) => ({ ...m, base: versSaisie(depasse.baseProposee) }))}>
                    Appliquer cette base
                  </Button>
                </p>
              )}
          </section>
          <section className="pa-gr" aria-label="Famille">
            <h3>Famille</h3>
            <Champ className="pa-c2" label="Enfants à charge">
              <input type="number" min={0} max={20} value={f.enfants} onChange={(e) => maj("enfants", Math.max(0, Math.trunc(Number(e.target.value)) || 0))} />
            </Champ>
            <Champ className="pa-c2" label="État civil" aide={f.etatCivil === "celibataire" ? "Un célibataire n'est pas chef de famille" : undefined}>
              <select
                value={f.etatCivil}
                onChange={(e) => {
                  const etat = e.target.value as EtatCivil;
                  setF((x) => ({ ...x, etatCivil: etat, chefFamille: etat === "celibataire" ? false : x.chefFamille }));
                }}
              >
                <option value="">Non renseigné</option>
                {ETATS_CIVILS.map((e) => (
                  <option key={e.valeur} value={e.valeur}>
                    {e.libelle}
                  </option>
                ))}
              </select>
            </Champ>
            <label className="pa-coche pa-c2">
              <input type="checkbox" checked={f.chefFamille} disabled={f.etatCivil === "celibataire"} onChange={(e) => maj("chefFamille", e.target.checked)} />
              Chef de famille
            </label>
          </section>
          <section className="pa-gr" aria-label="Banque">
            <h3>Banque</h3>
            <Champ className="pa-c2" label="Banque">
              <input value={f.banque} onChange={(e) => maj("banque", e.target.value)} />
            </Champ>
            <Champ className="pa-c4" label="RIB (20 chiffres)" aide="Pour l'ordre de virement">
              <input inputMode="numeric" maxLength={40} value={f.rib} onChange={(e) => maj("rib", e.target.value)} />
            </Champ>
          </section>
          <PrimesFiche primes={primes} groupeId={f.groupeId ?? null} onGroupe={(g) => maj("groupeId", g)} indiv={indiv} onIndiv={setIndiv} />
          </div>
          <DialogFooter className="pa-fs__pied">
            {salarie ? (
              <Button type="button" variant="outline" className="pa-fs__suppr" disabled={envoi} onClick={() => void supprimer()}>
                Supprimer la fiche
              </Button>
            ) : (
              <span />
            )}
            <div className="pa-fs__actions">
              <Button type="button" variant="outline" onClick={() => onOuvert(false)}>
                Annuler
              </Button>
              <Button type="submit" disabled={envoi}>
                Enregistrer
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Primes et indemnités de la fiche : le groupe (et les montants qu'il apporte), puis les indemnités individuelles du salarié. */
function PrimesFiche({
  primes,
  groupeId,
  onGroupe,
  indiv,
  onIndiv,
}: {
  primes?: PrimesDossier;
  groupeId: string | null;
  onGroupe: (g: string | null) => void;
  indiv: { primeId: string; saisie: string }[];
  onIndiv: (v: { primeId: string; saisie: string }[]) => void;
}) {
  const catalogue = primes?.catalogue ?? [];
  const choisies = new Set(primes?.primesChoisies ?? []);
  const groupes = primes?.groupes ?? [];
  const groupe = groupes.find((g) => g.id === groupeId);
  const deGroupe = catalogue.filter((p) => p.type === "groupe" && choisies.has(p.id) && (groupe?.montants[p.id] ?? 0) > 0);
  const individuelles = catalogue.filter((p) => p.type === "individuelle" && choisies.has(p.id));
  const libre = individuelles.filter((p) => !indiv.some((x) => x.primeId === p.id));
  const nom = (id: string) => catalogue.find((p) => p.id === id);
  if (!groupes.length && !individuelles.length && !indiv.length) return null;
  return (
    <section className="pr-fiche" aria-label="Primes et indemnités">
      <span className="pa-note">Primes et indemnités, reprises chaque mois tant qu'elles ne changent pas.</span>
      {groupes.length ? (
        <Champ label="Groupe">
          <select value={groupeId ?? ""} onChange={(e) => onGroupe(e.target.value || null)}>
            <option value="">Sans groupe</option>
            {groupes.map((g) => (
              <option key={g.id} value={g.id}>
                {g.nom}
              </option>
            ))}
          </select>
        </Champ>
      ) : null}
      {groupe && deGroupe.length ? (
        <div>
          <h3>Du groupe {groupe.nom}</h3>
          <ul>
            {deGroupe.map((p) => (
              <li key={p.id}>
                <span>{p.libelle}</span>
                <small>
                  {versSaisie(groupe.montants[p.id])} TND{p.calcul === "jour" ? " par jour" : ""}
                </small>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {indiv.length ? (
        <div>
          <h3>Propres au salarié</h3>
          <ul>
            {indiv.map((x) => {
              const p = nom(x.primeId);
              return (
                <li key={x.primeId}>
                  <span>
                    {p?.libelle ?? "Prime retirée du catalogue"}
                    {p?.calcul === "jour" ? <small className="font-normal"> (par jour)</small> : null}
                  </span>
                  <input
                    className="pr-montant"
                    inputMode="decimal"
                    placeholder="0,000"
                    aria-label={`${p?.libelle ?? "Prime"} du salarié`}
                    value={x.saisie}
                    onChange={(e) => onIndiv(indiv.map((y) => (y.primeId === x.primeId ? { ...y, saisie: e.target.value } : y)))}
                  />
                  <button type="button" className="pr-retirer" aria-label={`Retirer ${p?.libelle ?? "la prime"}`} onClick={() => onIndiv(indiv.filter((y) => y.primeId !== x.primeId))}>
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      {libre.length ? (
        <Champ label="Ajouter une indemnité individuelle">
          <select value="" onChange={(e) => e.target.value && onIndiv([...indiv, { primeId: e.target.value, saisie: "" }])}>
            <option value="">Choisir parmi les primes de la société…</option>
            {libre.map((p) => (
              <option key={p.id} value={p.id}>
                {p.libelle}
              </option>
            ))}
          </select>
        </Champ>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Paramètres employeur de la société : identifiants CNSS (fichier DS), taux d'accident du travail, TFP, FOPROLOS, échéance. */
export function DialogueParametresSociete({
  societeId,
  parametres,
  ouvert,
  onOuvert,
  onEnregistre,
}: {
  societeId: string;
  parametres: ParametresSociete;
  ouvert: boolean;
  onOuvert: (o: boolean) => void;
  onEnregistre: () => void | Promise<void>;
}) {
  const [p, setP] = useState(parametres);
  const [taux, setTaux] = useState({ at: "", tfp: "", foprolos: "" });
  const [envoi, setEnvoi] = useState(false);
  const enPc = (bp: number) => String(bp / 100).replace(".", ",");
  const enBp = (s: string) => Math.round(Number(s.replace(",", ".").replace(/[^\d.]/g, "")) * 100) || 0;

  useEffect(() => {
    if (!ouvert) return;
    setP(parametres);
    setTaux({ at: enPc(parametres.tauxAtBp), tfp: enPc(parametres.tauxTfpBp), foprolos: enPc(parametres.tauxFoprolosBp) });
  }, [ouvert, parametres]);

  async function enregistrer(e: FormEvent) {
    e.preventDefault();
    setEnvoi(true);
    try {
      await paieApi.enregistrerParametres(societeId, { ...p, tauxAtBp: enBp(taux.at), tauxTfpBp: enBp(taux.tfp), tauxFoprolosBp: enBp(taux.foprolos) });
      toast.success("Paramètres de la société enregistrés");
      onOuvert(false);
      await onEnregistre();
    } catch (err) {
      toast.error(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Dialog open={ouvert} onOpenChange={onOuvert}>
      <DialogContent className="pa-dlg max-w-xl">
        <form onSubmit={enregistrer} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Paramètres de paie de la société</DialogTitle>
            <DialogDescription>Propres à l'employeur. Les mois clôturés ne sont pas recalculés.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-[1fr_88px_110px]">
            <Champ label="Matricule CNSS employeur">
              <input inputMode="numeric" maxLength={8} value={p.cnssMatricule} onChange={(e) => setP({ ...p, cnssMatricule: e.target.value.replace(/\D/g, "") })} />
            </Champ>
            <Champ label="Clé">
              <input inputMode="numeric" maxLength={2} value={p.cnssCle} onChange={(e) => setP({ ...p, cnssCle: e.target.value.replace(/\D/g, "") })} />
            </Champ>
            <Champ label="Code exploitation">
              <input inputMode="numeric" maxLength={4} value={p.codeExploitation} onChange={(e) => setP({ ...p, codeExploitation: e.target.value.replace(/\D/g, "") })} />
            </Champ>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Champ label="Accident du travail (%)" aide="Taux notifié par la CNSS">
              <input inputMode="decimal" value={taux.at} onChange={(e) => setTaux({ ...taux, at: e.target.value })} />
            </Champ>
            <Champ label="TFP (%)" aide="2 % en général, 1 % industrie">
              <input inputMode="decimal" value={taux.tfp} onChange={(e) => setTaux({ ...taux, tfp: e.target.value })} />
            </Champ>
            <Champ label="FOPROLOS (%)">
              <input inputMode="decimal" value={taux.foprolos} onChange={(e) => setTaux({ ...taux, foprolos: e.target.value })} />
            </Champ>
          </div>
          <Champ label="Déclaration mensuelle à déposer avant le">
            <select value={p.echeanceMensuelle} onChange={(e) => setP({ ...p, echeanceMensuelle: Number(e.target.value) === 15 ? 15 : 28 })}>
              <option value={28}>28 du mois suivant (personne morale)</option>
              <option value={15}>15 du mois suivant (personne physique)</option>
            </select>
          </Champ>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOuvert(false)}>
              Annuler
            </Button>
            <Button type="submit" disabled={envoi}>
              Enregistrer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Marquer une déclaration déposée : date et référence du reçu. */
export function DialogueDepot({
  societeId,
  type,
  periode,
  titre,
  depot,
  ouvert,
  onOuvert,
  onEnregistre,
}: {
  societeId: string;
  type: Declaration["type"];
  periode: string;
  titre: string;
  depot: Declaration | undefined;
  ouvert: boolean;
  onOuvert: (o: boolean) => void;
  onEnregistre: () => void | Promise<void>;
}) {
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!ouvert) return;
    setDate(depot?.deposeeLe ?? new Date().toISOString().slice(0, 10));
    setReference(depot?.reference ?? "");
  }, [ouvert, depot]);

  async function agir(action: () => Promise<unknown>, message: string) {
    setEnvoi(true);
    try {
      await action();
      toast.success(message);
      onOuvert(false);
      await onEnregistre();
    } catch (err) {
      toast.error(messageErreur(err));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Dialog open={ouvert} onOpenChange={onOuvert}>
      <DialogContent className="pa-dlg">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void agir(() => paieApi.deposer(societeId, { type, periode, deposeeLe: date, reference }), "Déclaration marquée déposée");
          }}
        >
          <DialogHeader>
            <DialogTitle>{titre}</DialogTitle>
            <DialogDescription>Date du dépôt et référence du reçu, pour le suivi du cabinet.</DialogDescription>
          </DialogHeader>
          <Champ label="Déposée le">
            <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
          </Champ>
          <Champ label="Référence du reçu">
            <input value={reference} onChange={(e) => setReference(e.target.value)} />
          </Champ>
          <DialogFooter className="gap-2 sm:justify-between">
            {depot ? (
              <Button type="button" variant="ghost" className="text-destructive" disabled={envoi} onClick={() => void agir(() => paieApi.annulerDepot(societeId, type, periode), "Dépôt annulé")}>
                Annuler le dépôt
              </Button>
            ) : (
              <span />
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => onOuvert(false)}>
                Fermer
              </Button>
              <Button type="submit" disabled={envoi || !date}>
                Enregistrer
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------------------------------------------

/** Journal de paie du mois : l'écriture agrégée et équilibrée, à exporter vers Excel ou en PDF. */
export function DialogueJournal({
  titre,
  bulletins,
  ouvert,
  onOuvert,
  onPdf,
  nomFichier,
}: {
  titre: string;
  bulletins: DonneesBulletin[];
  ouvert: boolean;
  onOuvert: (o: boolean) => void;
  onPdf: () => void;
  nomFichier: string;
}) {
  const lignes = ecriturePaie(totaliser(bulletins.map((d) => d.bulletin)));
  const debit = lignes.reduce((s, l) => s + l.debit, 0);
  const credit = lignes.reduce((s, l) => s + l.credit, 0);
  return (
    <Dialog open={ouvert} onOpenChange={onOuvert}>
      <DialogContent className="pa-dlg max-w-2xl">
        <DialogHeader>
          <DialogTitle>Journal de paie · {titre}</DialogTitle>
          <DialogDescription>Écriture du mois, agrégée sur tous les salariés. Comptes proposés, à valider par l'expert-comptable.</DialogDescription>
        </DialogHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="py-1.5 font-semibold">Compte</th>
                <th className="py-1.5 font-semibold">Libellé</th>
                <th className="py-1.5 text-right font-semibold">Débit</th>
                <th className="py-1.5 text-right font-semibold">Crédit</th>
              </tr>
            </thead>
            <tbody>
              {lignes.map((l) => (
                <tr key={l.compte + l.libelle} className="border-b align-top">
                  <td className="py-1.5 pr-2 font-semibold">{l.compte}</td>
                  <td className="py-1.5 pr-2">{l.libelle}</td>
                  <td className="py-1.5 text-right">{l.debit ? enDinars(l.debit) : ""}</td>
                  <td className="py-1.5 text-right">{l.credit ? enDinars(l.credit) : ""}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold">
                <td className="py-1.5" colSpan={2}>
                  Total {debit === credit ? "(équilibrée)" : "(déséquilibrée)"}
                </td>
                <td className="py-1.5 text-right">{enDinars(debit)}</td>
                <td className="py-1.5 text-right">{enDinars(credit)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() =>
              void exportToXlsx(nomFichier, lignes, [
                { header: "Compte", value: (l) => l.compte },
                { header: "Libellé", value: (l) => l.libelle },
                { header: "Débit", value: (l) => l.debit / 1000 },
                { header: "Crédit", value: (l) => l.credit / 1000 },
              ], "Journal de paie")
            }
          >
            Exporter vers Excel
          </Button>
          <Button type="button" onClick={onPdf}>
            Journal et livre de paie PDF
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
