import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, FileSpreadsheet, FileText, History, LockKeyhole, Paperclip, RotateCcw, Send, X } from "lucide-react";
import { api } from "@/lib/api";
import { etatDeclaration, jour, montant } from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import type { DeclarationStatut, Quarter } from "@/types/apurement";
import { BoutonsJoindre, Justificatifs, type Piece } from "./Justificatifs";
import { messageErreur, telecharger, type Ctx } from "./donnees";

type Totaux = { ht: string; tvaLignes: string; ecart: string };
type Depot = { id: string; reference: string; dateDepot: string; statut: "depose" | "accepte" | "rejete"; version: number };
export type Declaration = {
  id: string;
  version: number;
  statut: DeclarationStatut;
  depot?: string | null;
  snapshotHash?: string | null;
  controlHash?: string;
  supersedeDeclarationId?: string | null;
  apercu?: { totals: Totaux };
  snapshot?: { totals: Totaux };
  exports?: { id: string; nom: string; type: string }[];
  depots?: Depot[];
};

const ETAPES = ["Préparée", "Soumise", "Validée", "Déposée", "Réponse"] as const;
function etape(d: Declaration | null): number {
  if (!d) return -1;
  const dernier = d.depots?.at(-1)?.statut ?? d.depot;
  if (dernier === "accepte" || dernier === "rejete") return 4;
  if (dernier === "depose") return 3;
  return { brouillon: 0, pret_a_valider: 1, valide: 2 }[d.statut];
}

/**
 * La bande « Déclaration » du trimestre, au-dessus de la table : où elle en est, et le seul geste suivant (préparer, soumettre, valider,
 * enregistrer le dépôt, enregistrer la réponse). Exports, justificatifs, versions et empreinte restent à portée dans le menu.
 */
