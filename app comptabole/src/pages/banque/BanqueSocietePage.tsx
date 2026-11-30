import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeftRight, Download, FileUp, Flag, Pencil, Plus, Receipt, ShieldCheck, Table2, Trash2, Wallet } from "lucide-react";
import { SignatureLedgerBanner } from "@/components/ledger/SignatureLedgerBanner";
import { LedgerSegmented } from "@/components/ledger/LedgerSegmented";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById } from "@/store/data";
import { useBanque, type CompteInput, type MouvementInput } from "@/store/banque";
import { api } from "@/lib/api";
import { libelleNommeLeClient } from "@/lib/suiviDeviseBanque";
import { controleSolde, coursAvant, moisDesMouvements, soldesCourants, totaux } from "@/lib/banque";
import { exporterCompte } from "@/lib/banqueExport";
import { aUnEcart, synthesePeriodes } from "@/lib/banqueMois";
import { fmtMontant } from "@/lib/stockRecap";
import { cn } from "@/lib/utils";
import type { AlerteCoherence, MouvementBancaire } from "@/types";
import { CompteDialog } from "./CompteDialog";
import { ImportReleveDialog } from "./ImportReleveDialog";
import { MouvementDialog } from "./MouvementDialog";
import { MouvementsTable } from "./MouvementsTable";
import { RapprochementMois, libelleMois } from "./RapprochementMois";
import { SyntheseMensuelle } from "./SyntheseMensuelle";
import { pistesEcart } from "@/lib/banqueEcart";
import { estFrais, syntheseFrais } from "@/lib/banqueFrais";
import { FraisBancaires } from "./FraisBancaires";
import { SaisieRapideDialog } from "./SaisieRapideDialog";
import { ConvertirEncaissementDialog } from "./ConvertirEncaissementDialog";
import { RelierChangesDialog } from "./RelierChangesDialog";
import { CoherenceBanque } from "./CoherenceBanque";
import { BarreChargement, LegendeChargement, SqueletteOr, SqueletteTableau } from "@/components/ledger/Chargement";
import { propositionsChange } from "@/lib/banqueChange";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";


