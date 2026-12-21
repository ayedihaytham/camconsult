import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown, Download, FileKey2, FileSpreadsheet, FileText, Network, Plus, Printer, Search, Send, Settings2 } from "lucide-react";
import { exportRows, type ExportFormat } from "@/lib/export";
import { estEnRetard, formatTnd, imprimerFacture } from "@/lib/facturation";
import { cherche, compteurs, garde, numeroCourt, nomMois, parMois, type FiltreCarnet } from "@/lib/facturationCarnet";
import { telechargerFacturePdf } from "@/lib/facturePdf";
import { printTable } from "@/lib/print";
import { cn, formatDate } from "@/lib/utils";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useFacturation, type FactureInput } from "@/store/facturation";
import { FACTURE_STATUT_LABELS, type Facture } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { etapesMiseEnRoute } from "../miseEnRoute";
import { REGLAGES_EI_VISIBLES, reglageMasque } from "../reglagesVisibles";
import { Chaine, FactureOuverte, Tampon, type GestesFacture } from "./Facture";
import { MiseEnRoute, type Reglage } from "./MiseEnRoute";
import { moisDeLaPage, useCarnetPagine } from "./pagination";
import { PagesRegistre } from "@/components/layout/tapis/RegistreSocietes";
import { Saisie, type ModeSaisie } from "./Saisie";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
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

