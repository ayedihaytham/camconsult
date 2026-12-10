import "dotenv/config";
import { ensureSchema } from "./ensureSchema.js";
import { randomBytes } from "node:crypto";
import { hashPassword } from "./passwords.js";
import { pool, withTransaction } from "./db.js";
import { ENVIRONNEMENT } from "./modules.js";

/**
 * Données de démonstration pour la Collecte de pièces, réservées à l'environnement de TEST.
 * Ajoute des sociétés fictives et des collectes à tous les états (client, à examiner, à corriger, validées, archivées, en retard, sans échéance, en devises),
 * couvrant tous les tableaux (chèques, virements, traites, ventes, achats, caisse, clients, fournisseurs, carte bancaire, SWIFT) avec des lignes saisies et l'état de chaque tableau, avec leurs totaux et dates
 * de suivi, notes de récap, documents, demandes de pièces, historique, collaborateurs, tâches, mouvements de stock (achat, vente, douane, avec écarts) et arborescences de la Structuration pour toutes les sociétés de démonstration (armoires 2025 et 2026, dossier permanent, tiroirs, dossiers suspendus, fichiers de chaque mois, pièces réservées au cabinet, dossier « Commun » du cabinet), sans toucher aux autres données. Relançable : les lignes qu'il crée ont des identifiants fixes et sont recréées à chaque fois.
 *
 *   npm run db:seed:demo                                  (en développement)
 *   npm run db:seed:demo -- --sans-retard                 (aucune collecte ouverte en retard : échéances passées repoussées dans le futur)
 *   docker exec app-comptable-test node server/seedDemoCollectes.js   (en test)
 */
if (ENVIRONNEMENT === "production") {
  console.error("[demo] Refusé : ce script ne s'exécute jamais en production (environnement de test ou de développement seulement).");
  process.exit(1);
}

const SANS_RETARD = process.argv.includes("--sans-retard");
const uuid = (prefix, i) => `${prefix}-0000-4000-8000-${String(i).padStart(12, "0")}`;
const jour = (decalage) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + decalage); return d.toISOString().slice(0, 10); };
const heure = (heuresAvant) => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() - heuresAvant); return d.toISOString(); };

const SOCIETES = [
  ["Carthage Digital (démo)", "Grande entreprise"], ["Amilcar Conseil (démo)", "PME"], ["Medina Textile (démo)", "PME"], ["Olivier & Fils (démo)", "PME"],
  ["Sahel Export (démo)", "Grande entreprise"], ["Lagune Services (démo)", "PME"], ["Nour Logistique (démo)", "PME"], ["Mécanique du Sud (démo)", "Grande entreprise"],
  ["Cabinet d'architecture Yasmine (démo)", "Profession libérale"], ["Évasion Djerba (démo)", "PME"], ["Atelier Food Lab (démo)", "Auto-entrepreneur"], ["Cabinet médical Ben Salem (démo)", "Profession libérale"],
].map(([raison, theme], i) => ({ id: uuid("a1000000", i + 1), raison, theme, code: `DEMO-${String(i + 1).padStart(2, "0")}` }));

// Tous les tableaux de la collecte, dans l'ordre de l'application (états chèques, virements, traites, puis les autres).
const ONGLETS = [
  "souche_cheques", "etat_cheques_emis", "bordereaux_remise_cheques",
  "virements_recus", "virements_emis", "virements_salaire",
  "bordereaux_traites_recues", "traites_emises", "traites_escomptees",
  "chiffre_affaires", "detail_achats", "etat_caisse", "etat_clients", "reglements_cb", "etat_swift", "etat_fournisseurs",
];
// Familles de tableaux, pour composer des collectes variées.
const F = {
  cheques: ["souche_cheques", "etat_cheques_emis", "bordereaux_remise_cheques"],
  virements: ["virements_recus", "virements_emis", "virements_salaire"],
  traites: ["bordereaux_traites_recues", "traites_emises", "traites_escomptees"],
  ventes: ["chiffre_affaires", "detail_achats"],
  tiers: ["etat_clients", "etat_fournisseurs"],
  divers: ["etat_caisse", "reglements_cb"],
};

