import { useCallback, useEffect, useRef, useState } from "react";
import { api, enteteSession } from "@/lib/api";
import type { Refs } from "@/lib/apurementAutorisations";
import type { ApurementControl, ApurementControls, ApurementKind, ApurementList, ApurementPlafonds, ApurementRecord, Quarter } from "@/types/apurement";

export type Ctx = {
  societeId: string;
  refs: Refs;
  manager: boolean;
  recharger: () => Promise<void> | void;
  /** Ouvre une fiche du dossier (registre Autorisations, BC ou Fournisseurs) sur place. */
  ouvrirDossier: (registre: "autorisations" | "bcs" | "fournisseurs", id: string) => void;
};

/** Toutes les pages d'une liste (100 par page), sans troncature silencieuse ; bornée par hasMore. */
async function toutes<T>(chemin: string, items: (r: T) => unknown[], encore: (r: T) => boolean): Promise<unknown[]> {
  const out: unknown[] = [];
  for (let page = 1; ; page++) {
    const r = await api.get<T>(`${chemin}${chemin.includes("?") ? "&" : "?"}size=100&page=${page}`);
    out.push(...items(r));
    if (!encore(r) || page >= 500) return out;
  }
}

const registre = (societeId: string, kind: ApurementKind, filtre = "") =>
  toutes<ApurementList>(`/apurement/${kind}?societeId=${societeId}${filtre}`, (r) => r.items, (r) => r.hasMore) as Promise<ApurementRecord[]>;

export type DossierApurement = {
  refs: Refs;
  factures: ApurementRecord[];
  controles: ApurementControl[];
  plafonds: ApurementPlafonds | null;
};

const VIDE: DossierApurement = { refs: { autorisations: [], fournisseurs: [], bcs: [] }, factures: [], controles: [], plafonds: null };

/**
 * Le dossier d'une société pour un trimestre : références (autorisations, fournisseurs, BC), factures du trimestre, contrôles du serveur
 * et plafonds consommés. Quelques requêtes en parallèle, jamais une par BC ou par facture. `recharger` après chaque geste ; la page garde
 * l'affichage précédent pendant ce temps. Rechargé aussi au retour sur l'onglet (au plus une fois par seconde).
 */
export function useDossierApurement(societeId: string, annee: number, trimestre: Quarter) {
  const [d, setD] = useState<DossierApurement>(VIDE);
  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState("");
  const tour = useRef(0);

  const charger = useCallback(async () => {
    if (!societeId) return;
    const n = ++tour.current;
    try {
      const periode = `&annee=${annee}&trimestre=${trimestre}`;
      const [autorisations, fournisseurs, bcs, factures, controles, plafonds] = await Promise.all([
        registre(societeId, "autorisations"),
        registre(societeId, "fournisseurs"),
        registre(societeId, "bcs"),
        registre(societeId, "factures", periode),
        toutes<ApurementControls>(`/apurement/controles?societeId=${societeId}${periode}`, (r) => r.controls, (r) => r.hasMore) as Promise<ApurementControl[]>,
        api.get<ApurementPlafonds>(`/apurement/plafonds?societeId=${societeId}`),
      ]);
      if (n !== tour.current) return;
      setD({ refs: { autorisations, fournisseurs, bcs }, factures, controles, plafonds });
      setErreur("");
    } catch (e) {
      if (n === tour.current) setErreur(e instanceof Error ? e.message : "Le dossier n'a pas pu être lu.");
    } finally {
      if (n === tour.current) setCharge(true);
    }
  }, [societeId, annee, trimestre]);

  useEffect(() => {
    setCharge(false);
    setD(VIDE);
    void charger();
    return () => {
      tour.current++;
    };
  }, [charger]);

  useEffect(() => {
    let dernier = 0;
    const auRetour = () => {
      if (Date.now() - dernier < 1000) return;
      dernier = Date.now();
      void charger();
    };
    window.addEventListener("focus", auRetour);
    return () => window.removeEventListener("focus", auRetour);
  }, [charger]);

  return { ...d, charge, erreur, recharger: charger };
}