export function BanqueSocietePage() {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);
  const { lectureSeule } = usePermissions();

  const comptes = useBanque((s) => s.comptes);
  const tous = useBanque((s) => s.mouvements);
  const loading = useBanque((s) => s.loading);
  const occupe = useBanque((s) => s.occupe > 0);
  const fetchEtat = useBanque((s) => s.fetchEtat);
  const clear = useBanque((s) => s.clear);
  const createCompte = useBanque((s) => s.createCompte);
  const updateCompte = useBanque((s) => s.updateCompte);
  const lierChanges = useBanque((s) => s.lierChanges);
  const delierChange = useBanque((s) => s.delierChange);
  const convertirEncaissement = useBanque((s) => s.convertirEncaissement);
  const removeCompte = useBanque((s) => s.removeCompte);
  const addMouvement = useBanque((s) => s.addMouvement);
  const importMouvements = useBanque((s) => s.importMouvements);
  const updateMouvement = useBanque((s) => s.updateMouvement);
  const removeMouvement = useBanque((s) => s.removeMouvement);
  const releves = useBanque((s) => s.releves);
  const enCours = useBanque((s) => s.enCours);
  const saveReleve = useBanque((s) => s.saveReleve);
  const addEnCours = useBanque((s) => s.addEnCours);
  const removeEnCours = useBanque((s) => s.removeEnCours);
  const marquerARevoir = useBanque((s) => s.marquerARevoir);

  // Les données de cette société sont-elles arrivées ? Tant que non : squelette (jamais « aucun compte »). Ensuite : barre fine pendant une mise à jour.
  const [aCharge, setACharge] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [mois, setMois] = useState("tous");
  const [vueSociete, setVueSociete] = useState(false);
  const [seulementARevoir, setSeulementARevoir] = useState(false);
  const [vueFrais, setVueFrais] = useState(false);
  const [vueCoherence, setVueCoherence] = useState(false);
  const [alertes, setAlertes] = useState<AlerteCoherence[] | null>(null);
  const [compteOuvert, setCompteOuvert] = useState<"nouveau" | "modifier" | null>(null);
  const [importOuvert, setImportOuvert] = useState(false);
  const [saisieRapideOuverte, setSaisieRapideOuverte] = useState(false);
  const [changesOuverts, setChangesOuverts] = useState(false);
  const [conversionDe, setConversionDe] = useState<MouvementBancaire | null>(null);
  const [mouvementOuvert, setMouvementOuvert] = useState(false);
  const [editing, setEditing] = useState<MouvementBancaire | null>(null);
  const [toDelete, setToDelete] = useState<MouvementBancaire | null>(null);
  const [compteToDelete, setCompteToDelete] = useState(false);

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
  // Mise à jour d'un compte déjà affiché (rechargement, enregistrement, import) : barre fine, données conservées.
  const majEnCours = occupe || (loading && aCharge);

  const compte = comptes.find((c) => c.id === choisi) ?? comptes[0] ?? null;
  const mouvements = useMemo(() => tous.filter((m) => m.compteId === compte?.id), [tous, compte]);
  const soldes = useMemo(() => (compte ? soldesCourants(compte, mouvements) : new Map<string, number>()), [compte, mouvements]);
  const periodes = useMemo(() => (compte ? synthesePeriodes(compte, tous, releves, enCours) : []), [compte, tous, releves, enCours]);
  const moisDispo = useMemo(() => [...new Set([...moisDesMouvements(mouvements), ...periodes.map((p) => p.mois)])].sort().reverse(), [mouvements, periodes]);
  const duMois = useMemo(() => (mois === "tous" ? mouvements : mouvements.filter((m) => m.dateOp.startsWith(mois))), [mouvements, mois]);
  const affiches = useMemo(() => {
    const base = seulementARevoir ? duMois.filter((m) => m.aRevoir) : duMois;
    return vueFrais ? base.filter(estFrais) : base;
  }, [duMois, seulementARevoir, vueFrais]);
  // Cohérence avec le suivi fournisseur et le suivi client devise : relue quand les comptes ou les mouvements changent (cabinet seulement).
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
  const propositionsChanges = useMemo(() => propositionsChange(tous, comptes), [tous, comptes]);
  const frais = useMemo(() => syntheseFrais(duMois), [duMois]);
  const nbARevoir = useMemo(() => mouvements.filter((m) => m.aRevoir).length, [mouvements]);
  const pistesParMois = useMemo(() => Object.fromEntries(periodes.filter(aUnEcart).map((p) => [p.mois, pistesEcart(p, mouvements)])), [periodes, mouvements]);
  const periode = mois === "tous" ? null : periodes.find((p) => p.mois === mois) ?? null;
  const sommes = totaux(affiches);
  const controle = compte ? controleSolde(compte, mouvements) : null;
  const nonRapproches = tous.filter((m) => m.type === "paiement_fournisseur" && m.debit > 0 && !m.reglementId).length;

  // Le mois choisi n'existe plus (autre compte, suppression) : retour à tous les mois.
  useEffect(() => {
    if (mois !== "tous" && !moisDispo.includes(mois)) setMois("tous");
  }, [mois, moisDispo]);

  async function enregistrerCompte(data: CompteInput) {
    if (compteOuvert === "modifier" && compte) {
      await updateCompte(compte.id, data);
      toast.success("Compte modifié");
    } else {
      await createCompte(societeId, data);
      toast.success("Compte créé");
      setChoisi(null);
    }
  }

  async function enregistrerMouvement(data: MouvementInput) {
    if (!compte) return;
    if (editing) {
      await updateMouvement(editing.id, data);
      toast.success("Mouvement modifié");
    } else {
      await addMouvement(compte.id, data);
      toast.success("Mouvement ajouté");
    }
    setEditing(null);
  }

  /** Ouvre la fiche du suivi client devise du client nommé dans l'encaissement (même devise, exercice de la date si le client a plusieurs fiches) avec le règlement prérempli ; sinon la liste des fiches. */
  async function rapprocherClient(m: MouvementBancaire) {
    const liste = () => navigate(`/suivi-devise/${societeId}`);
    try {
      const fiches = await api.get<{ id: string; client: string; devise: string; exercice: string }[]>(`/suivi-devise?societeId=${societeId}`);
      const candidates = fiches.filter((f) => f.devise === (compte?.devise ?? "") && libelleNommeLeClient(`${m.libelle} ${m.details}`, f.client));
      const duExercice = candidates.filter((f) => f.exercice === m.dateOp.slice(0, 4));
      const choisie = candidates.length === 1 ? candidates[0] : duExercice.length === 1 ? duExercice[0] : null;
      if (choisie) {
        navigate(`/suivi-devise/${societeId}/${choisie.id}`, { state: { encaissementId: m.id } });
      } else {
        toast.info(candidates.length > 1 ? "Plusieurs fiches correspondent à ce client : ouvrez la bonne, puis « Nouveau mouvement » et choisissez l'encaissement." : "Aucune fiche de suivi client devise ne correspond à ce libellé : choisissez ou créez la fiche du client.");
        liste();
      }
    } catch {
      liste();
    }
  }

  /** Ouvre le suivi fournisseur avec un règlement prérempli d'après ce paiement bancaire. */
  function rapprocher(m: MouvementBancaire) {
    // Cours de la dernière opération de change de la société avant ce paiement : proposé pour un règlement en devise.
    const cours = coursAvant(tous, m.dateOp);
    navigate(`/fournisseurs/${societeId}`, {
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

  return (
    <div>
      <BarreChargement actif={majEnCours} />
      <div data-tour="banque-summary">
        <SignatureLedgerBanner
          icon={Wallet}
          eyebrow="Clients & travail · Banque"
          title="Suivi bancaire"
          description={`${societe?.raisonSociale ?? "Société"} · ${societe?.code ?? ""}`}
          metrics={[
            { label: comptes.length > 1 ? "Comptes" : "Compte", value: comptes.length, loading: !aCharge },
            { label: mouvements.length > 1 ? "Mouvements" : "Mouvement", value: mouvements.length, loading: !aCharge },
            { label: "Paiements à rapprocher", value: nonRapproches, tone: nonRapproches > 0 ? "warning" : "default", loading: !aCharge },
            ...(controle && compte ? [{ label: `Solde calculé (${compte.devise})`, value: fmtMontant(controle.calcule) }] : []),
          ]}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {compte && (
                <Button variant="outline" className="signature-ledger__action" onClick={() => void exporterCompte(compte, mouvements, releves, enCours)}>
                  <Download className="h-4 w-4" />
                  Excel
                </Button>
              )}
              {!lectureSeule && compte && (
                <>
                  <Button variant="outline" className="signature-ledger__action" onClick={() => setImportOuvert(true)}>
                    <FileUp className="h-4 w-4" />
                    Importer un relevé
                  </Button>
                  <Button variant="outline" className="signature-ledger__action" onClick={() => setSaisieRapideOuverte(true)}>
                    <Table2 className="h-4 w-4" />
                    Saisie rapide
                  </Button>
                  <Button
                    variant="ledger"
                    onClick={() => {
                      setEditing(null);
                      setMouvementOuvert(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Nouveau mouvement
                  </Button>
                </>
              )}
              {!lectureSeule && !compte && (
                <Button variant="ledger" onClick={() => setCompteOuvert("nouveau")}>
                  <Plus className="h-4 w-4" />
                  Nouveau compte
                </Button>
              )}
            </div>
          }
        />
      </div>

      {!aCharge ? (
        <SqueletteBanque />
      ) : !compte ? (
        <div className="mt-4 flex flex-col items-center gap-3 rounded-xl border border-primary/10 bg-card px-4 py-14 text-center">
          <span className="grid size-[70px] place-items-center rounded-full bg-accent/15 text-primary">
            <Wallet className="size-7" aria-hidden="true" />
          </span>
          <p className="font-serif text-2xl font-medium text-primary">Aucun compte bancaire</p>
          <p className="max-w-md text-base text-muted-foreground">
            Créez un compte (banque, devise, solde de départ) puis importez son relevé pour suivre ses mouvements et rapprocher les paiements des fournisseurs.
          </p>
        </div>
      ) : (
        <div className={cn("mt-4 overflow-hidden rounded-xl border border-primary/10 bg-card transition-opacity", majEnCours && "opacity-70")}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-primary/10 px-5 py-3">
            <div className="flex flex-wrap items-center gap-3">
              <LedgerSegmented
                value={compte.id}
                onChange={(v) => {
                  setChoisi(v);
                  setMois("tous");
                }}
                options={comptes.map((c) => ({ value: c.id, label: `${c.banque} ${c.devise}` }))}
                ariaLabel="Choisir un compte"
              />
              {!lectureSeule && (
                <>
                  <Button variant="outline" size="sm" onClick={() => setCompteOuvert("nouveau")}>
                    <Plus className="h-3.5 w-3.5" />
                    Compte
                  </Button>
                  <button
                    type="button"
                    aria-label="Modifier ce compte"
                    onClick={() => setCompteOuvert("modifier")}
                    className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Supprimer ce compte"
                    onClick={() => setCompteToDelete(true)}
                    className="flex size-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={mois} onValueChange={setMois}>
                <SelectTrigger className="h-9 w-48" aria-label="Filtrer par mois">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="tous">Tous les mois</SelectItem>
                  {moisDispo.map((m) => (
                    <SelectItem key={m} value={m}>
                      {libelleMois(m)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button variant={seulementARevoir ? "ledger" : "outline"} size="sm" aria-pressed={seulementARevoir} onClick={() => setSeulementARevoir((v) => !v)} disabled={nbARevoir === 0 && !seulementARevoir}>
                <Flag className="h-3.5 w-3.5" />
                À revoir{nbARevoir > 0 ? ` (${nbARevoir})` : ""}
              </Button>
              {!lectureSeule && alertes !== null && (
                <Button variant={vueCoherence ? "ledger" : "outline"} size="sm" aria-pressed={vueCoherence} onClick={() => setVueCoherence((v) => !v)}>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Cohérence{alertes.length > 0 ? ` (${alertes.length})` : ""}
                </Button>
              )}
              {!lectureSeule && propositionsChanges.length > 0 && (
                <Button variant="outline" size="sm" onClick={() => setChangesOuverts(true)}>
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                  Changes à relier ({propositionsChanges.length})
                </Button>
              )}
              <Button variant={vueFrais ? "ledger" : "outline"} size="sm" aria-pressed={vueFrais} onClick={() => setVueFrais((v) => !v)} disabled={frais.nb === 0 && !vueFrais}>
                <Receipt className="h-3.5 w-3.5" />
                Frais bancaires{frais.nb > 0 ? ` (${frais.nb})` : ""}
              </Button>
              <Button variant={vueSociete ? "ledger" : "outline"} size="sm" aria-pressed={vueSociete} onClick={() => setVueSociete((v) => !v)}>
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Vue société
              </Button>
            </div>
          </div>

          {periode && compte && (
            <RapprochementMois
              periode={periode}
              pistes={pistesParMois[periode.mois]}
              devise={compte.devise}
              lectureSeule={lectureSeule}
              onSoldeReel={(v) => saveReleve(compte.id, periode.mois, v)}
              onAjouterEnCours={(data) => addEnCours(compte.id, periode.mois, data)}
              onRetirerEnCours={async (o) => {
                if (await demanderConfirmation({ titre: "Retirer cette opération en cours ?", message: `« ${o.designation} » sera retirée du rapprochement de ce mois.` })) await removeEnCours(o.id);
              }}
            />
          )}
          {vueCoherence && alertes !== null && <CoherenceBanque alertes={alertes} />}
          {vueFrais && compte && <FraisBancaires synthese={frais} devise={compte.devise} />}
          {mois === "tous" && !vueFrais && <SyntheseMensuelle periodes={periodes} pistes={pistesParMois} onChoisir={setMois} />}
          {affiches.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-muted-foreground">
              {mouvements.length === 0 ? "Aucun mouvement : importez le relevé de la banque ou ajoutez-en un." : "Aucun mouvement ce mois-ci."}
            </p>
          ) : (
            <MouvementsTable
              societeId={societeId}
              mouvements={affiches}
              soldes={soldes}
              vueSociete={vueSociete}
              lectureSeule={lectureSeule}
              onEdit={(m) => {
                setEditing(m);
                setMouvementOuvert(true);
              }}
              onDelete={setToDelete}
              onRapprocher={rapprocher}
              onARevoir={lectureSeule ? undefined : (m) => void marquerARevoir(m.id, !m.aRevoir)}
              onRapprocherClient={(m) => void rapprocherClient(m)}
              onDelierChange={(m) => void delierChange(m.id)}
              devise={compte?.devise}
              onConvertir={setConversionDe}
            />
          )}

          {controle && mois === "tous" && (
            <dl className="grid gap-x-6 gap-y-2 border-t-2 border-primary/15 bg-accent/[0.07] px-5 py-3 text-sm sm:grid-cols-3 lg:grid-cols-6">
              <Cle label="Solde de départ" valeur={`${fmtMontant(compte.soldeDepart)} ${compte.devise}`} />
              <Cle label={vueSociete ? "Total débit société" : "Total débit"} valeur={fmtMontant(vueSociete ? sommes.credit : sommes.debit)} />
              <Cle label={vueSociete ? "Total crédit société" : "Total crédit"} valeur={fmtMontant(vueSociete ? sommes.debit : sommes.credit)} />
              <Cle label="Solde calculé" valeur={`${fmtMontant(controle.calcule)} ${compte.devise}`} fort />
              <Cle label="Solde réel (relevé)" valeur={compte.soldeReel == null ? "—" : `${fmtMontant(compte.soldeReel)} ${compte.devise}`} />
              <Cle
                label="Écart"
                valeur={controle.ecart == null ? "—" : fmtMontant(controle.ecart)}
                fort
                alerte={controle.ecart !== null && controle.ecart !== 0}
              />
            </dl>
          )}
        </div>
      )}

      <CompteDialog
        open={compteOuvert !== null}
        onOpenChange={(o) => !o && setCompteOuvert(null)}
        compte={compteOuvert === "modifier" ? compte : null}
        onSubmit={enregistrerCompte}
      />

      {compte && (
        <>
          <ImportReleveDialog
            open={importOuvert}
            onOpenChange={setImportOuvert}
            devise={compte.devise}
            proposerSoldeDepart={mouvements.length === 0}
            mouvementsCompte={mouvements}
            onImport={async (liste, maj, mensuel) => {
              // Solde de départ et solde réel du relevé : mis à jour avec le compte, avant l'import des mouvements.
              if ((maj.ouverture && maj.ouverture.date) || maj.soldeReel) {
                await updateCompte(compte.id, {
                  ...compte,
                  ...(maj.ouverture?.date ? { soldeDepart: maj.ouverture.montant, dateDepart: maj.ouverture.date } : {}),
                  ...(maj.soldeReel ? { soldeReel: maj.soldeReel.montant, dateReel: maj.soldeReel.date } : {}),
                });
              }
              const { importes, ignores } = await importMouvements(compte.id, liste, mensuel);
              toast.success(`${importes} mouvement${importes > 1 ? "s" : ""} importé${importes > 1 ? "s" : ""}${ignores ? ` · ${ignores} déjà présent${ignores > 1 ? "s" : ""}` : ""}`);
            }}
          />
          <RelierChangesDialog
            open={changesOuverts}
            onOpenChange={setChangesOuverts}
            propositions={propositionsChanges}
            comptes={comptes}
            onLier={async (paires) => {
              await lierChanges(paires);
              toast.success(`${paires.length} change${paires.length > 1 ? "s" : ""} relié${paires.length > 1 ? "s" : ""}`);
            }}
          />
          <ConvertirEncaissementDialog
            open={conversionDe !== null}
            onOpenChange={(o) => !o && setConversionDe(null)}
            encaissement={conversionDe ? (tous.find((m) => m.id === conversionDe.id) ?? conversionDe) : null}
            mouvements={tous}
            devise={compte.devise}
            onEnregistrer={async (conversions) => {
              if (!conversionDe) return;
              await convertirEncaissement(conversionDe.id, conversions);
              toast.success(conversions.length === 0 ? "Liens retirés" : `Encaissement relié à ${conversions.length} change${conversions.length > 1 ? "s" : ""}`);
            }}
          />
          <SaisieRapideDialog
            open={saisieRapideOuverte}
            onOpenChange={setSaisieRapideOuverte}
            devise={compte.devise}
            dateParDefaut={(() => {
              const derniere = mouvements.reduce((max, m) => (m.dateOp > max ? m.dateOp : max), "");
              const d = derniere || new Date().toISOString().slice(0, 10);
              return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
            })()}
            onAjouter={async (liste) => {
              const { importes, ignores } = await importMouvements(compte.id, liste);
              toast.success(`${importes} mouvement${importes > 1 ? "s" : ""} ajouté${importes > 1 ? "s" : ""}${ignores ? ` · ${ignores} déjà présent${ignores > 1 ? "s" : ""} (même date, libellé et montant)` : ""}`);
            }}
          />
          <MouvementDialog
            open={mouvementOuvert}
            onOpenChange={(o) => {
              setMouvementOuvert(o);
              if (!o) setEditing(null);
            }}
            mouvement={editing}
            devise={compte.devise}
            onSubmit={enregistrerMouvement}
          />
        </>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Supprimer ce mouvement ?"
        description={toDelete?.reglementId ? "Il est rapproché d'un règlement fournisseur : le règlement est conservé, sans lien bancaire." : "Cette ligne du relevé sera supprimée."}
        confirmLabel="Supprimer"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          await removeMouvement(toDelete.id);
          toast.success("Mouvement supprimé");
          setToDelete(null);
        }}
      />

      <ConfirmDialog
        open={compteToDelete}
        onOpenChange={setCompteToDelete}
        title="Supprimer ce compte ?"
        description="Le compte et tous ses mouvements seront supprimés. Les règlements fournisseur déjà rapprochés sont conservés."
        confirmLabel="Supprimer le compte"
        destructive
        onConfirm={async () => {
          if (!compte) return;
          await removeCompte(compte.id);
          toast.success("Compte supprimé");
          setCompteToDelete(false);
          setChoisi(null);
        }}
      />
    </div>
  );
}

function Cle({ label, valeur, fort = false, alerte = false }: { label: string; valeur: string; fort?: boolean; alerte?: boolean }) {
  return (
    <div>
      <dt className="text-[0.66rem] font-bold uppercase tracking-[0.1em] text-muted-foreground">{label}</dt>
      <dd className={cn("mt-0.5 tabular-nums", fort ? "font-bold text-primary" : "text-foreground", alerte && "text-destructive")}>{valeur}</dd>
    </div>
  );
}

/** Premier chargement : la page garde sa forme (barre d'outils, tableau) pour que rien ne saute à l'arrivée des données. */
function SqueletteBanque() {
  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-primary/10 bg-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-primary/10 px-5 py-3" aria-hidden="true">
        <SqueletteOr className="h-7 w-24 rounded-full" />
        <SqueletteOr className="h-7 w-20 rounded-full" />
        <SqueletteOr className="ml-auto h-9 w-44 rounded-md" />
        <SqueletteOr className="h-9 w-24 rounded-md" />
        <SqueletteOr className="h-9 w-28 rounded-md" />
      </div>
      <SqueletteTableau colonnes="84px 84px minmax(14rem,1fr) 60px 80px 96px 100px 100px 112px 120px" lignes={8} droite={[6, 7, 8]} />
      <LegendeChargement>Chargement du suivi bancaire…</LegendeChargement>
    </div>
  );
}
