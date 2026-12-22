import { useEffect, useRef, useState, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, Check, Landmark, Maximize2, Minus, Plus, ScanLine } from "lucide-react";
import { api } from "@/lib/api";
import { fmtMontant } from "@/lib/stockRecap";
import { cn, formatDate } from "@/lib/utils";
import type { CircuitBanque, CircuitStock } from "@/types";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";

/* Pièces de l'écran Stock (docs/stock-fiches.md) : la pièce jointe à l'écran, le circuit de l'argent d'un lot. */

const ZOOM_MIN = 0.5;
const ZOOM_MAX = 4;

/** Une pièce jointe (image ou PDF) : l'image s'agrandit et se déplace à la souris, un PDF garde la visionneuse du navigateur. */
export function Document({ dataUrl, titre, grand }: { dataUrl: string; titre: string; grand?: boolean }) {
  const [zoom, setZoom] = useState(1);
  const [plein, setPlein] = useState(false);
  const zone = useRef<HTMLDivElement>(null);
  const glisse = useRef<{ x: number; y: number; gauche: number; haut: number } | null>(null);
  const image = dataUrl.startsWith("data:image/");
  const regler = (n: number) => setZoom(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(n * 100) / 100)));
  const debut = (e: PointerEvent<HTMLDivElement>) => {
    if (!zone.current || zoom <= 1) return;
    glisse.current = { x: e.clientX, y: e.clientY, gauche: zone.current.scrollLeft, haut: zone.current.scrollTop };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const bouge = (e: PointerEvent<HTMLDivElement>) => {
    if (!glisse.current || !zone.current) return;
    zone.current.scrollLeft = glisse.current.gauche - (e.clientX - glisse.current.x);
    zone.current.scrollTop = glisse.current.haut - (e.clientY - glisse.current.y);
  };
  return (
    <figure className={cn("sk-document", grand && "is-grand")}>
      <figcaption>
        <b>{titre}</b>
        {image && (
          <span className="sk-document__zoom">
            <button type="button" className="efq-menu__bouton" aria-label="Réduire la pièce" disabled={zoom <= ZOOM_MIN} onClick={() => regler(zoom - 0.25)}>
              <Minus aria-hidden="true" />
            </button>
            <span aria-live="polite">{Math.round(zoom * 100)} %</span>
            <button type="button" className="efq-menu__bouton" aria-label="Agrandir la pièce" disabled={zoom >= ZOOM_MAX} onClick={() => regler(zoom + 0.25)}>
              <Plus aria-hidden="true" />
            </button>
            <button type="button" className="efq-menu__bouton" aria-label="Ajuster à la largeur" disabled={zoom === 1} onClick={() => regler(1)}>
              <ScanLine aria-hidden="true" />
            </button>
          </span>
        )}
        {!grand && (
          <button type="button" className="efq-menu__bouton" aria-label={`Ouvrir ${titre} en grand`} onClick={() => setPlein(true)}>
            <Maximize2 aria-hidden="true" />
          </button>
        )}
      </figcaption>
      {image ? (
        <div
          ref={zone}
          className={cn("sk-document__zone", zoom > 1 && "is-mobile")}
          onPointerDown={debut}
          onPointerMove={bouge}
          onPointerUp={() => (glisse.current = null)}
          onPointerCancel={() => (glisse.current = null)}
        >
          <img src={dataUrl} alt={titre} draggable={false} style={{ width: `${zoom * 100}%` }} />
        </div>
      ) : (
        <iframe title={titre} src={dataUrl} className="sk-document__zone" />
      )}
      {plein && (
        <CarteSaisie titre={titre} large onFermer={() => setPlein(false)}>
          <Document dataUrl={dataUrl} titre={titre} grand />
        </CarteSaisie>
      )}
    </figure>
  );
}

const COURS_SOURCE: Record<string, string> = { tnd: "dinars", reglement: "cours du règlement", banque: "débit réel en banque", achat: "cours de l'achat, estimé", vente: "cours de la vente, estimé" };
const tnd = (n: number | null) => (n === null ? "–" : `${fmtMontant(n)} TND`);
const cours = (n: number) => n.toLocaleString("fr-FR", { minimumFractionDigits: 4, maximumFractionDigits: 4 });

function Banque({ banque, societeId }: { banque: CircuitBanque | null; societeId: string }) {
  if (!banque) return <span className="efq-ton is-ambre">Pas rapproché en banque</span>;
  return (
    <Link to={`/banque/${societeId}`} className="efq-ton sk-ton-vert" title={banque.libelle}>
      <Landmark aria-hidden="true" />
      Banque {formatDate(banque.dateOp ?? "")}, {fmtMontant(banque.montant)} {banque.devise}
    </Link>
  );
}

function Reste({ reste, du, solde, sur }: { reste: { devise: string; montant: number } | null; du: string; solde: string; sur: string }) {
  if (!reste) return null;
  const n = reste.montant;
  return (
    <p className={cn("sk-reste", n > 0.0005 ? "is-du" : n < -0.0005 ? "is-sur" : "is-ok")}>
      {n > 0.0005 ? `${du} : ${fmtMontant(n)} ${reste.devise}` : n < -0.0005 ? `${sur} ${fmtMontant(-n)} ${reste.devise}` : <><Check aria-hidden="true" />{solde}</>}
    </p>
  );
}

