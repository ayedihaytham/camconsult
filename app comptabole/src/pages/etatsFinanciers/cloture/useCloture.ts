import { useCallback, useEffect, useMemo } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { computeControle } from "@/lib/etatsFinanciers/controle";
import {
  controlesExercice,
  etapesCloture,
  etatAnnexes,
  indexCodes,
  posteDeLigne,
} from "@/lib/etatsFinanciers/cloture";
import { computeBiensPourExercice, massesCouvertesParRegistre, mergeImmoMouvements } from "@/lib/etatsFinanciers/immobilisationsRegistre";
import { useSocieteById } from "@/store/data";
import { useBalances } from "@/store/balances";
import { useImmobilisations } from "@/store/immobilisations";

/**
 * Les données d'une société pour la clôture : une requête par domaine (exercices, balance ouverte, postes de tous les exercices, grille,
 * saisies des annexes, registre), jamais une par exercice ni par compte.
 */
export function useCloture(societeId: string, balanceId: string | undefined) {
  const societe = useSocieteById(societeId);
  const { lectureSeule } = usePermissions();
  const b = useBalances();
  const immo = useImmobilisations();
  const { fetchList, clearList, fetchPostes, clearPostes, fetchGrille, fetchImmoMouvements, clearImmoMouvements } = b;
  const { fetchFinancementMouvements, clearFinancementMouvements, fetchTdrfLignes, clearTdrfLignes, fetchTdrfParametres, clearTdrfParametres } = b;
  const { fetchOne, clearCurrent } = b;
  const { fetchCategories, fetchBiens, clearBiens } = immo;

  useEffect(() => {
    if (!societeId) return;
    void fetchList(societeId).catch(() => undefined);
    void fetchPostes(societeId).catch(() => undefined);
    void fetchGrille(societeId).catch(() => undefined);
    void fetchImmoMouvements(societeId);
    void fetchFinancementMouvements(societeId);
    void fetchTdrfLignes(societeId);
    void fetchTdrfParametres(societeId);
    void fetchCategories();
    void fetchBiens(societeId);
    return () => {
      clearList();
      clearPostes();
      clearImmoMouvements();
      clearFinancementMouvements();
      clearTdrfLignes();
      clearTdrfParametres();
      clearBiens();
    };
  }, [
    societeId,
    fetchList,
    clearList,
    fetchPostes,
    clearPostes,
    fetchGrille,
    fetchImmoMouvements,
    clearImmoMouvements,
    fetchFinancementMouvements,
    clearFinancementMouvements,
    fetchTdrfLignes,
    clearTdrfLignes,
    fetchTdrfParametres,
    clearTdrfParametres,
    fetchCategories,
    fetchBiens,
    clearBiens,
  ]);

  const exercices = useMemo(() => [...b.list].sort((x, y) => y.exercice.localeCompare(x.exercice)), [b.list]);
  const balance = (balanceId && exercices.find((x) => x.id === balanceId)) || exercices[0] || null;
  const idOuvert = balance?.id;
  useEffect(() => {
    if (!idOuvert) return;
    void fetchOne(idOuvert).catch(() => undefined);
    return () => clearCurrent();
  }, [idOuvert, fetchOne, clearCurrent]);

  const exercice = balance?.exercice ?? "";
  const courant = b.current && b.current.id === idOuvert ? b.current : null;
  const lignes = useMemo(() => courant?.lignes ?? [], [courant]);
  const codes = useMemo(() => indexCodes(b.grilleCodes), [b.grilleCodes]);
  const sansPoste = useMemo(() => lignes.filter((l) => !posteDeLigne(l, codes)), [lignes, codes]);
  const postes = b.postesParExercice.find((p) => p.exercice === exercice) ?? null;
  const exercicesPostes = [...b.postesParExercice].sort((x, y) => y.exercice.localeCompare(x.exercice));
  const avant = exercicesPostes.find((p) => p.exercice < exercice) ?? null;

  const immoMouvements = useMemo(
    () => mergeImmoMouvements(societeId, b.postesParExercice, b.immoMouvements, immo.biens, immo.categories),
    [societeId, b.postesParExercice, b.immoMouvements, immo.biens, immo.categories],
  );
  const massesRegistre = useMemo(() => massesCouvertesParRegistre(immo.biens, immo.categories), [immo.biens, immo.categories]);
  const recoupements = useMemo(
    () => computeControle(b.postesParExercice, immoMouvements, b.financementMouvements, b.tdrfLignes, b.tdrfParametres).find((c) => c.exercice === exercice),
    [b.postesParExercice, immoMouvements, b.financementMouvements, b.tdrfLignes, b.tdrfParametres, exercice],
  );
  const tdrfSaisi = b.tdrfParametres.some((p) => p.exercice === exercice) || b.tdrfLignes.some((l) => l.exercice === exercice);
  const controles = useMemo(() => controlesExercice(lignes, sansPoste.length, recoupements, { tdrfSaisi }), [lignes, sansPoste.length, recoupements, tdrfSaisi]);
  const biensExercice = useMemo(
    () => (exercice ? computeBiensPourExercice(immo.biens, immo.categories, exercice) : []),
    [immo.biens, immo.categories, exercice],
  );
  const annexes = useMemo(
    () =>
      etatAnnexes({
        exercice,
        biens: biensExercice.length,
        cessionsExercice: biensExercice.filter((x) => x.cessionsBrut > 0).length,
        tdrfLignes: b.tdrfLignes,
        tdrfParametres: b.tdrfParametres.find((p) => p.exercice === exercice),
        financement: b.financementMouvements.find((f) => f.exercice === exercice),
      }),
    [exercice, biensExercice, b.tdrfLignes, b.tdrfParametres, b.financementMouvements],
  );
  const etapes = useMemo(
    () =>
      etapesCloture({
        lignes: lignes.length,
        majLe: courant?.majLe ?? null,
        sansPoste: sansPoste.length,
        annexesAFaire: annexes.filter((a) => a.aFaire),
        controles,
      }),
    [lignes.length, courant?.majLe, sansPoste.length, annexes, controles],
  );

  /** Après une écriture dans la balance : les postes se recalculent côté serveur, sans vider l'écran. */
  const rafraichirPostes = useCallback(() => void fetchPostes(societeId, { silencieux: true }).catch(() => undefined), [fetchPostes, societeId]);

  return {
    societe,
    lecture: lectureSeule,
    exercices,
    balance,
    exercice,
    courant,
    chargementListe: b.loadingList,
    erreurListe: b.listError,
    chargementBalance: b.loadingCurrent && !courant,
    erreurBalance: b.currentError,
    lignes,
    codes,
    grilleCodes: b.grilleCodes,
    sansPoste,
    postesParExercice: b.postesParExercice,
    chargementPostes: b.loadingPostes,
    postes,
    avant,
    immoMouvements,
    /** Mouvements réellement saisis (sans ceux déduits du registre). */
    immoSaisis: b.immoMouvements,
    massesRegistre,
    financement: b.financementMouvements,
    tdrfLignes: b.tdrfLignes,
    tdrfParametres: b.tdrfParametres,
    biens: immo.biens,
    categories: immo.categories,
    biensExercice,
    controles,
    annexes,
    etapes,
    rafraichirPostes,
  };
}

export type Cloture = ReturnType<typeof useCloture>;
