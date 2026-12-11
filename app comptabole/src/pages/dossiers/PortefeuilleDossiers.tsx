import { useMemo } from "react";
import { construireCaseClient } from "@/lib/dossier/caseClient";
import { useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { CadreRepertoire } from "./Repertoire";
import { usePortefeuille } from "./useDossier";

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;

/**
 * « Les dossiers » (/dossiers), le répertoire (docs/dossiers-repertoire.md) : l'index des clients, le plus urgent en haut ; la droite
 * invite à choisir un client. Les données viennent du portefeuille (une seule liste de collectes pour tout le cabinet).
 */
export function DossiersPage() {
  const { dossiers, chargement, erreur, recharger } = usePortefeuille();
  const collectes = useCollectes((s) => s.list);
  const taches = useTaches();
  const now = useMemo(() => new Date(), []);
  const { casier } = useMemo(() => construireCaseClient({ dossiers, collectes, taches, societeId: "", now }), [dossiers, collectes, taches, now]);
  const compte = (n: string) => dossiers.filter((d) => d.niveau === n).length;

  return (
    <CadreRepertoire casier={casier} dossiers={dossiers} courantId={null} titre="h1">
      <div className="rp-accueil" data-tour="page-identity">
        {chargement ? (
          <p aria-busy="true">Les dossiers arrivent…</p>
        ) : (
          <>
            <p className="rp-accueil__titre">Choisissez un client dans le répertoire.</p>
            <p>
              {pluriel(dossiers.length, "dossier")} : {pluriel(compte("retard"), "dossier")} en retard, {pluriel(compte("action"), "dossier")} à traiter,{" "}
              {compte("suivi")} en cours, {compte("calme")} à jour.
            </p>
          </>
        )}
        {erreur && (
          <p role="alert" className="rp-alerte">
            Les collectes n'ont pas pu être chargées : les états des dossiers sont incomplets.{" "}
            <button type="button" className="tt-lien" onClick={recharger}>
              Réessayer
            </button>
          </p>
        )}
      </div>
    </CadreRepertoire>
  );
}
