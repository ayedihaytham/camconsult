/**
 * Données FICTIVES de la page « Honoraires » — uniquement pour tester l'affichage du tableau, les calculs et les filtres.
 *
 * Activation (développement seulement, jamais dans un build de production) :
 *   créer `app comptabole/.env.local` avec la ligne `VITE_HONORAIRES_MOCK=true`, puis relancer `npm run dev`.
 * Désactivation : supprimer la ligne (ou mettre `false`) — le store reprend alors les vraies données de l'API.
 * Suppression définitive : effacer ce fichier et les quelques lignes marquées « [mock] » dans `src/store/honoraires.ts`.
 *
 * Les montants du récapitulatif ne sont pas écrits à la main : ils sont recalculés depuis les lignes fictives avec
 * `recapSociete` (la même fonction que l'écran du compte d'une société), donc les deux écrans restent cohérents.
 */
import { round3 } from "@/lib/amount";
import { recapSociete } from "@/lib/honoraires/recap";
import type { HonoraireLigne, HonoraireRecapClient, HonoraireType, Statut } from "@/types";

export const HONORAIRES_MOCK_ACTIF: boolean = import.meta.env.DEV && import.meta.env.VITE_HONORAIRES_MOCK === "true";

const PREFIXE_SOCIETE = "demo-hon-soc-";
const PREFIXE_LIGNE = "demo-hon-lig-";

/** Vrai pour un identifiant de société ou de ligne fictif (jamais envoyé au serveur). */
export const estSocieteMock = (id: string | undefined | null) => Boolean(id?.startsWith(PREFIXE_SOCIETE));
export const estLigneMock = (id: string | undefined | null) => Boolean(id?.startsWith(PREFIXE_LIGNE));

/** Ligne fictive : seuls les champs utiles aux calculs sont à fournir ; total et solde cumulé sont calculés ensuite. */
interface LigneMock {
  type: HonoraireType;
  libelle: string;
  periode: string;
  declare: number;
  honoraire: number;
  reglement?: number;
  dateReglement?: string;
  cnss?: string;
  numQuittance?: string;
  note?: string;
}

interface ClientMock {
  cle: string;
  raisonSociale: string;
  code: string;
  statut: Statut;
  lignes: LigneMock[];
}

