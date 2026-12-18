import type { Session } from "@/store/auth";

export type TourStep = {
  target: string | { desktop: string; mobile: string };
  title: string;
  body: string;
};

export type Tour = {
  id: string;
  version: number;
  title: string;
  steps: TourStep[];
};

const responsiveSearch = {
  desktop: "page-search-desktop",
  mobile: "page-search-mobile",
};
const responsiveRows = {
  desktop: "page-table-desktop",
  mobile: "page-table-mobile",
};
const responsivePagination = {
  desktop: "page-pagination-desktop",
  mobile: "page-pagination-mobile",
};

function registry(
  id: string,
  title: string,
  purpose: string,
  next: string,
  create?: string,
): Tour {
  return {
    id,
    version: 1,
    title,
    steps: [
      { target: "page-identity", title, body: purpose },
      {
        target: responsiveSearch,
        title: "Rechercher et filtrer",
        body: "Saisissez un terme dans la recherche. Les filtres affinent la liste.",
      },
      {
        target: "page-content-header",
        title: "Votre registre",
        body: "Le nombre visible suit votre recherche et vos filtres.",
      },
      { target: responsiveRows, title: "Ouvrir un dossier", body: next },
      {
        target: responsivePagination,
        title: "Parcourir la liste",
        body: "Passez aux pages suivantes pour parcourir les autres résultats.",
      },
      ...(create ? [{ target: "page-primary-action", title: "Ajouter", body: create }] : []),
    ],
  };
}

