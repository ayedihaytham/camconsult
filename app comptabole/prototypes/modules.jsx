// Maquettes de la page d'accueil « modules » (non livrées) : les modules de l'ancien menu latéral, avec des données de démonstration.
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import "@fontsource/ibm-plex-mono/400.css";
import {
  ArrowLeftRight, BarChart3, BookText, Boxes, BriefcaseBusiness, Building2, Calculator, CircleDollarSign, ClipboardList, Coins,
  FileText, FolderTree, Landmark, LayoutDashboard, ListChecks, MessageSquare, Percent, ScrollText, SlidersHorizontal, Truck, Users, Send,
} from "lucide-react";

/** n : compteur vivant ; info : une ligne d'état ; actions : raccourcis ; poids : place dans le bento (1 petit, 2 large, 3 grand). */
export const MODULES = [
  { id: "tableau", nom: "Tableau de bord", groupe: "Aujourd'hui", icone: LayoutDashboard, info: "9 dossiers demandent une action", actions: ["Voir les retards"], poids: 1 },
  { id: "taches", nom: "Mes tâches", groupe: "Aujourd'hui", icone: ListChecks, n: 16, unite: "ouvertes", info: "3 en cours, 13 à faire", actions: ["Nouvelle tâche", "En cours"], poids: 2 },
  { id: "messagerie", nom: "Messagerie", groupe: "Aujourd'hui", icone: MessageSquare, n: 11, unite: "non lus", info: "Dernier : Medina Textile, il y a 12 min", actions: ["Écrire", "Non lus"], poids: 2 },
  { id: "dossiers", nom: "Dossiers clients", groupe: "Clients", icone: BriefcaseBusiness, info: "18 clients, 5 en retard", actions: ["En retard", "Rechercher"], poids: 1 },
  { id: "societes", nom: "Sociétés", groupe: "Clients", icone: Building2, info: "18 fiches, 2 sans accès client", actions: ["Nouvelle société"], poids: 1 },
  { id: "collectes", nom: "Collectes de pièces", groupe: "Clients", icone: ClipboardList, n: 4, unite: "à examiner", info: "Décembre : 7 validées sur 18", actions: ["Nouvelle collecte", "À examiner"], poids: 3 },
  { id: "structuration", nom: "Structuration", groupe: "Clients", icone: FolderTree, info: "1 240 documents classés", actions: ["Déposer un fichier"], poids: 1 },
  { id: "honoraires", nom: "Honoraires", groupe: "Clients", icone: CircleDollarSign, info: "86 400 TND convenus en 2026", actions: ["Synthèse"], poids: 1 },
  { id: "facturation", nom: "Facturation", groupe: "Clients", icone: FileText, info: "3 factures impayées", actions: ["Nouvelle facture"], poids: 1 },
  { id: "apurement", nom: "Apurement TVA", groupe: "Comptabilité", icone: Percent, info: "T4 2026 à déclarer", actions: ["Importer"], poids: 1 },
  { id: "fournisseurs", nom: "Fournisseurs", groupe: "Comptabilité", icone: Truck, info: "42 fournisseurs suivis", actions: ["Échéances"], poids: 1 },
  { id: "stock", nom: "Stock", groupe: "Comptabilité", icone: Boxes, info: "2 écarts d'inventaire", actions: ["Mouvements"], poids: 1 },
  { id: "journal", nom: "Journal", groupe: "Comptabilité", icone: ScrollText, info: "214 actions aujourd'hui", actions: ["Filtrer"], poids: 1 },
  { id: "etats", nom: "États financiers", groupe: "Comptabilité", icone: BarChart3, info: "Clôture 2026 dans 24 jours", actions: ["Balances", "Classeur"], poids: 2 },
  { id: "affectat", nom: "Paramétrage AFFECTAT", groupe: "Comptabilité", icone: Calculator, info: "Grille 2026 à jour", actions: ["Ouvrir la grille"], poids: 1 },
  { id: "banque", nom: "Suivi bancaire", groupe: "Banque & devises", icone: Landmark, info: "12 mouvements à rapprocher", actions: ["Rapprocher"], poids: 2 },
  { id: "cheques", nom: "Souche de chèques", groupe: "Banque & devises", icone: BookText, info: "8 chèques émis ce mois", actions: ["Saisir"], poids: 1 },
  { id: "bordereaux", nom: "Bordereaux", groupe: "Banque & devises", icone: ListChecks, info: "5 non pointés", actions: ["Pointer"], poids: 1 },
  { id: "cours", nom: "Cours de change", groupe: "Banque & devises", icone: ArrowLeftRight, info: "EUR 3,412 · USD 3,108", actions: ["Historique"], poids: 1 },
  { id: "devise", nom: "Suivi client devise", groupe: "Banque & devises", icone: Coins, info: "6 opérations ouvertes", actions: ["Nouvelle opération"], poids: 1 },
  { id: "swift", nom: "État SWIFT", groupe: "Banque & devises", icone: Send, info: "2 transferts à vérifier", actions: ["Vérifier"], poids: 1 },
  { id: "equipe", nom: "Équipe", groupe: "Cabinet", icone: Users, info: "7 collaborateurs, 5 en ligne", actions: ["Affectations"], poids: 1 },
  { id: "conversions", nom: "Conversions", groupe: "Cabinet", icone: ArrowLeftRight, info: "Relevés PDF vers Excel", actions: ["Convertir"], poids: 1 },
  { id: "paie", nom: "Simulation de paie", groupe: "Cabinet", icone: Calculator, info: "Brut, net et charges", actions: ["Simuler"], poids: 1 },
  { id: "parametres", nom: "Paramètres", groupe: "Cabinet", icone: SlidersHorizontal, info: "Cabinet, sécurité, préférences", actions: ["Sécurité"], poids: 1 },
];

export const GROUPES = ["Aujourd'hui", "Clients", "Comptabilité", "Banque & devises", "Cabinet"];
export const parGroupe = (g) => MODULES.filter((m) => m.groupe === g);

export function salutation() {
  const h = new Date().getHours();
  return h < 12 ? "Bonjour" : h < 18 ? "Bon après-midi" : "Bonsoir";
}

/** Jetons de la palette Registre, partagés par les quatre maquettes. */
export const JETONS = `
  :root {
    --encre: #123A31; --encre-2: #1D4A3E; --papier: #EEF2EC; --carte: #FFFFFF; --regle: #D6DFD3; --doux: #5C7068; --lime: #D3EB5E; --retard: #A8322A;
    --serif: "Source Serif 4 Variable", Georgia, serif; --sans: "IBM Plex Sans Variable", sans-serif; --mono: "IBM Plex Mono", monospace;
  }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--papier); color: var(--encre); font-family: var(--sans); }
  a { color: inherit; }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;
