import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Keyboard, LogOut, MonitorOff, Palette, ShieldCheck, ShieldHalf, User } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/store/auth";
import { useUi } from "@/store/ui";
import { THEMES, type ThemeId } from "@/lib/theme";
import { toTitleCase } from "@/lib/utils";
import { MesAppareilsDialog } from "@/components/auth/AppareilsConnectes";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const RANGEE = "gap-3 rounded-md px-3 py-2.5 text-sm font-medium text-foreground focus:bg-muted focus:text-foreground";

/** Menu du compte, dans le cartouche : identité, sécurité de la session, palette, raccourcis, déconnexion. */
export function CompteMenu() {
  const { session, logout, deconnecterAutresAppareils } = useAuth();
  const navigate = useNavigate();
  const theme = useUi((s) => s.theme);
  const setTheme = useUi((s) => s.setTheme);
  const [autresOpen, setAutresOpen] = useState(false);
  const [appareilsOpen, setAppareilsOpen] = useState(false);

  const nom = toTitleCase(session?.nom ?? "Utilisateur");
  const isAdmin = session?.role === "admin";
  const libelleRole = isAdmin ? "Administrateur" : (session?.fonction ?? "");
  const initiales =
    nom
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0])
      .join("")
      .toUpperCase() || "?";

  async function seDeconnecter() {
    await logout();
    toast.success("Vous êtes déconnecté");
    navigate("/login", { replace: true });
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button className="cartouche__avatar" aria-label={`Menu du compte de ${nom}`}>
            {initiales}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={10} className="w-[20rem] max-w-[calc(100vw-1rem)] overflow-hidden rounded-lg p-0 shadow-pop">
          <div className="flex items-center gap-3 p-4">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground" aria-hidden="true">
              {initiales}
            </span>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-semibold text-foreground">{nom}</p>
              {libelleRole && <p className="truncate text-xs text-muted-foreground">{libelleRole} · Cabinet Ayadi Mohamed</p>}
            </div>
          </div>
          <div className="mx-4 mb-3 flex items-start gap-2.5 rounded-md bg-success/10 px-3 py-2.5 text-success">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="text-[13px] font-semibold leading-4">
              Session sécurisée
              <span className="block text-xs font-normal text-foreground-soft">Cet appareil, connecté en ce moment</span>
            </p>
          </div>
          <div className="px-2 pb-2">
            {isAdmin && (
              <DropdownMenuItem className={RANGEE} onClick={() => navigate("/parametres")}>
                <User className="size-4 text-muted-foreground" aria-hidden="true" />
                Mon profil
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className={RANGEE} onClick={() => setAppareilsOpen(true)}>
              <ShieldHalf className="size-4 text-muted-foreground" aria-hidden="true" />
              Sécurité et appareils
            </DropdownMenuItem>
            <DropdownMenuItem className={RANGEE} onClick={() => setAutresOpen(true)}>
              <MonitorOff className="size-4 text-muted-foreground" aria-hidden="true" />
              Déconnecter mes autres appareils
            </DropdownMenuItem>
            <DropdownMenuItem className={RANGEE} onClick={() => useUi.getState().setPaletteOpen(true)}>
              <Keyboard className="size-4 text-muted-foreground" aria-hidden="true" />
              Aller à une page
              <kbd className="ml-auto rounded border border-border px-1.5 font-mono text-[11px] text-muted-foreground">Ctrl K</kbd>
            </DropdownMenuItem>
          </div>
          <DropdownMenuSeparator className="my-0" />
          <DropdownMenuLabel className="flex items-center gap-2 px-5 pb-1 pt-3 text-xs font-medium text-muted-foreground">
            <Palette className="size-3.5" aria-hidden="true" />
            Palette de couleurs
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemeId)} className="px-2 pb-2">
            {THEMES.map((t) => (
              <DropdownMenuRadioItem key={t.id} value={t.id} className="gap-3 rounded-md py-2 text-sm" onSelect={(e) => e.preventDefault()}>
                <span aria-hidden="true" className="flex overflow-hidden rounded-[3px] ring-1 ring-black/10">
                  {t.apercu.map((c) => (
                    <span key={c} className="h-4 w-2" style={{ background: c }} />
                  ))}
                </span>
                {t.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuItem
            className="gap-3 rounded-none border-t border-border bg-muted px-4 py-3.5 text-sm font-semibold text-destructive focus:bg-destructive/10 focus:text-destructive"
            onClick={seDeconnecter}
          >
            <LogOut className="size-4" aria-hidden="true" />
            Se déconnecter
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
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
    </>
  );
}
