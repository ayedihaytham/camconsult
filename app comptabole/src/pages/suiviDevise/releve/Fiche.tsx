import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Banknote, Check, ChevronDown, FileSpreadsheet, FileText, Landmark, Package, Pencil, Plus, Split, Stamp, Trash2, Truck, Upload } from "lucide-react";
import { doublonsFactures } from "@/lib/facturesDoublons";
import { downloadTablesPdf } from "@/lib/pdfTables";
import { exportSuiviDeviseStyled } from "@/lib/suiviDevise/exportStyled";
import { encaissementsCandidats } from "@/lib/suiviDeviseBanque";
import { margeFacture, totauxAchats } from "@/lib/suiviDeviseMarge";
import { calcul, ecartFacture, etatSolde, LIBELLE_SOLDE, montantDevise, nonReparti, REGIME_LOT, releve, resteSignale, TYPE_MOUVEMENT, type LigneReleve } from "@/lib/suiviDeviseReleve";
import { cn, formatDate } from "@/lib/utils";
import { useBanque } from "@/store/banque";
import { useSuiviDevise } from "@/store/suiviDevise";
import type { SuiviDeviseFacture, SuiviDeviseFull, SuiviDeviseLot, SuiviDeviseMouvement, SuiviDeviseStockVente } from "@/types";
import { Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { ImportFactures, RepriseStock } from "./Panneaux";
import { Repartir, SaisieFacture, SaisieFiche, SaisieLot, SaisieMouvement } from "./Saisies";

/** Une saisie ouverte : nouvelle (en tête du relevé, ou dans son lot) ou la modification d'une ligne (à sa place). */
type Edition = { t: "facture"; id: string | null; lot?: string | null } | { t: "lot"; id: string | null } | { t: "mouvement"; id: string | null; encaissement?: string | null };
type Panneau = "stock" | "import" | "fiche" | null;
type Suppression = { t: "fiche" } | { t: "facture"; x: SuiviDeviseFacture } | { t: "lot"; x: SuiviDeviseLot } | { t: "mouvement"; x: SuiviDeviseMouvement };

const date = (d: string | null | undefined) => (d ? formatDate(d) : "sans date");

/** Le calcul du solde, terme à terme, et ce qu'il donne. */
export function Calcul({ full }: { full: SuiviDeviseFull }) {
  const e = etatSolde(full.solde);
  const dev = full.devise;
  const achats = totauxAchats(full.factures, dev);
  return (
    <section className="sd-calcul" aria-label="Calcul du solde">
      <ol>
        {calcul(full).map((l) => (
          <li key={l.libelle} className={cn(Math.abs(l.montant) < 0.0005 && l.moins && "is-nul")}>
            <small>{l.libelle}</small>
            <b>
              {l.moins && (
                <span className="sd-signe" aria-label="moins">
                  −
                </span>
              )}
              {montantDevise(l.montant, dev)}
            </b>
          </li>
        ))}
      </ol>
      <p className={cn("sd-solde", `is-${e}`)}>
        <small>{e === "solde" ? "Fiche soldée" : LIBELLE_SOLDE[e][0].toUpperCase() + LIBELLE_SOLDE[e].slice(1)}</small>
        <b>
          {montantDevise(Math.abs(full.solde), dev)} <span>{dev}</span>
        </b>
      </p>
      {(full.totalVentesLots > 0 || achats.nb > 0) && (
        <p className="sd-calcul__note">
          {full.totalVentesLots > 0 && `Ventes par lettre de crédit : ${montantDevise(full.totalVentesLots, dev)} ${dev}, payées par la banque ; seul leur écart entre dans le solde. `}
          {achats.nb > 0 && `Achats liés à ${achats.nb} vente${achats.nb > 1 ? "s" : ""} du stock : ${montantDevise(achats.achats, dev)} ${dev}, marge ${montantDevise(achats.marge, dev)} ${dev}.`}
        </p>
      )}
    </section>
  );
}

/**
 * Une fiche ouverte dans la liste, « le relevé » (docs/suivi-devise-releve.md) : les gestes, le calcul du solde, puis le relevé du client
 * ligne à ligne avec son solde courant. Une ligne s'ouvre dessous ; une saisie s'ouvre là où elle est demandée.
 */
export function Fiche({ full, societeId, societeNom, lecture, encaissementEntrant, onEncaissementVu, onSupprimee }: { full: SuiviDeviseFull; societeId: string; societeNom: string; lecture: boolean; encaissementEntrant?: string | null; onEncaissementVu: () => void; onSupprimee: () => void }) {
  const dev = full.devise;
  const update = useSuiviDevise((s) => s.update);
  const remove = useSuiviDevise((s) => s.remove);
  const addFacture = useSuiviDevise((s) => s.addFacture);
  const updateFacture = useSuiviDevise((s) => s.updateFacture);
  const removeFacture = useSuiviDevise((s) => s.removeFacture);
  const importFactures = useSuiviDevise((s) => s.importFactures);
  const addLot = useSuiviDevise((s) => s.addLot);
  const updateLot = useSuiviDevise((s) => s.updateLot);
  const removeLot = useSuiviDevise((s) => s.removeLot);
  const addMouvement = useSuiviDevise((s) => s.addMouvement);
  const updateMouvement = useSuiviDevise((s) => s.updateMouvement);
  const removeMouvement = useSuiviDevise((s) => s.removeMouvement);
  const fetchStockVentes = useSuiviDevise((s) => s.fetchStockVentes);
  const reprendreDuStock = useSuiviDevise((s) => s.reprendreDuStock);

  // Les encaissements du suivi bancaire de la société : un règlement s'y relie.
  const comptes = useBanque((s) => s.comptes);
  const mouvementsBanque = useBanque((s) => s.mouvements);
  const fetchBanque = useBanque((s) => s.fetchEtat);
  const clearBanque = useBanque((s) => s.clear);
  useEffect(() => {
    void fetchBanque(societeId).catch(() => undefined);
    return () => clearBanque();
  }, [societeId, fetchBanque, clearBanque]);

  const [ligne, setLigne] = useState<string | null>(null);
  const [edition, setEdition] = useState<Edition | null>(null);
  const [panneau, setPanneau] = useState<Panneau>(null);
  const [repartir, setRepartir] = useState<string | null>(null);
  const [suppression, setSuppression] = useState<Suppression | null>(null);
  const [ventesStock, setVentesStock] = useState<SuiviDeviseStockVente[]>([]);

  // Ventes du stock encore à reprendre : relues quand les factures de la fiche changent.
  const nbFactures = full.factures.length;
  useEffect(() => {
    let actuel = true;
    fetchStockVentes(full.id)
      .then((v) => actuel && setVentesStock(v))
      .catch(() => actuel && setVentesStock([]));
    return () => {
      actuel = false;
    };
  }, [full.id, nbFactures, full.client, full.exercice, full.devise, fetchStockVentes]);

  const enEdition = edition?.t === "mouvement" && edition.id ? full.mouvements.find((m) => m.id === edition.id) : undefined;
  const encaissements = useMemo(
    () => encaissementsCandidats(mouvementsBanque, comptes, dev, full.client, enEdition?.mouvementBancaireId ? { [enEdition.mouvementBancaireId]: enEdition.montant } : {}),
    [mouvementsBanque, comptes, dev, full.client, enEdition],
  );

  // Arrivée depuis le suivi bancaire (« Règlement client ») : un nouveau règlement s'ouvre sur cet encaissement, une fois la banque lue.
  useEffect(() => {
    if (!encaissementEntrant || comptes.length === 0) return;
    onEncaissementVu();
    if (encaissements.some((e) => e.mouvement.id === encaissementEntrant)) setEdition({ t: "mouvement", id: null, encaissement: encaissementEntrant });
    else toast.info("Cet encaissement est déjà entièrement relié, ou n'est pas dans la devise de cette fiche.");
  }, [encaissementEntrant, comptes.length, encaissements, onEncaissementVu]);

  const lignes = useMemo(() => releve(full), [full]);
  const doublons = useMemo(() => new Set(doublonsFactures(full.factures.map((f) => ({ id: f.id, numero: f.nFacture }))).keys()), [full.factures]);
  const lotDe = (id: string | null) => (id ? full.lots.find((l) => l.id === id) : undefined);

  const fermer = () => setEdition(null);
  const ouvrir = (e: Edition) => {
    setPanneau(null);
    setEdition(e);
  };
  async function enregistrer(action: () => Promise<void>, succes: string) {
    await action();
    toast.success(succes);
    setEdition(null);
  }

  async function exporterExcel() {
    try {
      await exportSuiviDeviseStyled(full, societeNom);
      toast.success("Relevé exporté");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export impossible");
    }
  }
  async function exporterPdf() {
    try {
      await downloadTablesPdf({
        title: `${full.client} — ${societeNom}`,
        subtitle: [full.exercice, `Devise : ${dev}`].filter(Boolean).join(", "),
        sheets: [
          {
            name: "Relevé",
            headerRow: true,
            rows: [["Date", "Pièce", "Libellé", "Doit", "Avoir", "Solde"], ...lignes.map((l) => [l.date ? formatDate(l.date) : "", l.piece, l.libelle, l.doit || "", l.avoir || "", l.solde]), ["SOLDE", "", "", "", "", full.solde]],
          },
        ],
        fileName: `Suivi_devise_${full.client}_${full.exercice}`,
      });
    } catch {
      toast.error("PDF impossible");
    }
  }

  const nouvelle = edition && !edition.id && !(edition.t === "facture" && edition.lot);
  const saisieNouvelle = nouvelle && edition && (
    <div className="sd-nouvelle">
      {edition.t === "facture" && <SaisieFacture full={full} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => addFacture(full.id, v), "Facture ajoutée")} />}
      {edition.t === "lot" && <SaisieLot devise={dev} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => addLot(full.id, v), "Lettre de crédit ajoutée")} />}
      {edition.t === "mouvement" && (
        <SaisieMouvement full={full} encaissements={encaissements} encaissementInitial={edition.encaissement} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => addMouvement(full.id, v), `${TYPE_MOUVEMENT[v.type]} ajouté${v.type === "charge_transport" ? "e" : ""}`)} />
      )}
    </div>
  );

  /* --- Ce qui s'ouvre sous une ligne --- */
  const gestes = (modifier: () => void, supprimer: () => void, avant?: React.ReactNode) =>
    !lecture && (
      <div className="sd-gestes">
        {avant}
        <button type="button" className="efq-b is-petit" onClick={modifier}>
          <Pencil aria-hidden="true" />
          Modifier
        </button>
        <button type="button" className="efq-b is-petit" onClick={supprimer}>
          <Trash2 aria-hidden="true" />
          Supprimer
        </button>
      </div>
    );

  const detailFacture = (x: SuiviDeviseFacture) => {
    if (edition?.t === "facture" && edition.id === x.id) return <SaisieFacture full={full} facture={x} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => updateFacture(x.id, v), "Facture modifiée")} />;
    const lot = lotDe(x.lotId);
    const marge = margeFacture(x, dev);
    const par = full.mouvements.filter((m) => m.affectations.some((a) => a.factureId === x.id));
    return (
      <div className="sd-detail">
        {doublons.has(x.id) && (
          <p className="sd-alerte" role="alert">
            <AlertTriangle aria-hidden="true" />
            Ce n° est aussi celui d'une autre facture de la fiche : vérifiez pour ne pas compter deux fois la même vente.
          </p>
        )}
        <dl className="sd-dit">
          <div>
            <dt>Produit</dt>
            <dd>
              {x.designationProduit || "–"}
              <small>
                {x.qteTonnes.toLocaleString("fr-FR")} t à {montantDevise(x.pu, dev)} {dev}
              </small>
            </dd>
          </div>
          <div>
            <dt>Paiement</dt>
            <dd>
              {x.modePaiement || "–"}
              <small>{lot ? `${lot.libelle || "lot"}, lettre de crédit` : "hors lettre de crédit"}</small>
            </dd>
          </div>
          <div>
            <dt>Fournisseur</dt>
            <dd>
              {x.fournisseur || "–"}
              <small>{x.nSecondaire ? `n° secondaire ${x.nSecondaire}` : " "}</small>
            </dd>
          </div>
          <div>
            <dt>Origine, marge</dt>
            <dd>
              {x.mouvementStockId ? "Reprise du stock" : "Saisie"}
              <small>
                {x.achatNumFacture ? `achat ${x.achatNumFacture}${x.achatMontant ? `, ${montantDevise(x.achatMontant, x.achatDevise)} ${x.achatDevise}` : ""}` : "aucun achat lié"}
                {marge !== null ? `, marge ${montantDevise(marge, dev)} ${dev}` : ""}
              </small>
            </dd>
          </div>
        </dl>
        {x.avoirMontant ? (
          <p className="sd-note">
            Avoir noté sur la facture : {montantDevise(x.avoirMontant, dev)} {dev}
            {x.avoirDate ? ` le ${formatDate(x.avoirDate)}` : ""}, pour mémoire ; un avoir qui diminue le solde se saisit en mouvement.
          </p>
        ) : null}
        {lot ? (
          <p className="sd-note">
            Payée par lettre de crédit : elle n'entre pas dans le solde. Seul son écart compte : {ecartFacture(x, lot).formule} ={" "}
            <b>
              {montantDevise(ecartFacture(x, lot).montant, dev)} {dev}
            </b>
            .
          </p>
        ) : null}
        {(!lot || par.length > 0) && (
          <ul className="sd-par">
            {par.map((m) => (
              <li key={m.id}>
                <Banknote aria-hidden="true" />
                <span>
                  {TYPE_MOUVEMENT[m.type]} du {date(m.date)}
                </span>
                <b>
                  {montantDevise(m.affectations.filter((a) => a.factureId === x.id).reduce((t, a) => t + a.montant, 0), dev)} {dev}
                </b>
              </li>
            ))}
            {par.length === 0 && <li className="efq-doux">Aucun règlement réparti sur cette facture.</li>}
            <li className={x.reste > 0.0005 ? "is-reste" : "is-ok"}>
              <span>{x.reste > 0.0005 ? "Reste à encaisser" : x.reste < -0.0005 ? "Réglée au-delà de son montant" : "Encaissée"}</span>
              <b>{Math.abs(x.reste) > 0.0005 ? `${montantDevise(x.reste, dev)} ${dev}` : <Check aria-label="oui" />}</b>
            </li>
          </ul>
        )}
        {gestes(
          () => ouvrir({ t: "facture", id: x.id }),
          () => setSuppression({ t: "facture", x }),
        )}
      </div>
    );
  };

  const detailMouvement = (m: SuiviDeviseMouvement) => {
    if (edition?.t === "mouvement" && edition.id === m.id)
      return <SaisieMouvement full={full} mouvement={m} encaissements={encaissements} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => updateMouvement(m.id, v), "Mouvement modifié")} />;
    const libre = nonReparti(m);
    return (
      <div className="sd-detail">
        {m.type === "reglement" ? (
          <>
            <p className={cn("sd-banque", !m.mouvementBancaireId && "is-sans")}>
              <Landmark aria-hidden="true" />
              {m.mouvementBancaireId ? (
                <span>
                  {m.automatique ? "Relié automatiquement à l'encaissement" : "Encaissement"} du suivi bancaire, {date(m.banqueDate)} : <b>{m.banqueLibelle || "sans libellé"}</b>
                </span>
              ) : (
                <span>Saisi à la main, sans lien avec le suivi bancaire.</span>
              )}
            </p>
            <ul className="sd-par">
              {m.affectations.map((a) => {
                const x = full.factures.find((f) => f.id === a.factureId);
                return (
                  <li key={a.factureId}>
                    <Split aria-hidden="true" />
                    <span>
                      {x?.nFacture || "Facture"}, du {date(x?.dateFacture)}
                    </span>
                    <b>
                      {montantDevise(a.montant, dev)} {dev}
                    </b>
                  </li>
                );
              })}
              {libre > 0.0005 && (
                <li className="is-reste">
                  <span>Pas encore réparti</span>
                  <b>
                    {montantDevise(libre, dev)} {dev}
                  </b>
                </li>
              )}
            </ul>
            {repartir === m.id && (
              <Repartir
                full={full}
                mouvement={m}
                libre={libre}
                onFermer={() => setRepartir(null)}
                onRepartir={async (affectations) => {
                  await updateMouvement(m.id, { affectations });
                  toast.success("Règlement réparti");
                  setRepartir(null);
                }}
              />
            )}
          </>
        ) : (
          <p className="sd-note">
            {m.type === "avoir" ? "Un avoir accordé au client diminue ce qu'il doit." : "Une charge de transport supportée diminue ce que le client doit."}
            {m.lotId ? ` Rattaché au lot ${lotDe(m.lotId)?.libelle || "sans nom"}.` : ""}
          </p>
        )}
        {gestes(
          () => ouvrir({ t: "mouvement", id: m.id }),
          () => setSuppression({ t: "mouvement", x: m }),
          libre > 0.0005 && repartir !== m.id && (
            <button type="button" className="efq-b is-petit is-plein" onClick={() => setRepartir(m.id)}>
              <Split aria-hidden="true" />
              Répartir {montantDevise(libre, dev)} {dev}
            </button>
          ),
        )}
      </div>
    );
  };

  const detailLot = (l: SuiviDeviseLot) => {
    if (edition?.t === "lot" && edition.id === l.id) return <SaisieLot lot={l} devise={dev} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => updateLot(l.id, v), "Lot modifié")} />;
    const siennes = full.factures.filter((x) => x.lotId === l.id);
    return (
      <div className="sd-detail">
        <p className="sd-formule">
          <span>
            {l.incoterm ? `${l.incoterm}, ` : ""}
            {REGIME_LOT[l.type]}
            {l.quantiteTonnes ? `, ${l.quantiteTonnes.toLocaleString("fr-FR")} t prévues` : ""}
            {l.prixRendu ? `, prix rendu ${montantDevise(l.prixRendu, dev)}` : ""}
            {l.rabais ? `, rabais ${montantDevise(l.rabais, dev)}` : ""}
          </span>
          <b>
            Écart du lot {montantDevise(l.ecart, dev)} {dev}
          </b>
        </p>
        {siennes.length > 0 ? (
          <ul className="sd-lot">
            {siennes.map((x) => {
              const e = ecartFacture(x, l);
              const ouverte = edition?.t === "facture" && edition.id === x.id;
              return (
                <li key={x.id}>
                  {ouverte ? (
                    <SaisieFacture full={full} facture={x} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => updateFacture(x.id, v), "Facture modifiée")} />
                  ) : (
                    <>
                      <span>
                        <b>{x.nFacture || "Sans n°"}</b>
                        <small>
                          {date(x.dateFacture)}, {montantDevise(x.montantTotal, dev)} {dev} payés par la banque
                        </small>
                      </span>
                      <span className="sd-lot__formule">{e.formule}</span>
                      <b className="sd-mt">{montantDevise(e.montant, dev)}</b>
                      {!lecture && (
                        <MenuEtats
                          libelle={`Facture ${x.nFacture}`}
                          choix={[
                            { libelle: "Modifier la facture", icone: Pencil, onChoisir: () => ouvrir({ t: "facture", id: x.id }) },
                            { libelle: "Supprimer la facture", icone: Trash2, rouge: true, onChoisir: () => setSuppression({ t: "facture", x }) },
                          ]}
                        />
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="efq-doux">Aucune facture dans ce lot.</p>
        )}
        {edition?.t === "facture" && !edition.id && edition.lot === l.id && (
          <SaisieFacture full={full} lotInitial={l.id} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => addFacture(full.id, v), "Facture ajoutée au lot")} />
        )}
        {gestes(
          () => ouvrir({ t: "lot", id: l.id }),
          () => setSuppression({ t: "lot", x: l }),
          !(edition?.t === "facture" && edition.lot === l.id) && (
            <button type="button" className="efq-b is-petit" onClick={() => ouvrir({ t: "facture", id: null, lot: l.id })}>
              <Plus aria-hidden="true" />
              Facture du lot
            </button>
          ),
        )}
      </div>
    );
  };

  const detailOuverture = () => (
    <div className="sd-detail">
      <p className="sd-note">
        Report de l'exercice précédent, saisi à la main et repris tel quel dans le solde : positif, il diminue ce que le client doit.
      </p>
      {!lecture && (
        <div className="sd-gestes">
          <button type="button" className="efq-b is-petit" onClick={() => (setEdition(null), setPanneau("fiche"))}>
            <Pencil aria-hidden="true" />
            Modifier le report
          </button>
        </div>
      )}
    </div>
  );

  const detail = (l: LigneReleve) => (l.facture ? detailFacture(l.facture) : l.mouvement ? detailMouvement(l.mouvement) : l.lot ? detailLot(l.lot) : detailOuverture());

  const nbStock = ventesStock.length;
  return (
    <>
      {!lecture && (
        <div className="sd-outils" data-tour="devise-gestes">
          <button type="button" className="efq-b is-petit is-plein" onClick={() => ouvrir({ t: "facture", id: null })}>
            <Plus aria-hidden="true" />
            Facture
          </button>
          <button type="button" className="efq-b is-petit" onClick={() => ouvrir({ t: "mouvement", id: null })}>
            <Banknote aria-hidden="true" />
            Règlement, avoir, charge
          </button>
          <button type="button" className="efq-b is-petit" onClick={() => ouvrir({ t: "lot", id: null })}>
            <Stamp aria-hidden="true" />
            Lettre de crédit
          </button>
          {nbStock > 0 && (
            <button type="button" className="efq-b is-petit" aria-expanded={panneau === "stock"} onClick={() => (setEdition(null), setPanneau(panneau === "stock" ? null : "stock"))}>
              <Package aria-hidden="true" />
              Reprendre du stock <b className="sd-compte">{nbStock}</b>
            </button>
          )}
          <span className="sd-outils__fin">
            <MenuEtats
              libelle={`Autres gestes de la fiche ${full.client}`}
              texte="Plus"
              icone={ChevronDown}
              inverse
              choix={[
                { libelle: "Importer des factures (Excel)", icone: Upload, onChoisir: () => (setEdition(null), setPanneau("import")) },
                { libelle: "Exporter le relevé en Excel", icone: FileSpreadsheet, onChoisir: () => void exporterExcel() },
                { libelle: "Exporter le relevé en PDF", icone: FileText, onChoisir: () => void exporterPdf() },
                { libelle: "Modifier la fiche", icone: Pencil, onChoisir: () => (setEdition(null), setPanneau("fiche")) },
                { libelle: "Supprimer la fiche", icone: Trash2, rouge: true, onChoisir: () => setSuppression({ t: "fiche" }) },
              ]}
            />
          </span>
        </div>
      )}
      {lecture && (
        <div className="sd-outils">
          <MenuEtats
            libelle="Exporter le relevé"
            texte="Exporter"
            icone={ChevronDown}
            inverse
            choix={[
              { libelle: "Le relevé en Excel", icone: FileSpreadsheet, onChoisir: () => void exporterExcel() },
              { libelle: "Le relevé en PDF", icone: FileText, onChoisir: () => void exporterPdf() },
            ]}
          />
        </div>
      )}
      {panneau === "stock" && <RepriseStock full={full} ventes={ventesStock} onFermer={() => setPanneau(null)} onReprendre={(ids) => reprendreDuStock(full.id, ids)} />}
      {panneau === "import" && <ImportFactures full={full} onFermer={() => setPanneau(null)} onImporter={(l) => importFactures(full.id, l)} />}
      {panneau === "fiche" && (
        <SaisieFiche
          fiche={full}
          onFermer={() => setPanneau(null)}
          onEnregistrer={async (v) => {
            await update(full.id, v);
            toast.success("Fiche modifiée");
            setPanneau(null);
          }}
        />
      )}
      {saisieNouvelle}
      {doublons.size > 0 && (
        <p role="alert" className="sd-alerte">
          <AlertTriangle aria-hidden="true" />
          N° de facture en double dans cette fiche : {[...new Set(full.factures.filter((f) => doublons.has(f.id)).map((f) => f.nFacture))].join(", ")}. Vérifiez pour ne pas compter deux fois la même vente.
        </p>
      )}

      <Calcul full={full} />

      {lignes.length === 0 ? (
        <div className="sd-releve__vide">
          <p>Aucune facture ni aucun mouvement : le relevé de {full.client} commencera à la première vente.</p>
          {!lecture && (
            <span className="sd-gestes">
              <button type="button" className="efq-b is-petit is-plein" onClick={() => ouvrir({ t: "facture", id: null })}>
                <Plus aria-hidden="true" />
                Première facture
              </button>
              <button type="button" className="efq-b is-petit" onClick={() => setPanneau("import")}>
                <Upload aria-hidden="true" />
                Importer des factures
              </button>
            </span>
          )}
        </div>
      ) : (
        <div className="sd-releve" data-tour="devise-releve">
          <div className="sd-releve__tete" aria-hidden="true">
            <span>Date</span>
            <span>Pièce</span>
            <span>Libellé</span>
            <span>Doit</span>
            <span>Avoir</span>
            <span>Solde</span>
          </div>
          <ol className="sd-lignes" aria-label={`Relevé de ${full.client}`}>
            {lignes.map((l) => {
              const ouverte = ligne === l.id || (edition?.id === l.id && edition !== null);
              const libre = l.mouvement ? nonReparti(l.mouvement) : 0;
              return (
                <li key={l.id} id={`sd-l-${l.id}`} className={cn("sd-ligne", `is-${l.sorte}`, ouverte && "is-ouvert")}>
                  <div className="sd-ligne__tete">
                    <span className="sd-ligne__date">{l.date ? formatDate(l.date) : l.sorte === "ouverture" ? "Ouverture" : "sans date"}</span>
                    <span className="sd-ligne__piece">
                      <button type="button" aria-expanded={ouverte} aria-controls={`sd-d-${l.id}`} onClick={() => (setLigne(ouverte ? null : l.id), ouverte && edition?.id === l.id && setEdition(null))}>
                        {l.piece}
                      </button>
                    </span>
                    <span className="sd-ligne__lib">
                      {l.libelle}
                      {l.facture && doublons.has(l.facture.id) && <AlertTriangle className="sd-ligne__alerte" aria-label="N° en double" />}
                      {l.facture?.mouvementStockId && <span className="efq-ton is-gris">stock</span>}
                      {l.facture && resteSignale(l.facture) && <span className="efq-ton is-ambre">reste {montantDevise(l.facture.reste, dev)}</span>}
                      {libre > 0.0005 && <span className="efq-ton is-rouge">{montantDevise(libre, dev)} à répartir</span>}
                      {l.mouvement?.mouvementBancaireId && <Landmark className="sd-ligne__banque" aria-label="Relié au suivi bancaire" />}
                      {l.mouvement?.type === "charge_transport" && <Truck className="sd-ligne__icone" aria-hidden="true" />}
                    </span>
                    <span className="sd-ligne__n is-doit">{l.doit ? montantDevise(l.doit, dev) : ""}</span>
                    <span className="sd-ligne__n is-avoir">{l.avoir ? montantDevise(l.avoir, dev) : ""}</span>
                    <span className={cn("sd-ligne__n is-solde", l.solde < -0.0005 && "is-credit")}>{montantDevise(l.solde, dev)}</span>
                  </div>
                  {ouverte && <div id={`sd-d-${l.id}`}>{detail(l)}</div>}
                </li>
              );
            })}
          </ol>
          <p className="sd-releve__pied">
            <span>Solde, {LIBELLE_SOLDE[etatSolde(full.solde)]}</span>
            <b>
              {montantDevise(full.solde, dev)} {dev}
            </b>
          </p>
        </div>
      )}

      {suppression && (
        <Confirmer
          titre={
            suppression.t === "fiche"
              ? `Supprimer la fiche ${full.client} ?`
              : suppression.t === "facture"
                ? `Supprimer la facture ${suppression.x.nFacture || "sans n°"} ?`
                : suppression.t === "lot"
                  ? `Supprimer le lot ${suppression.x.libelle || "sans nom"} ?`
                  : `Supprimer ${TYPE_MOUVEMENT[suppression.x.type].toLowerCase()} du ${date(suppression.x.date)} ?`
          }
          texte={
            suppression.t === "fiche"
              ? `La fiche ${full.client} (${full.exercice ? `${full.exercice}, ` : ""}${dev}) disparaît avec ses ${full.factures.length} facture${full.factures.length > 1 ? "s" : ""}, ses lots et ses ${full.mouvements.length} mouvement${full.mouvements.length > 1 ? "s" : ""}. Les ventes reprises du stock y restent et redeviennent à reprendre.`
              : suppression.t === "facture"
                ? `${montantDevise(suppression.x.montantTotal, dev)} ${dev}${suppression.x.regle > 0 ? `, dont ${montantDevise(suppression.x.regle, dev)} répartis par des règlements qui redeviennent libres` : ""}. ${suppression.x.mouvementStockId ? "La vente du stock redevient à reprendre." : ""}`
                : suppression.t === "lot"
                  ? "Les factures et mouvements du lot ne sont pas supprimés : ils repassent sans lot, et les factures comptent alors comme des ventes par virement."
                  : `${montantDevise(suppression.x.montant, dev)} ${dev}${suppression.x.mouvementBancaireId ? ", relié à un encaissement du suivi bancaire qui redevient à affecter" : ""}.`
          }
          action="Supprimer"
          onFermer={() => setSuppression(null)}
          onOui={async () => {
            const s = suppression;
            if (s.t === "fiche") {
              await remove(full.id);
              toast.success(`Fiche ${full.client} supprimée`);
              onSupprimee();
            } else if (s.t === "facture") {
              await removeFacture(s.x.id);
              toast.success("Facture supprimée");
            } else if (s.t === "lot") {
              await removeLot(s.x.id);
              toast.success("Lot supprimé");
            } else {
              await removeMouvement(s.x.id);
              toast.success("Mouvement supprimé");
            }
          }}
        />
      )}
    </>
  );
}
