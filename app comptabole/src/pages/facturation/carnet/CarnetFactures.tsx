import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { FileKey2, Network, Search, Send, Settings2 } from "lucide-react";
import { exportRows, type ExportFormat } from "@/lib/export";
import { estEnRetard, formatTnd, imprimerFacture } from "@/lib/facturation";
import { cherche, compteurs, garde, nomMois, parMois, type FiltreCarnet } from "@/lib/facturationCarnet";
import { telechargerFacturePdf } from "@/lib/facturePdf";
import { printTable } from "@/lib/print";
import { cn, formatDate } from "@/lib/utils";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useFacturation, type FactureInput } from "@/store/facturation";
import { FACTURE_STATUT_LABELS, type Facture } from "@/types";
import { ChoixListe } from "@/components/layout/tapis/ChoixListe";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { etapesMiseEnRoute } from "../miseEnRoute";
import { REGLAGES_EI_VISIBLES, reglageMasque } from "../reglagesVisibles";
import { FactureOuverte, type GestesFacture } from "./Facture";
import { MiseEnRoute, type Reglage } from "./MiseEnRoute";
import { ReglageCabinet } from "./Reglages";
import { Saisie, type ModeSaisie } from "./Saisie";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "@/pages/bordereaux/liasse/liasse.css";
import "./carnet.css";

const LIBELLE_EI: Record<string, string> = { prete: "Préparée", signee: "Signée", deposee: "Déposée", validee: "Validée", rejetee: "Rejetée" };
const libelleEi = (f: Facture) => (f.einvoice ? (LIBELLE_EI[f.einvoice.statut] ?? f.einvoice.statut) : "Non préparée");
const statutTexte = (f: Facture) => (f.statut === "emise" && estEnRetard(f) ? "En retard" : FACTURE_STATUT_LABELS[f.statut]);
const COLONNES = [
  { header: "Client", value: (f: Facture) => f.societeNom },
  { header: "N°", value: (f: Facture) => f.numero },
  { header: "Émission", value: (f: Facture) => f.dateEmission },
  { header: "Échéance", value: (f: Facture) => f.echeance ?? "" },
  { header: "Total HT", value: (f: Facture) => f.totalHt.toFixed(3) },
  { header: "TVA", value: (f: Facture) => f.tva.toFixed(3) },
  { header: "Timbre fiscal", value: (f: Facture) => f.timbre.toFixed(3) },
  { header: "Net à payer", value: (f: Facture) => f.netAPayer.toFixed(3) },
  { header: "Statut", value: statutTexte },
  { header: "Signature", value: (f: Facture) => (f.signeeLe ? "Signée" : "Non signée") },
  { header: "Facture électronique", value: libelleEi },
];

type Lot = "signer" | "deposer";
type Onglet = "toutes" | "encaisser" | "retard" | "payees" | "annulees";

const TOUS = "tous";
const ONGLETS: { cle: Onglet; libelle: string; garde: (f: Facture) => boolean }[] = [
  { cle: "toutes", libelle: "Toutes", garde: () => true },
  { cle: "encaisser", libelle: "À encaisser", garde: (f) => f.statut === "emise" },
  { cle: "retard", libelle: "En retard", garde: (f) => estEnRetard(f) },
  { cle: "payees", libelle: "Payées", garde: (f) => f.statut === "payee" },
  { cle: "annulees", libelle: "Annulées", garde: (f) => f.statut === "annulee" },
];
const pluriel = (n: number) => `${n} facture${n > 1 ? "s" : ""}`;
/** Somme des nets à payer ; les annulées ne comptent que dans leur propre onglet. */
const somme = (fs: Facture[], annulees = false) => Math.round(fs.filter((f) => annulees || f.statut !== "annulee").reduce((t, f) => t + f.netAPayer, 0) * 1000) / 1000;
const jjmm = (iso: string) => formatDate(iso).slice(0, 5);
const joursDepuis = (iso: string) => Math.max(1, Math.round((Date.now() - new Date(`${iso}T12:00:00`).getTime()) / 86400000));

