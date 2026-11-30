import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Bell, Check, CheckCheck, ChevronLeft, RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn, formatRelative, formatTime } from "@/lib/utils";
import { useData, useNotifications, useSocietes } from "@/store/data";
import { CATEGORIES_NOTIFICATION, typeNotificationActif, useNotificationPrefs } from "@/store/notificationPrefs";
import type { AppNotification } from "@/types";
import { labelDeChemin } from "./breadcrumbs";
import { visuelNotification } from "./notificationVisuel";
import { demanderConfirmation } from "@/components/common/ConfirmationGlobale";

/** Teinte de la tuile d'icône (maquette) : ambre = tâches et pièces à examiner, bleu = documents et messages, vert = sociétés et comptes. */
const TUILE_PAR_TYPE: Record<string, string> = {
  tache_assignee: "border-[#F5D9A8] bg-[#FFF6E6] text-[#B7791F]",
  tache_statut: "border-[#F5D9A8] bg-[#FFF6E6] text-[#B7791F]",
  tache_modifiee: "border-[#F5D9A8] bg-[#FFF6E6] text-[#B7791F]",
  collecte: "border-[#F5D9A8] bg-[#FFF6E6] text-[#B7791F]",
  apurement: "border-[#F5D9A8] bg-[#FFF6E6] text-[#B7791F]",
  document: "border-[#C9DCF8] bg-[#EEF4FE] text-[#2563EB]",
  message: "border-[#C9DCF8] bg-[#EEF4FE] text-[#2563EB]",
  swift: "border-[#C9DCF8] bg-[#EEF4FE] text-[#2563EB]",
  societe: "border-[#BFE6D2] bg-[#ECF9F2] text-[#15803D]",
  compte: "border-[#BFE6D2] bg-[#ECF9F2] text-[#15803D]",
  acces: "border-[#BFE6D2] bg-[#ECF9F2] text-[#15803D]",
};
const TUILE_NEUTRE = "border-[#DCE3EC] bg-[#F4F7FB] text-[#334155]";

const memeJour = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** « Il y a 2 h » aujourd'hui, « Hier, 08:00 », sinon « 12 nov., 08:00 ». */
function heureNotification(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const maintenant = new Date();
  if (memeJour(date, maintenant)) {
    const r = formatRelative(date);
    return r.charAt(0).toUpperCase() + r.slice(1);
  }
  const hier = new Date(maintenant);
  hier.setDate(maintenant.getDate() - 1);
  if (memeJour(date, hier)) return `Hier, ${formatTime(date)}`;
  return `${date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}, ${formatTime(date)}`;
}

const libelleCategorie = (type: string) => CATEGORIES_NOTIFICATION.find((c) => (c.types as string[]).includes(type))?.libelle ?? "";

