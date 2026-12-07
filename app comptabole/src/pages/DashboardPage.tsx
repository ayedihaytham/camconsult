import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import "@/components/dashboard/dashboard-polish.css";
import "@/components/dashboard/mon-bureau.css";
import "@/components/dashboard/admin-dashboard.css";
import "@/components/dashboard/admin-bureau.css";
import { DashboardTabs } from "@/components/dashboard/DashboardTabs";
import { SocieteShortcuts } from "@/components/dashboard/SocieteShortcuts";
import { useDashboardData } from "@/hooks/dashboard/useDashboardData";
import { usePermissions } from "@/hooks/usePermissions";
import { vueCabinet } from "@/lib/dashboard/dashboardData";
import { toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { AccueilCabinet } from "@/pages/accueil/AccueilCabinet";

function greeting(date: Date) {
  const hour = date.getHours();
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

/** Accueil : organisé autour des dossiers clients pour le cabinet ; l'espace d'un employé de société garde son tableau dédié. */
export function DashboardPage() {
  const { poste } = usePermissions();
  return poste === "societe_employe" ? <TableauSociete /> : <AccueilCabinet />;
}

function TableauSociete() {
  const sessionName = toTitleCase(useAuth((state) => state.session?.nom ?? ""));
  const firstName = sessionName.split(" ")[0] || "";
  const { isAdmin, can, lectureSeule } = usePermissions();
  const {
    data,
    role,
    canUseMessaging,
    collectesLoading,
    collectesError,
    retryCollectes,
    adminDataLoading,
    adminDataError,
    journalError,
    retryAdminData,
    now,
    societeActive,
  } = useDashboardData();
  const dateLabel = toTitleCase(
    new Intl.DateTimeFormat("fr-FR", {
      weekday: "long",
      day: "numeric",
      month: "long",
    }).format(now),
  );
  const canAddSociete = !lectureSeule && (isAdmin || can("modifierSocietes"));

  return (
    <div className={`dashboard-workspace min-w-0 space-y-4 ${vueCabinet(role) ? "dashboard-admin" : ""}`}>
      <DashboardHeader
        salutation={`${greeting(now)}${firstName ? ` ${firstName}` : ""}`}
        dateLabel={dateLabel}
        data={data}
        loading={collectesLoading}
        error={collectesError}
        now={now}
        role={role}
        canAddSociete={canAddSociete}
        canUseMessaging={canUseMessaging}
        societeNom={societeActive?.raisonSociale ?? null}
      />
      {societeActive && role !== "societe_employe" && <SocieteShortcuts societe={societeActive} />}
      <DashboardTabs
        data={data}
        canUseMessaging={canUseMessaging}
        collectesLoading={collectesLoading}
        collectesError={collectesError}
        onRetryCollectes={() => void retryCollectes()}
        now={now}
        adminDataLoading={adminDataLoading}
        adminDataError={adminDataError}
        journalError={journalError}
        onRetryAdminData={retryAdminData}
      />
    </div>
  );
}
