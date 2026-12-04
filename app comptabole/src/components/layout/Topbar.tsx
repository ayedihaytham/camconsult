import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Keyboard, LogOut, Menu, MonitorOff, ShieldCheck, ShieldHalf, User } from "lucide-react";
import { labelDeChemin } from "./breadcrumbs";
import { useUi } from "@/store/ui";
import { toast } from "sonner";
import { cn, toTitleCase } from "@/lib/utils";
import { DossierTabs } from "./DossierTabs";
import { RepriseBouton } from "./RepriseBouton";
import { RetourSectionBouton } from "./RetourSectionBouton";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { useAuth } from "@/store/auth";
import { useSocietes } from "@/store/data";
import { useDossiersOuverts } from "@/store/dossiersOuverts";
import { usePermissions } from "@/hooks/usePermissions";
import { SocieteActiveSelect } from "./SocieteActiveSelect";
import { NotificationBell } from "./NotificationBell";
import { MesAppareilsDialog } from "@/components/auth/AppareilsConnectes";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function Topbar() {
  const { session, logout, deconnecterAutresAppareils } = useAuth();
  const navigate = useNavigate();
  const { toggleSidebar } = useSidebar();
  const { pathname } = useLocation();
  // Petit écran : logo, cabinet, nom de la page et mois en cours (les onglets de dossiers sont réservés au grand écran).
  const titrePage = labelDeChemin(pathname);
  const moisCourt = new Date().toLocaleDateString("fr-FR", { month: "short", year: "numeric" }).replace(".", "").toUpperCase();
  const [autresOpen, setAutresOpen] = useState(false);
  const [appareilsOpen, setAppareilsOpen] = useState(false);

  const nom = toTitleCase(session?.nom ?? "Utilisateur");
  const role = session?.fonction ?? "";
  const isAdmin = session?.role === "admin";
  // Dès qu'une société est ouverte en onglet, la recherche, « Reprendre » et le sélecteur se resserrent pour laisser de la place aux onglets.
  const { canSeeSociete, lectureSeule } = usePermissions();
  const societes = useSocietes();
  const idsOuverts = useDossiersOuverts((s) => s.ids);
  const compacte = !lectureSeule && idsOuverts.some((id) => societes.some((s) => s.id === id) && canSeeSociete(id));
  const initiales =
    nom
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "?";

  async function handleLogout() {
    await logout();
    toast.success("Déconnexion réussie");
    navigate("/login", { replace: true });
  }

  const libelleRole = isAdmin ? "Administrateur" : role;
  const rangee = "gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-primary focus:bg-[#F5F8FD] focus:text-primary";

  return (
    <header className={cn("sticky top-0 z-30 bg-sidebar text-sidebar-foreground no-print", compacte && "topbar--compacte")}>
      <div className="topbar-rangee flex h-[60px] items-center gap-2 px-3 lg:px-5">
        <SidebarTrigger
          className="topbar-ctrl topbar-ctrl--icone shrink-0 border-transparent bg-transparent max-lg:hidden"
          aria-label="Afficher ou réduire le menu"
        />
        {/* Petit écran : bouton menu (trois traits) qui ouvre le menu latéral. */}
        <button type="button" className="topbar-mobile__menu lg:hidden" aria-label="Ouvrir le menu" onClick={toggleSidebar}>
          <Menu aria-hidden="true" />
        </button>
        <RetourSectionBouton />

        {/* Le fil d'Ariane est dans la bande sous la barre ; la barre porte les onglets de dossiers (grand écran) et reste dégagée sur petit écran. */}
        <div className="topbar-onglets hidden min-w-0 flex-1 self-stretch lg:flex">
          <DossierTabs />
        </div>
        <div className="topbar-mobile min-w-0 flex-1 lg:hidden">
          <span className="topbar-mobile__logo" aria-hidden="true">
            <img src="/brand/logo-mark-light.png" alt="" />
          </span>
          <span className="min-w-0">
            <span className="topbar-mobile__cabinet">Cabinet Ayadi</span>
            <span className="topbar-mobile__titre">
              <span className="truncate">{titrePage}</span>
              <span className="topbar-mobile__mois">{moisCourt}</span>
            </span>
          </span>
        </div>

        <div className="topbar-droite ml-auto flex min-w-0 items-center gap-2">
          <span className="mr-1 hidden h-[26px] w-px bg-white/15 lg:block" aria-hidden="true" />
          <SocieteActiveSelect />
          <div className="topbar-champs hidden min-w-0 items-center gap-2 lg:flex">
            <RepriseBouton />
          </div>
          <span className="mx-1.5 hidden h-[26px] w-px bg-white/15 sm:block" aria-hidden="true" />
          <span className="topbar-cloche"><NotificationBell /></span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                className="topbar-avatar relative ml-1 flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-accent text-primary transition-shadow hover:ring-4 hover:ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-sidebar"
                aria-label={`Menu du compte de ${nom}`}
              >
                <span className="text-xs font-bold tracking-wide">{initiales}</span>
                <span aria-hidden="true" className="absolute -bottom-px -right-px size-2.5 rounded-full border-2 border-sidebar bg-success max-lg:hidden" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={12} className="topbar-account-menu w-[21rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-2xl border-primary/10 p-0 shadow-pop">
              <div className="flex items-center gap-3.5 p-4">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-primary">{initiales}</span>
                <div className="min-w-0">
                  <p className="truncate font-display text-[1rem] font-extrabold text-primary">{nom}</p>
                  {libelleRole && <p className="truncate text-xs text-muted-foreground">{libelleRole} · Cabinet Ayadi Mohamed</p>}
                </div>
              </div>
              <div className="mx-4 mb-3 flex items-start gap-2.5 rounded-xl bg-[#E8F4EC] px-3 py-2.5 text-[#1D5D41]">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                <div className="text-[13px] font-bold leading-4">Session sécurisée<span className="block text-xs font-normal text-[#2F6F52]">Cet appareil, connecté en ce moment</span></div>
              </div>
              <div className="px-2 pb-2">
                {isAdmin && (
                  <DropdownMenuItem className={rangee} onClick={() => navigate("/parametres")}>
                    <User className="size-[17px] text-muted-foreground" aria-hidden="true" />
                    Mon profil
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem className={rangee} onClick={() => setAppareilsOpen(true)}>
                  <ShieldHalf className="size-[17px] text-muted-foreground" aria-hidden="true" />
                  Sécurité et appareils
                </DropdownMenuItem>
                <DropdownMenuItem className={rangee} onClick={() => setAutresOpen(true)}>
                  <MonitorOff className="size-[17px] text-muted-foreground" aria-hidden="true" />
                  Déconnecter mes autres appareils
                </DropdownMenuItem>
                <DropdownMenuItem className={rangee} onClick={() => useUi.getState().setPaletteOpen(true)}>
                  <Keyboard className="size-[17px] text-muted-foreground" aria-hidden="true" />
                  Raccourcis et recherche
                  <kbd className="ml-auto rounded border border-primary/15 px-1.5 text-[10.5px] font-semibold text-muted-foreground">Ctrl K</kbd>
                </DropdownMenuItem>
              </div>
              <DropdownMenuItem className="gap-3 rounded-none border-t border-primary/10 bg-[#FBF9F3] px-4 py-3.5 text-sm font-bold text-destructive focus:bg-destructive/10 focus:text-destructive" onClick={handleLogout}>
                <LogOut className="size-[17px]" aria-hidden="true" />
                Se déconnecter
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <MesAppareilsDialog open={appareilsOpen} onOpenChange={setAppareilsOpen} />
      <ConfirmDialog
        open={autresOpen}
        onOpenChange={setAutresOpen}
        title="Déconnecter mes autres appareils ?"
        description="Toutes vos autres sessions (autres ordinateurs, téléphones, navigateurs) seront fermées : il faudra s'y reconnecter. Cette session reste ouverte."
        confirmLabel="Déconnecter les autres"
        destructive={false}
        onConfirm={async () => {
          const r = await deconnecterAutresAppareils();
          if (r.ok) toast.success("Vos autres appareils sont déconnectés");
          else toast.error(r.error ?? "Action impossible");
        }}
      />
    </header>
  );
}