/**
 * Facturation du cabinet, « le carnet à souches » (docs/facturation-carnet.md) : les factures par mois d'émission, une souche par facture
 * dans l'ordre des n° ; une souche s'ouvre sur place sur la facture telle qu'elle sort, sa chaîne TTN et le geste qui l'attend.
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
  const [saisie, setSaisie] = useState<{ mode: ModeSaisie; source: Facture | null } | null>(null);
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
  const c = useMemo(() => compteurs(portee), [portee]);
  const affichees = useMemo(() => portee.filter((f) => garde(f, filtre) && cherche(f, q)), [portee, filtre, q]);
  const mois = useMemo(() => parMois(affichees), [affichees]);
  // Écran fixe : le carnet se pagine à la hauteur de la fenêtre (pagination.ts) ; sinon tout le carnet s'affiche.
  const { ref: refCarnet, parPage, page: pageCarnet, setPage: setPageCarnet } = useCarnetPagine(`${filtre ?? ""}|${q}|${societeActive?.id ?? ""}|${affichees.length}`);
  const pagine = useMemo(() => moisDeLaPage(mois, parPage, pageCarnet), [mois, parPage, pageCarnet]);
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
    setFiltre(null);
    setOuvert(f.id);
  }

  const g: GestesFacture = {
    numeros,
    onModifier: async (f, data) => {
      const m = await modifier(f.id, data);
      toast.success(f.einvoice?.statut === "prete" ? `Facture ${m.numero} enregistrée : régénérez son message avant de la signer` : `Facture ${m.numero} enregistrée`);
    },
    onDupliquer: (f) => {
      setSaisie({ mode: "copie", source: f });
      requestAnimationFrame(() => document.getElementById("fa-carnet")?.scrollIntoView({ block: "start", behavior: "smooth" }));
    },
    onPayer: async (f) => {
      try {
        await update(f.id, { statut: f.statut === "payee" ? "emise" : "payee" });
        toast.success(f.statut === "payee" ? `Paiement retiré de la facture ${f.numero}` : `Facture ${f.numero} payée`);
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
  const totaux: TotalEntete[] = [
        { cle: "signer", valeur: c.signer, libelle: "à préparer ou signer", actif: filtre === "signer", onChoisir: () => basculer("signer") },
        { cle: "deposer", valeur: c.deposer, libelle: "à déposer chez TTN", actif: filtre === "deposer", onChoisir: () => basculer("deposer") },
        { cle: "rejetees", valeur: c.rejetees, libelle: c.rejetees > 1 ? "rejetées par TTN" : "rejetée par TTN", alerte: c.rejetees > 0, actif: filtre === "rejetees", onChoisir: () => basculer("rejetees") },
        { cle: "retard", valeur: c.retard, libelle: "en retard de paiement", alerte: c.retard > 0, actif: filtre === "retard", onChoisir: () => basculer("retard") },
        { cle: "encaisser", valeur: formatTnd(c.aEncaisser), libelle: "TND à encaisser" },
      ];

  const nbLot = filtre === "signer" ? ciblesLot("signer").length : filtre === "deposer" ? ciblesLot("deposer").length : 0;
  const phrase = societeActive
    ? `Les factures de ${societeActive.raisonSociale}, une souche par facture dans l'ordre des n°. Ouverte, c'est la facture et sa chaîne TTN.`
    : "Le carnet du cabinet : une souche par facture, dans l'ordre des n°. Ouverte, c'est la facture telle qu'elle sort et sa chaîne TTN.";

  return (
    <div className="tt ef bq fa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, honoraires facturés"
          titre="Facturation"
          phrase={phrase}
          libelleTotaux="Ce qui attend un geste"
          chargement={!aCharge}
          totaux={totaux}
          tours={{ outils: "page-recherche", actions: "facturation-actions" }}
          outils={
            <>
              <label className="tt-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une facture</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, client, prestation" />
              </label>
              {(filtre || q.trim()) && (
                <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre(null), setQ(""))}>
                  Tout afficher
                </button>
              )}
            </>
          }
          actions={
            <>
              <MenuEtats
                classe="em-b"
                libelle="Réglages de la facture électronique"
                texte="Réglages"
                icone={Settings2}
                choix={[
                  { libelle: "Identité du cabinet", icone: Settings2, onChoisir: () => ouvrirReglage("cabinet") },
                  ...(REGLAGES_EI_VISIBLES
                    ? [
                        { libelle: "Certificat de signature", icone: FileKey2, onChoisir: () => ouvrirReglage("signature") },
                        { libelle: "Accès TTN (El Fatoora)", icone: Network, onChoisir: () => ouvrirReglage("ttn") },
                      ]
                    : []),
                ]}
              />
              <MenuEtats
                classe="em-b"
                libelle="Exporter le carnet"
                texte="Exporter"
                icone={Download}
                choix={[
                  { libelle: "En Excel", icone: FileSpreadsheet, onChoisir: () => exporter("xlsx") },
                  { libelle: "Imprimer la liste", icone: Printer, onChoisir: imprimerListe },
                ]}
              />
              <button type="button" data-tour="page-primary-action" className="em-b is-plein" onClick={() => setSaisie({ mode: "nouvelle", source: null })}>
                <Plus aria-hidden="true" />
                Nouvelle facture
              </button>
            </>
          }
        />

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

        <section id="fa-carnet" ref={refCarnet} className="fa-carnet" aria-label="Carnet des factures">
          {saisie && (
            <Saisie
              key={`${saisie.mode}-${saisie.source?.id ?? ""}`}
              mode={saisie.mode}
              source={saisie.source}
              societeParDefaut={societeActive?.id}
              numeros={numeros}
              onEnregistrer={enregistrerNouvelle}
              onFermer={() => setSaisie(null)}
            />
          )}
          {!aCharge && loading ? (
            <p className="bq-attente is-sombre">Le carnet des factures arrive sur la table…</p>
          ) : portee.length === 0 ? (
            !saisie && (
              <div className="bq-vide">
                <FileText aria-hidden="true" />
                <h2>Aucune facture</h2>
                <p>Une facture d'honoraires porte la société facturée, ses prestations, la TVA et le timbre ; son n° est attribué à l'émission.</p>
                <button type="button" className="efq-b is-plein" onClick={() => setSaisie({ mode: "nouvelle", source: null })}>
                  <Plus aria-hidden="true" />
                  Nouvelle facture
                </button>
              </div>
            )
          ) : mois.length === 0 ? (
            <p className="bq-attente is-sombre">Aucune facture ne correspond.</p>
          ) : (
            pagine.vues.map((m) => (
              <div key={m.mois} className="fa-mois">
                <h2>
                  {nomMois(m.mois)}{" "}
                  <small>
                    {m.factures.length} facture{m.factures.length > 1 ? "s" : ""}, {formatTnd(m.total)} TND
                  </small>
                </h2>
                <ol>
                  {m.factures.map((f) => {
                    const o = ouvert === f.id;
                    const autres = f.lignes.length - 1;
                    return (
                      <li key={f.id} className={cn("fa-souche", o && "is-ouvert", f.statut === "annulee" && "is-annulee")}>
                        <div className="fa-souche__ligne">
                          <span className="fa-num" aria-hidden="true">
                            {numeroCourt(f.numero)}
                          </span>
                          <h3>
                            <button type="button" aria-expanded={o} aria-controls={`fa-f-${f.id}`} onClick={() => setOuvert(o ? null : f.id)}>
                              <span className="sr-only">Facture {f.numero}, </span>
                              {f.societeNom}
                            </button>
                          </h3>
                          <small className="fa-souche__objet">
                            {f.lignes[0]?.description ?? "Sans prestation"}
                            {autres > 0 ? ` et ${autres} autre${autres > 1 ? "s" : ""}` : ""}
                          </small>
                          <b className="fa-souche__mt">{formatTnd(f.netAPayer)}</b>
                          <Chaine f={f} compacte />
                          <Tampon f={f} />
                          <ChevronDown className="fa-fleche" aria-hidden="true" />
                        </div>
                        {o && (
                          <div id={`fa-f-${f.id}`} className="fa-souche__corps">
                            <FactureOuverte f={f} g={g} />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))
          )}
          {parPage > 0 && mois.length > 0 && <PagesRegistre page={pagine.page} total={pagine.total} parPage={parPage} unite="factures" onPage={setPageCarnet} />}
        </section>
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
