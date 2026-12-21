import { useEffect, useMemo, useState, type KeyboardEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Download, FileSpreadsheet, Landmark, Pencil, Plus, Receipt, Search, Table2, Trash2, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { controleSolde, coursAvant } from "@/lib/banque";
import { propositionsChange } from "@/lib/banqueChange";
import { pistesEcart } from "@/lib/banqueEcart";
import { exporterCompte } from "@/lib/banqueExport";
import { syntheseFrais } from "@/lib/banqueFrais";
import { synthesePeriodes, type RapprochementMois } from "@/lib/banqueMois";
import { anneeDuCompte, bandeAnnee, compteursReleve, dernierMoisDansEtat, etatMois, ligneVisible, type EtatMois, type FiltreLignes } from "@/lib/banqueReleve";
import { moisEnLettres } from "@/lib/banqueSocietes";
import { montant } from "@/lib/etatsFinanciers/cloture";
import { fmtMontant } from "@/lib/stockRecap";
import { libelleNommeLeClient } from "@/lib/suiviDeviseBanque";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useBanque, type CompteInput } from "@/store/banque";
import type { AlerteCoherence, CompteBancaire, MouvementBancaire, OperationEnCoursBancaire } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { CarteChanges, CarteCompte, CarteConvertir, CarteLigne, CarteSaisieRapide } from "./cartes";
import { ImportReleve } from "./ImportReleve";
import { MoisReleve, NouvelleLigne, type Gestes } from "./Mois";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./releve.css";
import { parCodeClient } from "@/lib/societes/ordre";

type Carte =
  | { t: "compte"; compte: CompteBancaire | null }
  | { t: "supprCompte" }
  | { t: "ligne"; m: MouvementBancaire }
  | { t: "suppr"; m: MouvementBancaire }
  | { t: "enCours"; o: OperationEnCoursBancaire }
  | { t: "import" }
  | { t: "rapide" }
  | { t: "changes" }
  | { t: "convertir"; m: MouvementBancaire };

const COURT = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/** Les douze mois de l'année sur l'intercalaire d'un compte. */
function Bande({ etats }: { etats: (EtatMois | null)[] }) {
  return (
    <span className="bq-bande" aria-hidden="true">
      {etats.map((e, i) => (
        <span key={i} className={cn(e && `is-${e}`)}>
          {COURT[i]}
        </span>
      ))}
    </span>
  );
}

/**
 * La banque d'une société, « le relevé » (docs/banque-releve.md) : un intercalaire par compte, le compte est une feuille, chaque mois sa ligne
 * de rapprochement. Un mois s'ouvre sur place : solde réel, lignes, pistes de l'écart, opérations en cours.
 */
