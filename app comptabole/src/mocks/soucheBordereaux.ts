/**
 * Données FICTIVES des pages « Souche de chèques » et « Bordereaux » — pour tester l'affichage, les filtres et les totaux.
 *
 * Activation (développement seulement, jamais dans un build de production), dans `app comptabole/.env.local` :
 *   VITE_SOUCHE_MOCK=true        → souche de chèques de chaque société
 *   VITE_BORDEREAUX_MOCK=true    → registre des bordereaux
 * puis relancer `npm run dev`. Désactivation : mettre `false` ou supprimer la ligne — les stores reprennent l'API.
 * En mode fictif, ajouts, modifications et suppressions restent dans la page (rien n'est envoyé au serveur) et
 * disparaissent au rechargement.
 * Suppression définitive : effacer ce fichier et les lignes marquées « [mock] » dans `src/store/soucheCheques.ts`
 * et `src/store/bordereaux.ts`.
 */
import type { Bordereau, BordereauLigne, BordereauType, BordereauVolet, SoucheCheque, SoucheChequeDevise } from "@/types";

export const SOUCHE_MOCK_ACTIF: boolean = import.meta.env.DEV && import.meta.env.VITE_SOUCHE_MOCK === "true";
export const BORDEREAUX_MOCK_ACTIF: boolean = import.meta.env.DEV && import.meta.env.VITE_BORDEREAUX_MOCK === "true";

const maintenant = new Date().toISOString();
let compteur = 0;
/** Identifiant fictif (jamais envoyé au serveur). */
export const idMock = (prefixe: string) => `demo-${prefixe}-${Date.now().toString(36)}-${++compteur}`;

const BENEFICIAIRES = [
  ["STEG", "Facture électricité"],
  ["SONEDE", "Facture eau"],
  ["Tunisie Télécom", "Abonnement internet"],
  ["CNSS", "Cotisations trimestrielles"],
  ["Recette des finances", "Acompte provisionnel"],
  ["Textile Italia SRL", "Règlement facture TX-88213"],
  ["Atelier Confecta", "Avance sur commande"],
  ["Loyer — SCI El Menzah", "Loyer du local"],
  ["Transports Ben Ali", "Transport marchandises"],
  ["Imprimerie Carthage", "Fournitures de bureau"],
  ["Assurances STAR", "Prime d'assurance"],
  ["Fiduciaire Ayadi", "Honoraires comptables"],
];
const BANQUES = ["BIAT", "BIAT", "Attijari", "STB"];

/** Souche fictive d'une société : 18 chèques sur l'année, numéros qui se suivent par banque, une partie déjà débitée. */
export function soucheMock(societeId: string): SoucheCheque[] {
  const annee = new Date().getFullYear();
  const graine = [...societeId].reduce((n, c) => n + c.charCodeAt(0), 0);
  const numeros: Record<string, number> = { BIAT: 4512301, Attijari: 1180045, STB: 7730012 };
  return Array.from({ length: 18 }, (_, i) => {
    const [beneficiaire, motif] = BENEFICIAIRES[(i + graine) % BENEFICIAIRES.length];
    const banque = BANQUES[(i + graine) % BANQUES.length];
    const mois = Math.min(11, Math.floor(i / 1.6));
    const jour = 3 + ((i * 7 + graine) % 24);
    const dateEmission = `${annee}-${String(mois + 1).padStart(2, "0")}-${String(jour).padStart(2, "0")}`;
    const devise: SoucheChequeDevise = i % 9 === 5 ? "EUR" : "TND";
    const montant = Math.round((180 + ((i * 1373 + graine * 97) % 9800) + (i % 3) * 0.375) * 1000) / 1000;
    const debite = i < 13;
    const debit = new Date(`${dateEmission}T00:00:00`);
    debit.setDate(debit.getDate() + 3 + (i % 6));
    return {
      id: `demo-souche-${societeId}-${i + 1}`,
      societeId,
      ordre: i + 1,
      banque,
      numCheque: String(numeros[banque]++).padStart(7, "0"),
      dateEmission,
      beneficiaire,
      motif,
      montant,
      devise,
      debite,
      dateDebit: debite ? debit.toISOString().slice(0, 10) : null,
      creeLe: maintenant,
      majLe: maintenant,
    };
  });
}

const TIERS_CLIENTS = ["Moda France SAS", "Med Jeans Export", "Atelier Confecta", "Mediterranee Food FR", "Société Carthage Distribution", "Kairouan Artisanat"];
const TIERS_FOURNISSEURS = ["Textile Italia SRL", "Filatura Milano SRL", "Vetro Packaging SpA", "Anatolia Denim AS", "STEG", "Imprimerie Carthage"];

/** Registre fictif : virements, remises de traites et de chèques, côté clients et fournisseurs, sur les derniers mois. */
export function bordereauxMock(): Bordereau[] {
  const annee = new Date().getFullYear();
  const modeles: [BordereauType, BordereauVolet, number][] = [
    ["remise_cheque", "client", 4], ["virement", "fournisseur", 3], ["remise_traite", "client", 2], ["virement", "client", 3],
    ["remise_cheque", "fournisseur", 2], ["remise_traite", "fournisseur", 3], ["remise_cheque", "client", 5], ["virement", "fournisseur", 2],
    ["remise_cheque", "client", 3], ["virement", "client", 1], ["remise_traite", "client", 4], ["virement", "fournisseur", 3],
  ];
  return modeles.map(([type, volet, nbLignes], i) => {
    const mois = 11 - Math.floor(i * 0.9);
    const date = `${annee}-${String(Math.max(1, mois)).padStart(2, "0")}-${String(4 + ((i * 5) % 22)).padStart(2, "0")}`;
    const tiers = volet === "client" ? TIERS_CLIENTS : TIERS_FOURNISSEURS;
    const prefixe = type === "virement" ? "VIR" : type === "remise_traite" ? "RT" : "RC";
    const lignes: BordereauLigne[] = Array.from({ length: nbLignes }, (_, j) => ({
      id: `demo-bord-${i + 1}-l${j + 1}`,
      ordre: j + 1,
      cheque: type === "virement" ? "" : String(5200100 + i * 10 + j).padStart(7, "0"),
      tiers: tiers[(i + j) % tiers.length],
      montant: Math.round((850 + ((i * 2311 + j * 977) % 24000) + j * 0.5) * 1000) / 1000,
      facture: `${volet === "client" ? "FV" : "FA"}-${annee}-${String(100 + i * 7 + j).padStart(3, "0")}`,
      remarque: j === 0 && i % 4 === 1 ? "Règlement partiel" : "",
    }));
    return {
      id: `demo-bord-${i + 1}`,
      type,
      volet,
      numero: `${prefixe}-${annee}-${String(i + 1).padStart(3, "0")}`,
      dateOperation: date,
      pointe: i % 3 !== 0,
      note: i === 2 ? "À rapprocher avec le relevé BIAT" : "",
      creeLe: maintenant,
      majLe: maintenant,
      lignes,
    };
  });
}
