import { lazy, Suspense, useEffect, useState } from "react";
import { Route, Routes, Navigate, useLocation, useParams } from "react-router-dom";
import { toast } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { ConfirmationGlobale } from "@/components/common/ConfirmationGlobale";
import { EcranAttente, EcranReessayer, TableEnAttente } from "@/components/layout/tapis/Attente";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { RequireModule } from "@/components/auth/RequireModule";
import { useConfig } from "@/store/config";
import { RequireAdmin } from "@/components/auth/RequireAdmin";
import { RequireEquipeManager } from "@/components/auth/RequireEquipeManager";
import { RequireEquipe } from "@/components/auth/RequireEquipe";
import { RequireEtatClient } from "@/components/auth/RequireEtatClient";
import { RequireSocieteEmploye } from "@/components/auth/RequireSocieteEmploye";
import { RequireSuiviFournisseur } from "@/components/auth/RequireSuiviFournisseur";
import { useAuth } from "@/store/auth";
import { useData } from "@/store/data";
import { registerQuotaHandler } from "@/lib/safeStorage";
import { registerSessionExpiredHandler } from "@/lib/api";
import { startLiveEvents } from "@/lib/liveEvents";
import { useCollectes } from "@/store/collectes";
import { cheminAutoriseClient } from "@/components/layout/sidebar/navigation";

