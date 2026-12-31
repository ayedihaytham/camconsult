import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { AlertTriangle, Banknote, Check, FileSpreadsheet, FileText, Landmark, Package, Pencil, Plus, Split, Stamp, Trash2, Truck, Upload } from "lucide-react";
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
import { Confirmer } from "@/pages/etatsFinanciers/cloture/pieces";
import { useEcran } from "./ecran";
import { ImportFactures, RepriseStock } from "./Panneaux";
import { Repartir, SaisieFacture, SaisieFiche, SaisieLot, SaisieMouvement } from "./Saisies";

type Suppression = { t: "fiche" } | { t: "facture"; x: SuiviDeviseFacture } | { t: "lot"; x: SuiviDeviseLot } | { t: "mouvement"; x: SuiviDeviseMouvement };

const date = (d: string | null | undefined) => (d ? formatDate(d) : "sans date");

/** Le calcul du solde, terme à terme, et ce qu'il donne. Chaque terme porte son signe réel ; un terme nul ne s'écrit pas. */
export function Calcul({ full }: { full: SuiviDeviseFull }) {
  const e = etatSolde(full.solde);
  const dev = full.devise;
  const achats = totauxAchats(full.factures, dev);
  const termes = calcul(full)
    .map((l, i) => {
      const effet = l.moins ? -l.montant : l.montant;
      const libelle = l.libelle === "Report d'ouverture" ? (effet > 0 ? "Report dû" : "Report en avoir") : l.libelle;
      const signe = effet < 0 ? "−" : i > 0 ? "+" : "";
      return { libelle, signe, montant: Math.abs(l.montant), premier: i === 0 };
    })
    .filter((t) => t.premier || t.montant >= 0.0005);
  return (
    <section className="sd-calcul" aria-label="Calcul du solde">
      <ol>
        {termes.map((t) => (
          <li key={t.libelle}>
            <small>{t.libelle}</small>
            <b>
              {t.signe && `${t.signe} `}
              {montantDevise(t.montant, dev)}
            </b>
          </li>
        ))}
        <li className={cn("sd-solde", `is-${e}`)}>
          <small>{e === "solde" ? "Fiche soldée" : LIBELLE_SOLDE[e][0].toUpperCase() + LIBELLE_SOLDE[e].slice(1)}</small>
          <b>
            {montantDevise(Math.abs(full.solde), dev)} <span>{dev}</span>
          </b>
        </li>
      </ol>
      {(full.totalVentesLots > 0 || achats.nb > 0) && (
        <p className="sd-calcul__note">
          {full.totalVentesLots > 0 && `Ventes par lettre de crédit : ${montantDevise(full.totalVentesLots, dev)} ${dev}, payées par la banque ; seul leur écart entre dans le solde. `}
          {achats.nb > 0 && `Achats liés à ${achats.nb} vente${achats.nb > 1 ? "s" : ""} du stock : ${montantDevise(achats.achats, dev)} ${dev}, marge ${montantDevise(achats.marge, dev)} ${dev}.`}
        </p>
      )}
    </section>
  );
}