// [société, période, statut, échéance (jours depuis aujourd'hui, null = aucune), tableaux, tableaux déjà reçus, options]
// Options : devise (TND par défaut), envoi par lignes, sans lignes saisies.
const COLLECTES = [
  // Carthage Digital : une collecte complète (tous les tableaux), deux collectes de même période, et un historique archivé.
  [0, "Novembre 2026", "brouillon", 12, ONGLETS, 0, {}],
  [0, "Octobre 2026", "a_corriger", -9, [...F.cheques, ...F.virements, ...F.ventes], 5, {}],
  [0, "Octobre 2026", "transmis", -4, [...F.divers, "etat_swift"], 3, {}],
  [0, "Septembre 2026", "valide", -40, [...F.virements, ...F.ventes], 5, {}],
  [0, "Juin 2026", "archive", -150, [...F.cheques, ...F.tiers], 5, {}],
  // Amilcar Conseil : à examiner, chez le client sans échéance, en euros.
  [1, "Octobre 2026", "transmis", -2, [...F.virements, "chiffre_affaires", "etat_clients"], 5, {}],
  [1, "Novembre 2026", "brouillon", null, [...F.ventes, "etat_caisse"], 0, {}],
  [1, "Août 2026", "valide", -70, ["virements_recus", "chiffre_affaires", "detail_achats"], 3, { devise: "EUR" }],
  // Medina Textile : traites et en retard chez le client.
  [2, "Octobre 2026", "brouillon", -6, [...F.traites, ...F.ventes, "etat_fournisseurs"], 2, {}],
  [2, "Juillet 2026", "archive", -110, [...F.traites, "detail_achats"], 4, {}],
  // Olivier & Fils : validée, puis une collecte en dollars avec envoi par lignes.
  [3, "Octobre 2026", "valide", -20, [...F.cheques, ...F.ventes, "etat_caisse"], 6, {}],
  [3, "Novembre 2026", "brouillon", 8, ["virements_recus", "virements_emis", "detail_achats"], 1, { devise: "USD", envoiParLignes: true }],
  // Sahel Export : SWIFT, gros volume à examiner.
  [4, "Octobre 2026", "transmis", 1, [...F.virements, ...F.traites, "etat_swift", "chiffre_affaires"], 8, {}],
  [4, "Septembre 2026", "valide", -40, ONGLETS.slice(0, 10), 10, {}],
  [4, "1er trimestre 2026", "archive", -220, [...F.ventes, ...F.tiers], 4, {}],
  // Lagune Services : brouillon récent et collecte de l'exercice précédent.
  [5, "Novembre 2026", "brouillon", 9, [...F.divers, ...F.tiers], 2, {}],
  [5, "Exercice 2025", "archive", -300, [...F.ventes, ...F.tiers, "etat_caisse"], 5, {}],
  // Nour Logistique : à corriger, avec motif de renvoi.
  [6, "Octobre 2026", "a_corriger", -3, [...F.virements, "reglements_cb", "etat_caisse"], 4, {}],
  [6, "Mai 2026", "valide", -175, ["virements_salaire", "detail_achats"], 2, { sansLignes: true }],
  // Mécanique du Sud : à examiner, et une collecte vide (aucun tableau demandé pour l'instant).
  [7, "Octobre 2026", "transmis", 3, [...F.cheques, ...F.traites, "detail_achats"], 7, {}],
  [7, "Décembre 2026", "brouillon", 25, [], 0, {}],
  // Cabinet d'architecture Yasmine : retard léger, sans période.
  [8, "Octobre 2026", "brouillon", -1, ["chiffre_affaires", "reglements_cb", "etat_clients", "virements_recus", "etat_caisse"], 2, {}],
  [8, "", "brouillon", 15, ["detail_achats", "etat_fournisseurs"], 0, {}],
  // Évasion Djerba : à corriger en euros, très en retard.
  [9, "Octobre 2026", "a_corriger", -12, [...F.ventes, ...F.virements, "reglements_cb"], 4, { devise: "EUR" }],
  [9, "Avril 2026", "archive", -200, ["chiffre_affaires", "virements_recus"], 2, { sansLignes: true }],
  // Atelier Food Lab : validée récente et collecte de janvier archivée.
  [10, "Novembre 2026", "valide", -10, ["etat_caisse", "detail_achats", "chiffre_affaires", "reglements_cb", "virements_emis"], 5, {}],
  [10, "Janvier 2026", "archive", -280, ["etat_caisse", "chiffre_affaires"], 2, {}],
  // Cabinet médical Ben Salem : en retard chez le client, validée en septembre, et en attente en mars.
  [11, "Octobre 2026", "brouillon", -4, [...F.cheques, ...F.virements, "etat_caisse", "etat_fournisseurs"], 6, {}],
  [11, "Septembre 2026", "valide", -35, [...F.cheques, "virements_salaire", "etat_caisse"], 5, {}],
  [11, "Mars 2026", "a_corriger", -230, ["virements_salaire", "detail_achats", "etat_clients"], 2, {}],
].map(([s, periode, statut, echeance, onglets, recus, opts], i) => ({
  id: uuid("a2000000", i + 1),
  societeId: SOCIETES[s].id,
  periode,
  statut,
  // --sans-retard : une collecte encore ouverte (ni validée ni archivée) garde une échéance à venir.
  echeance: echeance === null ? null : jour(SANS_RETARD && echeance < 0 && !["valide", "archive"].includes(statut) ? 4 + (-echeance % 20) : echeance),
  // Ordre de l'application, sans doublon.
  onglets: ONGLETS.filter((k) => onglets.includes(k)),
  recus,
  devise: opts.devise ?? "TND",
  envoiParLignes: Boolean(opts.envoiParLignes),
  sansLignes: Boolean(opts.sansLignes),
  rang: i,
}));
// Anciens identifiants de démonstration (versions précédentes du script) : supprimés eux aussi à chaque lancement.
const ANCIENNES_COLLECTES = Array.from({ length: 40 }, (_, i) => uuid("a2000000", i + 1));

/** État de chaque tableau selon l'état de la collecte : reçus (transmis ou validés), renvoyé, encore chez le client. */
function statutTableau(c, k) {
  const recu = k < c.recus;
  switch (c.statut) {
    case "archive": return "archive";
    case "valide": return "valide";
    case "transmis": return recu ? (k % 3 === 0 ? "valide" : "transmis") : "brouillon";
    case "a_corriger": return k === c.recus ? "a_corriger" : recu ? (k % 2 === 0 ? "valide" : "transmis") : "brouillon";
    default: return recu ? (k % 2 === 0 ? "transmis" : "valide") : "brouillon";
  }
}
const MOTIFS_RENVOI = [
  "Le relevé bancaire de fin de mois manque, et deux montants ne correspondent pas aux justificatifs.",
  "Merci de compléter les bénéficiaires des lignes 2 et 4 ; la pièce de la ligne 3 est illisible.",
  "Le total ne correspond pas au relevé : vérifier les virements du 15 et du 28.",
];

const ids = (liste) => liste.map((x) => x.id);

// Structuration : pour chaque société de démonstration, un dossier de la société, une armoire par année (« Comptabilité générale 2025 » et « … 2026 »),
// un « Dossier permanent » sans année, huit tiroirs et des dossiers suspendus (banques, ventes locales / export, achats locaux / importations).
// Les fichiers sont rangés sous la date de leur ajout (donc sous leur mois), sans date dans le futur ; certains sont réservés au cabinet.
const ANNEE = new Date().getFullYear();
const TIROIRS = ["achat", "banque", "caisse", "cnss", "divers", "dmi", "juridique", "vente"];
const MOIS_NOMS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
// Dossiers suspendus d'un tiroir, selon la société (l'index de la société choisit ses banques et ses activités).
const BANQUES_SOC = [["BIAT", "ATB"], ["STB"], ["STB", "UIB"], ["BH"], ["BIAT", "UIB", "ATTIJARI"], ["ZITOUNA"], ["ATTIJARI", "BIAT"], ["UIB"], ["BIAT"], ["STB", "BIAT"], ["ZITOUNA"], ["BH", "ATB"]];
const EXPORTATEURS = new Set([2, 3, 4, 7, 9]);
const IMPORTATEURS = new Set([0, 2, 4, 7]);
// Image PNG minimale (1 × 1) : suffisante pour l'aperçu d'un scan ou d'une photo d'exemple.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
const contenu = (format) => (format === "pdf" ? PDF : format === "jpg" || format === "png" ? PNG : null);
const taille = (graine, min, max) => {
  const ko = min + ((graine * 37) % (max - min));
  return ko >= 1024 ? `${(ko / 1024).toFixed(1).replace(".", ",")} Mo` : `${ko} Ko`;
};

