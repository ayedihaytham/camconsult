import { AlertTriangle, Check, ChevronDown, LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CibleEtape, EtapeMiseEnRoute } from "../miseEnRoute";
import { ReglageCabinet, ReglageSignature, ReglageTtn } from "./Reglages";

export type Reglage = "cabinet" | "signature" | "ttn";

/**
 * La mise en route de la facture électronique : une ligne quand tout va ; ses quatre étapes quand on l'ouvre ou qu'une étape attend.
 * Le réglage d'une étape (cabinet, certificat, accès TTN) s'ouvre dessous, sur place.
 */
export function MiseEnRoute({
  etapes,
  ouverte,
  onOuvrir,
  reglage,
  onReglage,
  essai,
  onTester,
}: {
  etapes: EtapeMiseEnRoute[];
  ouverte: boolean;
  onOuvrir: (o: boolean) => void;
  reglage: Reglage | null;
  onReglage: (r: Reglage | null) => void;
  essai: boolean;
  onTester: () => void;
}) {
  const attente = etapes.some((e) => e.etat === "attente");
  const premiere = etapes.find((e) => e.etat === "a_faire") ?? etapes.find((e) => e.avertissement);
  const faites = etapes.filter((e) => e.etat === "ok").length;
  const titre = attente
    ? "Facture électronique : vérification en cours"
    : !premiere
      ? "Facture électronique prête"
      : premiere.etat === "a_faire"
        ? etapes.length === 1
          ? `Facture électronique : ${premiere.titre.toLowerCase()} à compléter`
          : `Facture électronique : ${faites} étape${faites > 1 ? "s" : ""} sur ${etapes.length}, ${premiere.titre.toLowerCase()} à faire`
        : `Facture électronique : ${premiere.titre.toLowerCase()} à surveiller`;
  const detail = !premiere ? "Cabinet, certificat, accès TTN et essai de connexion sont en ordre." : premiere.detail;
  const agir = (cible: CibleEtape) => (cible === "tester" ? onTester() : onReglage(reglage === cible ? null : cible));

  return (
    <section id="fa-route" className={cn("fa-route", premiere && (premiere.etat === "a_faire" ? "is-rouge" : "is-ambre"))} aria-label="Mise en route de la facture électronique">
      <button type="button" className="fa-route__ligne" aria-expanded={ouverte} aria-controls="fa-route-etapes" onClick={() => onOuvrir(!ouverte)}>
        {attente ? <LoaderCircle className="fa-tourne" aria-hidden="true" /> : premiere ? <AlertTriangle aria-hidden="true" /> : <Check aria-hidden="true" />}
        <span>
          <b>{titre}</b>
          <small>{detail}</small>
        </span>
        <ChevronDown className="fa-fleche" aria-hidden="true" />
      </button>
      {ouverte && (
        <div id="fa-route-etapes" className="fa-route__corps">
          <ol>
            {etapes.map((e) => (
              <li key={e.id} className={cn(e.etat === "ok" && !e.avertissement && "is-ok", e.etat === "a_faire" && "is-rouge", e.avertissement && "is-ambre")}>
                <span className="fa-route__marque" aria-hidden="true">
                  {e.etat === "ok" && !e.avertissement ? <Check /> : e.etat === "attente" ? <LoaderCircle /> : <AlertTriangle />}
                </span>
                <span>
                  <b>{e.titre}</b>
                  <small>{e.detail}</small>
                </span>
                <span className="fa-route__gestes">
                  {e.action && (
                    <button type="button" className="efq-b is-petit" aria-expanded={e.action.cible === "tester" ? undefined : reglage === e.action.cible} disabled={e.action.cible === "tester" && essai} onClick={() => agir(e.action!.cible)}>
                      {e.action.cible === "tester" && essai ? "Essai en cours…" : e.action.libelle}
                    </button>
                  )}
                  {!e.action && e.id !== "essai" && (
                    <button type="button" className="efq-lien" aria-expanded={reglage === CIBLE[e.id]} onClick={() => onReglage(reglage === CIBLE[e.id] ? null : CIBLE[e.id])}>
                      Voir le réglage
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ol>
          {reglage === "cabinet" && <ReglageCabinet onFermer={() => onReglage(null)} />}
          {reglage === "signature" && <ReglageSignature onFermer={() => onReglage(null)} />}
          {reglage === "ttn" && <ReglageTtn onFermer={() => onReglage(null)} />}
        </div>
      )}
    </section>
  );
}

const CIBLE: Record<EtapeMiseEnRoute["id"], Reglage> = { identite: "cabinet", certificat: "signature", ttn: "ttn", essai: "ttn" };
