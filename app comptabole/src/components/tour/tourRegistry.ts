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

const STATEMENT_VIEWS = new Set(["actif", "passif", "resultat", "flux"]);

/** One walkthrough for the shared statement reading pattern. */
export function financialViewTour(view: string): Tour | null {
  if (!STATEMENT_VIEWS.has(view)) return null;
  return {
    id: `finance-statement-${view}`,
    version: 1,
    title: "Lire cet état financier",
    steps: [
      { target: "finance-identity", title: "Vérifier le dossier", body: "Vérifiez la société et l’exercice avant de lire cet état." },
      { target: { desktop: "finance-navigation-desktop", mobile: "finance-navigation-mobile" }, title: "Changer de document", body: "Choisissez un autre état ou une note depuis la navigation du dossier." },
      { target: "finance-surface", title: "Lire les montants", body: "Parcourez les rubriques, sous-totaux et totaux de cet état. La comparaison avec un autre exercice apparaît si elle est disponible." },
      { target: "finance-tools", title: "Conserver une copie", body: "Les outils proposent les exports et impressions disponibles. La visite ne lance aucune action." },
    ],
  };
}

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
    version: 5,
    title: "Sociétés",
    steps: [
      { target: "page-identity", title: "Sociétés", body: "Consultez les sociétés accessibles et leur situation." },
      {
        target: responsiveSearch,
        title: "Rechercher et filtrer",
        body: "Saisissez un terme dans la recherche. Les filtres affinent la liste.",
      },
      { target: responsiveRows, title: "Ouvrir une société", body: "Ouvrez la fiche ou les dossiers d'une société depuis les boutons de sa ligne." },
      {
        target: responsivePagination,
        title: "Parcourir la liste",
        body: "Passez aux pages suivantes pour parcourir les autres résultats.",
      },
      { target: "page-primary-action", title: "Ajouter", body: "Si vous avez les droits nécessaires, ajoutez une société depuis cette commande." },
    ],
  },
  employes: {
    id: "collaborateurs",
    version: 2,
    title: "Collaborateurs",
    steps: [
      { target: "page-identity", title: "Collaborateurs", body: "Retrouvez les membres du cabinet et leur périmètre." },
      {
        target: responsiveSearch,
        title: "Rechercher et filtrer",
        body: "Saisissez un terme dans la recherche. Les filtres affinent la liste.",
      },
      { target: responsiveRows, title: "Ouvrir un collaborateur", body: "Ouvrez la fiche ou les accès d'un collaborateur depuis les boutons de sa ligne." },
      {
        target: responsivePagination,
        title: "Parcourir la liste",
        body: "Passez aux pages suivantes pour parcourir les autres résultats.",
      },
      { target: "page-primary-action", title: "Ajouter", body: "Ajoutez un collaborateur depuis cette commande si votre rôle le permet." },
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
    version: 1,
    title: "Collecte de pièces",
    steps: [
      {
        target: "page-identity",
        title: "Collectes",
        body: "Suivez les dossiers de pièces et leur état.",
      },
      {
        target: "collecte-lenses",
        title: "Dossiers actifs et archives",
        body: "Changez de vue pour retrouver les dossiers en cours ou archivés.",
      },
      {
        target: responsiveSearch,
        title: "Rechercher",
        body: "Cherchez une collecte et utilisez les filtres pour affiner la liste.",
      },
      {
        target: responsiveRows,
        title: "Ouvrir un dossier",
        body: "Chaque ligne donne accès à la collecte, à son statut et à son échéance si elle existe.",
      },
      {
        target: responsivePagination,
        title: "Parcourir",
        body: "Utilisez la pagination pour voir les autres dossiers.",
      },
    ],
  },
  collecteWorkspace: {
    id: "collecte-workspace",
    version: 2,
    title: "Dossier de collecte",
    steps: [
      {
        target: "collecte-identity",
        title: "Votre dossier",
        body: "Le titre et le statut indiquent la collecte que vous consultez.",
      },
      {
        target: "collecte-navigation",
        title: "Parcourir le dossier",
        body: "Choisissez le tableau dans le sélecteur au-dessus de la saisie. Les autres sections disponibles dépendent de votre rôle ; le Récap est réservé à l'administrateur.",
      },
      {
        target: "collecte-content",
        title: "Compléter les informations",
        body: "Ajoutez ou modifiez les lignes dans la section ouverte.",
      },
      {
        target: "collecte-save",
        title: "Enregistrer",
        body: "Enregistrer conserve votre saisie. L'administrateur revient ensuite au Récap pour transmettre ou clôturer une demande. Le client transfère chaque tableau depuis sa barre fixe.",
      },
      {
        target: "collecte-tools",
        title: "Actions du dossier",
        body: "Le menu Outils regroupe l'export Excel, l'aperçu client, la modification et la relance selon vos droits.",
      },
    ],
  },
  stockDetail: {
    id: "stock-workspace",
    version: 1,
    title: "Gestion de stock",
    steps: [
      {
        target: "page-workspace",
        title: "Stock de la société",
        body: "Consultez les mouvements et les écarts de stock de ce dossier.",
      },
      {
        target: "stock-summary",
        title: "Lire les écarts",
        body: "Vérifiez les montants et les écarts calculés pour la société.",
      },
      {
        target: "stock-register",
        title: "Mouvements",
        body: "La liste détaille les achats et ventes enregistrés.",
      },
      {
        target: "stock-actions",
        title: "Poursuivre",
        body: "Les commandes autorisées permettent d’ajouter ou d’exporter des mouvements.",
      },
    ],
  },
  financeDossier: {
    id: "finance-dossier",
    version: 1,
    title: "Dossier financier",
    steps: [
      {
        target: "finance-identity",
        title: "Dossier financier",
        body: "Vérifiez la société et l’exercice affichés avant de lire les états.",
      },
      {
        target: {
          desktop: "finance-navigation-desktop",
          mobile: "finance-navigation-mobile",
        },
        title: "Changer de vue",
        body: "Choisissez un groupe puis un état, une note ou un contrôle.",
      },
      {
        target: "finance-tools",
        title: "Outils",
        body: "Les exports et impressions disponibles se trouvent ici.",
      },
      {
        target: "finance-surface",
        title: "Lire le document",
        body: "La zone centrale présente la vue financière sélectionnée.",
      },
    ],
  },
  balanceEditor: {
    id: "balance-editor",
    version: 1,
    title: "Éditeur de balance",
    steps: [
      {
        target: "balance-identity",
        title: "Balance de l’exercice",
        body: "Vérifiez la société et l’exercice avant de modifier des lignes.",
      },
      {
        target: "balance-indicators",
        title: "Contrôler la balance",
        body: "L’écart, le nombre de comptes et les codes AFFECTAT manquants aident à repérer ce qui reste à traiter.",
      },
      {
        target: "balance-grid",
        title: "Saisir les lignes",
        body: "Renseignez Compte, Libellé, Débit, Crédit et AFFECTAT. Le Solde est calculé.",
      },
      {
        target: "balance-actions",
        title: "Ajouter ou importer",
        body: "Ajoutez une ligne ou importez une balance depuis les commandes disponibles.",
      },
      {
        target: "balance-tools",
        title: "Enregistrer et exporter",
        body: "Utilisez les commandes de sauvegarde et les outils d’export lorsque votre travail est prêt.",
      },
    ],
  },
  affectat: {
    id: "grille-affectat",
    version: 1,
    title: "Grille AFFECTAT",
    steps: [
      {
        target: "page-identity",
        title: "Référentiel global",
        body: "Cette grille définit les codes et postes utilisés dans les états financiers du cabinet.",
      },
      {
        target: "affectat-search",
        title: "Trouver un code",
        body: "Cherchez par code, libellé ou poste. Les filtres limitent ensuite les résultats.",
      },
      {
        target: "affectat-register",
        title: "Lire le registre",
        body: "Chaque ligne montre un code, son libellé, son poste et ses comptes globaux rattachés.",
      },
      {
        target: {
          desktop: "affectat-rows-desktop",
          mobile: "affectat-rows-mobile",
        },
        title: "Modifier un poste",
        body: "Le poste global se modifie dans la ligne. Un avertissement explique son effet sur les états financiers.",
      },
      {
        target: "affectat-actions",
        title: "Autres actions",
        body: "Le menu de ligne permet de renommer ou retirer un code avec les confirmations nécessaires.",
      },
      {
        target: responsivePagination,
        title: "Parcourir les codes",
        body: "La pagination montre sept codes par page.",
      },
    ],
  },
  bordereaux: {
    id: "bordereaux",
    version: 1,
    title: "Bordereaux bancaires",
    steps: [
      {
        target: "page-workspace",
        title: "Bordereaux bancaires",
        body: "Retrouvez les bordereaux du cabinet dans cette page.",
      },
      {
        target: "bordereaux-filters",
        title: "Choisir une vue",
        body: "Utilisez les types et filtres disponibles pour retrouver un bordereau.",
      },
      {
        target: "bordereaux-register",
        title: "Lire les lignes",
        body: "Le registre présente les bordereaux et les informations de pointage.",
      },
      {
        target: "bordereaux-actions",
        title: "Créer ou exporter",
        body: "Les commandes de création et d’export restent sous votre contrôle.",
      },
    ],
  },
  deviseList: {
    id: "suivi-devise-list",
    version: 1,
    title: "Suivi client devise",
    steps: [
      {
        target: "page-identity",
        title: "Clients en devise",
        body: "Retrouvez les suivis de la société sélectionnée.",
      },
      {
        target: responsiveSearch,
        title: "Rechercher",
        body: "Cherchez un client ou un exercice dans la liste.",
      },
      {
        target: "devise-register",
        title: "Ouvrir un suivi",
        body: "Chaque ligne donne accès aux ventes, lots et mouvements du client.",
      },
      {
        target: "page-primary-action",
        title: "Créer un suivi",
        body: "Si la commande est disponible, créez un suivi depuis cette page.",
      },
    ],
  },
  deviseEditor: {
    id: "suivi-devise-editor",
    version: 1,
    title: "Suivi en devise",
    steps: [
      {
        target: "page-identity",
        title: "Dossier client en devise",
        body: "Vérifiez le client, l’exercice et la devise avant de travailler.",
      },
      {
        target: "devise-tabs",
        title: "Choisir une section",
        body: "Passez entre les factures, les lots et les mouvements.",
      },
      {
        target: "devise-editor",
        title: "Lire et compléter",
        body: "La section active présente les données et les commandes disponibles.",
      },
      {
        target: { desktop: "devise-actions", mobile: "page-primary-action" },
        title: "Outils",
        body: "Utilisez les actions autorisées pour ajouter, enregistrer ou exporter.",
      },
    ],
  },
  honorairesDetail: {
    id: "etat-client-detail",
    version: 1,
    title: "État client",
    steps: [
      {
        target: "page-identity",
        title: "Compte du client",
        body: "Consultez les déclarations, règlements et solde de cette société.",
      },
      {
        target: "honoraires-summary",
        title: "Lire les montants",
        body: "Le récapitulatif présente les montants et le solde courant.",
      },
      {
        target: responsiveSearch,
        title: "Rechercher",
        body: "Retrouvez une ligne par son libellé ou sa référence.",
      },
      {
        target: "honoraires-register",
        title: "Lire les opérations",
        body: "Les lignes détaillent les déclarations et les règlements.",
      },
      {
        target: "page-primary-action",
        title: "Actions autorisées",
        body: "L’ajout et la modification ne sont proposés qu’aux personnes habilitées.",
      },
    ],
  },
  chequesDetail: {
    id: "souche-cheques-detail",
    version: 1,
    title: "Souche de chèques",
    steps: [
      {
        target: "page-identity",
        title: "Chèques de la société",
        body: "Retrouvez les chèques enregistrés pour ce dossier.",
      },
      {
        target: "cheques-filters",
        title: "Filtrer",
        body: "Choisissez le statut et recherchez un chèque.",
      },
      {
        target: "cheques-register",
        title: "Consulter la souche",
        body: "Les lignes indiquent les montants et le suivi du débit.",
      },
      {
        target: "page-primary-action",
        title: "Créer et exporter",
        body: "Les commandes de saisie et d’export restent sous votre contrôle.",
      },
    ],
  },
  structuration: {
    id: "structuration",
    version: 1,
    title: "Structuration",
    steps: [
      {
        target: "page-workspace",
        title: "Structuration",
        body: "Organisez et retrouvez les documents du périmètre accessible.",
      },
      {
        target: "structuration-lenses",
        title: "Changer de vue",
        body: "Passez de l’organigramme aux documents (arbre et liste réunis), puis à la vue générale.",
      },
      {
        target: "structuration-search",
        title: "Retrouver un élément",
        body: "La recherche et les filtres réduisent les résultats.",
      },
      {
        target: "structuration-content",
        title: "Parcourir le contenu",
        body: "Ouvrez les dossiers et fichiers depuis la zone de travail.",
      },
    ],
  },
  messagerie: {
    id: "messagerie",
    version: 1,
    title: "Messagerie",
    steps: [
      {
        target: "page-workspace",
        title: "Messagerie",
        body: "Échangez avec les personnes et groupes de votre périmètre.",
      },
      {
        target: "messages-list",
        title: "Choisir une conversation",
        body: "La liste montre les échanges et les messages non lus.",
      },
      {
        target: "messages-thread",
        title: "Lire les messages",
        body: "La conversation sélectionnée apparaît dans cette zone.",
      },
      {
        target: "messages-composer",
        title: "Rédiger",
        body: "Écrivez votre message ici. La visite n’envoie rien.",
      },
    ],
  },
  conversions: {
    id: "conversions",
    version: 1,
    title: "Conversions",
    steps: [
      {
        target: "page-workspace",
        title: "Conversions",
        body: "Convertissez les fichiers pris en charge depuis cet outil.",
      },
      {
        target: "conversions-upload",
        title: "Choisir un fichier",
        body: "Sélectionnez le fichier à convertir, puis lancez la conversion vous-même.",
      },
      {
        target: "conversions-results",
        title: "Voir le résultat",
        body: "Les fichiers produits et les options de téléchargement apparaissent ici.",
      },
    ],
  },
  journal: {
    id: "journal",
    version: 1,
    title: "Journal",
    steps: [
      {
        target: "page-workspace",
        title: "Journal",
        body: "Consultez la trace des actions enregistrées dans le cabinet.",
      },
      {
        target: "journal-filters",
        title: "Rechercher une action",
        body: "Filtrez le journal pour retrouver une personne ou une opération.",
      },
      {
        target: "journal-register",
        title: "Lire la trace",
        body: "Chaque ligne précise l’action et sa date.",
      },
      {
        target: "journal-actions",
        title: "Exporter ou effacer",
        body: "L’effacement du journal est une action sensible. La visite ne déclenche aucune commande.",
      },
    ],
  },
  parametres: {
    id: "parametres",
    version: 2,
    title: "Paramètres",
    steps: [
      {
        target: "page-workspace",
        title: "Paramètres",
        body: "Gérez les réglages du cabinet depuis cette page réservée à l’administration.",
      },
      {
        target: "parametres-account",
        title: "Profil, sécurité et données",
        body: "Trois onglets : le profil affiché, les identifiants de connexion, puis les données du cabinet.",
      },
      {
        target: "parametres-content",
        title: "Un formulaire, une action",
        body: "Chaque onglet n'a qu'un bouton d'enregistrement. Sauvegarde, import et réinitialisation se trouvent dans l'onglet Données : la visite ne les lance jamais.",
      },
    ],
  },
} satisfies Record<string, Tour>;