/** État d'une ligne : le même repère à point coloré que les bordereaux. */
function etatLigne(f: Facture): { ton: string; texte: string } {
  if (f.statut === "annulee") return { ton: "", texte: "Annulée" };
  if (f.statut === "payee") return { ton: "is-vert", texte: f.payeLe ? `Payée le ${jjmm(f.payeLe)}` : "Payée" };
  if (estEnRetard(f) && f.echeance) return { ton: "is-ambre", texte: `${joursDepuis(f.echeance)} j de retard` };
  return { ton: "", texte: f.echeance ? `Échéance le ${jjmm(f.echeance)}` : "À encaisser" };
}

/**
 * Facturation du cabinet (docs/facturation-carnet.md), présentée comme les bordereaux : carte d'en-tête, états en onglets, filtres et
 * mois, lignes par mois d'émission ; une ligne s'ouvre sur place sur la facture telle qu'elle sort. La saisie est un écran à part.
 */
export function CarnetFactures() {
  const list = useFacturation((s) => s.list);
  const loading = useFacturation((s) => s.loading);
  const fetchList = useFacturation((s) => s.fetchList);
  const create = useFacturation((s) => s.create);
  const modifier = useFacturation((s) => s.modifier);
  const update = useFacturation((s) => s.update);
  const cabinet = useFacturation((s) => s.cabinet);
  const fetchCabinet = useFacturation((s) => s.fetchCabinet);
  const signature = useFacturation((s) => s.signature);
  const fetchSignature = useFacturation((s) => s.fetchSignature);
  const ttn = useFacturation((s) => s.ttn);
  const fetchTtn = useFacturation((s) => s.fetchTtn);
  const testerTtn = useFacturation((s) => s.testerTtn);
  const signer = useFacturation((s) => s.signer);
  const deposer = useFacturation((s) => s.deposer);
  const societeActive = useSocieteActive();

  const [aCharge, setACharge] = useState(false);
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<FiltreCarnet | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("toutes");
  const [choixMois, setChoixMois] = useState(TOUS);
  // La saisie est un écran à part, porté par l'adresse : la flèche du haut ramène à la liste.
  const [params, setParams] = useSearchParams();
  const saisie = params.get("saisie");
  const source = list.find((f) => f.id === saisie) ?? null;
  const modeSaisie: ModeSaisie = source ? "copie" : "nouvelle";
  const fermerSaisie = () => setParams({}, { replace: true });
  const [route, setRoute] = useState(false);
  const [reglage, setReglage] = useState<Reglage | null>(null);
  const [essai, setEssai] = useState(false);
  const [aAnnuler, setAAnnuler] = useState<Facture | null>(null);
  const [lot, setLot] = useState<Lot | null>(null);
  const [lotEnCours, setLotEnCours] = useState(false);

  useEffect(() => {
    let courant = true;
    void fetchList()
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    fetchCabinet().catch(() => undefined);
    // Certificat et accès TTN : la mise en route et le geste suivant des factures en dépendent.
    fetchSignature().catch(() => undefined);
    fetchTtn().catch(() => undefined);
    return () => {
      courant = false;
    };
  }, [fetchList, fetchCabinet, fetchSignature, fetchTtn]);

  const portee = useMemo(() => (societeActive ? list.filter((f) => f.societeId === societeActive.id) : list), [list, societeActive]);
  const tousMois = useMemo(() => parMois(portee), [portee]);
  // Un mois absent de la société choisie ne reste pas sélectionné.
  const moisChoisi = tousMois.some((m) => m.mois === choixMois) ? choixMois : null;
  const duMois = useMemo(() => (moisChoisi === null ? portee : portee.filter((f) => f.dateEmission.startsWith(moisChoisi))), [portee, moisChoisi]);
  const c = useMemo(() => compteurs(duMois), [duMois]);
  const deLOnglet = ONGLETS.find((o) => o.cle === onglet)!.garde;
  const affichees = useMemo(() => duMois.filter((f) => deLOnglet(f) && garde(f, filtre) && cherche(f, q)), [duMois, deLOnglet, filtre, q]);
  const mois = useMemo(() => parMois(affichees), [affichees]);
  const toutesEtapes = useMemo(() => etapesMiseEnRoute({ cabinet, signature, ttn }), [cabinet, signature, ttn]);
  // Certificat, accès TTN et essai de connexion masqués (reglagesVisibles.ts) : seule l'identité du cabinet reste, et le bandeau
  // ne s'affiche que si elle est à compléter.
  const etapes = REGLAGES_EI_VISIBLES ? toutesEtapes : toutesEtapes.filter((e) => e.id === "identite");
  // Bandeau de mise en route masqué tant que la signature et TTN sont cachés (l'identité reste dans Réglages).
  const bandeauVisible = REGLAGES_EI_VISIBLES;
  const numeros = useMemo(() => list.map((f) => f.numero), [list]);
  const ciblesLot = (type: Lot) => affichees.filter((f) => f.statut !== "annulee" && f.einvoice?.statut === (type === "signer" ? "prete" : "signee"));

  /** Ouvre un réglage dans la mise en route et y mène. */
  function ouvrirReglage(r: Reglage | null) {
    if (reglageMasque(r)) {
      toast.info("La signature électronique et le dépôt chez TTN seront bientôt disponibles.");
      return;
    }
    setReglage(r);
    if (r) {
      setRoute(true);
      requestAnimationFrame(() => document.getElementById("fa-route")?.scrollIntoView({ block: "start", behavior: "smooth" }));
    }
  }

  async function tester() {
    setEssai(true);
    try {
      await testerTtn();
      toast.success("Connexion TTN réussie");
    } catch {
      // Message déjà affiché ; l'échec est mémorisé côté serveur et relu ci-dessous.
    } finally {
      await fetchTtn().catch(() => undefined);
      setEssai(false);
    }
  }

  async function executerLot(type: Lot) {
    const cibles = ciblesLot(type);
    if (type === "signer" && !signature?.deverrouille) {
      toast.error("La signature est verrouillée : déverrouillez-la d'abord.");
      return ouvrirReglage("signature");
    }
    if (type === "deposer" && !ttn?.connexion) {
      toast.error("Enregistrez d'abord les accès TTN.");
      return ouvrirReglage("ttn");
    }
    setLotEnCours(true);
    let ok = 0;
    const echecs: string[] = [];
    for (const f of cibles) {
      try {
        await (type === "signer" ? signer(f.id) : deposer(f.id));
        ok++;
      } catch {
        echecs.push(f.numero); // le magasin a déjà dit pourquoi
      }
    }
    setLotEnCours(false);
    if (ok) toast.success(`${ok} facture${ok > 1 ? "s" : ""} ${type === "signer" ? "signée" : "déposée"}${ok > 1 ? "s" : ""}${type === "deposer" ? " chez TTN" : ""}`);
    if (echecs.length) toast.error(`${echecs.length} en échec : ${echecs.join(", ")}`);
  }

  async function telechargerPdf(f: Facture) {
    try {
      await telechargerFacturePdf(f, cabinet);
      toast.success(`PDF de la facture ${f.numero} téléchargé`);
    } catch {
      toast.error(`Le PDF de la facture ${f.numero} n'a pas pu être généré`);
    }
  }

  function exporter(format: ExportFormat) {
    if (!affichees.length) return void toast.error("Rien à exporter");
    exportRows("Factures", affichees, COLONNES, format);
    toast.success("Export Excel généré");
  }

  function imprimerListe() {
    if (!affichees.length) return void toast.error("Rien à imprimer");
    printTable({
      title: "Carnet des factures",
      subtitle: [societeActive?.raisonSociale, q && `Recherche : « ${q} »`].filter(Boolean).join(", ") || undefined,
      columns: [
        { header: "Client", value: (f: Facture) => f.societeNom },
        { header: "N°", value: (f: Facture) => f.numero },
        { header: "Émission", value: (f: Facture) => formatDate(f.dateEmission) },
        { header: "Échéance", value: (f: Facture) => (f.echeance ? formatDate(f.echeance) : "") },
        { header: "Net à payer", value: (f: Facture) => formatTnd(f.netAPayer), align: "right" as const },
        { header: "Statut", value: statutTexte },
        { header: "Facture électronique", value: libelleEi },
      ],
      rows: affichees,
    });
  }

  async function enregistrerNouvelle(data: FactureInput) {
    const f = await create(data);
    toast.success(`Facture ${f.numero} émise`);
    toutAfficher();
    setOuvert(f.id);
  }

  const g: GestesFacture = {
    numeros,
    onModifier: async (f, data) => {
      const m = await modifier(f.id, data);
      toast.success(f.einvoice?.statut === "prete" ? `Facture ${m.numero} enregistrée : régénérez son message avant de la signer` : `Facture ${m.numero} enregistrée`);
    },
    onDupliquer: (f) => setParams({ saisie: f.id }),
    onPayer: async (f) => {
      try {
        await update(f.id, { statut: f.statut === "payee" ? "emise" : "payee" });
        toast.success(f.statut === "payee" ? `Paiement retiré de la facture ${f.numero}` : `Facture ${f.numero} payée`, {
          action: { label: "Annuler", onClick: () => void update(f.id, { statut: f.statut }) },
        });
      } catch {
        // Message déjà affiché par le magasin.
      }
    },
    onSignerPapier: async (f) => {
      try {
        await update(f.id, { signee: !f.signeeLe });
        toast.success(f.signeeLe ? `Signature papier retirée de la facture ${f.numero}` : `Facture ${f.numero} marquée signée (papier)`);
      } catch {
        // Message déjà affiché par le magasin.
      }
    },
    onAnnuler: setAAnnuler,
    onImprimer: (f) => {
      if (!imprimerFacture(f, cabinet)) toast.error("Autorisez les fenêtres pop-up pour imprimer la facture");
    },
    onPdf: telechargerPdf,
    onReglage: ouvrirReglage,
  };

  const basculer = (f: FiltreCarnet) => setFiltre(filtre === f ? null : f);
  function toutAfficher() {
    setOnglet("toutes");
    setFiltre(null);
    setChoixMois(TOUS);
    setQ("");
  }
  // Dépôt chez TTN pas encore ouvert : ses deux filtres ne paraissent que s'ils comptent quelque chose.
  const gestes = [
    { cle: "signer" as const, libelle: "À préparer ou signer", n: c.signer, visible: true },
    { cle: "deposer" as const, libelle: "À déposer chez TTN", n: c.deposer, visible: REGLAGES_EI_VISIBLES || c.deposer > 0 },
    { cle: "rejetees" as const, libelle: "Rejetées par TTN", n: c.rejetees, visible: REGLAGES_EI_VISIBLES || c.rejetees > 0 },
  ].filter((x) => x.visible);

  const nbLot = filtre === "signer" ? ciblesLot("signer").length : filtre === "deposer" ? ciblesLot("deposer").length : 0;

  if (saisie === "nouveau" || source)
    return (
      <div className="tt ef bq bo fa">
        <div className="tt__large">
          <CoinEtats retour={{ libelle: "Facturation", to: "/facturation" }} precedent="Facturation" />
          <Saisie
            key={saisie}
            mode={modeSaisie}
            source={source}
            societeParDefaut={societeActive?.id}
            numeros={numeros}
            onEnregistrer={enregistrerNouvelle}
            onFermer={fermerSaisie}
          />
        </div>
      </div>
    );

  return (
    <div className="tt ef bq bo fa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="bo-haut" data-tour="page-identity">
          <div className="bo-haut__titre">
            <h1>Facturation</h1>
            <p>
              {societeActive ? societeActive.raisonSociale : "Honoraires du cabinet"}
              {aCharge && ` · ${formatTnd(c.aEncaisser)} TND à encaisser`}
            </p>
          </div>
          <label className="tt-recherche bo-haut__recherche" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une facture</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, client, prestation" />
          </label>
          <span className="bo-haut__sep" aria-hidden="true" />
          <div className="bo-haut__gestes" data-tour="facturation-actions">
            {REGLAGES_EI_VISIBLES ? (
              <MenuEtats
                classe="bo-b"
                libelle="Réglages de la facture électronique"
                texte="Réglages"
                icone={Settings2}
                choix={[
                  { libelle: "Identité du cabinet", icone: Settings2, onChoisir: () => ouvrirReglage("cabinet") },
                  { libelle: "Certificat de signature", icone: FileKey2, onChoisir: () => ouvrirReglage("signature") },
                  { libelle: "Accès TTN (El Fatoora)", icone: Network, onChoisir: () => ouvrirReglage("ttn") },
                ]}
              />
            ) : (
              <button type="button" className="bo-b" aria-expanded={reglage === "cabinet"} onClick={() => ouvrirReglage(reglage === "cabinet" ? null : "cabinet")}>
                Identité et cachet
              </button>
            )}
            <button type="button" className="bo-b" aria-label="Exporter en Excel" disabled={!affichees.length} onClick={() => exporter("xlsx")}>
              <span className="bo-court">Excel</span>
              <span className="bo-long">Exporter en Excel</span>
            </button>
            <button type="button" className="bo-b" aria-label="Imprimer la liste" disabled={!affichees.length} onClick={imprimerListe}>
              <span className="bo-court">Imprimer</span>
              <span className="bo-long">Imprimer la liste</span>
            </button>
            <button type="button" data-tour="page-primary-action" className="bo-b is-plein" onClick={() => setParams({ saisie: "nouveau" })}>
              Nouvelle facture
            </button>
          </div>
        </header>

        {/* Sans le bandeau, l'identité du cabinet s'ouvre seule à la demande. */}
        {!bandeauVisible && reglage === "cabinet" && (
          <section id="fa-route" className="fa-route is-seul" aria-label="Réglage du cabinet">
            <ReglageCabinet onFermer={() => setReglage(null)} />
          </section>
        )}

        {bandeauVisible && <MiseEnRoute etapes={etapes} ouverte={route} onOuvrir={setRoute} reglage={reglage} onReglage={ouvrirReglage} essai={essai} onTester={() => void tester()} />}

        {nbLot > 0 && (
          <p className="fa-lot">
            <span>
              {nbLot} facture{nbLot > 1 ? "s" : ""} {filtre === "signer" ? `préparée${nbLot > 1 ? "s" : ""}, à signer` : `signée${nbLot > 1 ? "s" : ""}, à déposer chez TTN`} dans ce filtre.
            </span>
            <button type="button" className="efq-b is-petit is-plein" disabled={lotEnCours} onClick={() => setLot(filtre as Lot)}>
              <Send aria-hidden="true" />
              {lotEnCours ? "En cours…" : filtre === "signer" ? `Signer les ${nbLot}` : `Déposer les ${nbLot}`}
            </button>
          </p>
        )}

        <div className="bo-carte">
          <div>
            <div className="bo-onglets" role="group" aria-label="État des factures">
              {ONGLETS.map((o) => {
                const fs = duMois.filter(o.garde);
                return (
                  <button key={o.cle} type="button" className="bo-onglet" aria-pressed={onglet === o.cle} onClick={() => setOnglet(onglet === o.cle ? "toutes" : o.cle)}>
                    <b>{o.libelle}</b>
                    <em>
                      {formatTnd(somme(fs, o.cle === "annulees"))} <i>TND</i>
                    </em>
                    <small>{pluriel(fs.length)}</small>
                  </button>
                );
              })}
            </div>
            <div className="bo-outils">
              <div className="bo-filtres" role="group" aria-label="Facture électronique">
                <button type="button" aria-pressed={!filtre} onClick={() => setFiltre(null)}>
                  Toutes
                </button>
                {gestes.map((x) => (
                  <button key={x.cle} type="button" aria-pressed={filtre === x.cle} onClick={() => basculer(x.cle)}>
                    {x.libelle} ({x.n})
                  </button>
                ))}
              </div>
              <ChoixListe
                nom="Mois"
                className="bo-mois-choix"
                valeur={moisChoisi ?? TOUS}
                onChoisir={setChoixMois}
                options={[
                  { valeur: TOUS, libelle: "Tous les mois", detail: pluriel(portee.length) },
                  ...tousMois.map((m) => ({ valeur: m.mois, libelle: nomMois(m.mois), detail: `${m.factures.length} · ${formatTnd(m.total)}` })),
                ]}
              />
            </div>
          </div>

          <div>
            {!aCharge && loading ? (
              <p className="bo-vide">Les factures arrivent…</p>
            ) : portee.length === 0 ? (
              <p className="bo-vide">Aucune facture.</p>
            ) : mois.length === 0 ? (
              <p className="bo-vide">
                Aucune facture ne répond.{" "}
                <button type="button" className="bo-b" onClick={toutAfficher}>
                  Tout afficher
                </button>
              </p>
            ) : (
              mois.map((m) => (
                <section key={m.mois} aria-labelledby={`fa-m-${m.mois}`}>
                  <div className="bo-mois">
                    <h2 id={`fa-m-${m.mois}`}>{nomMois(m.mois)}</h2>
                    <span>
                      {pluriel(m.factures.length)} · {formatTnd(m.total)} TND
                    </span>
                  </div>
                  <ol className="bo-liste">
                    {m.factures.map((f) => {
                      const o = ouvert === f.id;
                      const autres = f.lignes.length - 1;
                      const etat = etatLigne(f);
                      return (
                        <li key={f.id} className={cn("bo-ligne", o && "is-ouvert", f.statut === "annulee" && "is-annulee")}>
                          <div className="bo-ligne__tete">
                            <span className="bo-date" aria-hidden="true">
                              {jjmm(f.dateEmission)}
                            </span>
                            <h3>{f.numero}</h3>
                            <div className="bo-qui">
                              <b>{f.societeNom}</b>
                              <small>
                                <span className="bo-date-tel">{jjmm(f.dateEmission)} · </span>
                                {f.lignes[0]?.description ?? "Sans prestation"}
                                {autres > 0 ? ` et ${autres} autre${autres > 1 ? "s" : ""}` : ""}
                                {f.einvoice ? ` · El Fatoora : ${libelleEi(f)}` : ""}
                              </small>
                            </div>
                            <span className="bo-mt">
                              {formatTnd(f.netAPayer)} <i>TND</i>
                            </span>
                            <span className={cn("bo-etat", etat.ton)}>{etat.texte}</span>
                            {/* Facture ouverte : ses gestes sont au pied de la feuille, jamais en double. */}
                            <span className="bo-gestes">
                              {!o && f.statut === "emise" && (
                                <button type="button" className="bo-b is-petit is-action" aria-label={`Marquer payée la facture ${f.numero}`} onClick={() => void g.onPayer(f)}>
                                  Marquer payée
                                </button>
                              )}
                              {!o && (
                                <button type="button" className="bo-b is-petit" aria-label={`PDF de la facture ${f.numero}`} onClick={() => void telechargerPdf(f)}>
                                  PDF
                                </button>
                              )}
                              <button type="button" className="bo-b is-petit bo-ouvrir" aria-label={`Facture ${f.numero}, ${f.societeNom} : ${o ? "fermer" : "ouvrir"}`} aria-expanded={o} aria-controls={`fa-f-${f.id}`} onClick={() => setOuvert(o ? null : f.id)}>
                                {o ? "Fermer" : "Ouvrir"}
                              </button>
                            </span>
                          </div>
                          {o && (
                            <div id={`fa-f-${f.id}`} className="bo-ligne__corps fa-detail">
                              <FactureOuverte f={f} g={g} />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))
            )}
          </div>
        </div>
      </div>

      {aAnnuler && (
        <Confirmer
          titre={`Annuler la facture ${aAnnuler.numero} ?`}
          texte={`Elle reste dans le carnet, barrée « Annulée », et sort des montants à encaisser (${formatTnd(aAnnuler.netAPayer)} TND). Son n° n'est pas réutilisé et elle ne pourra plus être modifiée.`}
          action="Annuler la facture"
          onFermer={() => setAAnnuler(null)}
          onOui={async () => {
            await update(aAnnuler.id, { statut: "annulee" });
            toast.success(`Facture ${aAnnuler.numero} annulée`);
          }}
        />
      )}
      {lot && (
        <Confirmer
          titre={lot === "signer" ? `Signer ${nbLot} facture${nbLot > 1 ? "s" : ""} ?` : `Déposer ${nbLot} facture${nbLot > 1 ? "s" : ""} chez TTN (${ttn?.connexion?.environnement === "reel" ? "RÉEL" : "test"}) ?`}
          texte={
            lot === "signer"
              ? "Elles sont signées une à une avec le certificat du cabinet. Signées, elles ne peuvent plus être modifiées, régénérées ni annulées ici."
              : ttn?.connexion?.environnement === "reel"
                ? "Environnement RÉEL : le dépôt est définitif. Déposées, elles ne peuvent plus être modifiées ni annulées ici."
                : "Environnement de TEST : elles partent au service de test de TTN et ne peuvent plus être modifiées ici."
          }
          action={lot === "signer" ? "Signer" : "Déposer"}
          onFermer={() => setLot(null)}
          onOui={() => executerLot(lot)}
        />
      )}
    </div>
  );
}