// Coque authentifiée (Sommaire, en-tête, visite guidée) : chargée après la connexion, pas sur l'écran de connexion.
const AppLayout = lazy(() =>
  import("@/components/layout/AppLayout").then((m) => ({ default: m.AppLayout })),
);
const ActivationPage = lazy(() =>
  import("@/pages/ActivationPage").then((m) => ({ default: m.ActivationPage })),
);
const MotDePasseOubliePage = lazy(() =>
  import("@/pages/MotDePasseOubliePage").then((m) => ({ default: m.MotDePasseOubliePage })),
);
const LoginPage = lazy(() =>
  import("@/pages/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const TableauDeBord = lazy(() => import("@/pages/tableauDeBord/TableauDeBord").then((m) => ({ default: m.TableauDeBord })));
const SocietesPage = lazy(() =>
  import("@/pages/societes/SocietesPage").then((m) => ({
    default: m.SocietesPage,
  })),
);
const EquipePage = lazy(() =>
  import("@/pages/employes/EquipePage").then((m) => ({
    default: m.EquipePage,
  })),
);
const TachesPage = lazy(() =>
  import("@/pages/taches/TachesPage").then((m) => ({
    default: m.TachesPage,
  })),
);
const EnveloppesPage = lazy(() =>
  import("@/pages/collectes/enveloppes/EnveloppesPage").then((m) => ({
    default: m.EnveloppesPage,
  })),
);
const EspaceDossier = lazy(() => import("@/pages/dossiers/EspaceDossier").then((m) => ({ default: m.EspaceDossier })));
const VueDossier = lazy(() => import("@/pages/dossiers/VueDossier").then((m) => ({ default: m.VueDossier })));
const SectionCollectes = lazy(() => import("@/pages/dossiers/SectionCollectes").then((m) => ({ default: m.SectionCollectes })));
const DossiersPage = lazy(() => import("@/pages/dossiers/PortefeuilleDossiers").then((m) => ({ default: m.DossiersPage })));
const ClasseurPage = lazy(() =>
  import("@/pages/collectes/classeur/ClasseurPage").then((m) => ({
    default: m.ClasseurPage,
  })),
);
const CarnetFactures = lazy(() =>
  import("@/pages/facturation/carnet/CarnetFactures").then((m) => ({
    default: m.CarnetFactures,
  })),
);
const BordereauxLiasse = lazy(() =>
  import("@/pages/bordereaux/liasse/BordereauxLiasse").then((m) => ({ default: m.BordereauxLiasse })),
);
const CoursChangePage = lazy(() =>
  import("@/pages/coursChange/CoursChangePage").then((m) => ({ default: m.CoursChangePage })),
);
const EtatSwiftListPage = lazy(() =>
  import("@/pages/etatSwift/EtatSwiftListPage").then((m) => ({ default: m.EtatSwiftListPage })),
);
const EtatSwiftSocietePage = lazy(() =>
  import("@/pages/etatSwift/EtatSwiftSocietePage").then((m) => ({ default: m.EtatSwiftSocietePage })),
);
const MaSouche = lazy(() =>
  import("@/pages/soucheCheques/carnets/MaSouche").then((m) => ({ default: m.MaSouche })),
);
const ApurementSocietes = lazy(() => import("@/pages/apurement/autorisations/ApurementSocietes").then(m => ({ default: m.ApurementSocietes })));
const ApurementAutorisations = lazy(() => import("@/pages/apurement/autorisations/ApurementAutorisations").then(m => ({ default: m.ApurementAutorisations })));
const SocietesStock = lazy(() =>
  import("@/pages/stock/fiches/SocietesStock").then((m) => ({ default: m.SocietesStock })),
);
const LotsPage = lazy(() =>
  import("@/pages/stock/fiches/LotsPage").then((m) => ({ default: m.LotsPage })),
);
const FournisseursSocietes = lazy(() =>
  import("@/pages/fournisseurs/compte/FournisseursSocietes").then((m) => ({ default: m.FournisseursSocietes })),
);
const ComptesFournisseurs = lazy(() =>
  import("@/pages/fournisseurs/compte/ComptesFournisseurs").then((m) => ({ default: m.ComptesFournisseurs })),
);
const BanqueSocietes = lazy(() =>
  import("@/pages/banque/releve/BanqueSocietes").then((m) => ({ default: m.BanqueSocietes })),
);
const ReleveBanque = lazy(() =>
  import("@/pages/banque/releve/ReleveBanque").then((m) => ({ default: m.ReleveBanque })),
);
const HonorairesCompte = lazy(() =>
  import("@/pages/honoraires/compte/HonorairesCompte").then((m) => ({ default: m.HonorairesCompte })),
);
const SoucheSocietes = lazy(() =>
  import("@/pages/soucheCheques/carnets/SoucheSocietes").then((m) => ({ default: m.SoucheSocietes })),
);
const SoucheCarnets = lazy(() =>
  import("@/pages/soucheCheques/carnets/SoucheCarnets").then((m) => ({ default: m.SoucheCarnets })),
);
const SocietesEtatsPage = lazy(() =>
  import("@/pages/etatsFinanciers/cloture/SocietesEtats").then((m) => ({
    default: m.SocietesEtats,
  })),
);
const SuiviDeviseSocietesPage = lazy(() =>
  import("@/pages/suiviDevise/SuiviDeviseSocietesPage").then((m) => ({
    default: m.SuiviDeviseSocietesPage,
  })),
);
const SuiviDeviseListPage = lazy(() =>
  import("@/pages/suiviDevise/SuiviDeviseListPage").then((m) => ({
    default: m.SuiviDeviseListPage,
  })),
);
const SuiviDeviseEditorPage = lazy(() =>
  import("@/pages/suiviDevise/SuiviDeviseEditorPage").then((m) => ({
    default: m.SuiviDeviseEditorPage,
  })),
);
const ClotureEtatsPage = lazy(() =>
  import("@/pages/etatsFinanciers/cloture/CloturePage").then((m) => ({
    default: m.CloturePage,
  })),
);
const GrillePage = lazy(() =>
  import("@/pages/etatsFinanciers/cloture/GrillePage").then((m) => ({
    default: m.default,
  })),
);
const LiassePage = lazy(() =>
  import("@/pages/etatsFinanciers/cloture/LiassePage").then((m) => ({
    default: m.default,
  })),
);
const StructurationPage = lazy(() =>
  import("@/pages/structuration/meuble/MeublePage").then((m) => ({
    default: m.MeublePage,
  })),
);
const CourrierPage = lazy(() =>
  import("@/pages/messagerie/CourrierPage").then((m) => ({
    default: m.CourrierPage,
  })),
);
const CarnetPage = lazy(() =>
  import("@/pages/parametres/carnet/CarnetPage").then((m) => ({ default: m.CarnetPage })),
);
const SimulationPaiePage = lazy(() =>
  import("@/pages/SimulationPaiePage").then((m) => ({ default: m.SimulationPaiePage })),
);
const EtabliPage = lazy(() =>
  import("@/pages/conversions/etabli/EtabliPage").then((m) => ({ default: m.EtabliPage })),
);
const JournalMainCourante = lazy(() =>
  import("@/pages/journal/JournalMainCourante").then((m) => ({ default: m.JournalMainCourante })),
);
const NotFoundPage = lazy(() =>
  import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage })),
);

