import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { libelleMois } from "@/lib/paie/mois";
import { cn } from "@/lib/utils";
import type { ContextePaie } from "./contexte";
import { FilPaie, SelecteurMois } from "./PaieSociete";

/*
 * Parcours du mois (maquettes « Paie : interfaces des 5 étapes du mois », validées le 2026-12-15) : une page par étape, avec le même
 * parcours en haut, le travail de l'étape à gauche, l'aide de l'étape à droite et une barre « Retour / Continuer » en bas.
 */

export type CleEtape = "variables" | "calcul" | "controle" | "cloture" | "declaration";

export interface EtapeMois {
  cle: CleEtape;
  titre: string;
  etat: string;
  fait: boolean;
  /** Vue de la page de l'étape (ctx.lien). */
  vue: string;
}

export interface EtatParcours {
  etapes: EtapeMois[];
  /** Première étape non faite ; absente quand le mois est terminé. */
  courante: CleEtape | undefined;
  faites: number;
}

/** L'état des cinq étapes du mois. Elles se font dans l'ordre : une étape n'est cochée que si toutes celles d'avant le sont. */
export function etatParcours(ctx: ContextePaie): EtatParcours {
  const { calcul, controle, dossier, mois } = ctx;
  const lignes = calcul.lignes;
  const fige = calcul.fige;
  const saisis = lignes.filter((l) => l.variablesSaisies).length;
  const varsFaites = fige || (lignes.length > 0 && saisis === lignes.length);
  const mensuelleDeposee = dossier.declarations.some((d) => d.type === "mensuelle" && d.periode === mois);
  const etapes: EtapeMois[] = [
    { cle: "variables", titre: "Variables", vue: "variables", fait: varsFaites, etat: varsFaites ? "Fait" : lignes.length ? `${saisis} sur ${lignes.length} saisis` : "À faire" },
    { cle: "calcul", titre: "Calcul", vue: "calcul", fait: fige || (lignes.length > 0 && Boolean(calcul.bareme)), etat: "Fait" },
    {
      cle: "controle",
      titre: "Contrôle",
      vue: "controle",
      fait: fige || (lignes.length > 0 && controle.aVoir === 0),
      etat: fige || controle.aVoir === 0 ? "Fait" : `${controle.aVoir} point${controle.aVoir > 1 ? "s" : ""} à voir`,
    },
    { cle: "cloture", titre: "Clôture", vue: "cloture", fait: fige, etat: fige ? "Fait" : "Prête" },
    { cle: "declaration", titre: "Déclarations", vue: "declaration", fait: fige && mensuelleDeposee, etat: mensuelleDeposee ? "Déposée" : fige ? "À déposer" : "Après clôture" },
  ];
  etapes.forEach((e, i) => {
    const avantFait = i === 0 || etapes[i - 1].fait;
    if (!avantFait && e.fait) e.fait = false;
    if (!e.fait && (e.etat === "Fait" || e.etat === "Prête")) e.etat = avantFait ? (e.cle === "cloture" ? "Prête" : "À faire") : "À venir";
  });
  const courante = etapes.find((e) => !e.fait)?.cle;
  return { etapes, courante, faites: etapes.filter((e) => e.fait).length };
}

/** Le parcours : une jauge et cinq étapes reliées, chacune menant à sa page. `ici` marque la page ouverte. */
export function ParcoursMois({ ctx, parcours, ici, children }: { ctx: ContextePaie; parcours: EtatParcours; ici?: CleEtape; children?: ReactNode }) {
  const { etapes, courante, faites } = parcours;
  const rangIci = etapes.findIndex((e) => e.cle === ici);
  return (
    <section className={cn("pa-parcours", !courante && "is-termine", ici && "is-compact")} aria-label="Étapes du mois">
      <div className="pa-parcours__jauge" aria-hidden="true">
        <span style={{ width: `${(faites / etapes.length) * 100}%` }} />
      </div>
      <ol className="pa-parcours__rail">
        {etapes.map((e, i) => (
          <li key={e.cle} className={cn("pa-parcours__etape", e.fait && "is-fait", courante === e.cle && "is-courante", ici === e.cle && "is-ici")}>
            <span className="pa-parcours__puce" aria-hidden="true">
              {e.fait ? "✓" : i + 1}
            </span>
            <span className="pa-parcours__texte">
              <Link to={ctx.lien(e.vue)} aria-current={ici === e.cle ? "page" : courante === e.cle ? "step" : undefined}>
                {e.titre}
              </Link>
              <small>{e.etat}</small>
            </span>
          </li>
        ))}
      </ol>
      {ici ? (
        <p className="pa-parcours__ici">
          Étape {rangIci + 1} sur {etapes.length} · {etapes[rangIci].titre}
        </p>
      ) : null}
      {children}
    </section>
  );
}