/** Fichiers d'un mois pour une société : [tiroir, dossier suspendu ou null, nom, format, jour, réservé au cabinet]. */
function fichiersDuMois(soc, annee, m) {
  const mois = MOIS_NOMS[m - 1];
  const mm = String(m).padStart(2, "0");
  const liste = [];
  for (const banque of BANQUES_SOC[soc]) liste.push(["banque", banque, `Relevé ${banque} — ${mois} ${annee}`, "pdf", 4]);
  if (m % 2 === 0) liste.push(["banque", BANQUES_SOC[soc][0], `Avis de virement ${banque4(soc, m)}`, "pdf", 15]);
  // Achat : deux dossiers suspendus pour toutes les sociétés, et des pièces posées à la racine du tiroir (notes de frais, bons de livraison).
  const achats = ["Fournisseurs locaux", "Imports & Douane"];
  for (const [k, sous] of achats.entries()) {
    liste.push(["achat", sous, sous === "Imports & Douane" ? `Facture import INV-${annee}-${mm}${k}1` : `Facture fournisseur FA-${annee}-${mm}0${k + 1}`, "pdf", 7 + k * 6]);
    if (m % 3 !== 1 && (k === 0 || IMPORTATEURS.has(soc))) liste.push(["achat", sous, `Facture fournisseur FA-${annee}-${mm}1${k + 1} (scan)`, "jpg", 18 + k]);
  }
  if (m % 4 === 2) liste.push(["achat", "Imports & Douane", `Déclaration en douane DUM ${annee}-${mm}`, "pdf", 21]);
  liste.push(["achat", null, `Note de frais NF-${annee}-${mm}`, "pdf", 11]);
  if (m % 2 === 0) liste.push(["achat", null, `Bon de livraison BL-${annee}-${mm}`, "jpg", 24]);
  // Vente : ventes locales pour toutes, export pour les exportatrices, et les relevés de chiffre d'affaires à la racine.
  const ventes = EXPORTATEURS.has(soc) ? ["Ventes locales", "Export"] : ["Ventes locales"];
  liste.push(["vente", null, `Relevé du chiffre d'affaires — ${mois}`, "xlsx", 29]);
  for (const [k, sous] of ventes.entries()) {
    liste.push(["vente", sous, `Facture client FV-${annee}-${mm}0${k + 1}`, "pdf", 10 + k * 5]);
    liste.push(["vente", sous, `Journal des ventes ${mois}${sous ? ` — ${sous.toLowerCase()}` : ""}`, "xlsx", 28]);
  }
  liste.push(["caisse", null, `État de caisse — ${mois}`, "xlsx", 27]);
  if (m % 2 === 1) liste.push(["caisse", null, `Tickets de caisse — ${mois}`, "png", 20]);
  liste.push(["dmi", null, `Déclaration mensuelle d'impôts — ${mois} ${annee}`, "pdf", 14]);
  if (m % 3 === 0) liste.push(["cnss", null, `Déclaration CNSS — T${m / 3} ${annee}`, "pdf", 12]);
  if (m % 3 === 0) liste.push(["cnss", null, `Quittance CNSS — T${m / 3} ${annee}`, "pdf", 16]);
  if (m === 1) liste.push(["cnss", null, `Bulletins de paie — déclaration annuelle ${annee - 1}`, "xlsx", 25]);
  if (m === 3 || m === 9) liste.push(["juridique", null, m === 3 ? "Procès-verbal du conseil" : "Contrat de bail renouvelé", "docx", 9]);
  if (m === 6) liste.push(["juridique", null, `PV de l'assemblée générale ordinaire ${annee}`, "pdf", 30]);
  if (m % 4 === 0) liste.push(["divers", null, ["Courrier de l'administration fiscale", "Attestation de régularité fiscale", "Correspondance banque"][(m / 4) % 3], "pdf", 22]);
  if (m % 5 === 0) liste.push(["divers", "Notes internes", `Note de révision — ${mois}`, "docx", 26, true]);
  return liste.map(([tiroir, sous, nom, format, j, cabinet]) => ({ tiroir, sous, nom, format, jour: j, cabinet: Boolean(cabinet) }));
}
function banque4(soc, m) { return `VIR-${String(soc + 1).padStart(2, "0")}${String(m).padStart(2, "0")}`; }

// Dossier permanent (sans année) : statuts, registre, contrats.
const PERMANENT = [
  ["Statuts de la société", "pdf"], ["Registre national des entreprises", "pdf"], ["Carte d'identification fiscale", "jpg"],
  ["Contrat de bail du siège", "pdf"], ["Liste des associés", "xlsx"], ["Lettre de mission du cabinet", "docx"],
];
// Dossier « Commun » du cabinet (sans société) : modèles et procédures.
const COMMUN = [
  ["Modèles de lettres", [["Lettre de relance client", "docx"], ["Lettre de mission type", "docx"], ["Demande de pièces manquantes", "docx"]]],
  ["Barèmes et taux", [["Barème de l'impôt sur le revenu", "pdf"], ["Taux de TVA et droits de timbre", "pdf"], ["Calendrier fiscal", "xlsx"]]],
  ["Procédures internes", [["Procédure de clôture mensuelle", "pdf"], ["Check-list de révision", "xlsx"]]],
];
const STRUCTURATION_SOCIETES = SOCIETES.map((_, i) => i);

// Stock (régime suspensif) : un mouvement = achat + vente + douane d'une même marchandise ; l'écart se calcule par désignation à partir des lignes.
// [société, nature, achat, vente, douane] ; achat/vente = [jours, n° de facture, tiers, devise, cours en dinars (0 = à saisir), [[désignation, quantité, prix unitaire]]] ou null.
const STOCK = [
  [4, "HOT WASHED PET FLAKES", [-96, "FA-2026-0412", "PLASTIREC SARL", "EUR", 3.352, [["HOT WASHED PET FLAKES", 20000, 0.62]]], [-71, "FV-2026-031", "RECYCLO GmbH", "EUR", 3.368, [["HOT WASHED PET FLAKES", 20000, 0.71]]], ["DUM 2026/1203", -90, "Admission temporaire", 3.351]],
  [4, "PET PELLETS", [-84, "FA-2026-0455", "EUROPLAST SAS", "EUR", 3.361, [["PET PELLETS", 15000, 0.88], ["PET PELLETS RECYCLÉS", 4000, 0.74]]], [-52, "FV-2026-038", "POLYMERS SPA", "EUR", 3.372, [["PET PELLETS", 12500, 1.02], ["PET PELLETS RECYCLÉS", 4000, 0.9]]], ["DUM 2026/1347", -80, "Admission temporaire", 3.36]],
  [4, "GRANULÉS PEHD", [-33, "FA-2026-0611", "POLYCHEM GmbH", "EUR", 0, [["GRANULÉS PEHD", 9000, 0.95]]], null, ["DUM 2026/1598", -30, "Admission temporaire", 3.39]],
  [2, "COTON ÉCRU 160 G", [-110, "TX-88213", "TEXTILE ITALIA SRL", "USD", 2.968, [["COTON ÉCRU 160 G", 30000, 2.4]]], [-62, "VT-2026-017", "MODA FRANCE SAS", "USD", 2.991, [["COTON ÉCRU 160 G", 30000, 2.95]]], ["DUM 2026/0987", -104, "Perfectionnement actif", 2.969]],
  [2, "FIL POLYESTER 150D", null, [-41, "VT-2026-024", "CONFECTION DU NORD", "USD", 0, [["FIL POLYESTER 150D", 6000, 1.8]]], null],
  [2, "TISSU JERSEY STRETCH", [-58, "TX-88457", "TEXTILE ITALIA SRL", "USD", 2.981, [["TISSU JERSEY STRETCH", 8000, 3.1]]], [-27, "VT-2026-029", "ZARA HOME LOGISTICS", "USD", 2.994, [["TISSU JERSEY STRETCH", 7200, 3.9]]], ["DUM 2026/1411", -55, "Perfectionnement actif", 2.982]],
  [3, "BOUTEILLES VERRE 75 CL", [-76, "FA-77410", "VERALLIA SA", "EUR", 3.356, [["BOUTEILLES VERRE 75 CL", 40000, 0.31]]], [-44, "FV-2026-012", "DOMAINES DU SAHEL", "EUR", 3.37, [["BOUTEILLES VERRE 75 CL", 40000, 0.38]]], ["DUM 2026/1221", -70, "Admission temporaire", 3.357]],
  [3, "ÉTIQUETTES ADHÉSIVES", [-49, "FA-77688", "ETIPACK SARL", "EUR", 3.364, [["ÉTIQUETTES ADHÉSIVES", 100000, 0.021]]], [-18, "FV-2026-019", "DOMAINES DU SAHEL", "EUR", 3.378, [["ÉTIQUETTES ADHÉSIVES", 96000, 0.03]]], ["DUM 2026/1502", -45, "Admission temporaire", 3.365]],
  [7, "ROULEMENTS À BILLES 6204", [-67, "INV-559021", "SKF EXPORT AB", "USD", 2.975, [["ROULEMENTS À BILLES 6204", 2000, 4.2]]], [-36, "FV-2026-044", "MECANORD SARL", "USD", 2.988, [["ROULEMENTS À BILLES 6204", 2000, 5.6]]], ["DUM 2026/1309", -63, "Perfectionnement actif", 2.976]],
  [7, "PIÈCES DE FONDERIE", [-22, "INV-559874", "FONDERIE LORRAINE", "USD", 2.99, [["PIÈCES DE FONDERIE", 1200, 11.5], ["BAGUES EN BRONZE", 600, 6.2]]], [-9, "FV-2026-051", "AGRI MACHINES", "USD", 3.001, [["PIÈCES DE FONDERIE", 1000, 14.8], ["BAGUES EN BRONZE", 600, 8.1]]], ["DUM 2026/1644", -19, "Perfectionnement actif", 2.991]],
].map(([soc, nature, achat, vente, douane], i) => ({ id: uuid("a5000000", i + 1), societeId: SOCIETES[soc].id, nature, achat, vente, douane, ordre: i + 1 }));