/** Ancienne adresse d'une collecte dans le dossier client : elle s'ouvre désormais dans le classeur (/collectes/:id). */
function VersClasseur() {
  const { id } = useParams();
  const { search } = useLocation();
  return <Navigate to={`/collectes/${id}${search}`} replace />;
}

const PageFallback = TableEnAttente;

/** Charge les données du cabinet une fois la session établie. */
function DataBoundary({ children }: { children: React.ReactNode }) {
  const session = useAuth((s) => s.session);
  const hydrated = useData((s) => s.hydrated);
  const hydrate = useData((s) => s.hydrate);
  const clearLocal = useData((s) => s.clearLocal);
  const refreshMessages = useData((s) => s.refreshMessages);
  const refreshNotifications = useData((s) => s.refreshNotifications);
  const refreshPresence = useData((s) => s.refreshPresence);
  const [erreurChargement, setErreurChargement] = useState(false);

  useEffect(() => {
    clearLocal();
    setErreurChargement(false);
    // L'écran « Réessayer » dit déjà ce qui s'est passé : pas de notification par-dessus.
    hydrate().catch(() => setErreurChargement(true));
    // Signal temps réel (messages/notifications) — voir src/lib/liveEvents.ts.
    // Le sondage 20s du courrier (OutilsCasier) reste en filet de sécurité.
    const stopLiveEvents = startLiveEvents({
      onMessage: () => void refreshMessages(),
      onNotification: () => void refreshNotifications(),
      // Collecte de pièces ouverte : mise à jour en direct quand l'autre partie (client ou cabinet) la modifie, sans rechargement.
      onCollecte: (id) => void useCollectes.getState().synchroniser(id),
      // Structuration : un dossier ou un fichier ajouté, déplacé ou supprimé ailleurs apparaît tout de suite.
      onNoeuds: () => void useData.getState().refreshNoeuds(),
      onResync: (raison) => {
        void useCollectes.getState().synchroniser();
        // L'arborescence (plusieurs milliers de dossiers) a son propre signal en direct (onNoeuds) :
        // on ne la relit en entier qu'au retour d'une vraie absence, jamais toutes les 30 s.
        // La présence a sa propre relecture toutes les 30 s ci-dessous : ne la redemander qu'au retour sur l'onglet.
        if (raison === "retour") {
          void useData.getState().refreshNoeuds();
          void refreshPresence();
        }
      },
    });
    // Présence (en ligne / hors ligne) : relue toutes les 30 s tant que l'onglet est visible.
    void refreshPresence();
    const presence = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshPresence();
    }, 30_000);
    // recharge quand on change de compte
    return () => {
      stopLiveEvents();
      window.clearInterval(presence);
    };
  }, [
    session?.employeId,
    session?.role,
    hydrate,
    clearLocal,
    refreshMessages,
    refreshNotifications,
    refreshPresence,
  ]);

  const { pathname } = useLocation();
  // Compte de société cliente : Dashboard, Collecte de pièces, Structuration et Messagerie ; toute autre adresse l'y ramène.
  if (session?.poste === "societe_employe" && !cheminAutoriseClient(pathname)) return <Navigate to="/collectes" replace />;

  if (!hydrated && erreurChargement) {
    return (
      <EcranReessayer
        titre="Données du cabinet non chargées"
        texte="Le serveur est peut-être en cours de mise à jour. Réessayez dans un instant."
        onReessayer={() => {
          setErreurChargement(false);
          hydrate().catch(() => setErreurChargement(true));
        }}
      />
    );
  }
  if (!hydrated) return <EcranAttente libelle="Chargement des données…" />;
  return <>{children}</>;
}

