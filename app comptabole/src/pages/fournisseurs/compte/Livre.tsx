import { Fragment, useState } from "react";
import { AlertTriangle, ClipboardList, Landmark, Link2, Merge, Pencil, Plus, Trash2 } from "lucide-react";
import { grandLivre, regleAvantFacture, type PaiementBanque } from "@/lib/fournisseursCompte";
import { lireMontant } from "@/lib/etatsFinanciers/cloture";
import { MODE_LABELS, proformas as proformasDe, type RecapFournisseur, type ReglementPrefill, type SoldeFacture } from "@/lib/fournisseurs";
import { fmtMontant, fmtQuantite } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import type { ReglementInput } from "@/store/fournisseurs";
import type { FactureFournisseur, FactureSuivi, ReglementFournisseur } from "@/types";
import { Champ, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Reglement } from "./Reglement";

const STATUT = { reglee: { libelle: "Réglée", ton: "is-vert" }, partielle: { libelle: "Partielle", ton: "is-ambre" }, impayee: { libelle: "À régler", ton: "is-rouge" } } as const;
const montant = (n: number) => (Math.abs(n) < 0.0005 ? "–" : fmtMontant(n));
/** Un montant par devise : les devises ne s'additionnent pas. */
export const parDevise = (totaux: RecapFournisseur["totaux"], k: "facture" | "regle" | "rs" | "solde") =>
  totaux
    .filter((t) => Math.abs(t[k]) > 0.0005)
    .map((t) => `${fmtMontant(t[k])} ${t.devise}`)
    .join(", ") || "–";

/** Ce que la page fait d'un geste dans le grand-livre. */
export interface GestesLivre {
  societeId: string;
  lecture: boolean;
  factures: FactureFournisseur[];
  reglements: ReglementFournisseur[];
  soldes: Map<string, SoldeFacture>;
  doublons: ReadonlySet<string>;
  onEnregistrer: (data: ReglementInput, existant: ReglementFournisseur | null) => Promise<void>;
  onSupprimer: (r: ReglementFournisseur) => void;
  onSuivi: (factureId: string, data: FactureSuivi) => Promise<void>;
  onRegrouper: (cle: string) => void;
}

/** Le formulaire ouvert dans le compte : nouveau règlement, règlement à modifier, ou règlement d'un paiement en banque. */
export type Forme = { reglement: ReglementFournisseur | null; prefill: ReglementPrefill | null; choix?: string[] };

/** Le suivi d'une facture d'achat (proforma, titre, chargement), modifié sur place. */
function Suivi({ f, onFermer, onEnregistrer }: { f: FactureFournisseur; onFermer: () => void; onEnregistrer: (data: FactureSuivi) => Promise<void> }) {
  const [v, setV] = useState({ ...f.suivi, montantProforma: f.suivi.montantProforma ? fmtMontant(f.suivi.montantProforma) : "", qteProforma: f.suivi.qteProforma ? String(f.suivi.qteProforma).replace(".", ",") : "" });
  const [envoi, setEnvoi] = useState(false);
  const mt = lireMontant(v.montantProforma);
  const q = lireMontant(v.qteProforma);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((x) => ({ ...x, [k]: e.target.value }));
  return (
    <form
      className="fo-suivi"
      aria-label={`Suivi de la facture ${f.numFacture || "sans numéro"}`}
      onSubmit={async (e) => {
        e.preventDefault();
        if (mt === null || q === null) return;
        setEnvoi(true);
        try {
          await onEnregistrer({ ...v, dateProforma: v.dateProforma || null, montantProforma: mt, qteProforma: q });
          onFermer();
        } catch {
          setEnvoi(false);
        }
      }}
    >
      <h4>Suivi de {f.numFacture || "la facture"}</h4>
      <div className="fo-suivi__champs">
        <Champ libelle="N° de proforma">
          <input value={v.numProforma} onChange={set("numProforma")} />
        </Champ>
        <Champ libelle="Date de la proforma">
          <input type="date" value={v.dateProforma ?? ""} onChange={set("dateProforma")} />
        </Champ>
        <Champ libelle="Montant de la proforma" erreur={mt === null ? "Ce n'est pas un montant." : null}>
          <input inputMode="decimal" value={v.montantProforma} onChange={set("montantProforma")} className="bq-n" />
        </Champ>
        <Champ libelle="Quantité de la proforma (T)" erreur={q === null ? "Ce n'est pas une quantité." : null}>
          <input inputMode="decimal" value={v.qteProforma} onChange={set("qteProforma")} className="bq-n" />
        </Champ>
        <Champ libelle="État de la proforma">
          <input value={v.etatProforma} onChange={set("etatProforma")} placeholder="CLOT…" />
        </Champ>
        <Champ libelle="N° du titre">
          <input value={v.numTitre} onChange={set("numTitre")} />
        </Champ>
        <Champ libelle="Chargement">
          <input value={v.etatChargement} onChange={set("etatChargement")} placeholder="Chargée…" />
        </Champ>
        <Champ libelle="Vu passé">
          <input value={v.vuPasse} onChange={set("vuPasse")} placeholder="Oui, non" />
        </Champ>
      </div>
      <div className="fo-regl__pied">
        <button type="button" className="efq-b is-petit" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-petit is-plein" disabled={envoi || mt === null || q === null}>
          {envoi ? "Enregistrement…" : "Enregistrer le suivi"}
        </button>
      </div>
    </form>
  );
}