/** Des informations en cases égales. */
function Cases({ cases }: { cases: [string, React.ReactNode, React.ReactNode?][] }) {
  return (
    <dl className="sd-grille">
      {cases.map(([titre, valeur, sous]) => (
        <div key={titre}>
          <dt>{titre}</dt>
          <dd>
            {valeur}
            {sous ? <small>{sous}</small> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Une fiche sur son écran, « le relevé » (docs/suivi-devise-releve.md) : les gestes, le calcul du solde, puis le relevé du client ligne à
 * ligne avec son solde courant. Une ligne s'ouvre en carte par-dessus ; une saisie, l'import et la reprise du stock ont leur écran.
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

  const { params, aller, fermer: revenir } = useEcran();
  const saisie = params.get("saisie");
  const piece = params.get("piece");
  const ligne = params.get("ligne");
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

  const enEdition = saisie === "mouvement" && piece ? full.mouvements.find((m) => m.id === piece) : undefined;
  const encaissements = useMemo(
    () => encaissementsCandidats(mouvementsBanque, comptes, dev, full.client, enEdition?.mouvementBancaireId ? { [enEdition.mouvementBancaireId]: enEdition.montant } : {}),
    [mouvementsBanque, comptes, dev, full.client, enEdition],
  );

  // Arrivée depuis le suivi bancaire (« Règlement client ») : un nouveau règlement s'ouvre sur cet encaissement, une fois la banque lue.
  useEffect(() => {
    if (!encaissementEntrant || comptes.length === 0) return;
    onEncaissementVu();
    if (encaissements.some((e) => e.mouvement.id === encaissementEntrant)) aller({ saisie: "mouvement", piece: null, ligne: null, enc: encaissementEntrant }, true);
    else toast.info("Cet encaissement est déjà entièrement relié, ou n'est pas dans la devise de cette fiche.");
    // `aller` suit l'adresse : seuls l'encaissement entrant et la banque lue comptent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encaissementEntrant, comptes.length, encaissements, onEncaissementVu]);

  const lignes = useMemo(() => releve(full), [full]);
  const doublons = useMemo(() => new Set(doublonsFactures(full.factures.map((f) => ({ id: f.id, numero: f.nFacture }))).keys()), [full.factures]);
  const lotDe = (id: string | null) => (id ? full.lots.find((l) => l.id === id) : undefined);

  const RIEN = { saisie: null, piece: null, lot: null, enc: null };
  const fermer = () => revenir(RIEN);
  const fermerCarte = () => {
    setRepartir(null);
    revenir({ ligne: null });
  };
  const ouvrir = (s: string, id: string | null = null, lot: string | null = null) => aller({ saisie: s, piece: id, lot, enc: null });
  async function enregistrer(action: () => Promise<void>, succes: string) {
    await action();
    toast.success(succes);
    fermer();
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

  /* --- Les écrans de saisie --- */
  const contexte = `${full.client} · ${[dev, full.exercice].filter(Boolean).join(" ")}`;
  const factureVisee = piece ? full.factures.find((x) => x.id === piece) : undefined;
  const lotVise = piece ? full.lots.find((x) => x.id === piece) : undefined;
  const lotDeLaSaisie = params.get("lot");
  const ecran = (() => {
    if (lecture || !saisie) return null;
    if (saisie === "facture" && (!piece || factureVisee))
      return (
        <SaisieFacture
          key={piece ?? "neuve"}
          full={full}
          facture={factureVisee}
          lotInitial={lotDeLaSaisie}
          onFermer={fermer}
          onEnregistrer={(v) => enregistrer(() => (factureVisee ? updateFacture(factureVisee.id, v) : addFacture(full.id, v)), factureVisee ? "Facture modifiée" : "Facture ajoutée")}
        />
      );
    if (saisie === "lot" && (!piece || lotVise))
      return (
        <SaisieLot key={piece ?? "neuf"} lot={lotVise} devise={dev} contexte={contexte} onFermer={fermer} onEnregistrer={(v) => enregistrer(() => (lotVise ? updateLot(lotVise.id, v) : addLot(full.id, v)), lotVise ? "Lot modifié" : "Lettre de crédit ajoutée")} />
      );
    if (saisie === "mouvement" && (!piece || enEdition))
      return (
        <SaisieMouvement
          key={piece ?? params.get("enc") ?? "neuf"}
          full={full}
          mouvement={enEdition}
          encaissements={encaissements}
          encaissementInitial={params.get("enc")}
          onFermer={fermer}
          onEnregistrer={(v) =>
            enregistrer(() => (enEdition ? updateMouvement(enEdition.id, v) : addMouvement(full.id, v)), enEdition ? "Mouvement modifié" : `${TYPE_MOUVEMENT[v.type]} ajouté${v.type === "charge_transport" ? "e" : ""}`)
          }
        />
      );
    if (saisie === "stock") return <RepriseStock full={full} ventes={ventesStock} onFermer={fermer} onReprendre={(ids) => reprendreDuStock(full.id, ids)} />;
    if (saisie === "import") return <ImportFactures full={full} onFermer={fermer} onImporter={(l) => importFactures(full.id, l)} />;
    if (saisie === "fiche")
      return (
        <SaisieFiche
          fiche={full}
          onFermer={fermer}
          onEnregistrer={async (v) => {
            await update(full.id, v);
            toast.success("Fiche modifiée");
            fermer();
          }}
        />
      );
    return null;
  })();
  if (ecran) return ecran;

  /* --- Ce que la carte d'une ligne montre --- */
  const pied = (modifier: () => void, supprimer: () => void, noms: [string, string], avant?: React.ReactNode) =>
    !lecture && (
      <div className="sd-carte-f__pied">
        {avant}
        <button type="button" className="efq-b" onClick={modifier}>
          <Pencil aria-hidden="true" />
          {noms[0]}
        </button>
        <button type="button" className="efq-b ef5-danger" onClick={supprimer}>
          <Trash2 aria-hidden="true" />
          {noms[1]}
        </button>
      </div>
    );

  const detailFacture = (x: SuiviDeviseFacture) => {
    const lot = lotDe(x.lotId);
    const marge = margeFacture(x, dev);
    const par = full.mouvements.filter((m) => m.affectations.some((a) => a.factureId === x.id));
    return (
      <>
        {doublons.has(x.id) && (
          <p className="sd-alerte" role="alert">
            <AlertTriangle aria-hidden="true" />
            Ce n° est aussi celui d'une autre facture de la fiche : vérifiez pour ne pas compter deux fois la même vente.
          </p>
        )}
        <Cases
          cases={[
            ["Produit", x.designationProduit || "–", `${x.qteTonnes.toLocaleString("fr-FR")} t`],
            ["Prix unitaire", `${montantDevise(x.pu, dev)} ${dev}`],
            ["Montant", `${montantDevise(x.montantTotal, dev)} ${dev}`],
            ["Paiement", x.modePaiement || "–", lot ? `${lot.libelle || "lot"}, lettre de crédit` : "hors lettre de crédit"],
            ["Encaissé", `${montantDevise(x.regle, dev)} ${dev}`],
            ["Origine", x.mouvementStockId ? "Reprise du stock" : "Saisie", x.achatNumFacture ? `achat ${x.achatNumFacture}${x.achatMontant ? `, ${montantDevise(x.achatMontant, x.achatDevise)} ${x.achatDevise}` : ""}${marge !== null ? `, marge ${montantDevise(marge, dev)} ${dev}` : ""}` : null],
            ...(x.fournisseur || x.nSecondaire ? ([["Fournisseur", x.fournisseur || "–", x.nSecondaire ? `n° secondaire ${x.nSecondaire}` : null]] as [string, React.ReactNode, React.ReactNode][]) : []),
          ]}
        />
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
                <span>
                  {TYPE_MOUVEMENT[m.type]} du {date(m.date)}
                </span>
                <b>
                  {montantDevise(m.affectations.filter((a) => a.factureId === x.id).reduce((t, a) => t + a.montant, 0), dev)} {dev}
                </b>
              </li>
            ))}
            <li className={x.reste > 0.0005 ? "is-reste" : "is-ok"}>
              <span>{x.reste > 0.0005 ? "Reste à encaisser" : x.reste < -0.0005 ? "Réglée au-delà de son montant" : "Encaissée"}</span>
              <b>{Math.abs(x.reste) > 0.0005 ? `${montantDevise(x.reste, dev)} ${dev}` : <Check aria-label="oui" />}</b>
            </li>
          </ul>
        )}
        {pied(
          () => ouvrir("facture", x.id),
          () => setSuppression({ t: "facture", x }),
          ["Modifier la facture", "Supprimer la facture"],
        )}
      </>
    );
  };

  const detailMouvement = (m: SuiviDeviseMouvement) => {
    const libre = nonReparti(m);
    return (
      <>
        <Cases
          cases={[
            ["Nature", TYPE_MOUVEMENT[m.type]],
            ["Date", date(m.date)],
            ["Montant", `${montantDevise(m.montant, dev)} ${dev}`],
            ...(m.lotId ? ([["Lettre de crédit", lotDe(m.lotId)?.libelle || "sans nom"]] as [string, React.ReactNode][]) : []),
          ]}
        />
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
            {(m.affectations.length > 0 || libre > 0.0005) && (
              <ul className="sd-par">
                {m.affectations.map((a) => {
                  const x = full.factures.find((f) => f.id === a.factureId);
                  return (
                    <li key={a.factureId}>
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
            )}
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
          <p className="sd-note">{m.type === "avoir" ? "Un avoir accordé au client diminue ce qu'il doit." : "Une charge de transport supportée diminue ce que le client doit."}</p>
        )}
        {pied(
          () => ouvrir("mouvement", m.id),
          () => setSuppression({ t: "mouvement", x: m }),
          ["Modifier le mouvement", "Supprimer le mouvement"],
          !lecture && libre > 0.0005 && repartir !== m.id && (
            <button type="button" className="efq-b is-plein" onClick={() => setRepartir(m.id)}>
              <Split aria-hidden="true" />
              Répartir {montantDevise(libre, dev)} {dev}
            </button>
          ),
        )}
      </>
    );
  };

  const detailLot = (l: SuiviDeviseLot) => {
    const siennes = full.factures.filter((x) => x.lotId === l.id);
    return (
      <>
        <Cases
          cases={[
            ["Régime", REGIME_LOT[l.type], l.incoterm || null],
            ["Quantité prévue", l.quantiteTonnes ? `${l.quantiteTonnes.toLocaleString("fr-FR")} t` : "–"],
            ["Prix rendu", l.prixRendu ? montantDevise(l.prixRendu, dev) : "–", l.rabais ? `rabais ${montantDevise(l.rabais, dev)}` : null],
            ["Écart du lot", `${montantDevise(l.ecart, dev)} ${dev}`],
          ]}
        />
        {siennes.length > 0 ? (
          <ul className="sd-lot">
            {siennes.map((x) => {
              const e = ecartFacture(x, l);
              return (
                <li key={x.id}>
                  <span>
                    <b>{x.nFacture || "Sans n°"}</b>
                    <small>
                      {date(x.dateFacture)}, {montantDevise(x.montantTotal, dev)} {dev} payés par la banque
                    </small>
                    <small>{e.formule}</small>
                  </span>
                  <b className="sd-mt">{montantDevise(e.montant, dev)}</b>
                  {!lecture && (
                    <span className="sd-lot__gestes">
                      <button type="button" className="efq-b is-petit" aria-label={`Modifier la facture ${x.nFacture}`} onClick={() => ouvrir("facture", x.id)}>
                        Modifier
                      </button>
                      <button type="button" className="efq-b is-petit ef5-danger" aria-label={`Supprimer la facture ${x.nFacture}`} onClick={() => setSuppression({ t: "facture", x })}>
                        Supprimer
                      </button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="sd-note">Aucune facture dans ce lot.</p>
        )}
        {pied(
          () => ouvrir("lot", l.id),
          () => setSuppression({ t: "lot", x: l }),
          ["Modifier le lot", "Supprimer le lot"],
          !lecture && (
            <button type="button" className="efq-b is-plein" onClick={() => ouvrir("facture", null, l.id)}>
              <Plus aria-hidden="true" />
              Facture du lot
            </button>
          ),
        )}
      </>
    );
  };

  const detailOuverture = () => (
    <>
      <p className="sd-note">Report de l'exercice précédent, saisi à la main et repris tel quel dans le solde : positif, il diminue ce que le client doit.</p>
      {!lecture && (
        <div className="sd-carte-f__pied">
          <button type="button" className="efq-b" onClick={() => ouvrir("fiche")}>
            <Pencil aria-hidden="true" />
            Modifier le report
          </button>
        </div>
      )}
    </>
  );

  const detail = (l: LigneReleve) => (l.facture ? detailFacture(l.facture) : l.mouvement ? detailMouvement(l.mouvement) : l.lot ? detailLot(l.lot) : detailOuverture());

  const choisie = ligne ? lignes.find((l) => l.id === ligne) : undefined;
  const titreCarte = (l: LigneReleve) => (l.facture ? `Facture ${l.facture.nFacture || "sans n°"}` : l.lot ? `Lettre de crédit ${l.piece}` : l.mouvement ? TYPE_MOUVEMENT[l.mouvement.type] : "Report d'ouverture");
  const nbStock = ventesStock.length;
  return (
    <>
      <header className="sd-haut">
        <div className="sd-haut__titre">
          <h1>{full.client}</h1>
          <p>
            {dev} · exercice {full.exercice || "–"}
          </p>
        </div>
        {!lecture && (
          <div className="sd-haut__gestes" data-tour="devise-gestes">
            {nbStock > 0 && (
              <button type="button" className="efq-b" onClick={() => ouvrir("stock")}>
                <Package aria-hidden="true" />
                Reprendre du stock <b className="sd-compte">{nbStock}</b>
              </button>
            )}
            <button type="button" className="efq-b" onClick={() => ouvrir("lot")}>
              <Stamp aria-hidden="true" />
              Lettre de crédit
            </button>
            <button type="button" className="efq-b" onClick={() => ouvrir("mouvement")}>
              <Banknote aria-hidden="true" />
              Règlement, avoir, charge
            </button>
            <button type="button" className="efq-b is-plein" onClick={() => ouvrir("facture")}>
              <Plus aria-hidden="true" />
              Ajouter une facture
            </button>
          </div>
        )}
      </header>

      <div className="sd-carte" data-tour="devise-releve">
        <Calcul full={full} />
        {doublons.size > 0 && (
          <p role="alert" className="sd-alerte">
            <AlertTriangle aria-hidden="true" />
            N° de facture en double dans cette fiche : {[...new Set(full.factures.filter((f) => doublons.has(f.id)).map((f) => f.nFacture))].join(", ")}. Vérifiez pour ne pas compter deux fois la même vente.
          </p>
        )}
        {lignes.length === 0 ? (
          <p className="sd-vide">Aucune facture ni aucun mouvement : le relevé de {full.client} commencera à la première vente.</p>
        ) : (
          <div className="sd-releve">
            <div className="sd-releve__tete" aria-hidden="true">
              <span>Date</span>
              <span>Pièce</span>
              <span>Libellé</span>
              <span>Doit</span>
              <span>Avoir</span>
              <span>Solde</span>
              <span />
            </div>
            <ol className="sd-lignes" aria-label={`Relevé de ${full.client}`}>
              {lignes.map((l) => {
                const libre = l.mouvement ? nonReparti(l.mouvement) : 0;
                return (
                  <li key={l.id} className={cn("sd-ligne", `is-${l.sorte}`)}>
                    <span className="sd-ligne__date">{l.date ? formatDate(l.date) : l.sorte === "ouverture" ? "Ouverture" : "sans date"}</span>
                    <span className="sd-ligne__piece">{l.piece}</span>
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
                    <button type="button" className="efq-b is-petit sd-ligne__ouvrir" aria-label={`Ouvrir ${l.piece}`} onClick={() => aller({ ligne: l.id })}>
                      Ouvrir
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
        <div className="sd-carte__pied">
          {!lecture && (
            <button type="button" className="efq-b" onClick={() => ouvrir("import")}>
              <Upload aria-hidden="true" />
              Importer des factures
            </button>
          )}
          <button type="button" className="efq-b" onClick={() => void exporterExcel()}>
            <FileSpreadsheet aria-hidden="true" />
            Exporter en Excel
          </button>
          <button type="button" className="efq-b" onClick={() => void exporterPdf()}>
            <FileText aria-hidden="true" />
            Exporter en PDF
          </button>
          {!lecture && (
            <>
              <button type="button" className="efq-b" onClick={() => ouvrir("fiche")}>
                <Pencil aria-hidden="true" />
                Modifier la fiche
              </button>
              <button type="button" className="efq-b ef5-danger sd-carte__supprimer" onClick={() => setSuppression({ t: "fiche" })}>
                <Trash2 aria-hidden="true" />
                Supprimer la fiche
              </button>
            </>
          )}
        </div>
      </div>

      {choisie && !suppression && (
        <DialogPrimitive.Root open onOpenChange={(o) => !o && fermerCarte()}>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="sd-voile" />
            <DialogPrimitive.Content className="tt-jetons ef-jetons sd sd-sombre sd-carte-f" aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
              <header className="sd-carte-f__tete">
                <div>
                  <DialogPrimitive.Title>{titreCarte(choisie)}</DialogPrimitive.Title>
                  <p>
                    {full.client}
                    {choisie.date ? ` · ${formatDate(choisie.date)}` : ""}
                  </p>
                </div>
                <DialogPrimitive.Close className="sd-b">Fermer</DialogPrimitive.Close>
              </header>
              <div className="sd-carte-f__corps">{detail(choisie)}</div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}

      {suppression && (
        <Confirmer
          className="sd-sombre sd-fen"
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
              if (ligne === s.x.id) fermerCarte();
            } else if (s.t === "lot") {
              await removeLot(s.x.id);
              toast.success("Lot supprimé");
              fermerCarte();
            } else {
              await removeMouvement(s.x.id);
              toast.success("Mouvement supprimé");
              fermerCarte();
            }
          }}
        />
      )}
    </>
  );
}
