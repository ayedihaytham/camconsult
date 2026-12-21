import { useEffect, useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import { Check, Search } from "lucide-react";
import { api } from "@/lib/api";
import { etatSocieteSwift, tnd, type EtatSocieteSwift } from "@/lib/etatSwiftBalance";
import { formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useData, useSocietes } from "@/store/data";
import type { Societe, SwiftResumeSociete } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RangSociete, RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./swift.css";
import { parCodeClient } from "@/lib/societes/ordre";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** État SWIFT, l'entrée : une chemise par société, ce qui attend ses factures ; les plus urgentes d'abord (docs/etat-swift-balance.md).
 * Une seule lecture (/etat-swift/resume) pour toutes les sociétés. Un compte de société va droit à la sienne. */
export function SwiftSocietes() {
  const { isResponsableSociete, societeIds, canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const [resume, setResume] = useState<SwiftResumeSociete[] | null>(null);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);
  const versSociete = isResponsableSociete ? societeIds?.[0] : societeActive?.id;

  useEffect(() => {
    if (versSociete) return;
    let vivant = true;
    api.get<SwiftResumeSociete[]>("/etat-swift/resume").then(
      (r) => vivant && setResume(r),
      () => vivant && setResume([]),
    );
    return () => {
      vivant = false;
    };
  }, [versSociete]);

  const par = useMemo(() => new Map((resume ?? []).map((r) => [r.societeId, r])), [resume]);
  const visibles = useMemo(() => {
    const t = sansAccents(q.trim());
    return toutes
      .filter((s) => canSeeSociete(s.id))
      .filter((s) => !t || sansAccents(`${s.raisonSociale} ${s.code ?? ""} ${s.rne ?? ""}`).includes(t))
      .sort((a, b) => parCodeClient(a, b));
  }, [toutes, canSeeSociete, q]);
  const groupe = (e: EtatSocieteSwift) => visibles.filter((s) => etatSocieteSwift(par.get(s.id)) === e);
  const aJustifier = groupe("a_justifier");
  const enCours = groupe("en_cours");
  const justifiees = groupe("justifie");
  const sans = groupe("aucun");
  const chargement = !hydrate || resume === null;
  const total = useMemo(
    () => visibles.reduce((t, s) => {
      const r = par.get(s.id);
      return r ? { montant: t.montant + r.montant, aJustifier: t.aJustifier + r.aJustifier, enCours: t.enCours + r.enCours } : t;
    }, { montant: 0, aJustifier: 0, enCours: 0 }),
    [visibles, par],
  );

  // Société du compte, ou société choisie dans la barre du haut : ses virements s'ouvrent directement.
  if (versSociete) return <Navigate to={`/etat-swift/${versSociete}`} replace />;

  const chemise = (s: Societe) => {
    const r = par.get(s.id);
    const avec = Boolean(r && r.virements > 0);
    const justifies = avec ? Math.max(0, r!.virements - r!.aJustifier - r!.enCours) : 0;
    return (
      <RangSociete
        key={s.id}
        to={`/etat-swift/${s.id}`}
        nom={s.raisonSociale}
        code={s.code}
        vide={!avec}
        detail={avec ? `${r!.virements} virement${r!.virements > 1 ? "s" : ""}${r!.dernierVirement ? `, dernier le ${formatDate(r!.dernierVirement)}` : ""}` : "Aucun virement SWIFT"}
        barre={avec ? [{ n: r!.aJustifier, ton: "ambre" }, { n: r!.enCours, ton: "bleu" }, { n: justifies, ton: "vert" }] : undefined}
        barreTexte={avec ? `${r!.aJustifier} à justifier, ${r!.enCours} en cours, ${justifies} justifié${justifies > 1 ? "s" : ""}` : undefined}
        montant={
          avec ? (
            <span className="sw-chemise__mt">
              {tnd(r!.montant)} <small>TND</small>
            </span>
          ) : undefined
        }
        puces={
          avec ? (
            <>
              {r!.aJustifier > 0 && <span className="efq-ton is-ambre">{r!.aJustifier} à justifier</span>}
              {r!.enCours > 0 && <span className="efq-ton is-bleu">{r!.enCours} en cours</span>}
              {r!.aJustifier + r!.enCours === 0 && (
                <span className="efq-ton is-vert sw-etat">
                  <Check aria-hidden="true" />
                  tout justifié
                </span>
              )}
            </>
          ) : null
        }
      />
    );
  };

  const rang = (id: string, titre: string, g: Societe[]) =>
    g.length > 0 && (
      <section className="ef5-groupe" aria-labelledby={id}>
        <h2 id={id}>
          {titre} <small>{g.length}</small>
        </h2>
        <RegistreSocietes>{g.map(chemise)}</RegistreSocietes>
      </section>
    );

  const affichees = aJustifier.length + enCours.length + justifiees.length + (toutesAffichees ? sans.length : 0);

  return (
    <div className="tt ef bq sw">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, virements en devises"
          titre="État SWIFT"
          phrase={chargement ? "Les virements arrivent sur la table…" : "Pour chaque société, les virements SWIFT en dinars et les factures d'achat qui les justifient en devise. Celles qui attendent des factures passent devant."}
          libelleTotaux="Les virements du cabinet"
          chargement={chargement}
          totaux={[
            { cle: "montant", valeur: tnd(total.montant), libelle: "TND virés" },
            { cle: "a_justifier", valeur: total.aJustifier, libelle: total.aJustifier > 1 ? "virements à justifier" : "virement à justifier", alerte: total.aJustifier > 0, ...(aJustifier.length ? { vers: "sw-g-justifier" } : {}) },
            { cle: "en_cours", valeur: total.enCours, libelle: "en cours", ...(enCours.length ? { vers: "sw-g-cours" } : {}) },
          ]}
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
              </label>
              <div className="ef2-choix is-sombre" role="group" aria-label="Sociétés affichées">
                <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
                  Avec des virements
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        <div data-tour="swift-societes">
          {!chargement && affichees === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? (q ? "Aucune société ne correspond." : "Aucune société dans votre périmètre.") : "Aucune société n'a encore de virement SWIFT. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {rang("sw-g-justifier", "À justifier", aJustifier)}
          {rang("sw-g-cours", "En cours", enCours)}
          {rang("sw-g-justifie", "Tout justifié", justifiees)}
          {toutesAffichees && rang("sw-g-sans", "Sans virement", sans)}
        </div>
      </div>
    </div>
  );
}