/** En-tête commun aux pages du mois : titre, société, barème et sélecteur de mois. */
export function EnteteMois({ ctx, ici }: { ctx: ContextePaie; ici?: string }) {
  const { societe, mois, calcul, dossier } = ctx;
  const n = calcul.lignes.length;
  return (
    <>
      <FilPaie ctx={ctx} ici={ici} />
      <header className="pa-tete">
        <div>
          <h1>Paie de {libelleMois(mois)}</h1>
          <p>
            {societe.raisonSociale} · {n} salarié{n > 1 ? "s" : ""}
            {calcul.bareme ? ` · barème ${calcul.bareme.annee} appliqué` : " · aucun barème pour ce mois"}
            {calcul.fige ? ` · clôturé${dossier.mois.cloturePar ? ` par ${dossier.mois.cloturePar}` : ""}` : ""}
            {calcul.fige && dossier.mois.publie ? " · mis à disposition" : ""}
          </p>
        </div>
        <SelecteurMois mois={mois} onMois={ctx.allerMois} />
      </header>
    </>
  );
}

/** La barre du bas : retour à l'étape d'avant, ce qu'il reste à faire, et le passage à l'étape suivante. */
export function PiedEtape({ retour, statut, children }: { retour: { to: string; libelle: string }; statut: ReactNode; children: ReactNode }) {
  return (
    <footer className="pa-pied">
      <Link className="pa-pied__retour" to={retour.to}>
        ← {retour.libelle}
      </Link>
      <span className="pa-pied__statut">{statut}</span>
      <div className="pa-pied__suite">{children}</div>
    </footer>
  );
}

/** Bouton « Continuer » de la barre du bas : un lien quand l'étape suivante est ouverte, sinon un bouton inactif qui dit pourquoi. */
export function Continuer({ to, libelle, bloque }: { to: string; libelle: string; bloque?: boolean }) {
  return bloque ? (
    <span className="pa-cb is-plein is-bloque" aria-disabled="true">
      {libelle} →
    </span>
  ) : (
    <Link className="pa-cb is-plein" to={to}>
      {libelle} →
    </Link>
  );
}

/**
 * Une page d'étape : en-tête du mois, parcours, puis le travail de l'étape (carte claire) et son aide (colonne sombre), puis la barre du bas.
 */
export function PageEtape({
  ctx,
  parcours,
  cle,
  titre,
  outils,
  aide,
  pied,
  avant,
  children,
}: {
  ctx: ContextePaie;
  parcours: EtatParcours;
  cle: CleEtape;
  titre: string;
  /** À droite du titre de la carte : compteur, boutons. */
  outils?: ReactNode;
  /** La colonne « Dans cette étape ». */
  aide: ReactNode;
  pied: ReactNode;
  /** Au-dessus du corps (bandeau de fin du mois). */
  avant?: ReactNode;
  children: ReactNode;
}) {
  const rang = parcours.etapes.findIndex((e) => e.cle === cle) + 1;
  const etape = parcours.etapes[rang - 1];
  return (
    <>
      <EnteteMois ctx={ctx} ici={`${etape.titre} · ${libelleMois(ctx.mois)}`} />
      <ParcoursMois ctx={ctx} parcours={parcours} ici={cle} />
      {avant}
      <div className="pa-corps">
        <section className="pa-principal pa-carte pa-etape" aria-label={titre}>
          <header className="pa-carte__tete">
            <div>
              <p className={cn("pa-etape__sur", etape.fait && "is-fait")}>
                Étape {rang} sur {parcours.etapes.length}
                {etape.fait ? " · faite" : ""}
              </p>
              <h2>{titre}</h2>
            </div>
            {outils ? <div className="pa-actions items-center">{outils}</div> : null}
          </header>
          {children}
        </section>
        <aside className="pa-cote" aria-label="Aide de l'étape">
          {aide}
        </aside>
      </div>
      {pied}
    </>
  );
}

/** La colonne sombre « Dans cette étape » : les gestes de l'étape, puis une note. */
export function AideEtape({ gestes, children }: { gestes: ReactNode[]; children?: ReactNode }) {
  return (
    <section className="pa-sombre pa-aide">
      <h2>Dans cette étape</h2>
      <ol>
        {gestes.map((g, i) => (
          <li key={i}>{g}</li>
        ))}
      </ol>
      {children ? <div className="pa-aide__note">{children}</div> : null}
    </section>
  );
}