/** Télécharge un fichier protégé du module (pièce, export) sous son nom. */
export async function telecharger(chemin: string, nom: string) {
  const base = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
  const r = await fetch(`${base}/api/apurement${chemin}`, { headers: enteteSession(), credentials: "include" });
  if (!r.ok) throw new Error("Téléchargement refusé ou indisponible.");
  const url = URL.createObjectURL(await r.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Corrections d'une fiche : on renvoie la fiche entière (comme le formulaire complet), modifiée des seuls champs du geste,
 * avec la version lue. Le serveur refuse si la fiche a changé entre-temps (409, « rechargez »).
 */
export function corpsFacture(f: ApurementRecord, changes: Partial<ApurementRecord> & { confirmerMontantStock?: boolean } = {}) {
  const v = { ...f, ...changes };
  return {
    expectedVersion: f.version,
    bcId: v.bcId ?? null,
    fournisseurId: v.fournisseurId,
    numeroFacture: v.numeroFacture ?? "",
    dateFacture: v.dateFacture ?? null,
    datePrecision: v.datePrecision ?? (v.dateFacture ? "day" : v.dateBrute ? "month" : "unknown"),
    dateBrute: v.dateBrute ?? "",
    objet: v.objet ?? "",
    montantHtMillimes: v.montantHtMillimes ?? "0",
    tauxTvaBps: v.tauxTvaBps ?? 1900,
    tvaMode: v.tvaMode ?? "auto",
    ...(v.tvaMode === "manuel" ? { tvaSuspendueMillimes: v.tvaSuspendueMillimes } : {}),
    motifCorrection: v.motifCorrection ?? "",
    annee: v.annee,
    trimestre: v.trimestre,
    motifPeriode: v.motifPeriode ?? "",
    ...(changes.confirmerMontantStock !== undefined ? { confirmerMontantStock: changes.confirmerMontantStock } : {}),
  };
}

export const corpsFournisseur = (r: ApurementRecord, changes: Partial<ApurementRecord> = {}) => {
  const v = { ...r, ...changes };
  return {
    expectedVersion: r.version,
    raisonSociale: v.raisonSociale ?? "",
    matriculeFiscalRaw: v.matriculeFiscalRaw ?? "",
    matriculeFiscalNormalise: v.matriculeFiscalNormalise || null,
    aliases: v.aliases ?? [],
  };
};

export const corpsBc = (r: ApurementRecord, changes: Partial<ApurementRecord> = {}) => {
  const v = { ...r, ...changes };
  return {
    expectedVersion: r.version,
    autorisationId: v.autorisationId,
    fournisseurId: v.fournisseurId,
    numero: v.numero ?? "",
    dateBc: v.dateBc || null,
    description: v.description ?? "",
    plafondHtMillimes: v.plafondHtMillimes || null,
  };
};

export const corpsAutorisation = (r: ApurementRecord, changes: Partial<ApurementRecord> = {}) => {
  const v = { ...r, ...changes };
  return {
    expectedVersion: r.version,
    numero: v.numero ?? "",
    dateDebut: v.dateDebut || null,
    dateFin: v.dateFin || null,
    plafondHtMillimes: v.plafondHtMillimes || null,
    plafondTvaMillimes: v.plafondTvaMillimes || null,
    statutInterne: v.statutInterne ?? "brouillon",
  };
};

export const messageErreur =(e: unknown, defaut = "Opération impossible.") => (e instanceof Error && e.message ? e.message : defaut);

/** Lit un fichier en data URL (justificatifs : PDF, PNG, JPEG, 8 Mo). */
export function lireFichier(f: File): Promise<string> {
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => ko(new Error("Lecture du fichier impossible."));
    r.readAsDataURL(f);
  });
}

export const annee0 = () => Number(new Intl.DateTimeFormat("en", { year: "numeric", timeZone: "Africa/Tunis" }).format(new Date()));
export const trimestre0 = (): Quarter => `T${Math.ceil(Number(new Intl.DateTimeFormat("en", { month: "numeric", timeZone: "Africa/Tunis" }).format(new Date())) / 3)}` as Quarter;
