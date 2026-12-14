import { Fragment, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Download, Landmark, Merge, Search, Truck, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { fournisseurCite } from "@/lib/banque";
import { doublonsFactures } from "@/lib/facturesDoublons";
import { fournisseurCherche, paiementsARapprocher, regleAvantFacture, type PaiementBanque } from "@/lib/fournisseursCompte";
import { exporterEtatFournisseur } from "@/lib/fournisseursExport";
import { lignesEtat, recapFournisseurs, soldesFactures, type RecapFournisseur, type ReglementPrefill } from "@/lib/fournisseurs";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useFournisseurs, type ReglementInput } from "@/store/fournisseurs";
import type { EtatBanque, FusionFournisseur, ReglementFournisseur } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CarteSaisie, CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { GrandLivre, parDevise, type Forme, type GestesLivre } from "./Livre";
import { ImportEtat } from "./ImportEtat";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./fournisseurs.css";

type Filtre = "regler" | "banque";
type Carte = { t: "import" } | { t: "fusion"; source: string | null } | { t: "suppr"; r: ReglementFournisseur };

/** Deux écritures d'un même fournisseur regroupées par le suivi (les factures du stock ne sont pas modifiées), et les regroupements à défaire. */
function CarteFusion({
  source: depart,
  recap,
  fusions,
  onFermer,
  onFusionner,
  onSeparer,
}: {
  source: string | null;
  recap: RecapFournisseur[];
  fusions: FusionFournisseur[];
  onFermer: () => void;
  onFusionner: (source: string, cible: string) => Promise<void>;
  onSeparer: (source: string) => Promise<void>;
}) {
  const [source, setSource] = useState(depart ?? "");
  const [cible, setCible] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const nomDe = (cle: string) => recap.find((r) => r.cle === cle)?.nom ?? cle;
  const nom = nomDe(source);

  async function faire(action: () => Promise<void>, fermer: boolean) {
    setEnvoi(true);
    try {
      await action();
      if (fermer) onFermer();
    } catch {
      // Le store affiche l'erreur ; la carte reste ouverte.
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <CarteSaisie
      titre="Regrouper des fournisseurs"
      sous="Pour un fournisseur écrit de deux façons dans le stock. Les factures du stock ne changent pas : seul le suivi les regroupe, et le regroupement se défait."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Fermer
          </button>
          <button type="button" className="efq-b is-plein" disabled={!source || !cible || envoi} onClick={() => void faire(() => onFusionner(source, cible), true)}>
            <Merge aria-hidden="true" />
            {envoi ? "Regroupement…" : "Regrouper"}
          </button>
        </>
      }
    >
      {!depart && (
        <fieldset className="fo-radios">
          <legend>Le fournisseur écrit autrement</legend>
          {recap.map((r) => (
            <label key={r.cle}>
              <input type="radio" name="fo-source" checked={source === r.cle} onChange={() => (setSource(r.cle), cible === r.cle && setCible(""))} />
              <b>{r.nom}</b>
              <small>
                {r.nbFactures} facture{r.nbFactures > 1 ? "s" : ""}
              </small>
            </label>
          ))}
        </fieldset>
      )}
      {source && (
        <fieldset className="fo-radios">
          <legend>« {nom} » est le même fournisseur que</legend>
          {recap
            .filter((r) => r.cle !== source)
            .map((r) => (
              <label key={r.cle}>
                <input type="radio" name="fo-cible" checked={cible === r.cle} onChange={() => setCible(r.cle)} />
                <b>{r.nom}</b>
                <small>
                  {r.nbFactures} facture{r.nbFactures > 1 ? "s" : ""}, dû {parDevise(r.totaux, "solde")}
                </small>
              </label>
            ))}
        </fieldset>
      )}
      {fusions.length > 0 && (
        <section className="fo-fusions" aria-label="Regroupements en place">
          <h3>Déjà regroupés</h3>
          <ul>
            {fusions.map((f) => (
              <li key={f.cleSource}>
                <span>
                  « {f.nomSource} » compté avec <b>{nomDe(f.cleCible)}</b>
                </span>
                <button type="button" className="efq-lien" disabled={envoi} onClick={() => void faire(() => onSeparer(f.cleSource), false)}>
                  Séparer
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </CarteSaisie>
  );
}

/**
 * Les fournisseurs d'une société, « le compte » (docs/fournisseurs-compte.md) : une ligne par fournisseur avec ce qu'il a facturé, ce qui
 * est réglé et le solde dû ; un fournisseur s'ouvre sur place sur son grand-livre. Les paiements du relevé sans règlement attendent en tête
 * de leur fournisseur. `integre` : dans le dossier du client.
 */
export function ComptesFournisseurs({ integre = false }: { integre?: boolean }) {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { lectureSeule, canSeeSociete } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr")), [toutes, canSeeSociete]);

  const factures = useFournisseurs((s) => s.factures);
  const reglements = useFournisseurs((s) => s.reglements);
  const fusions = useFournisseurs((s) => s.fusions);
  const loading = useFournisseurs((s) => s.loading);
  const fetchEtat = useFournisseurs((s) => s.fetchEtat);
  const clear = useFournisseurs((s) => s.clear);
  const createReglement = useFournisseurs((s) => s.createReglement);
  const updateReglement = useFournisseurs((s) => s.updateReglement);
  const removeReglement = useFournisseurs((s) => s.removeReglement);
  const saveSuivi = useFournisseurs((s) => s.saveSuivi);
  const importerEtat = useFournisseurs((s) => s.importerEtat);
  const fusionner = useFournisseurs((s) => s.fusionner);
  const separer = useFournisseurs((s) => s.separer);

  const [aCharge, setACharge] = useState(false);
  const [banque, setBanque] = useState<EtatBanque | null>(null);
  // undefined : rien choisi encore (un fournisseur seul s'ouvre de lui-même) ; null : tout est fermé.
  const [ouvert, setOuvert] = useState<string | null | undefined>(undefined);
  const [forme, setForme] = useState<Forme | null>(null);
  const [filtre, setFiltre] = useState<Filtre | null>(null);
  const [q, setQ] = useState("");
  const [carte, setCarte] = useState<Carte | null>(null);

  useEffect(() => {
    let courant = true;
    setACharge(false);
    setOuvert(undefined);
    setForme(null);
    void fetchEtat(societeId)
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
      clear();
    };
  }, [societeId, fetchEtat, clear]);

  // Le relevé de la société, une seule requête : relu quand les règlements changent (un règlement rapproche un paiement).
  useEffect(() => {
    if (!societeId) return;
    let courant = true;
    api.get<EtatBanque>(`/banque?societeId=${societeId}`).then(
      (e) => courant && setBanque(e),
      () => courant && setBanque(null),
    );
    return () => {
      courant = false;
    };
  }, [societeId, reglements]);

  const recap = useMemo(() => recapFournisseurs(factures, reglements), [factures, reglements]);
  const soldes = useMemo(() => soldesFactures(factures, reglements), [factures, reglements]);
  const doublons = useMemo(() => new Set(doublonsFactures(factures.map((f) => ({ id: f.id, numero: f.numFacture, tiers: f.fournisseurCle }))).keys()), [factures]);
  const paiements = useMemo(() => (banque ? paiementsARapprocher(banque, recap) : { parFournisseur: new Map<string, PaiementBanque[]>(), sansFournisseur: [] }), [banque, recap]);
  const nbPaiements = [...paiements.parFournisseur.values()].reduce((n, l) => n + l.length, 0) + paiements.sansFournisseur.length;
  const nbARegler = factures.filter((f) => soldes.get(f.id)?.statut !== "reglee").length;
  const dus = useMemo(() => {
    const par = new Map<string, number>();
    for (const r of recap) for (const t of r.totaux) par.set(t.devise, (par.get(t.devise) ?? 0) + t.solde);
    return [...par.entries()].filter(([, v]) => Math.abs(v) > 0.0005).sort((a, b) => b[1] - a[1]);
  }, [recap]);

  const affiches = recap.filter((r) => {
    if (filtre === "regler" && !r.totaux.some((t) => t.solde > 0.0005)) return false;
    if (filtre === "banque" && !paiements.parFournisseur.has(r.cle)) return false;
    return fournisseurCherche(
      r.nom,
      factures.filter((f) => f.fournisseurCle === r.cle),
      q,
    );
  });
  // Un seul fournisseur : son compte s'ouvre directement.
  const actif = ouvert === undefined ? (recap.length === 1 ? recap[0].cle : null) : ouvert;
  const fourActif = recap.find((r) => r.cle === actif) ?? null;

  /** Ouvre un fournisseur sur place, éventuellement avec un formulaire de règlement. */
  function ouvrir(cle: string | null, f: Forme | null = null) {
    setOuvert(cle);
    setForme(f);
    if (cle) requestAnimationFrame(() => document.getElementById(`fo-${cle}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }

  // Arrivée depuis la banque (« Créer le règlement ») : le fournisseur cité dans le libellé s'ouvre avec le règlement prérempli.
  const prefillEntrant = (location.state as { prefill?: ReglementPrefill } | null)?.prefill;
  useEffect(() => {
    if (!prefillEntrant || loading || !aCharge) return;
    navigate(location.pathname, { replace: true, state: null });
    const trouve = fournisseurCite(prefillEntrant.libelle, recap) ?? (recap.length === 1 ? recap[0] : null);
    if (trouve) ouvrir(trouve.cle, { reglement: null, prefill: prefillEntrant });
    else if (recap.length > 0) toast.info("Aucun fournisseur n'est cité dans ce libellé : le paiement attend en tête de liste, choisissez le fournisseur payé.");
  }, [prefillEntrant, loading, aCharge, recap, navigate, location.pathname]);

  const g: GestesLivre = {
    societeId,
    lecture: lectureSeule,
    factures,
    reglements,
    soldes,
    doublons,
    onEnregistrer: async (data: ReglementInput, existant) => {
      if (existant) {
        await updateReglement(existant.id, data);
        toast.success("Règlement modifié");
      } else {
        await createReglement(data);
        toast.success("Règlement enregistré");
      }
      setForme(null);
    },
    onSupprimer: (r) => setCarte({ t: "suppr", r }),
    onSuivi: async (id, data) => {
      await saveSuivi(id, data);
      toast.success("Suivi enregistré");
    },
    onRegrouper: (cle) => setCarte({ t: "fusion", source: cle }),
  };

  const phrase = "Une ligne par fournisseur : ce qu'il a facturé, ce qui est réglé, ce qu'on lui doit. Cliquez-le : son grand-livre s'ouvre dessous.";
  const basculer = (f: Filtre) => setFiltre(filtre === f ? null : f);
  const totaux: TotalEntete[] =
    aCharge && recap.length === 0
      ? []
      : [
          { cle: "regler", valeur: nbARegler, libelle: nbARegler > 1 ? "factures à régler" : "facture à régler", alerte: nbARegler > 0, actif: filtre === "regler", onChoisir: () => basculer("regler") },
          { cle: "banque", valeur: nbPaiements, libelle: nbPaiements > 1 ? "paiements en banque à rapprocher" : "paiement en banque à rapprocher", alerte: nbPaiements > 0, actif: filtre === "banque", onChoisir: () => basculer("banque") },
          ...dus.slice(0, 3).map(([devise, v]) => ({ cle: `du-${devise}`, valeur: fmtMontant(v), libelle: `${devise} dus` })),
        ];

  const bouton = integre ? "efq-b is-petit" : "em-b";
  const outils = recap.length > 0 && (
    <>
      <label className={integre ? "ef5-cherche-sombre" : "tt-recherche"}>
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher un fournisseur</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Fournisseur ou n° de facture" />
      </label>
      {(filtre || q.trim()) && (
        <button type="button" className={integre ? "efq-lien" : "efq-lien-sombre"} onClick={() => (setFiltre(null), setQ(""))}>
          Tout afficher
        </button>
      )}
    </>
  );
  const actions = (
    <>
      {fourActif && (
        <button type="button" className={bouton} onClick={() => void exporterEtatFournisseur(fourActif.nom, lignesEtat(fourActif.cle, factures, reglements))}>
          <Download aria-hidden="true" />
          Excel
        </button>
      )}
      {!lectureSeule && (recap.length > 1 || fusions.length > 0) && (
        <button type="button" className={bouton} onClick={() => setCarte({ t: "fusion", source: null })}>
          <Merge aria-hidden="true" />
          Regrouper
        </button>
      )}
      {!lectureSeule && aCharge && (
        <button type="button" data-tour="page-primary-action" className={integre ? "efq-b is-petit is-plein" : "em-b is-plein"} onClick={() => setCarte({ t: "import" })}>
          <Upload aria-hidden="true" />
          Importer un état
        </button>
      )}
    </>
  );

  return (
    <div className={cn(!integre && "tt", "ef bq fo", integre && "is-integre")}>
      <div className={cn(!integre && "tt__large")}>
        {!integre && <CoinEtats retour={{ libelle: "Fournisseurs", to: "/fournisseurs" }} />}
        {integre ? (
          <>
            <header className="efu-tete is-integre" data-tour="page-identity">
              <div>
                <h3 className="ef-titre-integre">Fournisseurs</h3>
                <p>{phrase}</p>
              </div>
              <span className="efu-tete__actions">{actions}</span>
            </header>
            {recap.length > 0 && (
              <div className="ef5-filtres" data-tour="page-recherche">
                {totaux
                  .filter((t) => t.onChoisir && t.valeur)
                  .map((t) => (
                    <button key={t.cle} type="button" className="efq-b is-petit" aria-pressed={t.actif ?? undefined} onClick={t.onChoisir}>
                      {t.valeur} {t.libelle}
                    </button>
                  ))}
                {outils}
              </div>
            )}
          </>
        ) : (
          <EnteteModule
            dataTour="page-identity"
            surtitre={`${societe?.code ? `${societe.code}, ` : ""}fournisseurs`}
            titre={
              autres.length > 1 ? (
                <MenuEtats
                  libelle="Changer de société"
                  texte={societe?.raisonSociale ?? "Société"}
                  icone={ChevronDown}
                  inverse
                  choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/fournisseurs/${s.id}`) }))}
                />
              ) : (
                (societe?.raisonSociale ?? "Fournisseurs")
              )
            }
            titreReplie={societe?.raisonSociale ?? "Fournisseurs"}
            phrase={phrase}
            libelleTotaux="Ce qu'il reste à faire"
            chargement={!aCharge}
            totaux={totaux}
            tours={{ outils: "page-recherche", actions: "fournisseurs-actions" }}
            outils={outils || undefined}
            actions={actions}
          />
        )}

        {!aCharge ? (
          <p className={cn("bq-attente", !integre && "is-sombre")}>Les comptes fournisseurs arrivent sur la table…</p>
        ) : recap.length === 0 ? (
          <div className="bq-vide">
            <Truck aria-hidden="true" />
            <h2>Aucune facture d'achat</h2>
            <p>Les fournisseurs viennent des achats saisis dans le Stock : chaque facture d'achat y crée son fournisseur. Vous pouvez aussi importer un état fournisseur déjà tenu en Excel.</p>
            {!lectureSeule && (
              <button type="button" className="efq-b is-plein" onClick={() => setCarte({ t: "import" })}>
                <Upload aria-hidden="true" />
                Importer un état
              </button>
            )}
          </div>
        ) : (
          <>
            {paiements.sansFournisseur.length > 0 && (
              <section className="fo-sans" aria-labelledby="fo-sans-titre">
                <h2 id="fo-sans-titre">
                  <Landmark aria-hidden="true" />
                  {paiements.sansFournisseur.length} paiement{paiements.sansFournisseur.length > 1 ? "s" : ""} en banque sans fournisseur reconnu
                </h2>
                <ul>
                  {paiements.sansFournisseur.map((p) => (
                    <li key={p.mouvement.id}>
                      <span>
                        <b>
                          {fmtMontant(p.mouvement.debit)} {p.prefill.devise}
                        </b>{" "}
                        le {formatDate(p.mouvement.dateOp)}, « {p.prefill.libelle || "sans libellé"} »
                      </span>
                      {!lectureSeule && (
                        <MenuEtats
                          libelle={`Choisir le fournisseur payé le ${formatDate(p.mouvement.dateOp)}`}
                          texte="Choisir le fournisseur"
                          icone={ChevronDown}
                          inverse
                          choix={recap.map((r) => ({ libelle: r.nom, icone: ArrowRight, onChoisir: () => ouvrir(r.cle, { reglement: null, prefill: p.prefill }) }))}
                        />
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="fo-feuille-comptes" aria-label="Comptes fournisseurs" data-tour="fournisseurs-summary">
              {affiches.length === 0 ? (
                <p className="efq-doux bq-feuille__vide">Aucun fournisseur ne répond au filtre.</p>
              ) : (
                <ul className="fo-comptes">
                  {affiches.map((r) => {
                    const o = actif === r.cle;
                    const enBanque = paiements.parFournisseur.get(r.cle) ?? [];
                    const siennes = factures.filter((f) => f.fournisseurCle === r.cle);
                    const aVerifier = siennes.some((f) => doublons.has(f.id)) || reglements.some((x) => x.fournisseurCle === r.cle && regleAvantFacture(x, factures));
                    const solde = r.totaux.every((t) => Math.abs(t.solde) < 0.0005);
                    return (
                      <li key={r.cle} id={`fo-${r.cle}`} className={cn("fo-compte", o && "is-ouvert")}>
                        <div className="fo-ligne">
                          <h3>
                            <button type="button" aria-expanded={o} aria-controls={`fo-livre-${r.cle}`} onClick={() => ouvrir(o ? null : r.cle)}>
                              {r.nom}
                            </button>
                          </h3>
                          <small className="fo-ligne__n">
                            {r.nbFactures} facture{r.nbFactures > 1 ? "s" : ""}
                            {r.nbImpayees > 0 ? `, ${r.nbImpayees} à régler` : ""}
                          </small>
                          <dl className="fo-ligne__mt">
                            <div>
                              <dt>Facturé</dt>
                              <dd>{parDevise(r.totaux, "facture")}</dd>
                            </div>
                            <div>
                              <dt>Réglé</dt>
                              <dd>{parDevise(r.totaux, "regle")}</dd>
                            </div>
                            <div className="is-fort">
                              <dt>Solde dû</dt>
                              <dd>{parDevise(r.totaux, "solde")}</dd>
                            </div>
                          </dl>
                          <span className="fo-ligne__marques">
                            {enBanque.length > 0 && (
                              <span className="efq-ton is-bleu">
                                <Landmark aria-hidden="true" />
                                {enBanque.length} en banque
                              </span>
                            )}
                            {aVerifier && (
                              <span className="efq-ton is-ambre">
                                <AlertTriangle aria-hidden="true" />À vérifier
                              </span>
                            )}
                            {solde && <span className="efq-ton is-vert">Soldé</span>}
                          </span>
                          <ChevronDown className="fo-fleche" aria-hidden="true" />
                        </div>
                        {o && (
                          <div id={`fo-livre-${r.cle}`} className="fo-ouvert">
                            <GrandLivre four={r} paiements={enBanque} forme={forme} setForme={setForme} g={g} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {dus.length > 0 && (
                <footer className="bq-pied">
                  {dus.map(([devise, v], i) => (
                    <Fragment key={devise}>
                      <span>{i === 0 ? "Dû aux fournisseurs" : ""}</span>
                      <b>
                        {fmtMontant(v)} {devise}
                      </b>
                    </Fragment>
                  ))}
                </footer>
              )}
            </section>
          </>
        )}
      </div>

      {carte?.t === "import" && <ImportEtat societeId={societeId} factures={factures} onFermer={() => setCarte(null)} onImporter={importerEtat} />}
      {carte?.t === "fusion" && (
        <CarteFusion
          source={carte.source}
          recap={recap}
          fusions={fusions}
          onFermer={() => setCarte(null)}
          onFusionner={async (source, cible) => {
            await fusionner(societeId, source, cible);
            toast.success("Fournisseurs regroupés");
            ouvrir(cible);
          }}
          onSeparer={async (source) => {
            await separer(societeId, source);
            toast.success("Regroupement défait");
          }}
        />
      )}
      {carte?.t === "suppr" && (
        <Confirmer
          titre={`Supprimer le règlement du ${carte.r.date ? formatDate(carte.r.date) : "sans date"} ?`}
          texte={`${fmtMontant(carte.r.vire)} ${carte.r.devise} viré${carte.r.mouvementBancaireId ? ", rapproché d'une ligne du relevé qui redeviendra à rapprocher" : ""}. Les factures qu'il couvrait redeviennent à régler.`}
          action="Supprimer le règlement"
          onFermer={() => setCarte(null)}
          onOui={async () => {
            await removeReglement(carte.r.id);
            toast.success("Règlement supprimé");
          }}
        />
      )}
    </div>
  );
}