/** Le chemin de l'argent d'un lot : facture d'achat, règlements fournisseur, banque ; vente, fiche client devise, encaissements, banque. */
export function Circuit({ mouvementId, societeId }: { mouvementId: string; societeId: string }) {
  const [c, setC] = useState<CircuitStock | null>(null);
  const [erreur, setErreur] = useState("");
  useEffect(() => {
    let courant = true;
    setC(null);
    setErreur("");
    api.get<CircuitStock>(`/stock/mouvements/${mouvementId}/circuit`).then(
      (r) => courant && setC(r),
      (e) => courant && setErreur(e instanceof Error ? e.message : "Circuit indisponible"),
    );
    return () => {
      courant = false;
    };
  }, [mouvementId]);
  if (erreur) return <p className="sk-alerte">{erreur}</p>;
  if (!c) return <p className="efq-doux sk-attente">L'argent du lot arrive…</p>;
  const t = c.totaux;
  // Sans aucun règlement enregistré, les totaux ne sont pas des zéros calculés : « – » et une mention.
  const aucun = c.reglementsFournisseur.length === 0 && c.reglementsClient.length === 0;
  const total = (n: number | null) => (aucun ? "–" : tnd(n));
  return (
    <div className="sk-circuit">
      <dl className="sk-circuit__totaux">
        <div><dt>Décaissé</dt><dd>{total(t.decaisseTnd)}</dd></div>
        <div><dt>Encaissé</dt><dd>{total(t.encaisseTnd)}</dd></div>
        <div className={!aucun && t.tresorerieTnd < 0 ? "is-rouge" : ""}><dt>Trésorerie du lot</dt><dd>{total(t.tresorerieTnd)}</dd></div>
      </dl>
      {aucun && <p className="efq-doux">Aucun paiement enregistré : ni règlement fournisseur, ni encaissement client.</p>}
      {t.incomplet && (
        <p className="sk-alerte" role="alert">
          <AlertTriangle aria-hidden="true" />
          Un règlement en devise n'a aucun cours connu : les totaux en dinars sont incomplets.
        </p>
      )}
      <section aria-label="Achat et règlements fournisseur">
        <h5>Payé au fournisseur</h5>
        {c.achat ? (
          <p>Facture <b>{c.achat.numFacture || "sans numéro"}</b>, {c.achat.fournisseur || "fournisseur inconnu"} : <b>{fmtMontant(c.achat.montant)} {c.achat.devise}</b></p>
        ) : (
          <p className="efq-doux">Pas de facture d'achat sur ce lot.</p>
        )}
        {c.achat && c.reglementsFournisseur.length === 0 && <p className="efq-doux">Aucun règlement fournisseur enregistré.</p>}
        <ul className="sk-reglements">
          {c.reglementsFournisseur.map((r) => (
            <li key={r.id}>
              <span><b>{formatDate(r.date ?? "")}</b> {r.mode}</span>
              <span>{fmtMontant(r.brut)} {r.devise}{r.retenue > 0 && <span className="efq-doux">, retenue {fmtMontant(r.retenue)}, viré {fmtMontant(r.vire)}</span>}</span>
              <span className="efq-doux">{r.cours === null ? "cours inconnu" : r.devise === "TND" ? "" : `cours ${cours(r.cours)} (${COURS_SOURCE[r.coursSource ?? ""] ?? ""})`}</span>
              <b className="sk-n">{tnd(r.vireTnd)}</b>
              <Banque banque={r.banque} societeId={societeId} />
            </li>
          ))}
        </ul>
        <Reste reste={t.resteAPayer} du="Reste à payer" solde="Facture d'achat soldée" sur="Sur-réglé de" />
      </section>
      <section aria-label="Vente et encaissements client">
        <h5>Encaissé du client</h5>
        {c.vente ? (
          <p>Facture <b>{c.vente.numFacture || "sans numéro"}</b>, {c.vente.client || "client inconnu"} : <b>{fmtMontant(c.vente.montant)} {c.vente.devise}</b></p>
        ) : (
          <p className="efq-doux">Pas de facture de vente sur ce lot.</p>
        )}
        {c.vente && !c.suiviDevise && <p className="efq-doux">Cette vente n'est pas reprise dans le suivi client devise : ses encaissements n'y sont pas suivis.</p>}
        {c.suiviDevise && (
          <p>
            <Link className="efq-lien" to={`/suivi-devise/${societeId}/${c.suiviDevise.suiviId}`}>Fiche {c.suiviDevise.client} {c.suiviDevise.exercice}</Link>, facture {c.suiviDevise.nFacture}, {fmtMontant(c.suiviDevise.montantTotal)} {c.suiviDevise.devise}
          </p>
        )}
        {c.suiviDevise && c.reglementsClient.length === 0 && <p className="efq-doux">Aucun règlement client affecté à cette facture.</p>}
        <ul className="sk-reglements">
          {c.reglementsClient.map((r) => (
            <li key={r.id}>
              <span><b>{formatDate(r.date ?? "")}</b> {r.libelle}</span>
              <span>{fmtMontant(r.montant)} {r.devise}</span>
              <span className="efq-doux">{r.cours === null ? "cours inconnu" : r.devise === "TND" ? "" : `cours ${cours(r.cours)} (${COURS_SOURCE[r.coursSource ?? ""] ?? ""})`}</span>
              <b className="sk-n">{tnd(r.montantTnd)}</b>
              <Banque banque={r.banque} societeId={societeId} />
            </li>
          ))}
        </ul>
        <Reste reste={t.resteAEncaisser} du="Reste à encaisser" solde="Facture de vente encaissée" sur="Sur-encaissé de" />
      </section>
    </div>
  );
}