export function getPageTour(
  pathname: string,
  _session: Session | null,
  _search = "",
): Tour | null {
  if(pathname==="/apurement"||pathname.startsWith("/apurement/"))return _session?.poste==="societe_employe"?null:{id:"apurement",version:3,title:"Apurement des achats en suspension",steps:[
    {target:"apurement-identity",title:"Vérifier le dossier",body:"Le dossier regroupe uniquement les achats en suspension de TVA et leurs contrôles internes."},
    {target:"apurement-period",title:"Choisir le trimestre",body:"Vérifiez l’année et le trimestre avant la saisie ou l’import."},
    {target:"apurement-sections",title:"Trois actions pour le trimestre",body:"Ajoutez vos factures, complétez les informations manquantes puis faites vérifier la déclaration. Le menu Dossier contient les références et réglages moins fréquents."},
    {target:"apurement-import",title:"Importer sans surprise",body:"Prévisualisez le fichier, vérifiez la société et justifiez les écarts signalés. La confirmation devient disponible quand la sélection et les revues nécessaires sont complètes."},
    {target:"apurement-declarations",title:"Figer puis suivre le dépôt",body:"Une version validée reste figée. Le dépôt et l’acceptation sont enregistrés séparément avec leurs preuves. Le BCD officiel reste bloqué tant que son format n’est pas validé."},
  ]};
  if (pathname === "/") {
    if (_session?.poste === "societe_employe") return TOURS.dashboard;
    return {
      id: "accueil-modules", version: 1, title: "Accueil",
      steps: [
        { target: "accueil-priorites", title: "Vos priorités du jour", body: "Tâches ouvertes, messages non lus et collectes à examiner. Chaque carte ouvre son module." },
        { target: "accueil-pioche", title: "Piocher une carte", body: "Tapez le nom d'un module, n'importe où sur la page : les cartes qui correspondent arrivent de toutes les piles." },
        { target: "accueil-piles", title: "Une pile par domaine", body: "Appuyez sur une pile (ou sur son chiffre au clavier) : les piles se rangent en haut et ses modules sont distribués. Échap les ramasse." },
        { target: "accueil-mes-cartes", title: "Mes cartes", body: "Glissez une carte ici, ou touchez son épingle, pour garder ce module sous la main." },
      ],
    };
  }
  if (pathname === "/tableau-de-bord") {
    return {
      id: "accueil-cabinet", version: 4, title: "Tableau de bord du cabinet",
      steps: [
        { target: "accueil-portefeuille", title: "Dossiers en retard", body: "Les clients dont une collecte a dépassé son échéance, le plus grand retard en premier. Le responsable relance d'un clic toutes les collectes en retard." },
        { target: "accueil-file", title: "Collectes à valider", body: "Les collectes transmises par les clients, la plus ancienne d'abord. Chacune ouvre sa collecte." },
        { target: "accueil-taches", title: "Les tâches", body: "Les tâches en cours et à faire ; pour l'équipe, le nombre de tâches ouvertes par personne." },
        { target: "accueil-chiffres", title: "Tous les dossiers", body: "Le tableau de tous vos clients, le plus urgent en haut. Filtrez par état, cherchez un client ; un clic sur une ligne ouvre le dossier." },
      ],
    };
  }
  if (pathname === "/dossiers") return {
    id: "dossiers", version: 2, title: "Dossiers clients",
    steps: [
      { target: "page-identity", title: "Le registre des dossiers", body: "Une ligne par client : son état, ses collectes ouvertes, son plus grand retard et sa prochaine échéance, le plus urgent en haut." },
      { target: "dossiers-etats", title: "Filtrer par état", body: "Les onglets sur la tranche du registre : en retard, à traiter, en cours, à jour. L'état découle des collectes et des tâches du dossier." },
      { target: "dossiers-recherche", title: "Retrouver un client", body: "La recherche porte sur la raison sociale et le code. Un clic sur une ligne ouvre le dossier." },
    ],
  };
  if (/^\/dossiers\/[^/]+\/collectes\/[^/]+$/.test(pathname)) return TOURS.collecteWorkspace;
  if (/^\/dossiers\/[^/]+\/collectes\/[^/]+$/.test(pathname)) return TOURS.collecteWorkspace;
  if (/^\/dossiers\/[^/]+/.test(pathname)) return {
    id: "dossier-client", version: 1, title: "Dossier client",
    steps: [
      { target: "dossier-liste", title: "Changer de dossier", body: "La liste des clients reste à portée : passer d'un client à l'autre garde la section ouverte." },
      { target: "dossier-identite", title: "Le client", body: "Son état, son code, ses identifiants fiscaux et ses coordonnées." },
      { target: "dossier-sections", title: "Les espaces du dossier", body: "Collectes, banque, états financiers et les autres modules de ce client. Seuls ceux que vos droits ouvrent apparaissent." },
    ],
  };
  if (pathname === "/societes") return TOURS.societes;
  if (pathname === "/employes") return TOURS.employes;
  if (pathname === "/taches") return TOURS.taches;
  if (pathname === "/collectes") return TOURS.collecteList;
  if (/^\/collectes\/[^/]+$/.test(pathname)) return TOURS.collecteWorkspace;
  if (pathname === "/stock")
    return registry(
      "stock-registry",
      "Gestion de stock",
      "Choisissez une société pour consulter ses mouvements de stock.",
      "Ouvrez une société pour accéder à ses achats, ventes et écarts.",
    );
  if (/^\/stock\/[^/]+$/.test(pathname)) return TOURS.stockDetail;
  if (pathname === "/etats-financiers")
    return registry(
      "finance-registry",
      "États financiers",
      "Choisissez une société accessible pour consulter ses états.",
      "Ouvrez la société pour parcourir ses exercices et documents financiers.",
    );
  if (/^\/etats-financiers\/[^/]+$/.test(pathname)) return TOURS.financeDossier;
  if (
    /^\/etats-financiers\/[^/]+\/[^/]+$/.test(pathname) &&
    !pathname.endsWith("/imprimer")
  )
    return TOURS.balanceEditor;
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
  if (pathname === "/souche-cheques")
    return registry(
      "souche-cheques-registry",
      "Souche de chèques",
      "Choisissez une société pour consulter ses chèques.",
      "Ouvrez une société pour voir sa souche et le suivi des débits.",
    );
  if (/^\/souche-cheques\/[^/]+$/.test(pathname)) return TOURS.chequesDetail;
  if (pathname === "/suivi-devise")
    return registry(
      "suivi-devise-registry",
      "Suivi client devise",
      "Choisissez une société pour consulter ses suivis en devise.",
      "Ouvrez une société pour voir ses clients et exercices.",
    );
  if (/^\/suivi-devise\/[^/]+$/.test(pathname)) return TOURS.deviseList;
  if (/^\/suivi-devise\/[^/]+\/[^/]+$/.test(pathname))
    return TOURS.deviseEditor;
  if (pathname === "/structuration") return TOURS.structuration;
  if (pathname === "/messagerie") return TOURS.messagerie;
  if (pathname === "/conversions") return TOURS.conversions;
  if (pathname === "/journal") return TOURS.journal;
  if (pathname === "/parametres") return TOURS.parametres;
  return null;
}