const TOURS = {
  dashboard: {
    id: "dashboard",
    version: 2,
    title: "Accueil",
    steps: [
      { target: "client-tete", title: "Votre accueil", body: "En une phrase : ce que le cabinet attend de vous aujourd'hui." },
      { target: "client-collecte", title: "La collecte à reprendre", body: "La collecte la plus urgente : renvoyée pour correction, en retard ou à compléter. Le bouton l'ouvre là où vous en étiez." },
      { target: "client-pieces", title: "Les pièces demandées", body: "Le nombre de pièces que le cabinet attend encore dans vos collectes ouvertes." },
      { target: "client-historique", title: "Vos collectes", body: "Toutes vos collectes récentes et leur état. Chacune s'ouvre d'un clic." },
    ],
  },
  societes: {
    id: "societes",
    version: 3,
    title: "Sociétés",
    steps: [
      { target: "page-identity", title: "Les cartes de visite", body: "Une carte par client : son code, son activité et ce qui est en cours." },
      { target: "page-recherche", title: "Retrouver un client", body: "Tapez une raison sociale ou un code : seules les cartes qui correspondent restent." },
      { target: "page-primary-action", title: "Ouvrir une carte", body: "Un clic retourne la carte : coordonnées, identifiants fiscaux, comptes de la société et accès à son dossier." },
      { target: "page-nouveau", title: "Nouvelle société", body: "Si votre rôle le permet, créez une société depuis cette carte vierge." },
    ],
  },
  employes: {
    id: "collaborateurs",
    version: 3,
    title: "Équipe",
    steps: [
      { target: "page-identity", title: "L'équipe en badges", body: "Un badge par personne : sa fonction, ses sociétés et son activité." },
      { target: "equipe-onglets", title: "Cabinet ou clients", body: "Passez des badges du cabinet aux comptes des sociétés clientes." },
      { target: "page-recherche", title: "Trouver quelqu’un", body: "La recherche porte sur le nom, la fonction et les sociétés suivies." },
      { target: "page-primary-action", title: "Ouvrir un badge", body: "Un clic ouvre le badge : fonction, sociétés assignées et accès, selon vos droits." },
      { target: "page-nouveau", title: "Nouveau badge", body: "Ajoutez une personne au cabinet si votre rôle le permet." },
    ],
  },
  taches: {
    id: "taches",
    version: 7,
    title: "Tâches",
    steps: [
      { target: "page-identity", title: "Tâches", body: "Le nombre de tâches à faire, en cours et terminées. Les tâches n'ont pas de date limite." },
      { target: "page-primary-action", title: "Ajouter une tâche", body: "Si vous y avez accès, tapez un titre, choisissez la société et appuyez sur Entrée. « Détails » déplie la ligne pour les précisions, la personne, le module et les dates prévues." },
      { target: "tasks-board", title: "Trois piles", body: "À faire, En cours, Terminées : choisissez une pile pour voir ses tâches. Chaque carte porte son geste (Commencer, Terminer, Rouvrir) ; votre rôle détermine les gestes proposés." },
      { target: responsiveSearch, title: "Trouver une tâche", body: "La recherche et les filtres ne laissent dans les piles que les tâches qui correspondent. Le menu « ⋯ » d'une carte propose de la modifier ou de la supprimer." },
    ],
  },
  collecteList: {
    id: "collecte-list",
    version: 3,
    title: "Collectes de pièces",
    steps: [
      { target: "page-identity", title: "Les enveloppes", body: "Une enveloppe par collecte, rangée selon ce qu’elle attend : votre examen, le client, ou rien." },
      { target: "page-recherche", title: "Retrouver une collecte", body: "Cherchez par client ou par période." },
      { target: "page-primary-action", title: "Ouvrir une enveloppe", body: "Elle s’ouvre sur ses tableaux : validez, renvoyez ou demandez au client sans quitter la liste." },
      { target: "page-nouveau", title: "Nouvelle collecte", body: "Choisissez la société, la période et les tableaux, puis demandez-les au client." },
    ],
  },
  collecteWorkspace: {
    id: "collecte-workspace",
    version: 3,
    title: "Le classeur de la collecte",
    steps: [
      { target: "page-identity", title: "La collecte", body: "Le client, la période et où en est chaque tableau, en une phrase." },
      { target: "classeur-intercalaires", title: "Les intercalaires", body: "La page de garde puis un intercalaire par tableau ; la couleur du bord dit son état." },
      { target: "classeur-page", title: "La page ouverte", body: "Saisissez au clavier : Entrée passe à la ligne suivante, Ctrl+S enregistre. Les cases à compléter sont marquées." },
      { target: "classeur-pied", title: "Le verdict", body: "Validez, renvoyez avec un motif ou demandez le tableau au client ; côté client, transmettez-le au cabinet." },
    ],
  },
  stockRegistry: {
    id: "stock-registry",
    version: 2,
    title: "Stock",
    steps: [
      { target: "page-identity", title: "Le stock des sociétés", body: "Une boîte par société qui a des lots ; celles qui ont un cours manquant ou un lot non soldé passent devant." },
      { target: "page-recherche", title: "Retrouver une société", body: "Tapez une raison sociale ou un code ; « Toutes » montre aussi les sociétés sans lot." },
      { target: "stock-actions", title: "Nouveau lot, cours de change", body: "Choisissez la société du nouveau lot ; les cours de change manquants se saisissent à part." },
      { target: "stock-register", title: "Ouvrir une société", body: "Un clic ouvre ses fiches de lot." },
    ],
  },
  stockDetail: {
    id: "stock-workspace",
    version: 2,
    title: "Les fiches de lot",
    steps: [
      { target: "page-identity", title: "Le stock de la société", body: "Une fiche par lot : la facture d'achat, la déclaration douanière et la facture de vente." },
      { target: "stock-summary", title: "Ce qui est dû", body: "Le reste à payer aux fournisseurs, la marge des lots vendus et les cours de change à saisir." },
      { target: "stock-register", title: "Deux piles", body: "Les fiches à compléter passent devant, avec ce qui leur manque. Un clic sur ce qui manque ouvre la fiche à cet endroit." },
      { target: "stock-actions", title: "Ajouter, exporter", body: "Saisissez un lot, créez-en plusieurs depuis des pièces, ou exportez les lots et le récapitulatif." },
    ],
  },
  financeRegistry: {
    id: "finance-registry",
    version: 2,
    title: "États financiers",
    steps: [
      { target: "page-identity", title: "Les dossiers à clôturer", body: "Une chemise par société de votre périmètre, rangée par statut." },
      { target: "page-recherche", title: "Retrouver un dossier", body: "Tapez une raison sociale ou un code ; les choix limitent aux actives, en attente ou inactives." },
      { target: "page-primary-action", title: "Ouvrir un dossier", body: "Un clic ouvre l'exercice le plus récent de la société et ses étapes de clôture." },
    ],
  },
  financeDossier: {
    id: "finance-cloture",
    version: 2,
    title: "Clôture de l'exercice",
    steps: [
      { target: "finance-identity", title: "Le dossier et son exercice", body: "La société, l'exercice ouvert et la prochaine étape de la clôture." },
      { target: "finance-tools", title: "Changer d'exercice, exporter", body: "Passez d'un exercice à l'autre, créez le suivant, exportez le classeur ou préparez la liasse." },
      { target: "finance-etapes", title: "Cinq étapes", body: "Importer la balance, affecter les comptes, compléter les annexes, contrôler, imprimer. Chaque étape s'ouvre sur place." },
    ],
  },


  affectat: {
    id: "grille-affectat",
    version: 2,
    title: "Grille AFFECTAT",
    steps: [
      { target: "page-identity", title: "Référentiel du cabinet", body: "Chaque code de balance renvoie à un poste des états financiers, pour toutes les sociétés." },
      { target: "page-recherche", title: "Trouver un code", body: "Cherchez par code, libellé ou poste ; les filtres isolent les codes sans poste ou sans compte." },
      { target: "page-primary-action", title: "Choisir le poste", body: "Le poste se choisit dans la ligne du code. Si des comptes l'utilisent déjà, une carte explique l'effet avant de confirmer." },
    ],
  },

  bordereaux: {
    id: "bordereaux",
    version: 2,
    title: "Bordereaux",
    steps: [
      { target: "page-identity", title: "La liasse", body: "Les totaux disent ce qui reste à pointer ; « à pointer » filtre la liasse." },
      { target: "bordereaux-filters", title: "Chercher", body: "Un n°, un tiers, un chèque ou une facture ; le type et le volet resserrent la liasse." },
      { target: "bordereaux-register", title: "Un bordereau par ligne", body: "Le n° ouvre la feuille de remise sur place ; le tampon pointe ou dépointe d'un geste." },
      { target: "bordereaux-actions", title: "Créer ou exporter", body: "« Nouveau bordereau » ouvre une feuille vierge en haut de la liasse ; Excel reprend ce qui est affiché." },
    ],
  },

  deviseRegistry: {
    id: "suivi-devise-societes",
    version: 2,
    title: "Suivi client devise",
    steps: [
      { target: "page-identity", title: "Ce que les clients doivent", body: "Pour chaque société, le restant dû par ses clients étrangers, devise par devise, et les ventes du stock à reprendre." },
      { target: "page-recherche", title: "Chercher une société", body: "Par nom, code ou RNE. « Toutes » montre aussi les sociétés sans fiche." },
      { target: "devise-societes", title: "Ouvrir une société", body: "Celles qui ont des soldes ou des ventes à reprendre passent devant. Une chemise ouvre ses fiches clients." },
    ],
  },
  deviseReleve: {
    id: "suivi-devise-releve",
    version: 2,
    title: "Suivi client devise",
    steps: [
      { target: "page-identity", title: "Les fiches clients", body: "Une fiche par client, exercice et devise. Les totaux sont des filtres : restant dû par devise, fiches soldées, ventes du stock à reprendre." },
      { target: "page-recherche", title: "Exercice et recherche", body: "Choisissez l'exercice, ou cherchez un client, une devise ou un n° de facture." },
      { target: { desktop: "devise-actions", mobile: "page-primary-action" }, title: "Nouvelle fiche", body: "Elle s'ouvre en tête de la liste ; le client se choisit parmi ceux du stock." },
      { target: "devise-register", title: "Ouvrir une fiche", body: "Le nom du client ouvre son relevé sur place : le calcul du solde, puis chaque facture, lettre de crédit et règlement, avec le solde courant." },
      { target: "devise-gestes", title: "Compléter le relevé", body: "Facture, règlement, lettre de crédit, reprise du stock : la saisie s'ouvre en tête du relevé. Le menu ⋯ importe, exporte ou modifie la fiche." },
      { target: "devise-releve", title: "Lire une ligne", body: "La pièce ouvre son détail dessous : ce qui a été payé, le lien avec la banque, ou l'écart d'un lot." },
    ],
  },
  swiftRegistry: {
    id: "etat-swift-societes",
    version: 1,
    title: "État SWIFT",
    steps: [
      { target: "page-identity", title: "Les virements du cabinet", body: "Le montant viré, puis les virements qui attendent encore les factures des sociétés." },
      { target: "page-recherche", title: "Chercher une société", body: "Par nom, code ou RNE. « Toutes » montre aussi les sociétés sans virement." },
      { target: "swift-societes", title: "Ouvrir une société", body: "Celles qui ont des virements à justifier passent devant. Une chemise ouvre ses virements." },
    ],
  },
  swiftBalance: {
    id: "etat-swift-balance",
    version: 1,
    title: "État SWIFT",
    steps: [
      { target: "page-identity", title: "La balance", body: "Chaque virement est une jauge en devise que les factures d'achat remplissent. Les totaux sont des filtres : ce qui attend un geste, en cours, justifié." },
      { target: { desktop: "swift-actions", mobile: "page-primary-action" }, title: "Nouveau virement", body: "La saisie s'ouvre sous la barre ; gardé en brouillon, la société ne le voit pas encore." },
      { target: "swift-register", title: "Ouvrir un virement", body: "Le libellé ouvre le calcul sur place : le virement, moins les factures, égale le reste. Les factures se corrigent puis s'enregistrent d'un seul geste." },
    ],
  },
  coursGrille: {
    id: "cours-change-grille",
    version: 1,
    title: "Cours de change",
    steps: [
      { target: "page-identity", title: "La grille de l'année", body: "Les devises suivies, les cours saisis sur l'année et la moyenne de l'euro." },
      { target: "page-recherche", title: "Année et tableau", body: "Les flèches changent d'année ; « En dinars » et « En dollars » changent de tableau." },
      { target: "cours-grille", title: "Taper un cours", body: "Une case se tape directement ; la barre d'enregistrement apparaît en bas avec les cases changées." },
      { target: { desktop: "cours-actions", mobile: "page-primary-action" }, title: "Coller, ajouter, exporter", body: "Un tableau copié s'écrit d'un coup après son aperçu ; une devise ajoutée prend une ligne pour toutes les années." },
    ],
  },
  honorairesDetail: {
    id: "etat-client-detail",
    version: 2,
    title: "État client",
    steps: [
      {
        target: "page-identity",
        title: "Le compte courant",
        body: "Les totaux filtrent les clients qui doivent, ou qui n'ont rien réglé depuis longtemps.",
      },
      {
        target: "honoraires-summary",
        title: "Un client par ligne",
        body: "Chaque ligne s'ouvre sur place : déclarations, règlements et solde qui court.",
      },
      {
        target: "honoraires-register",
        title: "Votre état",
        body: "Les lignes détaillent les déclarations et les règlements.",
      },
    ],
  },
  chequesRegistry: {
    id: "souche-cheques-registry",
    version: 2,
    title: "Souches de chèques",
    steps: [
      { target: "page-identity", title: "Les souches du cabinet", body: "Pour chaque société, ce que la banque n'a pas encore débité ; les chèques en attente depuis plus de 30 jours sont comptés en rouge." },
      { target: "page-recherche", title: "Chercher une société", body: "Par nom, code ou RNE. « Toutes » montre aussi les sociétés sans chèque." },
      { target: "cheques-societes", title: "Ouvrir une souche", body: "Les sociétés qui ont des chèques à débiter passent devant. Une ligne s'ouvre sur ses carnets." },
    ],
  },
  chequesDetail: {
    id: "souche-cheques-detail",
    version: 2,
    title: "Souche de chèques",
    steps: [
      {
        target: "page-identity",
        title: "Ce que la banque n'a pas encore débité",
        body: "Les totaux de l'en-tête sont des filtres : chèques à débiter, et ceux émis il y a plus de 30 jours.",
      },
      {
        target: "cheques-filters",
        title: "Chercher, choisir une banque",
        body: "Par n°, bénéficiaire ou motif ; une banque n'affiche que son carnet.",
      },
      {
        target: "cheques-register",
        title: "Un carnet par banque",
        body: "Chaque chèque est un talon, dans l'ordre des n°. Son tampon le marque débité d'un clic ; le menu ⋯ le modifie sur place.",
      },
      {
        target: "page-primary-action",
        title: "Nouveau chèque",
        body: "La saisie s'ouvre au bout du carnet. « Importer » et « Exporter » sont juste à côté.",
      },
    ],
  },
  structuration: {
    id: "structuration",
    version: 2,
    title: "Les archives",
    steps: [
      { target: "page-identity", title: "Les archives", body: "Les dossiers de la société choisie : un meuble par exercice, un tiroir par dossier." },
      { target: "structuration-meuble", title: "Les tiroirs", body: "Chaque tiroir montre ses douze mois ; les mois hachurés n’ont encore aucune pièce. Un clic le tire ; on peut aussi y glisser des fichiers sans l’ouvrir." },
      { target: "page-recherche", title: "Retrouver un document", body: "La recherche porte sur toutes vos sociétés ; un résultat ouvre son tiroir." },
    ],
  },
  messagerie: {
    id: "messagerie",
    version: 4,
    title: "Messagerie",
    steps: [
      { target: "page-identity", title: "Messagerie", body: "Toutes vos conversations, la plus récente en haut. « Nouveau message » choisit un client, une personne de l'équipe ou un groupe." },
      { target: "page-recherche", title: "Chercher", body: "Retrouvez une personne, un client ou un mot d’un message ; les filtres montrent les non-lus, les clients, le cabinet ou les groupes." },
      { target: "page-primary-action", title: "Lire et répondre", body: "Un clic sur une conversation l’ouvre à côté de la liste (en plein écran sur téléphone)." },
    ],
  },
  conversions: {
    id: "conversions",
    version: 2,
    title: "Conversions",
    steps: [
      { target: "page-identity", title: "L'établi", body: "Un PDF devient un classeur Excel, un classeur devient un PDF. Rien ne quitte votre navigateur." },
      { target: "conversions-upload", title: "Déposer", body: "Glissez des PDF ou des classeurs, ensemble si vous voulez : chacun devient une fiche." },
      { target: "conversions-results", title: "Régler et télécharger", body: "Une fiche ouverte montre ses réglages, l'aperçu du résultat à côté de l'original, et le téléchargement." },
    ],
  },
  journal: {
    id: "journal",
    version: 2,
    title: "Journal",
    steps: [
      { target: "page-identity", title: "La main courante", body: "Les gestes du jour et les gestes sensibles (accès, suppressions, réinitialisations) sont des filtres." },
      { target: "journal-filters", title: "Chercher", body: "Une personne, une société, un n° ; les connexions sont masquées tant qu'on ne les demande pas." },
      { target: "journal-register", title: "Un geste par ligne", body: "Les jours du plus récent au plus ancien, à l'heure près ; un bouclier marque ce qu'il faut relire." },
      { target: "journal-actions", title: "Exporter", body: "Excel, CSV ou impression de ce qui est affiché." },
    ],
  },

  parametres: {
    id: "parametres",
    version: 3,
    title: "Paramètres",
    steps: [
      {
        target: "page-identity",
        title: "Le carnet des paramètres",
        body: "Les réglages du cabinet, réservés à l’administration, tenus comme un carnet : un sujet à la fois.",
      },
      {
        target: "parametres-account",
        title: "Votre compte, puis le cabinet",
        body: "L’index sépare ce qui vous concerne (profil, connexion, double authentification) de ce qui concerne le cabinet (administrateurs, données). La zone sensible est rangée à part, en bas.",
      },
      {
        target: "parametres-content",
        title: "Tout se fait sur place",
        body: "Le sujet choisi s’ouvre ici, avec une seule action par formulaire. Les gestes sensibles demandent votre mot de passe ; la visite n’en lance aucun.",
      },
    ],
  },
} satisfies Record<string, Tour>;