// Collaborateurs fictifs (comptes inutilisables : mot de passe aléatoire jamais communiqué) et tâches de démonstration.
const COLLABORATEURS = [
  ["Mansouri", "Lina", "Assistante", "lina.demo"], ["Kallel", "Rim", "Assistante", "rim.demo"], ["Chaabane", "Walid", "Stagiaire", "walid.demo"], ["Trabelsi", "Sana", "Gestionnaire de paie", "sana.demo"],
].map(([nom, prenom, type, identifiant], i) => ({ id: uuid("a3000000", i + 1), nom, prenom, type, identifiant }));

// [titre, société, collaborateur (null = non assignée), statut, début (jours), fin (jours), module]
const TACHES = [
  ["Relancer les pièces manquantes d'octobre", 0, 0, "en_cours", -6, 1, "collectes"], ["Contrôler la déclaration de TVA d'octobre", 1, 3, "a_faire", 0, 6, null],
  ["Préparer le rapprochement bancaire", 2, 1, "en_cours", -4, 2, "collectes"], ["Classer les justificatifs du mois", 3, 2, "a_faire", 0, 9, "structuration"],
  ["Réviser les comptes fournisseurs", 4, 0, "en_cours", -8, -1, null], ["Répondre aux questions du client sur la facture 2026-114", 5, 1, "a_faire", 0, 3, "messagerie"],
  ["Préparer la déclaration CNSS du trimestre", 6, 3, "a_faire", 2, 12, null], ["Mettre à jour le dossier permanent", 7, null, "a_faire", 0, 20, "structuration"],
  ["Vérifier les écritures de paie de novembre", 8, 3, "en_cours", -2, 4, null], ["Contrôler les factures d'export", 9, 2, "en_cours", -3, 5, "collectes"],
  ["Préparer le bordereau de remise des chèques", 10, 1, "a_faire", 1, 7, "collectes"], ["Analyser les écarts de trésorerie", 11, 0, "a_faire", 3, 15, null],
  ["Valider le grand livre auxiliaire", 0, 0, "termine", -20, -12, null], ["Archiver les pièces validées de septembre", 1, 2, "termine", -18, -10, "structuration"],
  ["Préparer le reporting de direction", 2, 3, "termine", -25, -15, null], ["Finaliser la révision des immobilisations", 3, 0, "termine", -30, -21, null],
  ["Relancer le client pour le relevé de la BIAT", 4, 1, "a_faire", -4, -2, "collectes"], ["Préparer la clôture mensuelle", 5, null, "a_faire", 5, 18, null],
  ["Contrôler les règlements clients", 6, 2, "en_cours", -5, 3, null], ["Mettre à jour les provisions", 7, 3, "a_faire", 6, 25, null],
].map(([titre, soc, collab, statut, debut, fin, module], i) => ({ id: uuid("a4000000", i + 1), titre, societeId: SOCIETES[soc].id, assigneId: collab === null ? null : COLLABORATEURS[collab].id, statut, debut: jour(debut), fin: jour(fin), module }));

const TOTAUX = [1250, 18420.5, 74960.25, 41305, 212884.9, 9870.125, 56300, 3120.75, 128450, 8250.5];
const COMMENTAIRES = ["Carnet n° 4 — 25 feuilles", "", "Reçu par e-mail", "", "Relevé de la BIAT", "Scan complet", "", "Pièces classées par mois"];
const LIBELLES = {
  souche_cheques: "Souche de chèques", etat_cheques_emis: "État des chèques émis", bordereaux_remise_cheques: "Bordereaux remise de chèques",
  virements_recus: "Virements reçus", virements_emis: "Virements émis", virements_salaire: "Virement multiple (salaires)",
  bordereaux_traites_recues: "Bordereaux traites reçues", traites_emises: "État des traites émises", traites_escomptees: "Traites escomptées", etat_swift: "État SWIFT",
  chiffre_affaires: "Chiffre d'affaires", detail_achats: "Détail des achats", etat_caisse: "État de caisse",
  etat_clients: "État clients", etat_fournisseurs: "État fournisseurs", reglements_cb: "Règlements par carte bancaire",
};
const NOM_CLIENT = "Karim Mansour";
const NOM_CABINET = "Haytham Ben Amor";
// PDF d'une page, valide mais minimal : suffisant pour télécharger et ouvrir un document d'exemple.
const PDF = "data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iajw8L1R5cGUvQ2F0YWxvZy9QYWdlcyAyIDAgUj4+ZW5kb2JqCjIgMCBvYmo8PC9UeXBlL1BhZ2VzL0tpZHNbMyAwIFJdL0NvdW50IDE+PmVuZG9iagozIDAgb2JqPDwvVHlwZS9QYWdlL1BhcmVudCAyIDAgUi9NZWRpYUJveFswIDAgMjAwIDIwMF0+PmVuZG9iagp0cmFpbGVyPDwvUm9vdCAxIDAgUj4+CiUlRU9GCg==";