/** Les proformas d'un fournisseur : quantité annoncée, déjà facturée, reste. */
function Proformas({ factures }: { factures: FactureFournisseur[] }) {
  const liste = proformasDe(factures);
  if (!liste.length) return null;
  return (
    <section className="fo-pros" aria-label="Proformas">
      <h4>Proformas</h4>
      {liste.map((p) => (
        <div key={`${p.fournisseurCle}-${p.num}`} className="fo-pro">
          <span>
            <b>{p.num}</b>
            <small>
              {p.nbFactures} facture{p.nbFactures > 1 ? "s" : ""}
              {p.date ? `, du ${formatDate(p.date)}` : ""}
              {p.etat ? `, ${p.etat}` : ""}
            </small>
          </span>
          {p.qte ? (
            <span className="fo-jauge" role="img" aria-label={`${fmtQuantite(p.facturee)} T facturées sur ${fmtQuantite(p.qte)} T`}>
              <span style={{ width: `${Math.min(100, (p.facturee / p.qte) * 100)}%` }} className={cn(p.statut === "depassee" && "is-rouge")} />
            </span>
          ) : (
            <span className="efq-doux">Quantité de la proforma à saisir</span>
          )}
          <span className="fo-pro__n">
            {fmtQuantite(p.facturee)} / {p.qte ? fmtQuantite(p.qte) : "?"} T
          </span>
          <span className={cn("efq-ton", p.statut === "cloturee" ? "is-vert" : p.statut === "depassee" ? "is-rouge" : p.statut === "sans-quantite" ? "is-gris" : "is-ambre")}>
            {p.statut === "cloturee" ? "Clôturée" : p.statut === "depassee" ? "Dépassée" : p.statut === "sans-quantite" ? "À compléter" : `Reste ${fmtQuantite(p.reste)} T`}
          </span>
        </div>
      ))}
    </section>
  );
}

/**
 * Le grand-livre d'un fournisseur, ouvert dans son compte (docs/fournisseurs-compte.md) : ce qui cloche en tête, les paiements en banque sans
 * règlement, le règlement composé sur place, puis factures et règlements dans l'ordre des dates avec le solde dû qui court.
 */