export function ReleveBanque() {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { lectureSeule, canSeeSociete } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);

  const comptes = useBanque((s) => s.comptes);
  const tous = useBanque((s) => s.mouvements);
  const releves = useBanque((s) => s.releves);
  const enCours = useBanque((s) => s.enCours);
  const occupe = useBanque((s) => s.occupe > 0);
  const fetchEtat = useBanque((s) => s.fetchEtat);
  const clear = useBanque((s) => s.clear);
  const createCompte = useBanque((s) => s.createCompte);
  const updateCompte = useBanque((s) => s.updateCompte);
  const removeCompte = useBanque((s) => s.removeCompte);
  const addMouvement = useBanque((s) => s.addMouvement);
  const importMouvements = useBanque((s) => s.importMouvements);
  const updateMouvement = useBanque((s) => s.updateMouvement);
  const removeMouvement = useBanque((s) => s.removeMouvement);
  const saveReleve = useBanque((s) => s.saveReleve);
  const addEnCours = useBanque((s) => s.addEnCours);
  const removeEnCours = useBanque((s) => s.removeEnCours);
  const marquerARevoir = useBanque((s) => s.marquerARevoir);
  const defaireAuto = useBanque((s) => s.defaireAuto);
  const lierChanges = useBanque((s) => s.lierChanges);
  const delierChange = useBanque((s) => s.delierChange);
  const convertirEncaissement = useBanque((s) => s.convertirEncaissement);

  const [aCharge, setACharge] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<FiltreLignes | null>(null);
  const [q, setQ] = useState("");
  const [vueSociete, setVueSociete] = useState(false);
  const [carte, setCarte] = useState<Carte | null>(null);
  const [premiereLigne, setPremiereLigne] = useState(false);
  const [alertes, setAlertes] = useState<AlerteCoherence[] | null>(null);

  useEffect(() => {
    let courant = true;
    setACharge(false);
    void fetchEtat(societeId)
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
      clear();
    };
  }, [societeId, fetchEtat, clear]);

  // Cohérence avec le suivi fournisseur et le suivi client devise : relue quand les comptes ou les lignes changent (cabinet seulement).
  useEffect(() => {
    if (lectureSeule || !societeId) return;
    let courant = true;
    api.get<{ alertes: AlerteCoherence[] }>(`/banque/coherence?societeId=${societeId}`).then(
      (r) => courant && setAlertes(r.alertes),
      () => courant && setAlertes(null),
    );
    return () => {
      courant = false;
    };
  }, [societeId, lectureSeule, tous, comptes]);

  const compte = comptes.find((c) => c.id === choisi) ?? comptes[0] ?? null;
  const periodes = useMemo(() => Object.fromEntries(comptes.map((c) => [c.id, synthesePeriodes(c, tous, releves, enCours)])) as Record<string, RapprochementMois[]>, [comptes, tous, releves, enCours]);
  const compteurs = useMemo(() => compteursReleve(comptes, tous, periodes), [comptes, tous, periodes]);
  const ps = compte ? (periodes[compte.id] ?? []) : [];
  const duCompte = useMemo(() => tous.filter((m) => m.compteId === compte?.id), [tous, compte]);
  const propositions = useMemo(() => propositionsChange(tous, comptes), [tous, comptes]);
  const changesProposes = useMemo(() => new Set(propositions.flatMap((p) => [p.a.id, p.b.id])), [propositions]);
  const frais = useMemo(() => syntheseFrais(duCompte), [duCompte]);
  const filtrant = Boolean(filtre || q.trim());
  const moisAffiches = useMemo(
    () => [...ps].reverse().filter((p) => !filtrant || duCompte.some((m) => m.dateOp.startsWith(p.mois) && ligneVisible(m, filtre, q))),
    [ps, filtrant, duCompte, filtre, q],
  );
  const dernier = ps[ps.length - 1];
  const routeFournisseurs = `/fournisseurs/${societeId}`;

  /** Ouvre un mois d'un compte et le montre. */
  function ouvrir(compteId: string, mois: string) {
    setChoisi(compteId);
    setOuvert(`${compteId}|${mois}`);
    requestAnimationFrame(() => document.getElementById(`bq-${compteId}-${mois}`)?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }

  /** Un filtre de l'en-tête : il s'applique au compte qui a des lignes concernées, et ouvre son mois le plus récent. */
  function choisirFiltre(f: FiltreLignes) {
    if (filtre === f) return setFiltre(null);
    setFiltre(f);
    const cible = [compte, ...comptes].filter(Boolean).find((c) => tous.some((m) => m.compteId === c!.id && ligneVisible(m, f, q)));
    if (!cible) return;
    const m = [...tous].reverse().find((x) => x.compteId === cible.id && ligneVisible(x, f, q));
    if (m) ouvrir(cible.id, m.dateOp.slice(0, 7));
  }

  function choisirEtat(e: EtatMois) {
    setFiltre(null);
    const cible = dernierMoisDansEtat(compte ? [compte, ...comptes.filter((c) => c.id !== compte.id)] : comptes, periodes, e);
    if (cible) ouvrir(cible.compteId, cible.mois);
  }

  /** Ouvre la fiche du suivi client devise du client nommé dans l'encaissement, avec le règlement prérempli ; sinon la liste des fiches. */
  async function rapprocherClient(m: MouvementBancaire) {
    const liste = () => navigate(`/suivi-devise/${societeId}`);
    try {
      const fiches = await api.get<{ id: string; client: string; devise: string; exercice: string }[]>(`/suivi-devise?societeId=${societeId}`);
      const candidates = fiches.filter((f) => f.devise === (compte?.devise ?? "") && libelleNommeLeClient(`${m.libelle} ${m.details}`, f.client));
      const duExercice = candidates.filter((f) => f.exercice === m.dateOp.slice(0, 4));
      const choisie = candidates.length === 1 ? candidates[0] : duExercice.length === 1 ? duExercice[0] : null;
      if (choisie) navigate(`/suivi-devise/${societeId}/${choisie.id}`, { state: { encaissementId: m.id } });
      else {
        toast.info(candidates.length > 1 ? "Plusieurs fiches correspondent à ce client : ouvrez la bonne, puis « Nouveau mouvement » et choisissez l'encaissement." : "Aucune fiche de suivi client devise ne correspond à ce libellé : choisissez ou créez la fiche du client.");
        liste();
      }
    } catch {
      liste();
    }
  }

  /** Ouvre Fournisseurs avec un règlement prérempli d'après ce paiement bancaire. */
  function rapprocher(m: MouvementBancaire) {
    const cours = coursAvant(tous, m.dateOp);
    navigate(routeFournisseurs, {
      state: {
        prefill: {
          mouvementId: m.id,
          date: m.dateOp,
          montant: m.debit,
          libelle: `${m.libelle} ${m.details}`.trim(),
          reference: m.details || m.numPiece,
          banque: compte?.banque ?? "",
          devise: compte?.devise ?? "TND",
          ...(cours ? { cours } : {}),
        },
      },
    });
  }

  const g: Gestes | null = compte && {
    societeId,
    routeFournisseurs,
    lecture: lectureSeule,
    vueSociete,
    changesProposes,
    onModifier: (m) => setCarte({ t: "ligne", m }),
    onSupprimer: (m) => setCarte({ t: "suppr", m }),
    onARevoir: (m) => void marquerARevoir(m.id, !m.aRevoir).then(() => toast.success(m.aRevoir ? "Ligne revue" : "Ligne marquée à revoir")),
    onRapprocher: rapprocher,
    onRapprocherClient: (m) => void rapprocherClient(m),
    onDefaireAuto: (m) => void defaireAuto(m.id).then(() => toast.success("Rapprochement défait : la ligne est de nouveau à rapprocher")),
    onDelierChange: (m) => void delierChange(m.id).then(() => toast.success("Change délié")),
    onRelierChanges: () => setCarte({ t: "changes" }),
    onConvertir: (m) => setCarte({ t: "convertir", m }),
    onSoldeReel: (mois, v) => saveReleve(compte.id, mois, v).then(() => toast.success(v === null ? "Solde réel retiré" : "Solde réel enregistré")),
    onAjouterLigne: (data) =>
      addMouvement(compte.id, data).then(() => {
        toast.success("Ligne ajoutée au relevé");
        setOuvert(`${compte.id}|${data.dateOp.slice(0, 7)}`);
      }),
    onAjouterEnCours: (mois, data) => addEnCours(compte.id, mois, data).then(() => toast.success("Opération en cours ajoutée")),
    onRetirerEnCours: (o) => setCarte({ t: "enCours", o }),
  };

  const dateParDefaut = (() => {
    const d = duCompte.reduce((max, m) => (m.dateOp > max ? m.dateOp : max), "") || new Date().toISOString().slice(0, 10);
    return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
  })();

  async function enregistrerCompte(data: CompteInput, existant: CompteBancaire | null) {
    if (existant) {
      await updateCompte(existant.id, data);
      toast.success("Compte modifié");
    } else {
      await createCompte(societeId, data);
      toast.success("Compte créé");
      setChoisi(null);
    }
  }

  function flecherCompte(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const j = (i + (e.key === "ArrowRight" ? 1 : -1) + comptes.length) % comptes.length;
    setChoisi(comptes[j].id);
    setOuvert(null);
    document.getElementById(`bq-onglet-${comptes[j].id}`)?.focus();
  }

  const phrase = "Le compte est une feuille ; chaque mois, sa ligne de rapprochement. Cliquez un mois : ses lignes et son écart s'ouvrent dessous.";
  const nbAlertes = alertes?.length ?? 0;
  const totaux: TotalEntete[] = aCharge && comptes.length === 0
    ? []
    : [
        { cle: "rapprocher", valeur: compteurs.rapprocher, libelle: compteurs.rapprocher > 1 ? "paiements à rapprocher" : "paiement à rapprocher", alerte: compteurs.rapprocher > 0, actif: filtre === "rapprocher", onChoisir: () => choisirFiltre("rapprocher") },
        { cle: "ecarts", valeur: compteurs.ecarts, libelle: "mois en écart", alerte: compteurs.ecarts > 0, onChoisir: compteurs.ecarts ? () => choisirEtat("ecart") : undefined },
        { cle: "saisir", valeur: compteurs.saisir, libelle: compteurs.saisir > 1 ? "soldes réels à saisir" : "solde réel à saisir", onChoisir: compteurs.saisir ? () => choisirEtat("saisir") : undefined },
        { cle: "revoir", valeur: compteurs.revoir, libelle: compteurs.revoir > 1 ? "lignes à revoir" : "ligne à revoir", actif: filtre === "revoir", onChoisir: () => choisirFiltre("revoir") },
        ...(nbAlertes ? [{ cle: "coherence", valeur: nbAlertes, libelle: nbAlertes > 1 ? "points de cohérence" : "point de cohérence", alerte: true, vers: "bq-coherence" }] : []),
      ];

  const outils = compte && (
    <>
      <label className="tt-recherche">
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher une ligne</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Libellé, tiers, n° de pièce" />
      </label>
      {/* Le filtre est dans « Plus » ; actif, il reste visible ici pour revenir à toutes les lignes (toujours visible en lecture seule, sans « Plus »). */}
      {(filtre === "frais" || lectureSeule) && (
        <button type="button" className="em-b" aria-pressed={filtre === "frais"} onClick={() => setFiltre(filtre === "frais" ? null : "frais")}>
          <Receipt aria-hidden="true" />
          Frais bancaires{compteurs.frais ? `, ${compteurs.frais}` : ""}
        </button>
      )}
      <div className="ef2-choix is-sombre" role="group" aria-label="Sens des montants">
        <button type="button" aria-pressed={!vueSociete} onClick={() => setVueSociete(false)}>
          Comme la banque
        </button>
        <button type="button" aria-pressed={vueSociete} onClick={() => setVueSociete(true)}>
          Comme la société
        </button>
      </div>
      {filtrant && (
        <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre(null), setQ(""))}>
          Tout afficher
        </button>
      )}
    </>
  );
  const actions = compte
    ? !lectureSeule && (
        <>
          <MenuEtats
            libelle="Autres actions du compte"
            texte="Plus"
            icone={ChevronDown}
            inverse
            classe="em-b"
            choix={[
              { libelle: filtre === "frais" ? "Toutes les lignes" : `Frais bancaires${compteurs.frais ? `, ${compteurs.frais}` : ""}`, icone: Receipt, onChoisir: () => setFiltre(filtre === "frais" ? null : "frais") },
              { libelle: "Exporter en Excel", icone: Download, onChoisir: () => void exporterCompte(compte, duCompte, releves, enCours) },
              { libelle: "Saisie rapide", icone: Table2, onChoisir: () => setCarte({ t: "rapide" }) },
            ]}
          />
          <button type="button" data-tour="page-primary-action" className="em-b is-plein" onClick={() => setCarte({ t: "import" })}>
            <Upload aria-hidden="true" />
            Importer un relevé
          </button>
        </>
      )
    : aCharge &&
      !lectureSeule && (
        <button type="button" data-tour="page-primary-action" className="em-b is-plein" onClick={() => setCarte({ t: "compte", compte: null })}>
          <Plus aria-hidden="true" />
          Nouveau compte
        </button>
      );

  return (
    <div className="tt ef bq">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Banque", to: "/banque" }} />
        <EnteteModule
          dataTour="page-identity"
          leger
          surtitre={`${societe?.code ? `${societe.code} · ` : ""}banque`}
          titre={
            autres.length > 1 ? (
              <MenuEtats
                libelle="Changer de société"
                texte={societe?.raisonSociale ?? "Société"}
                icone={ChevronDown}
                inverse
                choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/banque/${s.id}`) }))}
              />
            ) : (
              (societe?.raisonSociale ?? "Banque")
            )
          }
          titreReplie={societe?.raisonSociale ?? "Banque"}
          phrase={phrase}
          libelleTotaux="Ce qu'il reste à faire"
          chargement={!aCharge}
          totaux={totaux}
          tours={{ outils: "page-recherche", actions: "banque-actions" }}
          outils={outils}
          actions={actions}
        />

        {!aCharge ? (
          <p className="bq-attente is-sombre">Le relevé arrive sur la table…</p>
        ) : !compte ? (
          <div className="bq-vide">
            <Landmark aria-hidden="true" />
            <h2>Aucun compte bancaire</h2>
            <p>Créez un compte par banque et par devise, avec son solde de départ, puis importez son relevé : chaque mois se rapproche du solde réel de la banque.</p>
            {!lectureSeule && (
              <button type="button" className="efq-b is-plein" onClick={() => setCarte({ t: "compte", compte: null })}>
                <Plus aria-hidden="true" />
                Nouveau compte
              </button>
            )}
          </div>
        ) : (
          <>
            {alertes && alertes.length > 0 && <Coherence alertes={alertes} />}

            <div className="bq-intercalaires" data-tour="banque-summary">
              <div className="bq-onglets" role="tablist" aria-label="Comptes">
              {comptes.map((c, i) => {
                const p = periodes[c.id] ?? [];
                const fin = p[p.length - 1];
                const ecarts = p.filter((x) => etatMois(x) === "ecart").length;
                return (
                  <button
                    key={c.id}
                    id={`bq-onglet-${c.id}`}
                    type="button"
                    role="tab"
                    aria-selected={compte.id === c.id}
                    aria-controls="bq-feuille"
                    tabIndex={compte.id === c.id ? 0 : -1}
                    onKeyDown={(e) => flecherCompte(e, i)}
                    onClick={() => (setChoisi(c.id), setOuvert(null))}
                  >
                    <b>
                      {c.banque} {c.devise}
                    </b>
                    <small>
                      {montant(fin?.calcule ?? c.soldeDepart)}
                      {ecarts > 0 && (
                        <>
                          <AlertTriangle aria-hidden="true" />
                          <span className="sr-only">, {ecarts} mois en écart</span>
                        </>
                      )}
                    </small>
                    <Bande etats={bandeAnnee(p, anneeDuCompte(p))} />
                  </button>
                );
              })}
              </div>
              {!lectureSeule && (
                <button type="button" className="bq-nouveau" onClick={() => setCarte({ t: "compte", compte: null })}>
                  <Plus aria-hidden="true" />
                  Compte
                </button>
              )}
            </div>

            <section id="bq-feuille" className={cn("bq-feuille", occupe && "is-occupe")} role="tabpanel" aria-labelledby={`bq-onglet-${compte.id}`}>
              <header className="bq-feuille__tete">
                <Landmark aria-hidden="true" />
                <div>
                  <h2>
                    {compte.banque} {compte.devise}
                  </h2>
                  <small>
                    {compte.numero ? `N° ${compte.numero}, ` : ""}départ {fmtMontant(compte.soldeDepart)} {compte.devise}
                    {compte.dateDepart ? ` au ${formatDate(compte.dateDepart)}` : ""}
                  </small>
                </div>
                <MenuEtats
                  libelle={`Actions sur le compte ${compte.banque} ${compte.devise}`}
                  choix={[
                    !lectureSeule && { libelle: "Modifier le compte", icone: Pencil, onChoisir: () => setCarte({ t: "compte", compte }) },
                    { libelle: "Exporter en Excel", icone: FileSpreadsheet, onChoisir: () => void exporterCompte(compte, duCompte, releves, enCours) },
                    !lectureSeule && { libelle: "Supprimer le compte", icone: Trash2, rouge: true, onChoisir: () => setCarte({ t: "supprCompte" }) },
                  ]}
                />
              </header>

              {filtre === "frais" && <Frais frais={frais} devise={compte.devise} />}

              {ps.length === 0 ? (
                <div className="bq-feuille__vide">
                  <p>Aucune ligne sur ce compte : importez le relevé de la banque, collez-le en saisie rapide ou écrivez la première ligne.</p>
                  {!lectureSeule && g && (premiereLigne ? (
                    <NouvelleLigne mois={new Date().toISOString().slice(0, 7)} compte={compte} g={g} onFermer={() => setPremiereLigne(false)} />
                  ) : (
                    <span className="efu-tete__actions">
                      <button type="button" className="efq-b is-petit is-plein" onClick={() => setCarte({ t: "import" })}>
                        <Upload aria-hidden="true" />
                        Importer un relevé
                      </button>
                      <button type="button" className="efq-b is-petit" onClick={() => setPremiereLigne(true)}>
                        <Plus aria-hidden="true" />
                        Nouvelle ligne
                      </button>
                    </span>
                  ))}
                </div>
              ) : moisAffiches.length === 0 ? (
                <p className="efq-doux bq-feuille__vide">Aucune ligne de ce compte ne répond au filtre.</p>
              ) : (
                <ol className="bq-mois-liste" aria-label={`Mois de ${compte.banque} ${compte.devise}, du plus récent au plus ancien`}>
                  {g &&
                    moisAffiches.map((p) => {
                      const cle = `${compte.id}|${p.mois}`;
                      return (
                        <MoisReleve
                          key={cle}
                          p={p}
                          compte={compte}
                          mouvements={tous}
                          pistes={etatMois(p) === "ecart" ? pistesEcart(p, duCompte) : []}
                          ouvert={ouvert === cle}
                          onBasculer={() => setOuvert(ouvert === cle ? null : cle)}
                          filtre={filtre}
                          recherche={q}
                          g={g}
                        />
                      );
                    })}
                </ol>
              )}

              {dernier && (
                <footer className="bq-pied">
                  <span>Solde calculé fin {moisEnLettres(dernier.mois)}</span>
                  <b>
                    {montant(dernier.calcule)} {compte.devise}
                  </b>
                  <span>Solde réel</span>
                  <b className={cn(dernier.soldeReel === null && "bq-a-saisir")}>{dernier.soldeReel === null ? "à saisir" : montant(dernier.soldeReel)}</b>
                </footer>
              )}
              {compte && (() => {
                // Contrôle du compte entier (app comptabole) : solde de départ + crédits − débits, comparé au solde réel du compte.
                const c = controleSolde(compte, duCompte);
                return (
                  <p className="bq-controle" role="status">
                    <span>Contrôle du compte</span>
                    <span>Départ <b>{montant(compte.soldeDepart)}</b></span>
                    <span>Calculé <b>{montant(c.calcule)}</b></span>
                    <span>Réel du compte <b className={cn(compte.soldeReel == null && "bq-a-saisir")}>{compte.soldeReel == null ? "à saisir" : montant(compte.soldeReel)}</b></span>
                    <span className={cn(c.ecart !== null && Math.abs(c.ecart) >= 0.0005 && "is-ecart")}>Écart <b>{c.ecart == null ? "—" : montant(c.ecart)}</b> {compte.devise}</span>
                  </p>
                );
              })()}
            </section>
          </>
        )}
      </div>

      {carte?.t === "compte" && <CarteCompte compte={carte.compte} onFermer={() => setCarte(null)} onEnregistrer={(d) => enregistrerCompte(d, carte.compte)} />}
      {carte?.t === "supprCompte" && compte && (
        <Confirmer
          titre={`Supprimer le compte ${compte.banque} ${compte.devise} ?`}
          texte={`Le compte et ses ${duCompte.length} ligne${duCompte.length > 1 ? "s" : ""} sont supprimés. Les règlements fournisseur déjà rapprochés restent.`}
          action="Supprimer le compte"
          onFermer={() => setCarte(null)}
          onOui={async () => {
            await removeCompte(compte.id);
            toast.success("Compte supprimé");
            setChoisi(null);
          }}
        />
      )}
      {carte?.t === "ligne" && compte && (
        <CarteLigne
          ligne={carte.m}
          devise={compte.devise}
          onFermer={() => setCarte(null)}
          onEnregistrer={async (data) => {
            await updateMouvement(carte.m.id, data);
            toast.success("Ligne modifiée");
          }}
        />
      )}
      {carte?.t === "suppr" && (
        <Confirmer
          titre={`Supprimer « ${carte.m.libelle || "la ligne"} » du ${formatDate(carte.m.dateOp)} ?`}
          texte={carte.m.reglementId ? "Elle est rapprochée d'un règlement fournisseur : le règlement reste, sans lien bancaire." : "Cette ligne du relevé disparaît du compte et de son rapprochement."}
          action="Supprimer la ligne"
          onFermer={() => setCarte(null)}
          onOui={async () => {
            await removeMouvement(carte.m.id);
            toast.success("Ligne supprimée");
          }}
        />
      )}
      {carte?.t === "enCours" && (
        <Confirmer
          titre="Retirer cette opération en cours ?"
          texte={`« ${carte.o.designation} » sera retirée du rapprochement de ${moisEnLettres(carte.o.mois)}.`}
          action="Retirer"
          onFermer={() => setCarte(null)}
          onOui={() => removeEnCours(carte.o.id)}
        />
      )}
      {carte?.t === "import" && compte && (
        <ImportReleve
          compte={compte}
          mouvementsCompte={duCompte}
          onFermer={() => setCarte(null)}
          onImport={async (liste, maj, mensuel) => {
            // Solde de départ et solde réel du relevé : mis à jour avec le compte, avant l'import des lignes.
            if (maj.ouverture?.date || maj.soldeReel) {
              const { id: _id, ...donnees } = compte;
              void _id;
              await updateCompte(compte.id, {
                ...donnees,
                ...(maj.ouverture?.date ? { soldeDepart: maj.ouverture.montant, dateDepart: maj.ouverture.date } : {}),
                ...(maj.soldeReel ? { soldeReel: maj.soldeReel.montant, dateReel: maj.soldeReel.date } : {}),
              });
            }
            const { importes, ignores } = await importMouvements(compte.id, liste, mensuel);
            toast.success(`${importes} ligne${importes > 1 ? "s" : ""} importée${importes > 1 ? "s" : ""}${ignores ? `, ${ignores} déjà présente${ignores > 1 ? "s" : ""}` : ""}`);
          }}
        />
      )}
      {carte?.t === "rapide" && compte && (
        <CarteSaisieRapide
          compte={compte}
          dateParDefaut={dateParDefaut}
          onFermer={() => setCarte(null)}
          onAjouter={async (liste) => {
            const { importes, ignores } = await importMouvements(compte.id, liste);
            toast.success(`${importes} ligne${importes > 1 ? "s" : ""} ajoutée${importes > 1 ? "s" : ""}${ignores ? `, ${ignores} déjà présente${ignores > 1 ? "s" : ""} (même date, libellé et montant)` : ""}`);
          }}
        />
      )}
      {carte?.t === "changes" && (
        <CarteChanges
          propositions={propositions}
          comptes={comptes}
          onFermer={() => setCarte(null)}
          onLier={async (paires) => {
            await lierChanges(paires);
            toast.success(`${paires.length} change${paires.length > 1 ? "s" : ""} relié${paires.length > 1 ? "s" : ""}`);
          }}
        />
      )}
      {carte?.t === "convertir" && compte && (
        <CarteConvertir
          encaissement={tous.find((m) => m.id === carte.m.id) ?? carte.m}
          mouvements={tous}
          devise={compte.devise}
          onFermer={() => setCarte(null)}
          onEnregistrer={async (conversions) => {
            await convertirEncaissement(carte.m.id, conversions);
            toast.success(conversions.length === 0 ? "Liens retirés" : `Encaissement relié à ${conversions.length} change${conversions.length > 1 ? "s" : ""}`);
          }}
        />
      )}
    </div>
  );
}

const GRAVITE = { erreur: { libelle: "Incohérence", ton: "is-rouge" }, attention: { libelle: "À traiter", ton: "is-ambre" }, info: { libelle: "À savoir", ton: "is-gris" } } as const;

/** Ce qui ne tombe pas juste entre la banque, les fournisseurs et le suivi client devise ; chaque point mène à l'écran où le corriger. */
function Coherence({ alertes }: { alertes: AlerteCoherence[] }) {
  const [ouvert, setOuvert] = useState(false);
  const erreurs = alertes.filter((a) => a.gravite === "erreur").length;
  return (
    <section id="bq-coherence" className="bq-coherence" aria-label="Cohérence avec les autres modules">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)}>
        <AlertTriangle aria-hidden="true" />
        <span>
          <b>
            {alertes.length} point{alertes.length > 1 ? "s" : ""} de cohérence à vérifier
          </b>
          {erreurs > 0 && <small>, dont {erreurs} incohérence{erreurs > 1 ? "s" : ""}</small>}
        </span>
        <ChevronDown className="bq-fleche" aria-hidden="true" />
      </button>
      {ouvert && (
        <ul>
          {alertes.slice(0, 50).map((a, i) => (
            <li key={`${a.code}-${i}`}>
              <span className={cn("efq-ton", GRAVITE[a.gravite].ton)}>{GRAVITE[a.gravite].libelle}</span>
              <span>{a.message}</span>
              <Link className="efq-lien" to={a.lien.route}>
                {a.lien.libelle}
              </Link>
            </li>
          ))}
          {alertes.length > 50 && <li className="efq-doux">Et {alertes.length - 50} autres points.</li>}
        </ul>
      )}
    </section>
  );
}

/** Ce que le compte coûte : total des frais, part des débits et natures principales. */
const MOIS_FRAIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
/** « 2026-03 » → « mars 2026 ». */
const moisLong = (m: string) => {
  const [a, n] = m.split("-").map(Number);
  return a && n ? `${MOIS_FRAIS[n - 1]} ${a}` : m;
};

function Frais({ frais, devise }: { frais: ReturnType<typeof syntheseFrais>; devise: string }) {
  if (frais.nb === 0) return <p className="efq-doux bq-frais">Aucun frais bancaire (commission, TVA, agios, tenue de compte) sur ce compte.</p>;
  return (
    <section className="bq-frais" aria-label="Frais bancaires du compte">
      <dl>
        <div className="is-fort">
          <dt>Frais bancaires</dt>
          <dd>
            {fmtMontant(frais.total)} {devise}
          </dd>
        </div>
        <div>
          <dt>Lignes</dt>
          <dd>{frais.nb}</dd>
        </div>
        {frais.part !== null && (
          <div>
            <dt>Part des débits</dt>
            <dd>{(frais.part * 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %</dd>
          </div>
        )}
      </dl>
      <div className="bq-frais__bloc">
      <h4 className="bq-frais__titre">Par nature</h4>
      <ul aria-label="Frais par nature">
        {frais.parNature.slice(0, 12).map((n) => (
          <li key={n.libelle}>
            <span>{n.libelle}</span>
            <small>{n.nb} ligne{n.nb > 1 ? "s" : ""}</small>
            <b>{fmtMontant(n.total)}</b>
          </li>
        ))}
      </ul>
      {frais.parNature.length > 12 && <p className="efq-doux">… et {frais.parNature.length - 12} autres natures.</p>}
      </div>
      {frais.parMois.length > 1 && (
        <div className="bq-frais__bloc">
          <h4 className="bq-frais__titre">Par mois</h4>
          <ul aria-label="Frais par mois">
            {frais.parMois.map((m) => (
              <li key={m.mois}>
                <span>{moisLong(m.mois)}</span>
                <small>{m.nb} ligne{m.nb > 1 ? "s" : ""}</small>
                <b>{fmtMontant(m.total)}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