const BANQUES = ["BIAT", "ZITOUNA", "STB", "ATTIJARI", "UIB", "BH"];
const COMPTES = ["BIAT 08 006 0101", "STB 10 201 4455", "ATTIJARI 04 018 9921", "UIB 12 330 0417"];
const TIERS = ["Atlas Conseil", "Medina Textile", "Sahel Export", "Olivier & Fils", "Lagune Services", "Tunisie Distribution", "Groupe Chakira"];
const FOURNISSEURS = ["STEG", "SONEDE", "Tunisie Telecom", "Papeterie Centrale", "Ooredoo", "Total Énergies", "Monoprix Pro"];
const SALARIES = ["Ahmed Ben Ali", "Sonia Trabelsi", "Mehdi Gharbi", "Ines Jaziri", "Youssef Hamdi", "Nadia Bouaziz"];
const MODES = ["Virement", "Chèque", "Espèces", "Carte bancaire", "Prélèvement"];
const ttc = (ht, tva, ns = 0, timbre = 1) => Math.round((ht * (1 + tva / 100) + ns + timbre) * 1000) / 1000;

/** Lignes d'exemple de chaque tableau, avec les vraies colonnes de l'application (src/lib/collecte/tabs.ts). */
const LIGNES = {
  souche_cheques: () => [0, 1, 2, 3, 4].map((i) => ({ date: jour(-20 + i * 3), num_cheque: String(4001001 + i), beneficiaire: FOURNISSEURS[i], motif: ["Facture électricité", "Facture eau", "Téléphone", "Fournitures de bureau", "Internet"][i], montant: [412.5, 96.3, 184, 1250, 88.9][i], banque: "ZITOUNA", observations: i === 2 ? "À rapprocher du relevé" : "" })),
  etat_cheques_emis: () => [0, 1, 2, 3].map((i) => ({ date: jour(-22 + i * 4), num_cheque: String(4001101 + i), beneficiaire: FOURNISSEURS[(i + 2) % 7], motif: "Règlement facture", montant: [2310, 740.25, 5120, 389.9][i], banque: BANQUES[i % 4], observations: i === 3 ? "Chèque annulé puis réémis" : "" })),
  // Deux bordereaux : le montant annoncé sur la première ligne, puis les chèques qui le composent (le second reste incomplet).
  bordereaux_remise_cheques: () => [
    { date_remise: jour(-18), num_bordereau: "REM-0481", montant: 6450, banque: "BIAT", num_cheque: "771201", client_emetteur: TIERS[0], montant_cheque: 2500, date_echeance: jour(-18), observations: "" },
    { date_remise: jour(-18), num_bordereau: "REM-0481", montant: "", banque: "BIAT", num_cheque: "771202", client_emetteur: TIERS[1], montant_cheque: 3950, date_echeance: jour(-18), observations: "" },
    { date_remise: jour(-6), num_bordereau: "REM-0482", montant: 12000, banque: "STB", num_cheque: "550317", client_emetteur: TIERS[2], montant_cheque: 4000, date_echeance: jour(-6), observations: "" },
    { date_remise: jour(-6), num_bordereau: "REM-0482", montant: "", banque: "STB", num_cheque: "550318", client_emetteur: TIERS[3], montant_cheque: 5000, date_echeance: jour(4), observations: "Chèque post-daté" },
  ],
  virements_recus: () => [0, 1, 2, 3].map((i) => ({ date: jour(-15 + i * 3), emetteur: TIERS[i], reference: `VIR-${2026110 + i} · Facture FV-${300 + i}`, montant: [12480, 8250.5, 54229.75, 3120][i], compte_bancaire: COMPTES[i % 4], observations: i === 1 ? "Paiement partiel" : "" })),
  virements_emis: () => [0, 1, 2].map((i) => ({ date: jour(-14 + i * 4), beneficiaire: FOURNISSEURS[i + 3], reference: `VIR-E-${3310 + i} · Facture ${7710 + i}`, montant: [9870.125, 41305, 1560.4][i], compte_bancaire: COMPTES[(i + 1) % 4], observations: "" })),
  virements_salaire: () => SALARIES.map((salarie, i) => ({ date_virement: jour(-5), salarie, mois: "Octobre 2026", montant_net: [1850, 2420.5, 1310, 3050, 1675.25, 2210][i], compte_bancaire: COMPTES[0], observations: i === 4 ? "Prime incluse" : "" })),
  bordereaux_traites_recues: () => [
    { date_remise: jour(-20), num_bordereau: "BT-0112", montant: 18500, banque: "ATTIJARI", num_traite: "TR-88001", client_emetteur: TIERS[4], montant_traite: 8500, date_echeance: jour(40), observations: "" },
    { date_remise: jour(-20), num_bordereau: "BT-0112", montant: "", banque: "ATTIJARI", num_traite: "TR-88002", client_emetteur: TIERS[5], montant_traite: 10000, date_echeance: jour(70), observations: "" },
  ],
  traites_emises: () => [0, 1, 2].map((i) => ({ date: jour(-25 + i * 6), num_traite: `TE-${5520 + i}`, beneficiaire: FOURNISSEURS[(i + 1) % 7], motif: ["Achat matières premières", "Location matériel", "Prestation transport"][i], montant: [15400, 3200, 7850.75][i], date_echeance: jour(30 + i * 30), compte_bancaire: COMPTES[i % 4], observations: "" })),
  traites_escomptees: () => [0, 1].map((i) => ({ date_escompte: jour(-12 + i * 5), banque: BANQUES[i + 1], num_traite: `TR-${77100 + i}`, client_emetteur: TIERS[i + 2], date_echeance: jour(45 + i * 15), montant: [20000, 8400][i], agios: [312.5, 126.8][i], net_credite: [19687.5, 8273.2][i], observations: "" })),
  chiffre_affaires: () => [0, 1, 2, 3, 4].map((i) => {
    const ht = [8200, 15400.5, 3320, 27800, 1980][i];
    const tva = [19, 19, 7, 19, 13][i];
    const ns = i === 3 ? 250 : 0;
    return { date: jour(-25 + i * 5), num_facture: `FV-2026-${String(301 + i).padStart(4, "0")}`, client: TIERS[i], nature: ["Prestation de conseil", "Vente de marchandises", "Formation", "Projet clé en main", "Maintenance"][i], montant_ht: ht, tva_pct: tva, non_soumis: ns, timbre: 1, montant_ttc: ttc(ht, tva, ns), mode_reglement: MODES[i], observations: "" };
  }),
  detail_achats: () => [0, 1, 2, 3, 4].map((i) => {
    const ht = [1240, 560.8, 9320, 275, 3180][i];
    const tva = [19, 19, 19, 7, 13][i];
    return { date: jour(-24 + i * 5), num_facture: `F-${7710 + i}`, fournisseur: FOURNISSEURS[i], nature: ["Électricité", "Eau", "Matériel informatique", "Fournitures", "Carburant"][i], montant_ht: ht, tva_pct: tva, non_soumis: 0, timbre: 1, montant_ttc: ttc(ht, tva), mode_paiement: MODES[(i + 1) % 5], observations: i === 2 ? "Immobilisation" : "" };
  }),
  // Première ligne : solde de départ ; ensuite les entrées et sorties (le solde se recalcule à l'affichage).
  etat_caisse: () => [
    { date: jour(-30), libelle: "Solde au début du mois", entree: "", sortie: "", solde: 1850, observations: "" },
    { date: jour(-26), libelle: "Encaissement client comptant", entree: 1200, sortie: "", solde: 3050, observations: "" },
    { date: jour(-21), libelle: "Achat fournitures", entree: "", sortie: 145.6, solde: 2904.4, observations: "Ticket joint" },
    { date: jour(-14), libelle: "Versement en banque", entree: "", sortie: 2000, solde: 904.4, observations: "" },
    { date: jour(-7), libelle: "Vente au comptoir", entree: 680, sortie: "", solde: 1584.4, observations: "" },
  ],
  etat_clients: () => [0, 1, 2, 3].map((i) => {
    const [si, f, r] = [[4200, 12000, 9800], [0, 8500, 8500], [15600, 3200, 6000], [980, 0, 0]][i];
    return { client: TIERS[i], solde_initial: si, facture: f, regle: r, solde_final: si + f - r, date_dernier_reglement: i === 3 ? jour(-120) : jour(-10 - i * 15), anciennete: "", observations: i === 3 ? "Créance ancienne, relance en cours" : "" };
  }),
  etat_fournisseurs: () => [0, 1, 2].map((i) => {
    const [si, f, r] = [[3100, 5600, 7000], [0, 2240, 0], [8900, 4100, 4100]][i];
    return { fournisseur: FOURNISSEURS[i + 2], solde_initial: si, facture: f, regle: r, solde_final: si + f - r, date_dernier_reglement: jour(-8 - i * 20), anciennete: "", observations: "" };
  }),
  reglements_cb: () => [0, 1, 2, 3].map((i) => ({ date: jour(-19 + i * 5), commercant: ["Monoprix", "Total Énergies", "Amazon Web Services", "Tunisair"][i], reference: `TCK-${88120 + i}`, montant: [86.4, 120, 412.75, 1340][i], compte_bancaire: COMPTES[0], observations: i === 2 ? "Facture en dollars" : "" })),
};