const CLIENTS: ClientMock[] = [
  {
    // Gros solde dû, règlements partiels, dernier règlement récent.
    cle: "atlas",
    raisonSociale: "Atlas Transit SARL",
    code: "DEMO-01",
    statut: "actif",
    lignes: [
      { type: "mensuelle", libelle: "Déclaration mensuelle juillet 2026", periode: "07/2026", declare: 1842.315, honoraire: 180, reglement: 2022.315, dateReglement: "2026-08-14", numQuittance: "Q-26-0714" },
      { type: "mensuelle", libelle: "Déclaration mensuelle août 2026", periode: "08/2026", declare: 1975.4, honoraire: 180, reglement: 1500, dateReglement: "2026-09-18", numQuittance: "Q-26-0822" },
      { type: "mensuelle", libelle: "Déclaration mensuelle septembre 2026", periode: "09/2026", declare: 2104.86, honoraire: 180, reglement: 1000, dateReglement: "2026-10-12", numQuittance: "Q-26-0915" },
      { type: "mensuelle", libelle: "Déclaration mensuelle octobre 2026", periode: "10/2026", declare: 2210.05, honoraire: 180, numQuittance: "Q-26-1016" },
      { type: "trimestrielle", libelle: "CNSS T3 2026", periode: "T3 2026", declare: 3420.75, honoraire: 120, cnss: "CNSS-3326-118" },
    ],
  },
  {
    // Entièrement soldé : solde à 0,000.
    cle: "medina",
    raisonSociale: "Medina Textiles SA",
    code: "DEMO-02",
    statut: "actif",
    lignes: [
      { type: "mensuelle", libelle: "Déclaration mensuelle août 2026", periode: "08/2026", declare: 954.21, honoraire: 150, reglement: 1104.21, dateReglement: "2026-09-10" },
      { type: "mensuelle", libelle: "Déclaration mensuelle septembre 2026", periode: "09/2026", declare: 1012.5, honoraire: 150, reglement: 1162.5, dateReglement: "2026-10-09" },
      { type: "mensuelle", libelle: "Déclaration mensuelle octobre 2026", periode: "10/2026", declare: 998.735, honoraire: 150, reglement: 1148.735, dateReglement: "2026-11-05" },
    ],
  },
  {
    // Aucun règlement reçu : dernier règlement « — ».
    cle: "carthage",
    raisonSociale: "Carthage Agro Export",
    code: "DEMO-03",
    statut: "actif",
    lignes: [
      { type: "trimestrielle", libelle: "TVA T2 2026", periode: "T2 2026", declare: 4875.6, honoraire: 350 },
      { type: "trimestrielle", libelle: "TVA T3 2026", periode: "T3 2026", declare: 5230.125, honoraire: 350 },
      { type: "acompte1", libelle: "Acompte provisionnel 1 2026", periode: "2026", declare: 2600, honoraire: 100 },
    ],
  },
  {
    // Petit solde dû, dernier règlement plus ancien.
    cle: "sahel",
    raisonSociale: "Sahel Logistique",
    code: "DEMO-04",
    statut: "actif",
    lignes: [
      { type: "mensuelle", libelle: "Déclaration mensuelle mai 2026", periode: "05/2026", declare: 612.4, honoraire: 90, reglement: 702.4, dateReglement: "2026-06-11" },
      { type: "mensuelle", libelle: "Déclaration mensuelle juin 2026", periode: "06/2026", declare: 588.9, honoraire: 90, reglement: 600, dateReglement: "2026-06-30" },
    ],
  },
  {
    // Soldé à 0,000, avec déclaration annuelle.
    cle: "bizerte",
    raisonSociale: "Bizerte Marine Services",
    code: "DEMO-05",
    statut: "actif",
    lignes: [
      { type: "annuelle", libelle: "Déclaration annuelle IS 2025", periode: "2025", declare: 7850, honoraire: 900, reglement: 5000, dateReglement: "2026-04-22", numQuittance: "Q-26-0425" },
      { type: "autre", libelle: "Dépôt états financiers 2025", periode: "2025", declare: 0, honoraire: 400, reglement: 4150, dateReglement: "2026-09-15", note: "Solde de l'exercice 2025" },
    ],
  },
  {
    // Trop-perçu (solde négatif = avoir) : exclu du filtre « avec solde dû ».
    cle: "djerba",
    raisonSociale: "Djerba Hôtellerie",
    code: "DEMO-06",
    statut: "actif",
    lignes: [
      { type: "trimestrielle", libelle: "TVA T3 2026", periode: "T3 2026", declare: 2140.38, honoraire: 250, reglement: 2540.38, dateReglement: "2026-10-28", note: "Règlement arrondi par le client" },
    ],
  },
  {
    // Société inactive, solde dû ancien, acomptes.
    cle: "kairouan",
    raisonSociale: "Kairouan Céramique",
    code: "DEMO-07",
    statut: "inactif",
    lignes: [
      { type: "acompte2", libelle: "Acompte provisionnel 2 2025", periode: "2025", declare: 1320, honoraire: 80, reglement: 1400, dateReglement: "2025-07-24" },
      { type: "acompte3", libelle: "Acompte provisionnel 3 2025", periode: "2025", declare: 1320, honoraire: 80, reglement: 700, dateReglement: "2025-12-20" },
    ],
  },
  {
    // Nouveau client sans aucune ligne : tout à 0,000.
    cle: "capbon",
    raisonSociale: "Cap Bon Conserves",
    code: "DEMO-08",
    statut: "en_attente",
    lignes: [],
  },
];

function construireLignes(client: ClientMock): HonoraireLigne[] {
  const societeId = PREFIXE_SOCIETE + client.cle;
  let solde = 0;
  return client.lignes.map((l, i) => {
    const reglement = l.reglement ?? 0;
    const total = round3(l.declare + l.honoraire);
    // Solde cumulé depuis la 1ère ligne, comme le calcule le serveur.
    solde = round3(solde + total - reglement);
    const date = l.dateReglement ?? "2026-01-01";
    return {
      id: `${PREFIXE_LIGNE}${client.cle}-${i + 1}`,
      societeId,
      ordre: i + 1,
      type: l.type,
      nature: "",
      periode: l.periode,
      libelle: l.libelle,
      cnss: l.cnss ?? "",
      numQuittance: l.numQuittance ?? "",
      montantDeclaration: l.declare,
      honoraire: l.honoraire,
      reglement,
      dateReglement: l.dateReglement ?? null,
      note: l.note ?? "",
      pieceNom: "",
      pieceFormat: "",
      pieceTaille: "",
      aPiece: false,
      total,
      solde,
      creeLe: `${date}T09:00:00Z`,
      majLe: `${date}T09:00:00Z`,
    };
  });
}

/** Lignes fictives d'une société fictive (liste vide pour tout autre identifiant). */
export function honorairesLignesMock(societeId: string): HonoraireLigne[] {
  const client = CLIENTS.find((c) => PREFIXE_SOCIETE + c.cle === societeId);
  return client ? construireLignes(client) : [];
}

/** Récapitulatif fictif de tous les clients, recalculé depuis les lignes fictives. */
export function honorairesRecapMock(): HonoraireRecapClient[] {
  return CLIENTS.map((c) => {
    const r = recapSociete(construireLignes(c));
    return {
      societeId: PREFIXE_SOCIETE + c.cle,
      raisonSociale: c.raisonSociale,
      code: c.code,
      statut: c.statut,
      nbLignes: r.nbLignes,
      declare: r.declare,
      honoraires: r.honoraires,
      total: r.total,
      reglements: r.reglements,
      solde: r.solde,
      dernierReglement: r.dernierReglement,
    };
  });
}