export function GrandLivre({
  four,
  paiements,
  forme,
  setForme,
  g,
}: {
  four: RecapFournisseur;
  paiements: PaiementBanque[];
  forme: Forme | null;
  setForme: (f: Forme | null) => void;
  g: GestesLivre;
}) {
  const [detail, setDetail] = useState<string | null>(null);
  const siennes = g.factures.filter((f) => f.fournisseurCle === four.cle);
  const livre = grandLivre(four.cle, g.factures, g.reglements);
  const nums = [...new Set(siennes.filter((f) => g.doublons.has(f.id)).map((f) => f.numFacture))];
  const avant = g.reglements.filter((r) => r.fournisseurCle === four.cle && regleAvantFacture(r, g.factures));
  const numDe = (id: string) => g.factures.find((f) => f.id === id)?.numFacture || "sans n°";
  const nbDevises = four.totaux.length;

  const ouvrirPaiement = (p: PaiementBanque) => {
    // Une facture dont le reste tombe sur le montant payé est proposée ; sinon le formulaire lit les n° cités dans le libellé.
    setForme({ reglement: null, prefill: p.prefill });
  };

  return (
    <div className="fo-livre">
      {(nums.length > 0 || avant.length > 0) && (
        <ul className="fo-alertes">
          {nums.map((n) => (
            <li key={n}>
              <AlertTriangle aria-hidden="true" />
              <span>
                <b>{n} est saisie deux fois</b> dans le stock : corrigez-la dans Stock avant de régler, pour ne pas payer deux fois.
              </span>
            </li>
          ))}
          {avant.map((r) => (
            <li key={r.id} className="is-ambre">
              <AlertTriangle aria-hidden="true" />
              <span>
                <b>Règlement du {r.date ? formatDate(r.date) : "?"} daté avant sa facture.</b> Avance à la commande, ou date à corriger ?
              </span>
            </li>
          ))}
        </ul>
      )}

      {paiements.length > 0 && (
        <ul className="fo-banque">
          {paiements.map((p) => (
            <li key={p.mouvement.id}>
              <Landmark aria-hidden="true" />
              <span>
                <b>
                  {fmtMontant(p.mouvement.debit)} {p.prefill.devise}
                </b>{" "}
                payés en banque le {formatDate(p.mouvement.dateOp)}
                {p.compte ? ` (${p.compte.banque}${p.prefill.reference ? `, ${p.prefill.reference}` : ""})` : ""}, sans règlement en face.
              </span>
              {!g.lecture && (
                <button type="button" className="efq-b is-petit is-plein" onClick={() => ouvrirPaiement(p)}>
                  <Link2 aria-hidden="true" />
                  Créer le règlement
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {forme && (
        <Reglement
          key={`${forme.reglement?.id ?? "nouveau"}-${forme.prefill?.mouvementId ?? ""}-${(forme.choix ?? []).join(",")}`}
          societeId={g.societeId}
          fournisseurCle={four.cle}
          factures={siennes}
          reglements={g.reglements}
          reglement={forme.reglement}
          prefill={forme.prefill}
          choixDepart={forme.choix}
          doublons={g.doublons}
          onFermer={() => setForme(null)}
          onEnregistrer={(data) => g.onEnregistrer(data, forme.reglement)}
        />
      )}

      <div className="ef-defile">
        <table className="bq-table fo-table">
          <caption className="sr-only">Grand-livre de {four.nom}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Pièce</th>
              <th scope="col">Libellé</th>
              <th scope="col" className="is-n">
                Facturé
              </th>
              <th scope="col" className="is-n">
                Réglé
              </th>
              <th scope="col" className="is-n">
                Retenue
              </th>
              <th scope="col" className="is-n">
                Solde dû
              </th>
              <th scope="col">
                <span className="sr-only">État</span>
              </th>
              <th scope="col">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {livre.map((l) => {
              const devise = nbDevises > 1 ? ` ${l.devise}` : "";
              if (l.type === "facture") {
                const f = l.facture;
                const e = g.soldes.get(f.id);
                const statut = e?.statut ?? "impayee";
                const o = detail === f.id;
                return (
                  <Fragment key={l.cle}>
                    <tr className="is-facture">
                      <td>{f.date ? formatDate(f.date) : "–"}</td>
                      <td>
                        <button type="button" className="efq-lien" aria-expanded={o} onClick={() => setDetail(o ? null : f.id)}>
                          {f.numFacture || "Sans n°"}
                        </button>
                        {g.doublons.has(f.id) && <AlertTriangle className="fo-dbl" aria-label="N° en doublon" />}
                      </td>
                      <th scope="row">
                        Facture{f.quantite ? `, ${fmtQuantite(f.quantite)} T` : ""} {f.designation ? f.designation.toLowerCase() : ""}
                      </th>
                      <td className="is-n">
                        {montant(f.montant)}
                        {devise}
                      </td>
                      <td className="is-n" />
                      <td className="is-n" />
                      <td className="is-n fo-solde">
                        {montant(l.solde)}
                        {devise}
                      </td>
                      <td>
                        <span className={cn("efq-ton", STATUT[statut].ton)}>{STATUT[statut].libelle}</span>
                      </td>
                      <td className="bq-menu">
                        <MenuEtats
                          libelle={`Actions sur la facture ${f.numFacture || "sans numéro"}`}
                          choix={[
                            { libelle: "Détail et suivi (proforma, chargement)", icone: ClipboardList, onChoisir: () => setDetail(f.id) },
                            !g.lecture && statut !== "reglee" && { libelle: "Régler cette facture", icone: Plus, onChoisir: () => setForme({ reglement: null, prefill: null, choix: [f.id] }) },
                          ]}
                        />
                      </td>
                    </tr>
                    {o && (
                      <tr className="fo-detail">
                        <td colSpan={9}>
                          <dl className="fo-dl">
                            <div>
                              <dt>Quantité, prix</dt>
                              <dd>
                                {f.quantite ? `${fmtQuantite(f.quantite)} T` : "–"} à {montant(f.prixUnitaire)} {f.devise}
                              </dd>
                            </div>
                            <div>
                              <dt>Facture de vente</dt>
                              <dd>{f.venteNumFacture || "–"}</dd>
                            </div>
                            <div>
                              <dt>Déclaration</dt>
                              <dd>{f.douaneNumDeclaration || "–"}</dd>
                            </div>
                            <div>
                              <dt>Réglé, reste</dt>
                              <dd>
                                {montant(e?.regle ?? 0)}, {montant(e?.solde ?? f.montant)}
                              </dd>
                            </div>
                          </dl>
                          {g.lecture ? (
                            <p className="efq-doux">
                              {[f.suivi.numProforma && `Proforma ${f.suivi.numProforma}`, f.suivi.etatChargement, f.suivi.numTitre && `Titre ${f.suivi.numTitre}`, f.suivi.vuPasse && `Vu passé ${f.suivi.vuPasse}`]
                                .filter(Boolean)
                                .join(", ") || "Aucun suivi."}
                            </p>
                          ) : (
                            <Suivi f={f} onFermer={() => setDetail(null)} onEnregistrer={(data) => g.onSuivi(f.id, data)} />
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              }
              const r = l.reglement;
              const pour = r.affectations.map((a) => numDe(a.mouvementId)).join(", ");
              return (
                <tr key={l.cle} className="is-reglement">
                  <td>{r.date ? formatDate(r.date) : "–"}</td>
                  <td>{r.reference || "–"}</td>
                  <th scope="row">
                    {MODE_LABELS[r.mode]}
                    {r.banque ? ` ${r.banque}` : ""}
                    {pour ? `, pour ${pour}` : ""}
                    {r.devise !== "TND" && r.cours > 0 && (
                      <small>
                        {" "}
                        environ {fmtMontant(r.vire * r.cours)} TND au cours {r.cours.toLocaleString("fr-FR", { maximumFractionDigits: 5 })}
                      </small>
                    )}
                    {regleAvantFacture(r, g.factures) && <small className="fo-ambre"> daté avant sa facture</small>}
                  </th>
                  <td className="is-n" />
                  <td className="is-n fo-regle">
                    {montant(r.vire)}
                    {devise}
                  </td>
                  <td className="is-n" title={r.rsNumero ? `Certificat ${r.rsNumero}, ${r.rsTaux} %` : undefined}>
                    {montant(r.rsMontant)}
                  </td>
                  <td className="is-n fo-solde">
                    {montant(l.solde)}
                    {devise}
                  </td>
                  <td>
                    {r.mouvementBancaireId ? (
                      <span className="efq-ton is-vert">
                        <Landmark aria-hidden="true" />
                        En banque
                      </span>
                    ) : (
                      <span className="efq-ton is-gris">Hors banque</span>
                    )}
                  </td>
                  <td className="bq-menu">
                    {!g.lecture && (
                      <MenuEtats
                        libelle={`Actions sur le règlement du ${r.date ? formatDate(r.date) : "sans date"}`}
                        choix={[
                          { libelle: "Modifier le règlement", icone: Pencil, onChoisir: () => setForme({ reglement: r, prefill: null }) },
                          { libelle: "Supprimer le règlement", icone: Trash2, rouge: true, onChoisir: () => g.onSupprimer(r) },
                        ]}
                      />
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" colSpan={3}>
                Solde dû à {four.nom}
              </th>
              <td className="is-n">{parDevise(four.totaux, "facture")}</td>
              <td className="is-n">{parDevise(four.totaux, "regle")}</td>
              <td className="is-n">{parDevise(four.totaux, "rs")}</td>
              <td className="is-n fo-solde">{parDevise(four.totaux, "solde")}</td>
              <td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </div>

      {!g.lecture && (
        <div className="fo-livre__pied">
          {!forme && (
            <button type="button" className="efq-b is-petit" onClick={() => setForme({ reglement: null, prefill: null })}>
              <Plus aria-hidden="true" />
              Nouveau règlement
            </button>
          )}
          <button type="button" className="efq-lien" onClick={() => g.onRegrouper(four.cle)}>
            <Merge aria-hidden="true" />
            Regrouper avec un autre fournisseur
          </button>
        </div>
      )}
      <Proformas factures={siennes} />
    </div>
  );
}