async function semerLignes(client, c, recus) {
  for (const onglet of recus) {
    const faire = LIGNES[onglet];
    if (!faire) continue; // État SWIFT : ses virements sont ceux du module, pas des lignes de la collecte.
    for (const [i, data] of faire().entries()) {
      await client.query("insert into collecte_lignes (collecte_id, onglet, ordre, data, cree_le) values ($1,$2,$3,$4::jsonb,$5)", [c.id, onglet, i, JSON.stringify(data), heure(96 - i)]);
    }
  }
}

/** Récap d'anomalies : une note du cabinet, une case manquante ciblée, et parfois la réponse du client. */
async function semerRecap(client, c, onglets) {
  if (!["a_corriger", "transmis"].includes(c.statut) && c.rang % 4 !== 0) return;
  const cible = onglets[Math.min(2, onglets.length - 1)];
  await client.query(
    "insert into collecte_notes (collecte_id, onglet, kind, auteur, texte, cree_le) values ($1,'','note','admin',$2,$3)",
    [c.id, "Merci de compléter les tableaux en attente avant la fin de la semaine ; les relevés de septembre sont déjà classés.", heure(60 + c.rang)],
  );
  const manque = await client.query(
    "insert into collecte_notes (collecte_id, onglet, kind, auteur, ref, cible_ordre, cible_col, texte, cree_le) values ($1,$2,'manque','admin','Ligne 3 · Montant',2,'montant',$3,$4) returning id",
    [c.id, cible, `Le montant de la ligne 3 de « ${LIBELLES[cible] ?? cible} » est manquant.`, heure(48 + c.rang)],
  );
  if (c.rang % 2 === 0) {
    await client.query(
      "insert into collecte_notes (collecte_id, onglet, kind, parent_id, auteur, texte, cree_le) values ($1,$2,'reponse',$3,'client',$4,$5)",
      [c.id, cible, manque.rows[0].id, "Montant complété, le justificatif est joint au dossier.", heure(30 + c.rang)],
    );
  }
}

/** Documents : pièces jointes aux tableaux, et demandes de pièces (en attente ou fournies). */
async function semerDocuments(client, c, onglets) {
  const fichiers = [
    ["releve-bancaire-octobre.pdf", "pdf", "214 Ko", onglets[0], NOM_CLIENT],
    ["facture-steg-1043.pdf", "pdf", "96 Ko", onglets[Math.min(6, onglets.length - 1)], NOM_CLIENT],
    ["bordereau-remise-0481.pdf", "pdf", "132 Ko", onglets[Math.min(2, onglets.length - 1)], NOM_CABINET],
  ];
  for (const [k, [nom, format, taille, onglet, par]] of fichiers.entries()) {
    await client.query(
      "insert into collecte_fichiers (collecte_id, onglet, nom, format, taille, data_url, depose_par, cree_le) values ($1,$2,$3,$4,$5,$6,$7,$8)",
      [c.id, onglet, nom, format, taille, PDF, par, heure(72 - k * 20 + c.rang)],
    );
  }
  await client.query(
    "insert into collecte_demandes_pieces (collecte_id, texte, demande_par, categorie, tiers, statut, fournie_par, fournie_le, cree_le) values ($1,$2,$3,'client','Atlas Conseil','fournie',$4,$5,$6)",
    [c.id, "Facture de décembre 2025 (copie signée)", NOM_CABINET, NOM_CLIENT, heure(20), heure(90)],
  );
  await client.query(
    "insert into collecte_demandes_pieces (collecte_id, texte, demande_par, categorie, tiers, statut, cree_le) values ($1,$2,$3,'fournisseur','Steg','en_attente',$4)",
    [c.id, "Facture d'électricité d'octobre", NOM_CABINET, heure(36)],
  );
}

/** Historique : les actions que le journal enregistre pour une collecte, de la création à la relance. */
async function semerHistorique(client, c, onglets) {
  // Le journal est en ajout seul (aucune suppression possible) : l'historique d'une collecte de démonstration n'est écrit qu'une fois.
  const deja = await client.query("select 1 from journal where entity = 'collecte' and entity_id = $1 and actor = any($2) limit 1", [c.id, [NOM_CLIENT, NOM_CABINET]]);
  if (deja.rowCount > 0) return;
  const societe = SOCIETES.find((x) => x.id === c.societeId)?.raison ?? "";
  const lib = (cle) => LIBELLES[cle] ?? cle;
  const evenements = [
    [24 * 20, NOM_CABINET, "création", `Collecte créée — ${societe} ${c.periode}`],
    [24 * 19, NOM_CABINET, "modification", `Tableaux demandés : ${onglets.slice(0, 3).map(lib).join(", ")} — ${societe}`],
    [24 * 12, NOM_CLIENT, "modification", `Transmis « ${lib(onglets[0])} » — ${societe} ${c.periode}`],
    [24 * 8, NOM_CABINET, "modification", `Renvoyé pour correction « ${lib(onglets[Math.min(2, onglets.length - 1)])} » — ${societe} ${c.periode}`],
    [24 * 5, "Système", "modification", `Relance automatique envoyée — ${societe}`],
    [24 * 2, NOM_CLIENT, "modification", `Transmis « ${lib(onglets[Math.min(2, onglets.length - 1)])} » (incomplet) — ${societe} ${c.periode}`],
  ];
  if (c.statut === "valide") evenements.push([6, NOM_CABINET, "modification", `Validé « ${lib(onglets[0])} » — ${societe} ${c.periode}`]);
  for (const [h, acteur, action, label] of evenements) {
    await client.query(
      "insert into journal (at, actor, action, entity, label, entity_id) values ($1,$2,$3,'collecte',$4,$5)",
      [heure(h), acteur, action, label, c.id],
    );
  }
}