export default function App() {
  const status = useAuth((s) => s.status);
  const restore = useAuth((s) => s.restore);
  const configChargee = useConfig((s) => s.chargee);
  const chargerConfig = useConfig((s) => s.charger);

  useEffect(() => {
    void chargerConfig();
    restore();
    // Session expirée (jeton refusé par le serveur) : retour à la connexion, sans requêtes qui échouent en boucle.
    registerSessionExpiredHandler(() => {
      if (useAuth.getState().status !== "authed") return;
      useAuth.setState({ status: "anon", session: null });
      toast.info("Votre session a expiré : reconnectez-vous.");
    });
    registerQuotaHandler(() =>
      toast.error("Stockage local saturé", {
        description: "Videz le cache du navigateur si le problème persiste.",
      }),
    );
  }, [restore, chargerConfig]);

  if (status === "loading" || !configChargee) {
    return <EcranAttente libelle="Connexion…" />;
  }
  if (status === "indisponible") {
    return (
      <EcranReessayer
        titre="Serveur momentanément indisponible"
        texte="Votre session est conservée. Vérifiez votre connexion, puis réessayez : vous reprendrez là où vous en étiez."
        onReessayer={() => {
          useAuth.setState({ status: "loading" });
          void restore();
        }}
      />
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/activation" element={<ActivationPage />} />
          <Route path="/mot-de-passe-oublie" element={<MotDePasseOubliePage />} />
          <Route element={<RequireAuth />}>
            <Route
              element={
                <DataBoundary>
                  <Suspense fallback={<EcranAttente libelle="Ouverture de l'espace…" />}>
                    <AppLayout />
                  </Suspense>
                </DataBoundary>
              }
            >
              <Route element={<RequireModule />}>
              <Route
                path="/"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <DashboardPage />
                  </Suspense>
                }
              />
              <Route
                path="/societes"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <SocietesPage />
                  </Suspense>
                }
              />
              <Route
                path="/taches"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <TachesPage />
                  </Suspense>
                }
              />
              <Route element={<RequireEquipe />}>
                {/* Tableau de bord du cabinet (file à traiter, tâches, portefeuille) : l'accueil « / » présente désormais les modules. */}
                <Route path="/tableau-de-bord" element={<Suspense fallback={<PageFallback />}><TableauDeBord /></Suspense>} />
                <Route path="/apurement" element={<Suspense fallback={<PageFallback />}><ApurementSocietes /></Suspense>} />
                <Route path="/apurement/:societeId" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations /></Suspense>} />
                <Route path="/apurement/:societeId/bcs/:bcId" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations /></Suspense>} />
                <Route path="/apurement/:societeId/factures/:factureId" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations /></Suspense>} />
                <Route path="/apurement/:societeId/imports" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations /></Suspense>} />
                <Route path="/apurement/:societeId/declarations/:declarationId" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations /></Suspense>} />
                <Route
                  path="/cours-change"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <CoursChangePage />
                    </Suspense>
                  }
                />
                <Route
                  path="/stock"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SocietesStock />
                    </Suspense>
                  }
                />
                <Route
                  path="/stock/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <LotsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/etats-financiers"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SocietesEtatsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/etats-financiers/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ClotureEtatsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/etats-financiers/:societeId/imprimer"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <LiassePage />
                    </Suspense>
                  }
                />
                <Route
                  path="/etats-financiers/:societeId/imprimer/:section"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <LiassePage />
                    </Suspense>
                  }
                />
                <Route
                  path="/etats-financiers/:societeId/:balanceId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ClotureEtatsPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/suivi-devise"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SuiviDeviseSocietesPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/suivi-devise/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SuiviDeviseListPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/suivi-devise/:societeId/:suiviId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SuiviDeviseEditorPage />
                    </Suspense>
                  }
                />
              </Route>
              {/* Dossiers clients : un espace par client ; ses sections reprennent les modules « par société » avec leurs gardes. */}
              <Route path="/dossiers" element={<Suspense fallback={<PageFallback />}><DossiersPage /></Suspense>} />
              <Route path="/dossiers/:societeId" element={<Suspense fallback={<PageFallback />}><EspaceDossier /></Suspense>}>
                <Route index element={<Suspense fallback={<PageFallback />}><VueDossier /></Suspense>} />
                <Route path="collectes" element={<Suspense fallback={<PageFallback />}><SectionCollectes /></Suspense>} />
                <Route path="collectes/:id" element={<VersClasseur />} />
                <Route path="etat-swift" element={<Suspense fallback={<PageFallback />}><EtatSwiftSocietePage /></Suspense>} />
                <Route element={<RequireEquipe />}>
                  <Route path="stock" element={<Suspense fallback={<PageFallback />}><LotsPage integre /></Suspense>} />
                  <Route path="etats-financiers" element={<Suspense fallback={<PageFallback />}><ClotureEtatsPage integre /></Suspense>} />
                  <Route path="etats-financiers/:balanceId" element={<Suspense fallback={<PageFallback />}><ClotureEtatsPage integre /></Suspense>} />
                  <Route path="suivi-devise" element={<Suspense fallback={<PageFallback />}><SuiviDeviseListPage /></Suspense>} />
                  <Route path="suivi-devise/:suiviId" element={<Suspense fallback={<PageFallback />}><SuiviDeviseEditorPage /></Suspense>} />
                  <Route path="apurement" element={<Suspense fallback={<PageFallback />}><ApurementAutorisations integre /></Suspense>} />
                </Route>
                <Route element={<RequireSuiviFournisseur />}>
                  <Route path="fournisseurs" element={<Suspense fallback={<PageFallback />}><ComptesFournisseurs integre /></Suspense>} />
                  <Route path="banque" element={<Suspense fallback={<PageFallback />}><ReleveBanque integre /></Suspense>} />
                </Route>
                <Route element={<RequireEtatClient />}>
                  <Route path="honoraires" element={<Suspense fallback={<PageFallback />}><HonorairesCompte integre /></Suspense>} />
                </Route>
                <Route element={<RequireAdmin />}>
                  <Route path="souche-cheques" element={<Suspense fallback={<PageFallback />}><SoucheCarnets integre /></Suspense>} />
                </Route>
              </Route>
              <Route
                path="/collectes"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <EnveloppesPage />
                  </Suspense>
                }
              />
              <Route
                path="/collectes/:id"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <ClasseurPage />
                  </Suspense>
                }
              />
              <Route
                path="/structuration"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <StructurationPage />
                  </Suspense>
                }
              />
              <Route
                path="/messagerie"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <CourrierPage />
                  </Suspense>
                }
              />
              <Route
                path="/conversions"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <EtabliPage />
                  </Suspense>
                }
              />
              <Route
                path="/simulation-paie"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <SimulationPaiePage />
                  </Suspense>
                }
              />
              <Route element={<RequireSocieteEmploye />}>
                <Route
                  path="/ma-souche"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <MaSouche />
                    </Suspense>
                  }
                />
              </Route>
              <Route
                path="/etat-swift"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <EtatSwiftListPage />
                  </Suspense>
                }
              />
              <Route
                path="/etat-swift/:societeId"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <EtatSwiftSocietePage />
                  </Suspense>
                }
              />
              <Route element={<RequireSuiviFournisseur />}>
                <Route
                  path="/fournisseurs"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <FournisseursSocietes />
                    </Suspense>
                  }
                />
                <Route
                  path="/fournisseurs/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ComptesFournisseurs />
                    </Suspense>
                  }
                />
                <Route
                  path="/banque"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <BanqueSocietes />
                    </Suspense>
                  }
                />
                <Route
                  path="/banque/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <ReleveBanque />
                    </Suspense>
                  }
                />
              </Route>
              <Route element={<RequireEtatClient />}>
                <Route
                  path="/honoraires"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <HonorairesCompte />
                    </Suspense>
                  }
                />
                <Route
                  path="/honoraires/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <HonorairesCompte />
                    </Suspense>
                  }
                />
              </Route>
              <Route element={<RequireAdmin />}>
                <Route
                  path="/souche-cheques"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SoucheSocietes />
                    </Suspense>
                  }
                />
                <Route
                  path="/souche-cheques/:societeId"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <SoucheCarnets />
                    </Suspense>
                  }
                />
                <Route
                  path="/bordereaux"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <BordereauxLiasse />
                    </Suspense>
                  }
                />
                <Route
                  path="/facturation"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <CarnetFactures />
                    </Suspense>
                  }
                />
                <Route
                  path="/parametres"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <CarnetPage />
                    </Suspense>
                  }
                />
                <Route
                  path="/journal"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <JournalMainCourante />
                    </Suspense>
                  }
                />
                <Route
                  path="/grille-affectat"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <GrillePage />
                    </Suspense>
                  }
                />
              </Route>
              <Route element={<RequireEquipeManager />}>
                <Route
                  path="/employes"
                  element={
                    <Suspense fallback={<PageFallback />}>
                      <EquipePage />
                    </Suspense>
                  }
                />
              </Route>
              <Route
                path="*"
                element={
                  <Suspense fallback={<PageFallback />}>
                    <NotFoundPage />
                  </Suspense>
                }
              />
              </Route>
            </Route>
          </Route>
        </Routes>
      </Suspense>
      <Toaster />
      <ConfirmationGlobale />
    </TooltipProvider>
  );
}