export function DeclarationBande({
  ctx,
  annee,
  trimestre,
  aCorriger,
  aRevoir,
  declarationId,
  onVersion,
}: {
  ctx: Ctx;
  annee: number;
  trimestre: Quarter;
  aCorriger: number;
  aRevoir: number;
  declarationId?: string;
  onVersion: (id: string | null) => void;
}) {
  const { societeId, manager } = ctx;
  const [liste, setListe] = useState<Declaration[] | null>(null);
  const [d, setD] = useState<Declaration | null>(null);
  const [politique, setPolitique] = useState<{ reference: string }[] | null>(null);
  const [pieces, setPieces] = useState<Piece[]>([]);
  const [volet, setVolet] = useState<"depot" | "reponse" | "details" | "versions" | null>(null);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [motifEcart, setMotifEcart] = useState("");

  const charger = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([
        api.get<Declaration[]>(`/apurement/declarations?societeId=${societeId}&annee=${annee}&trimestre=${trimestre}`),
        api.get<{ reference: string }[]>(`/apurement/politique-calcul?societeId=${societeId}`),
      ]);
      setListe(l);
      setPolitique(p);
      const cible = (declarationId && l.find((x) => x.id === declarationId)?.id) || l[0]?.id;
      if (!cible) {
        setD(null);
        setPieces([]);
        return;
      }
      const [detail, pc] = await Promise.all([
        api.get<Declaration>(`/apurement/declarations/${cible}`),
        api.get<Piece[]>(`/apurement/pieces?societeId=${societeId}&parentType=declaration&parentId=${cible}`),
      ]);
      setD(detail);
      setPieces(pc);
    } catch (e) {
      setErreur(messageErreur(e, "La déclaration n'a pas pu être lue."));
    }
  }, [societeId, annee, trimestre, declarationId]);

  useEffect(() => {
    setD(null);
    setListe(null);
    setVolet(null);
    void charger();
  }, [charger]);

  async function geste(fn: () => Promise<unknown>, ok: string) {
    setOccupe(true);
    setErreur("");
    try {
      await fn();
      toast.success(ok);
      setVolet(null);
      await Promise.all([charger(), ctx.recharger()]);
    } catch (e) {
      setErreur(messageErreur(e));
    } finally {
      setOccupe(false);
    }
  }

  const exporter = (type: "excel" | "pdf") =>
    d &&
    void geste(async () => {
      const e = await api.post<{ id: string; nom: string }>(`/apurement/declarations/${d.id}/exports`, { type });
      await telecharger(`/exports/${e.id}/telecharger`, e.nom);
    }, type === "excel" ? "Excel téléchargé" : "PDF téléchargé");

  const depotCourant = d?.depots?.at(-1);
  const etat = etatDeclaration(d?.statut, depotCourant?.statut ?? d?.depot);
  const totaux = d?.snapshot?.totals ?? d?.apercu?.totals;
  const ecart = totaux && totaux.ecart !== "0";
  const n = etape(d);
  const valide = d?.statut === "valide";

  let geste1: ReactNode = null;
  let note = "";
  if (liste && !d) {
    note = aCorriger ? `${aCorriger} facture${aCorriger > 1 ? "s" : ""} à corriger d'abord ; la préparation reste possible.` : "Les factures prêtes forment la déclaration.";
    geste1 = (
      <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void geste(() => api.post("/apurement/declarations", { societeId, annee, trimestre }).then((r) => onVersion((r as Declaration).id)), "Déclaration préparée")}>
        Préparer la déclaration
      </button>
    );
  } else if (d?.statut === "brouillon") {
    note = aCorriger + aRevoir ? `Encore ${aCorriger ? `${aCorriger} à corriger` : ""}${aCorriger && aRevoir ? " et " : ""}${aRevoir ? `${aRevoir} à faire revoir` : ""}.` : "Tout est prêt.";
    geste1 = (
      <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void geste(() => api.post(`/apurement/declarations/${d.id}/soumettre-validation`), "Déclaration soumise au responsable")}>
        <Send aria-hidden="true" />
        Soumettre à validation
      </button>
    );
  } else if (d?.statut === "pret_a_valider") {
    if (!manager) note = "Le responsable valide et fige cette version.";
    else if (!politique?.length) note = "Avant de valider : documenter la règle d'arrondi (ci-dessous).";
    else {
      note = ecart ? "La TVA détaillée diffère du calcul global : motivez l'écart." : "Valider fige la version : elle ne bougera plus.";
      geste1 = (
        <span className="ap-decl__valider">
          {ecart && (
            <label className="ap-mini">
              <span className="sr-only">Motif de l'écart</span>
              <input value={motifEcart} onChange={(e) => setMotifEcart(e.target.value)} placeholder="Motif de l'écart" />
            </label>
          )}
          <button
            type="button"
            className="efq-b is-plein"
            disabled={occupe || (ecart && !motifEcart.trim())}
            onClick={() => void geste(() => api.post(`/apurement/declarations/${d.id}/valider`, { motifEcart: motifEcart.trim(), expectedControlHash: d.controlHash }), "Version validée et figée")}
          >
            <LockKeyhole aria-hidden="true" />
            Valider et figer
          </button>
        </span>
      );
    }
  } else if (valide && !depotCourant) {
    note = "Un export ne vaut pas dépôt : enregistrez le dépôt fait à l'administration, avec sa preuve.";
    if (manager)
      geste1 = (
        <button type="button" className="efq-b is-plein" aria-expanded={volet === "depot"} onClick={() => setVolet(volet === "depot" ? null : "depot")}>
          Enregistrer le dépôt
        </button>
      );
  } else if (depotCourant?.statut === "depose") {
    note = `Déposée le ${jour(depotCourant.dateDepot?.slice(0, 10))}, référence ${depotCourant.reference}.`;
    if (manager)
      geste1 = (
        <button type="button" className="efq-b is-plein" aria-expanded={volet === "reponse"} onClick={() => setVolet(volet === "reponse" ? null : "reponse")}>
          Enregistrer la réponse
        </button>
      );
  } else if (depotCourant?.statut === "accepte") note = `Dépôt ${depotCourant.reference} accepté.`;
  else if (depotCourant?.statut === "rejete") note = "Dépôt rejeté : une nouvelle version est en brouillon.";

  return (
    <section className={cn("ap-decl", etat.ton)} aria-labelledby="ap-decl-titre" data-tour="apurement-declaration">
      <div className="ap-decl__etat">
        <p>
          Déclaration {trimestre} {annee}
          {d && ` · version ${d.version}`}
          {d?.supersedeDeclarationId && " · rectificative"}
        </p>
        <h2 id="ap-decl-titre">{liste == null ? "…" : etat.libelle}</h2>
        <ol className="ap-decl__etapes" aria-label="Circuit de la déclaration">
          {ETAPES.map((e, i) => (
            <li key={e} className={cn(i <= n && "is-fait", i === n + 1 && "is-suivante")}>
              {i <= n && <Check aria-hidden="true" />}
              {e}
            </li>
          ))}
        </ol>
      </div>
      {totaux && (
        <dl className="ap-decl__totaux">
          <div>
            <dt>Hors taxes</dt>
            <dd>{montant(totaux.ht)}</dd>
          </div>
          <div>
            <dt>TVA suspendue</dt>
            <dd>{montant(totaux.tvaLignes)}</dd>
          </div>
          {ecart && (
            <div>
              <dt>Écart de calcul</dt>
              <dd>{montant(totaux.ecart)}</dd>
            </div>
          )}
        </dl>
      )}
      <div className="ap-decl__geste">
        {note && <p>{note}</p>}
        <span className="ap-decl__boutons">
          {geste1}
          {d && (
            <MenuEtats
              libelle="Déclaration : exports, justificatifs, versions"
              choix={[
                { libelle: valide ? "Excel interne" : "Excel brouillon non validé", icone: FileSpreadsheet, onChoisir: () => exporter("excel") },
                { libelle: valide ? "PDF interne" : "PDF brouillon non validé", icone: FileText, onChoisir: () => exporter("pdf") },
                { libelle: "Justificatifs et empreinte", icone: Paperclip, onChoisir: () => setVolet("details") },
                (liste?.length ?? 0) > 1 && { libelle: "Versions du trimestre", icone: History, onChoisir: () => setVolet("versions") },
                valide && manager && { libelle: "Préparer une rectificative", icone: RotateCcw, onChoisir: () => void geste(() => api.post(`/apurement/declarations/${d.id}/rectifier`), "Rectificative préparée") },
              ]}
            />
          )}
        </span>
      </div>

      {erreur && (
        <p role="alert" className="ap-erreur ap-decl__plein">
          {erreur}
        </p>
      )}

      {d?.statut === "pret_a_valider" && manager && politique && !politique.length && (
        <Politique societeId={societeId} declarationId={d.id} pieces={pieces} occupe={occupe} onJoint={() => void charger()} onConfirmer={(reference, preuveId) => void geste(() => api.put("/apurement/politique-calcul", { societeId, mode: "demi_superieur_facture", reference, preuveId, confirmer: true }), "Règle d'arrondi documentée")} />
      )}

      {volet === "depot" && d && (
        <FormDepot
          titre="Dépôt à l'administration"
          societeId={societeId}
          declarationId={d.id}
          pieces={pieces}
          occupe={occupe}
          onJoint={() => void charger()}
          onFermer={() => setVolet(null)}
          onEnregistrer={({ date, reference, preuveId }) => void geste(() => api.post(`/apurement/declarations/${d.id}/depots`, { dateDepot: date, reference, preuveId }), "Dépôt enregistré")}
        />
      )}
      {volet === "reponse" && d && depotCourant && (
        <FormDepot
          titre="Réponse de l'administration"
          reponse
          societeId={societeId}
          declarationId={d.id}
          pieces={pieces}
          occupe={occupe}
          onJoint={() => void charger()}
          onFermer={() => setVolet(null)}
          onEnregistrer={({ statut, motif, preuveId }) =>
            void geste(
              () => api.patch(`/apurement/depots/${depotCourant.id}`, { expectedVersion: depotCourant.version, statut, preuveId, motif }),
              statut === "accepte" ? "Acceptation enregistrée" : "Rejet enregistré, nouvelle version en brouillon",
            )
          }
        />
      )}
      {volet === "details" && d && (
        <div className="ap-volet ap-decl__plein">
          <header>
            <h5>Justificatifs et empreinte</h5>
            <button type="button" className="efq-lien" onClick={() => setVolet(null)}>
              Fermer
            </button>
          </header>
          <Justificatifs societeId={societeId} parentType="declaration" parentId={d.id} titre="Justificatifs de la déclaration" onPieces={setPieces} />
          {!!d.exports?.length && (
            <ul className="ap-pieces__liste" aria-label="Fichiers conservés">
              {d.exports.map((e) => (
                <li key={e.id}>
                  <FileText aria-hidden="true" />
                  <span>
                    <b>{e.nom}</b>
                    <small>fichier conservé</small>
                  </span>
                  <button type="button" className="efq-lien" onClick={() => void telecharger(`/exports/${e.id}/telecharger`, e.nom).catch((x) => setErreur(messageErreur(x)))}>
                    Télécharger
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="ap-doux">
            Règle d'arrondi : {politique?.length ? `décision « ${politique[0].reference} » (par facture, au millime, demi supérieur)` : "pas encore documentée"}. Les exports servent au suivi interne ; le dépôt officiel se fait hors de l'application.
          </p>
          {d.snapshotHash && <p className="ap-empreinte">Empreinte SHA-256 de la version figée : {d.snapshotHash}</p>}
        </div>
      )}
      {volet === "versions" && liste && (
        <div className="ap-volet ap-decl__plein">
          <header>
            <h5>Versions du trimestre</h5>
            <button type="button" className="efq-lien" onClick={() => setVolet(null)}>
              Fermer
            </button>
          </header>
          <ul className="ap-versions">
            {liste.map((v) => {
              const e = etatDeclaration(v.statut, v.depot);
              return (
                <li key={v.id}>
                  <button type="button" aria-current={v.id === d?.id ? "true" : undefined} onClick={() => onVersion(v.id === liste[0].id ? null : v.id)}>
                    <b>Version {v.version}</b>
                    <span className={cn("efq-ton", e.ton)}>{e.libelle}</span>
                    {v.supersedeDeclarationId && <small>rectificative</small>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

/** Choisir la preuve parmi les justificatifs de la déclaration, ou en joindre une. */
function ChoixPreuve({ societeId, declarationId, pieces, valeur, onChoisir, onJoint }: { societeId: string; declarationId: string; pieces: Piece[]; valeur: string; onChoisir: (id: string) => void; onJoint: () => void }) {
  return (
    <fieldset className="ap-preuve">
      <legend>Preuve</legend>
      {pieces.length ? (
        <div className="ef2-choix" role="group" aria-label="Preuve parmi les justificatifs de la déclaration">
          {pieces.map((p) => (
            <button key={p.id} type="button" aria-pressed={valeur === p.id} onClick={() => onChoisir(p.id)}>
              {p.nom}
            </button>
          ))}
        </div>
      ) : (
        <p className="ap-doux">Aucun justificatif sur cette déclaration : joignez la preuve.</p>
      )}
      <span className="ap-preuve__joindre">
        <BoutonsJoindre societeId={societeId} parentType="declaration" parentId={declarationId} libelle="Joindre la preuve" onJoint={onJoint} />
      </span>
    </fieldset>
  );
}

function Politique({ societeId, declarationId, pieces, occupe, onJoint, onConfirmer }: { societeId: string; declarationId: string; pieces: Piece[]; occupe: boolean; onJoint: () => void; onConfirmer: (reference: string, preuveId: string) => void }) {
  const [reference, setReference] = useState("");
  const [preuve, setPreuve] = useState("");
  return (
    <div className="ap-volet ap-decl__plein">
      <header>
        <h5>Règle d'arrondi</h5>
      </header>
      <p className="ap-doux">Seul mode pris en charge : par facture, au millime, demi supérieur. Documentez la décision comptable qui le retient ; ce choix ne valide pas le format BCD officiel.</p>
      <label className="ef5-champ is-large">
        <span>Référence de la décision</span>
        <input value={reference} onChange={(e) => setReference(e.target.value)} />
      </label>
      <ChoixPreuve societeId={societeId} declarationId={declarationId} pieces={pieces} valeur={preuve} onChoisir={setPreuve} onJoint={onJoint} />
      <div className="ap-saisie__pied">
        <button type="button" className="efq-b is-plein" disabled={occupe || !reference.trim() || !preuve} onClick={() => onConfirmer(reference.trim(), preuve)}>
          Confirmer la règle
        </button>
      </div>
    </div>
  );
}

function FormDepot({
  titre,
  reponse,
  societeId,
  declarationId,
  pieces,
  occupe,
  onJoint,
  onFermer,
  onEnregistrer,
}: {
  titre: string;
  reponse?: boolean;
  societeId: string;
  declarationId: string;
  pieces: Piece[];
  occupe: boolean;
  onJoint: () => void;
  onFermer: () => void;
  onEnregistrer: (v: { date: string; reference: string; preuveId: string; statut: "accepte" | "rejete"; motif: string }) => void;
}) {
  const [date, setDate] = useState("");
  const [reference, setReference] = useState("");
  const [preuve, setPreuve] = useState("");
  const [statut, setStatut] = useState<"accepte" | "rejete">("accepte");
  const [motif, setMotif] = useState("");
  const pret = preuve && (reponse ? motif.trim() : date && reference.trim());
  return (
    <form
      className="ap-volet ap-decl__plein"
      onSubmit={(e) => {
        e.preventDefault();
        if (pret) onEnregistrer({ date, reference: reference.trim(), preuveId: preuve, statut, motif: motif.trim() });
      }}
    >
      <header>
        <h5>{titre}</h5>
        <button type="button" className="efq-lien" onClick={onFermer} aria-label="Fermer">
          <X aria-hidden="true" />
        </button>
      </header>
      {reponse ? (
        <>
          <div className="ef2-choix" role="group" aria-label="Réponse">
            <button type="button" aria-pressed={statut === "accepte"} onClick={() => setStatut("accepte")}>
              Acceptée
            </button>
            <button type="button" aria-pressed={statut === "rejete"} onClick={() => setStatut("rejete")}>
              Rejetée
            </button>
          </div>
          <label className="ef5-champ is-large">
            <span>{statut === "rejete" ? "Motif du rejet" : "Observation"}</span>
            <input value={motif} onChange={(e) => setMotif(e.target.value)} required />
          </label>
          {statut === "rejete" && <p className="ap-doux">Le rejet ouvre une nouvelle version en brouillon, à corriger puis redéposer.</p>}
        </>
      ) : (
        <div className="ap-saisie__grille">
          <label className="ef5-champ">
            <span>Date du dépôt</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="ef5-champ">
            <span>Référence du dépôt</span>
            <input value={reference} onChange={(e) => setReference(e.target.value)} required />
          </label>
        </div>
      )}
      <ChoixPreuve societeId={societeId} declarationId={declarationId} pieces={pieces} valeur={preuve} onChoisir={setPreuve} onJoint={onJoint} />
      <div className="ap-saisie__pied">
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-plein" disabled={occupe || !pret}>
          {reponse ? "Enregistrer la réponse" : "Enregistrer le dépôt"}
        </button>
      </div>
    </form>
  );
}