async function main() {
  await ensureSchema();
  await withTransaction(async (client) => {
    await client.query("delete from taches where id = any($1::uuid[])", [ids(TACHES)]);
    await client.query("delete from employes where id = any($1::uuid[])", [ids(COLLABORATEURS)]);
    await client.query("delete from collectes where id = any($1::uuid[])", [ANCIENNES_COLLECTES]);
    await client.query("delete from societes where id = any($1::uuid[])", [ids(SOCIETES)]);
    for (const s of SOCIETES) {
      await client.query(
        `insert into societes (id, raison_sociale, rne, tva, theme, code, statut, telephone, email, adresse, cree_le)
         values ($1,$2,$3,$4,$5,$6,'actif','+216 70 000 000',$7,'Tunis, Tunisie',now() - interval '90 days')`,
        [s.id, s.raison, `RNE-${s.code}`, `TN${s.code.slice(5)}`, s.theme, s.code, `contact@${s.code.toLowerCase()}.test`],
      );
    }
    for (const e of COLLABORATEURS) {
      await client.query(
        `insert into employes (id, nom, prenom, identifiant, mot_de_passe, mdp_hash, type, role, email, statut, societes_assignees, permissions, cree_le)
         values ($1,$2,$3,$4,'',$5,$6,'collaborateur',$7,'actif',$8::jsonb,$9::jsonb,now() - interval '60 days')`,
        [e.id, e.nom, e.prenom, e.identifiant, await hashPassword(randomBytes(18).toString("hex")), e.type, `${e.identifiant}@demo.test`, JSON.stringify(ids(SOCIETES)), JSON.stringify({ consulterDossiers: true, deposerFichiers: true, modifierSocietes: false, supprimer: false, messagerie: true })],
      );
    }
    for (const [i, t] of TACHES.entries()) {
      const fait = t.statut === "termine";
      await client.query(
        `insert into taches (id, titre, description, societe_id, assigne_id, statut, cree_par, cree_le, maj_le, termine_le, module, debut_prevu, fin_prevue)
         values ($1,$2,$3,$4,$5,$6,'Mohamed Ayedi',$7,$8,$9,$10,$11,$12)`,
        [t.id, t.titre, "", t.societeId, t.assigneId, t.statut, heure(24 * 12 - i * 5), heure(i * 3 + 2), fait ? heure(24 * 3 + i) : null, t.module, t.debut, t.fin],
      );
    }
    // Cours moyens mensuels de l'année en cours (dinar pour 1 EUR / 1 USD) : ajoutés seulement s'ils n'existent pas, jamais remplacés.
    const anneeCours = new Date().getFullYear();
    for (let mois = 1; mois <= 10; mois++) {
      for (const [devise, base, pas] of [["EUR", 3.3, 0.012], ["USD", 2.94, 0.009]]) {
        await client.query("insert into cours_change (devise, annee, mois, cours) values ($1,$2,$3,$4) on conflict do nothing", [devise, anneeCours, mois, Number((base + pas * mois).toFixed(3))]);
      }
    }
    for (const m of STOCK) {
      const tiers = (cote) => (cote ? cote[5].reduce((n, [, q, pu]) => n + q * pu, 0) : 0);
      const [achat, vente] = [m.achat, m.vente];
      const montantDevise = (cote) => Number(tiers(cote).toFixed(2));
      await client.query(
        `insert into stock_mouvements (id, societe_id, ordre, nature_marchandise,
           achat_date, achat_num_facture, achat_doc_type, fournisseur, achat_devise, achat_cours, achat_montant_devise, achat_montant_tnd,
           vente_date, vente_num_facture, vente_doc_type, client, vente_devise, vente_cours, vente_montant_devise, vente_montant_tnd,
           douane_num_declaration, douane_date, douane_regime, douane_taux_change, douane_valeur_tnd, note, cree_le, maj_le)
         values ($1,$2,$3,$4, $5,$6,$7,$8,$9,$10,$11,$12, $13,$14,$15,$16,$17,$18,$19,$20, $21,$22,$23,$24,$25,'',$26,$26)`,
        [
          m.id, m.societeId, m.ordre, m.nature,
          achat ? jour(achat[0]) : null, achat?.[1] ?? "", achat ? "Facture" : "", achat?.[2] ?? "", achat?.[3] ?? "EUR", achat?.[4] ?? 0, montantDevise(achat), Number((montantDevise(achat) * (achat?.[4] ?? 0)).toFixed(3)),
          vente ? jour(vente[0]) : null, vente?.[1] ?? "", vente ? "Facture" : "", vente?.[2] ?? "", vente?.[3] ?? "EUR", vente?.[4] ?? 0, montantDevise(vente), Number((montantDevise(vente) * (vente?.[4] ?? 0)).toFixed(3)),
          m.douane?.[0] ?? "", m.douane ? jour(m.douane[1]) : null, m.douane?.[2] ?? "", m.douane?.[3] ?? 0, m.douane ? Number((montantDevise(achat) * m.douane[3]).toFixed(3)) : 0,
          heure(24 * 30 - m.ordre * 7),
        ],
      );
      for (const [categorie, cote] of [["achat", achat], ["vente", vente]]) {
        for (const [rang, [designation, quantite, pu]] of (cote?.[5] ?? []).entries()) {
          await client.query(
            "insert into stock_lignes (mouvement_id, categorie, ordre, designation, quantite, prix_unitaire, montant_devise, montant_tnd) values ($1,$2,$3,$4,$5,$6,$7,$8)",
            [m.id, categorie, rang, designation, quantite, pu, Number((quantite * pu).toFixed(2)), Number((quantite * pu * (cote[4] ?? 0)).toFixed(3))],
          );
        }
      }
    }
    // Structuration : dossier de la société > armoires (une par année, et le dossier permanent) > tiroirs > dossiers suspendus > fichiers.
    // Les identifiants sont fixes : on supprime d'abord tous les nœuds de démonstration (y compris le dossier « Commun », qui n'a pas de société).
    await client.query("delete from noeuds where id::text like 'a6000000-0000-4000-8000-%'");
    let numNoeud = 0;
    const nouveauNoeud = () => uuid("a6000000", ++numNoeud);
    const noeud = async (libelle, type, societeId, parentId, creeLe, { format = null, taille: t = null, dataUrl = null, description = "", cabinet = false } = {}) => {
      const id = nouveauNoeud();
      await client.query(
        "insert into noeuds (id, libelle, description, type, societe_id, parent_id, format, taille, data_url, maj_le, cree_le, cabinet_only) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$10,$11)",
        [id, libelle, description, type, societeId, parentId, format, t, dataUrl, creeLe, cabinet],
      );
      return id;
    };
    const aujourdhui = jour(0);
    let nbFichiers = 0;
    for (const soc of STRUCTURATION_SOCIETES) {
      const societe = SOCIETES[soc];
      const racine = await noeud(societe.raison, "dossier", societe.id, null, `${ANNEE - 1}-01-02`, { description: `Dossier de ${societe.raison} — ${societe.theme}` });
      const permanent = await noeud("Dossier permanent", "dossier", societe.id, racine, `${ANNEE - 1}-01-02`, { description: "Pièces sans année : statuts, registre, contrats." });
      const statuts = await noeud("Pièces juridiques", "dossier", societe.id, permanent, `${ANNEE - 1}-01-02`);
      for (const [k, [nom, format]] of PERMANENT.entries()) {
        await noeud(`${nom}.${format}`, "fichier", societe.id, statuts, `${ANNEE - 1}-0${(k % 9) + 1}-1${k}`, { format, taille: taille(soc + k, 90, 2400), dataUrl: contenu(format) });
        nbFichiers++;
      }
      for (const annee of [ANNEE - 1, ANNEE]) {
        const armoire = await noeud(`Comptabilité générale ${annee}`, "dossier", societe.id, racine, `${annee}-01-02`);
        const tiroirs = new Map();
        const suspendus = new Map();
        for (const nom of TIROIRS) tiroirs.set(nom, await noeud(nom, "dossier", societe.id, armoire, `${annee}-01-02`));
        const dossierDe = async (tiroir, sous) => {
          if (!sous) return tiroirs.get(tiroir);
          const cle = `${tiroir}/${sous}`;
          if (!suspendus.has(cle)) suspendus.set(cle, await noeud(sous, "dossier", societe.id, tiroirs.get(tiroir), `${annee}-01-02`, { cabinet: sous === "Notes internes" }));
          return suspendus.get(cle);
        };
        for (let m = 1; m <= 12; m++) {
          for (const [k, f] of fichiersDuMois(soc, annee, m).entries()) {
            const date = `${annee}-${String(m).padStart(2, "0")}-${String(Math.min(f.jour, 28)).padStart(2, "0")}`;
            if (date > aujourdhui) continue; // pas de fichier daté dans le futur
            await noeud(`${f.nom}.${f.format}`, "fichier", societe.id, await dossierDe(f.tiroir, f.sous), date, {
              format: f.format,
              taille: taille(soc * 31 + m * 7 + k, f.format === "pdf" ? 80 : 30, f.format === "jpg" || f.format === "png" ? 1900 : 700),
              dataUrl: contenu(f.format),
              cabinet: f.cabinet,
            });
            nbFichiers++;
          }
        }
      }
    }
    const commun = await noeud("Modèles et procédures du cabinet", "dossier", null, null, `${ANNEE - 1}-01-02`, { description: "Documents partagés par le cabinet, sans société." });
    for (const [k, [dossier, fichiers]] of COMMUN.entries()) {
      const id = await noeud(dossier, "dossier", null, commun, `${ANNEE - 1}-01-02`);
      for (const [j, [nom, format]] of fichiers.entries()) {
        await noeud(`${nom}.${format}`, "fichier", null, id, `${ANNEE}-0${k + 1}-1${j}`, { format, taille: taille(k * 5 + j, 40, 900), dataUrl: contenu(format), cabinet: true });
        nbFichiers++;
      }
    }
    console.log(`[demo] Structuration : ${STRUCTURATION_SOCIETES.length + 1} arborescences, ${nbFichiers} fichiers.`);
    for (const c of COLLECTES) {
      const onglets = c.onglets;
      const transmet = c.statut !== "brouillon";
      const close = c.statut === "valide" || c.statut === "archive";
      await client.query(
        `insert into collectes (id, societe_id, periode, statut, onglets, devise, echeance, envoi_par_lignes, derniere_relance_le, cree_le, maj_le, transmis_le, valide_le)
         values ($1,$2,$3,$4,$5::jsonb,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [
          c.id, c.societeId, c.periode, c.statut, JSON.stringify(onglets), c.devise, c.echeance, c.envoiParLignes,
          c.statut === "brouillon" && c.echeance && c.echeance < jour(0) ? heure(30 + c.rang) : null,
          heure(24 * (20 + c.rang)), heure(c.rang * 3 + 1), transmet ? heure(c.rang + 8) : null, close ? heure(c.rang + 4) : null,
        ],
      );
      const recus = [];
      for (const [k, onglet] of onglets.entries()) {
        const statut = statutTableau(c, k);
        const recu = statut !== "brouillon" && statut !== "a_corriger";
        if (recu) recus.push(onglet);
        const recap = statut === "a_corriger" ? "envoye" : "none";
        await client.query(
          `insert into collecte_sections (collecte_id, onglet, statut, transmis_le, valide_le, motif_renvoi, recu_manuel, date_suivi, total_saisi, commentaire, recap_statut)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
          [
            c.id, onglet, statut,
            statut === "brouillon" ? null : heure(c.rang + 10 + k),
            statut === "valide" || statut === "archive" ? heure(c.rang + 5 + k) : null,
            statut === "a_corriger" ? MOTIFS_RENVOI[c.rang % MOTIFS_RENVOI.length] : "",
            recu, recu ? jour(-1 - (k % 5)) : null,
            recu ? TOTAUX[(c.rang * 3 + k) % TOTAUX.length] : null,
            recu ? (COMMENTAIRES[(c.rang + k) % COMMENTAIRES.length] ?? "") : statut === "a_corriger" ? "Fichier illisible, à renvoyer" : "",
            recap,
          ],
        );
      }
      if (onglets.length === 0) continue; // collecte encore vide : ni lignes, ni récap, ni documents
      if (!c.sansLignes) await semerLignes(client, c, recus);
      await semerRecap(client, c, onglets);
      await semerDocuments(client, c, onglets);
      await semerHistorique(client, c, onglets);
    }
  });
  console.log(`[demo] ${SOCIETES.length} sociétés, ${COLLECTES.length} collectes (tous les tableaux et tous les états, lignes saisies, récap, documents, demandes de pièces, historique), ${COLLABORATEURS.length} collaborateurs, ${TACHES.length} tâches, ${STOCK.length} mouvements de stock et ${STRUCTURATION_SOCIETES.length + 1} arborescences de démonstration créés.`);
}

main().then(() => pool.end()).catch(async (err) => { console.error("[demo] Échec :", err.message); await pool.end(); process.exit(1); });