/** Cloche de la barre du haut : notifications par jour, actions au survol (lue / non lue, supprimer, ouvrir) et préférences d'alerte par type. */
export function NotificationBell() {
  const navigate = useNavigate();
  const notifications = useNotifications();
  const societes = useSocietes();
  const refresh = useData((s) => s.refreshNotifications);
  const markRead = useData((s) => s.markNotificationsRead);
  const markUnread = useData((s) => s.markNotificationsUnread);
  const supprimer = useData((s) => s.deleteNotification);
  const effacerLues = useData((s) => s.clearReadNotifications);
  const typesMasques = useNotificationPrefs((s) => s.typesMasques);
  const basculerCategorie = useNotificationPrefs((s) => s.basculerCategorie);
  const toutActiver = useNotificationPrefs((s) => s.toutActiver);

  const [open, setOpen] = useState(false);
  const [vue, setVue] = useState<"liste" | "preferences">("liste");
  const [filtre, setFiltre] = useState<"toutes" | "non_lues">("toutes");

  // Les notifications du navigateur se demandent à un clic de l'utilisateur (à l'ouverture de la cloche), jamais au chargement de la
  // page : les navigateurs ignorent la demande sans geste et la signalent dans la console.
  function demanderPermissionNotifications() {
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      try {
        void Notification.requestPermission().catch(() => {});
      } catch {
        /* navigateur sans cette API */
      }
    }
  }

  useEffect(() => {
    // Poll en continu (même onglet en arrière-plan, où le navigateur ralentit
    // à ~1×/min) + rafraîchissement immédiat au retour sur l'onglet.
    const id = setInterval(refresh, 20_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // Seuls les types cochés dans les préférences d'alerte sont affichés et comptés.
  const affichees = useMemo(() => notifications.filter((n) => typeNotificationActif(n.type, typesMasques)), [notifications, typesMasques]);
  const unread = affichees.filter((n) => !n.lu).length;
  const nbLues = affichees.length - unread;
  const liste = filtre === "non_lues" ? affichees.filter((n) => !n.lu) : affichees;

  const groupes = useMemo(() => {
    const aujourdhui = new Date();
    const duJour: AppNotification[] = [];
    const avant: AppNotification[] = [];
    for (const n of liste) (memeJour(new Date(n.creeLe), aujourdhui) ? duJour : avant).push(n);
    return [
      { titre: "Aujourd'hui", items: duJour },
      { titre: "Plus tôt", items: avant },
    ].filter((g) => g.items.length > 0);
  }, [liste]);

  /** « Atlas Conseil SARL · Collectes » : la société citée dans le lien (si on la connaît) et le module de destination. */
  function contexte(n: AppNotification): string {
    const chemin = (n.lien || "").split("?")[0];
    const societe = chemin
      .split("/")
      .filter(Boolean)
      .map((segment) => societes.find((s) => s.id === segment)?.raisonSociale)
      .find(Boolean);
    const module = n.lien ? labelDeChemin(n.lien) : "";
    const destination = module && module !== "Page précédente" ? module : libelleCategorie(n.type);
    return [societe, destination].filter(Boolean).join(" · ");
  }

  function ouvrir(n: AppNotification) {
    if (!n.lu) void markRead([n.id]);
    setOpen(false);
    navigate(n.lien || "/taches");
  }

  const bouton = "grid size-8 shrink-0 place-items-center rounded-lg border border-[#DCE3EC] bg-card text-muted-foreground transition-colors hover:border-[#2563EB] hover:text-[#2563EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40";

  return (
    <DropdownMenu
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setVue("liste");
      }}
    >
      <DropdownMenuTrigger asChild>
        <button className="topbar-ctrl topbar-ctrl--icone relative" onClick={demanderPermissionNotifications} aria-label="Notifications">
          <Bell className="h-[18px] w-[18px]" />
          {unread > 0 && (
            <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full border-2 border-sidebar bg-destructive px-1 text-[10px] font-bold text-destructive-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={12} className="flex w-[30rem] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-[22px] border-primary/10 p-0 shadow-pop">
        {vue === "preferences" ? (
          <>
            <div className="flex items-center gap-2 px-5 pb-2 pt-5">
              <button type="button" onClick={() => setVue("liste")} className={bouton} aria-label="Retour aux notifications">
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <h2 className="font-display text-[1.25rem] font-extrabold text-primary">Préférences d'alerte</h2>
            </div>
            <p className="px-6 pb-3 text-[13.5px] text-muted-foreground">Choisissez les notifications que vous voulez recevoir sur cet appareil.</p>
            <ul className="flex max-h-[24rem] flex-col gap-2.5 overflow-y-auto border-t border-primary/[0.08] px-4 py-4">
              {CATEGORIES_NOTIFICATION.map((c) => {
                const active = c.types.every((t) => !typesMasques.includes(t));
                const idLibelle = `pref-alerte-${c.cle}`;
                return (
                  <li key={c.cle} className="flex items-center gap-4 rounded-xl border border-[#E6EBF2] bg-[#F7F9FC] px-4 py-3.5">
                    <div className="min-w-0 flex-1">
                      <p id={idLibelle} className="text-[15px] font-semibold text-primary">{c.libelle}</p>
                      <p className="mt-0.5 text-[13px] text-muted-foreground">{c.description}</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-labelledby={idLibelle}
                      onClick={() => basculerCategorie(c.cle, !active)}
                      className={cn(
                        "relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 focus-visible:ring-offset-2",
                        active ? "bg-primary" : "bg-[#CBD5E1]",
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          "absolute top-[3px] size-5 rounded-full bg-white shadow-sm transition-[left]",
                          active ? "left-[23px]" : "left-[3px]",
                        )}
                      />
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-primary/[0.08] bg-[#FBFCFE] px-6 py-3.5 text-[14px] font-semibold">
              <button type="button" onClick={toutActiver} disabled={typesMasques.length === 0} className="text-muted-foreground hover:text-primary disabled:opacity-50">
                Tout cocher
              </button>
              <button type="button" onClick={() => setVue("liste")} className="text-primary hover:underline">
                Terminé
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
              <h2 className="flex items-baseline gap-1.5 font-display text-[1.3rem] font-extrabold text-primary">
                Notifications
                <span className="text-[13px] font-medium text-muted-foreground">
                  · {unread} non lue{unread > 1 ? "s" : ""}
                </span>
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => markRead(affichees.filter((n) => !n.lu).map((n) => n.id))}
                  disabled={unread === 0}
                  className="flex h-9 items-center gap-2 rounded-lg px-2.5 text-[14px] font-semibold text-primary hover:bg-[#F5F8FD] disabled:opacity-45"
                >
                  <CheckCheck className="size-4" aria-hidden="true" />
                  Tout lire
                </button>
                <button
                  type="button"
                  onClick={() => setVue("preferences")}
                  className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-[#F5F8FD] hover:text-primary"
                  aria-label="Préférences d'alerte"
                  title="Préférences d'alerte"
                >
                  <SlidersHorizontal className="size-4" aria-hidden="true" />
                  {typesMasques.length > 0 && <span className="sr-only">(filtre actif)</span>}
                </button>
              </div>
            </div>
            <div className="flex items-center justify-between gap-3 px-6 pb-4">
              <div className="inline-flex rounded-xl border border-primary/[0.08] bg-[#F4F7FB] p-1" role="group" aria-label="Filtrer les notifications">
                {([["toutes", "Toutes", affichees.length], ["non_lues", "Non lues", unread]] as const).map(([valeur, libelle, nombre]) => (
                  <button
                    key={valeur}
                    type="button"
                    aria-pressed={filtre === valeur}
                    onClick={() => setFiltre(valeur)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-[14px] font-semibold text-muted-foreground transition-colors",
                      filtre === valeur && "bg-card text-primary shadow-sm",
                    )}
                  >
                    {libelle}
                    <span className={cn("text-[12.5px] font-semibold", valeur === "non_lues" ? "text-[#2563EB]" : "text-muted-foreground")}>{nombre}</span>
                  </button>
                ))}
              </div>
              <button type="button" onClick={() => effacerLues()} disabled={nbLues === 0} className="text-[13.5px] font-semibold text-muted-foreground hover:text-primary disabled:opacity-45">
                Effacer les lues
              </button>
            </div>

            <div className="max-h-[26rem] overflow-y-auto border-t border-primary/[0.08]">
              {groupes.length === 0 && (
                <p className="px-6 py-10 text-center text-sm text-muted-foreground">
                  {filtre === "non_lues" ? "Aucune notification non lue." : "Aucune notification."}
                </p>
              )}
              {groupes.map((g) => (
                <section key={g.titre} aria-label={g.titre}>
                  <h3 className="sticky top-0 z-10 border-b border-primary/[0.06] bg-[#F6F8FB] px-6 py-2 text-[13px] font-semibold text-muted-foreground">{g.titre}</h3>
                  {g.items.map((n) => {
                    const { icone: Icone } = visuelNotification(n.type, n.lien);
                    const meta = contexte(n);
                    return (
                      <article
                        key={n.id}
                        className={cn(
                          "group relative flex gap-3.5 border-b border-primary/[0.06] px-6 py-4 transition-colors",
                          n.lu ? "bg-card hover:bg-[#FAFBFD]" : "bg-[#F3F7FE]",
                        )}
                      >
                        <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl border", TUILE_PAR_TYPE[n.type] ?? TUILE_NEUTRE)} aria-hidden="true">
                          <Icone className="size-[18px]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-h-8 items-start gap-2">
                            <p className="flex min-w-0 flex-1 items-center gap-2 pt-1 text-[15px] font-bold leading-snug text-primary">
                              <span className="truncate">{n.titre}</span>
                              {!n.lu && <span className="size-2 shrink-0 rounded-full bg-[#2563EB]" aria-label="Non lue" />}
                            </p>
                            <span className="shrink-0 pt-1 text-[12.5px] text-muted-foreground group-focus-within:hidden group-hover:hidden">{heureNotification(n.creeLe)}</span>
                            <div className="hidden shrink-0 items-center gap-1.5 group-focus-within:flex group-hover:flex">
                              {n.lu ? (
                                <button type="button" onClick={() => markUnread([n.id])} className={bouton} aria-label="Marquer comme non lu" title="Marquer comme non lu">
                                  <RotateCcw className="size-[15px]" aria-hidden="true" />
                                </button>
                              ) : (
                                <button type="button" onClick={() => markRead([n.id])} className={bouton} aria-label="Marquer comme lu" title="Marquer comme lu">
                                  <Check className="size-[15px]" aria-hidden="true" />
                                </button>
                              )}
                              <button type="button" onClick={() => void demanderConfirmation({ titre: "Supprimer cette notification ?", message: n.titre ? `« ${n.titre} » sera retirée de vos notifications.` : "La notification sera retirée de vos notifications." }).then((ok) => { if (ok) supprimer(n.id); })} className={bouton} aria-label="Supprimer la notification" title="Supprimer">
                                <X className="size-[15px]" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          {n.corps && <p className="mt-0.5 line-clamp-2 text-[14px] leading-snug text-[#3B4A5E]">{n.corps}</p>}
                          <div className="mt-1.5 flex items-center justify-between gap-3">
                            <p className="min-w-0 truncate text-[13px] text-muted-foreground/90">{meta}</p>
                            {n.lien && (
                              <button
                                type="button"
                                onClick={() => ouvrir(n)}
                                className="hidden shrink-0 items-center gap-1 text-[13.5px] font-semibold text-[#2563EB] hover:underline group-focus-within:inline-flex group-hover:inline-flex"
                              >
                                Ouvrir
                                <ArrowRight className="size-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>
              ))}
            </div>

            <div className="flex items-center justify-between border-t border-primary/[0.08] bg-[#FBFCFE] px-6 py-3.5 text-[14.5px] font-semibold">
              <p className="text-[13.5px] font-medium text-muted-foreground" aria-live="polite">
                {affichees.length} alerte{affichees.length > 1 ? "s" : ""} affichée{affichees.length > 1 ? "s" : ""}
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  navigate("/taches");
                }}
                className="flex items-center gap-2 text-primary hover:underline"
              >
                Voir mes tâches
                <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