export function getPageTour(
  pathname: string,
  _session: Session | null,
  _search = "",
): Tour | null {
  if (pathname === "/apurement" || pathname.startsWith("/apurement/")) {
    if (_session?.poste === "societe_employe") return null;
    if (pathname === "/apurement")
      return {
        id: "apurement-societes",
        version: 4,
        title: "Apurement TVA",
        steps: [
          { target: "page-identity", title: "Les sociétés du trimestre", body: "Pour chaque société, les factures d'achat en suspension du trimestre et où en est sa déclaration." },
          { target: "apurement-periode", title: "Choisir le trimestre", body: "L'année et le trimestre valent pour toute la liste, puis pour la société ouverte." },
          { target: "apurement-societes", title: "Ouvrir une société", body: "« À reprendre » passe devant : factures sans bon de commande, ou déclaration pas encore validée." },
        ],
      };
    return {
      id: "apurement-autorisations",
      version: 4,
      title: "Apurement TVA",
      steps: [
        { target: "page-identity", title: "Les factures du trimestre", body: "Les totaux sont des filtres : à corriger, à faire revoir, prêtes. La TVA suspendue est celle du trimestre." },
        { target: "apurement-filtres", title: "Trimestre et recherche", body: "Changez de trimestre ou cherchez par n° de facture, fournisseur, BC ou autorisation." },
        { target: "apurement-actions", title: "Dossier, import, saisie", body: "Le menu Dossier ouvre les autorisations, les bons de commande, les fournisseurs, le profil déclarant, le rappel et le guide." },
        { target: "apurement-declaration", title: "La déclaration", body: "Elle dit où en est le trimestre et propose le geste suivant : préparer, soumettre, valider, enregistrer le dépôt puis la réponse." },
        { target: "apurement-table", title: "Les autorisations", body: "« À affecter » d'abord, puis une chemise par autorisation avec la jauge de son plafond. Une facture s'ouvre sur ce qu'il reste à régler, et le geste qui le règle." },
      ],
    };
  }
  if (pathname === "/") {
    if (_session?.poste === "societe_employe") return TOURS.dashboard;
    return {
      id: "accueil-modules", version: 1, title: "Accueil",
      steps: [
        { target: "accueil-priorites", title: "Vos priorités du jour", body: "Tâches ouvertes, messages non lus et collectes à examiner. Chaque carte ouvre son module." },
        { target: "accueil-pioche", title: "Chercher un module", body: "Tapez le nom d'un module, n'importe où sur la page : seules les cartes qui correspondent restent posées. Échap efface la recherche." },
        { target: "accueil-piles", title: "Tous vos modules", body: "Chaque domaine a sa colonne de cartes, toutes visibles dès l'ouverture. Un chiffre au clavier amène le domaine correspondant." },
        { target: "accueil-mes-cartes", title: "Mes cartes", body: "Glissez une carte ici, ou touchez son épingle, pour garder ce module sous la main." },
      ],
    };
  }
  if (pathname === "/tableau-de-bord") {
    return {
      id: "accueil-cabinet", version: 5, title: "Tableau de bord du cabinet",
      steps: [
        { target: "accueil-portefeuille", title: "Dossiers en retard", body: "Les clients dont une collecte a dépassé son échéance, le plus grand retard en premier. Le responsable relance d'un clic toutes les collectes en retard." },
        { target: "accueil-file", title: "Collectes à valider", body: "Les collectes transmises par les clients, la plus ancienne d'abord. Chacune ouvre sa collecte." },
        { target: "accueil-taches", title: "Les tâches", body: "Les tâches en cours et à faire ; pour l'équipe, le nombre de tâches ouvertes par personne." },
        { target: "accueil-chiffres", title: "Toutes les sociétés", body: "Le tableau de tous vos clients, le plus urgent en haut. Filtrez par état, cherchez un client ; un clic sur une ligne ouvre les collectes de ce client." },
      ],
    };
  }
  if (pathname === "/societes") return TOURS.societes;
  if (pathname === "/employes") return TOURS.employes;
  if (pathname === "/taches") return TOURS.taches;
  if (pathname === "/collectes") return TOURS.collecteList;
  if (/^\/collectes\/[^/]+$/.test(pathname)) return TOURS.collecteWorkspace;
  if (pathname === "/stock") return TOURS.stockRegistry;
  if (/^\/stock\/[^/]+$/.test(pathname)) return TOURS.stockDetail;
  if (pathname === "/etats-financiers") return TOURS.financeRegistry;
  if (/^\/etats-financiers\/[^/]+(\/[^/]+)?$/.test(pathname) && !pathname.endsWith("/imprimer")) return TOURS.financeDossier;
  if (pathname === "/grille-affectat") return TOURS.affectat;
  if (pathname === "/bordereaux") return TOURS.bordereaux;
  if (pathname === "/honoraires")
    return registry(
      "etat-client-registry",
      "État client",
      "Choisissez une société pour consulter son compte courant.",
      "Ouvrez une société pour retrouver ses déclarations et règlements.",
    );
  if (/^\/honoraires\/[^/]+$/.test(pathname)) return TOURS.honorairesDetail;
  if (pathname === "/souche-cheques") return TOURS.chequesRegistry;
  if (/^\/souche-cheques\/[^/]+$/.test(pathname)) return TOURS.chequesDetail;
  if (pathname === "/suivi-devise") return TOURS.deviseRegistry;
  if (/^\/suivi-devise\/[^/]+(\/[^/]+)?$/.test(pathname)) return TOURS.deviseReleve;
  if (pathname === "/etat-swift") return TOURS.swiftRegistry;
  if (/^\/etat-swift\/[^/]+$/.test(pathname)) return TOURS.swiftBalance;
  if (pathname === "/cours-change") return TOURS.coursGrille;
  if (pathname === "/structuration") return TOURS.structuration;
  if (pathname === "/messagerie") return TOURS.messagerie;
  if (pathname === "/conversions") return TOURS.conversions;
  if (pathname === "/journal") return TOURS.journal;
  if (pathname === "/parametres") return TOURS.parametres;
  return null;
}
