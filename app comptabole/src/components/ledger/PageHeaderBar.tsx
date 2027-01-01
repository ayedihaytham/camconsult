import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { useInRouterContext, useLocation } from "react-router-dom";
import { BandeExercice, estModuleCollectes } from "@/components/layout/BandeExercice";
import { useUi } from "@/store/ui";
import { Plus } from "lucide-react";
import { SqueletteOr } from "./Chargement";
import { cn } from "@/lib/utils";
import type { LedgerCompactMetric } from "./LedgerCompactHeader";
import "./page-head.css";

/** Vrai quand la fenêtre est assez large pour la barre du haut complète (les boutons d'action y sont rendus à partir de lg). */
function useBarreComplete() {
  const lire = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(min-width: 1024px)").matches;
  const [complete, setComplete] = useState(lire);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const mql = window.matchMedia("(min-width: 1024px)");
    const suivre = () => setComplete(mql.matches);
    suivre();
    mql.addEventListener("change", suivre);
    return () => mql.removeEventListener("change", suivre);
  }, []);
  return complete;
}

/**
 * En-tête commun des pages de module : le titre est celui de la barre du haut (fil d'Ariane), la description et les boutons d'action
 * se placent dans cette barre ; les chiffres forment une rangée discrète en haut de la page (cliquables quand ils filtrent).
 * Sur petit écran, la barre du haut n'a pas de place : les boutons restent dans la page.
 */
const TON = { default: "text-primary", success: "text-success", warning: "text-warning", destructive: "text-destructive" } as const;

/** « MERCREDI 11 NOVEMBRE » : la ligne qui coiffe chaque en-tête de page dans la maquette. */
function dateDuJour(): string {
  return new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/** « Vendredi 20 Novembre 2026 » : la date complète de la présentation « cartes ». */
function dateCompleteDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}

export function PageHeaderBar({
  title,
  description,
  metrics = [],
  actions,
  action,
  titleId,
  className,
  actionsSurPetitEcran = true,
  eyebrow,
  eyebrowSuite,
  visibleTitle,
  titreSuite,
  tourTarget,
  pied,
  complement,
  haut,
  presentation = "standard",
  avatar,
  exerciceSocieteId,
  exercice = false,
}: {
  title: string;
  description?: ReactNode;
  metrics?: LedgerCompactMetric[];
  /** Plusieurs boutons libres ; tous sont rendus en contour dans la barre du haut. */
  actions?: ReactNode;
  /** Bouton principal (or) de la page. */
  action?: { label: string; onClick: () => void };
  titleId?: string;
  className?: string;
  /** Faux : sur petit écran les boutons ne sont pas répétés dans la page (la page a déjà son bouton flottant). */
  actionsSurPetitEcran?: boolean;
  /** Petite ligne au-dessus du titre (ex. la date) ; `false` : aucune ligne. */
  eyebrow?: ReactNode;
  /** Titre affiché si différent du titre du document (ex. « Bonjour Mohamed » pour la page « Tableau de bord du cabinet »). */
  visibleTitle?: string;
  /** Informations ajoutées après la date, séparées par « · » (ex. code de la société). */
  eyebrowSuite?: ReactNode;
  /** Élément posé à droite du titre (ex. sélecteur de société). */
  titreSuite?: ReactNode;
  /** Repère de la visite guidée posé sur l'en-tête. */
  tourTarget?: string;
  /** Rangée collée au bas du bandeau. Par défaut : l'exercice et le circuit des collectes. Fournie ou par défaut, la rangée globale du haut s'efface. `null` : aucune rangée. */
  pied?: ReactNode;
  /** Rangée sous le titre, avant celle de l'exercice : état, échéance, actions propres à la page (ex. une collecte). */
  complement?: ReactNode;
  /** Rangée tout en haut du bandeau, séparée par un filet (ex. bouton retour et fil d'Ariane). */
  haut?: ReactNode;
  /** « cartes » : chiffres en cartes encadrées (icône en haut à droite, unité), date complète en or et rangée d'exercice en pilules. */
  presentation?: "standard" | "cartes";
  /** Pastille posée à gauche du bloc titre (ex. initiales de la société). */
  avatar?: ReactNode;
  /** Société dont la rangée d'exercice compte les collectes ; par défaut, la société active. */
  exerciceSocieteId?: string | null;
  /** Rangée d'exercice (mois et circuit des collectes) en pied du bandeau : réservée à Collectes de pièces. */
  exercice?: boolean;
}) {
  const cartes = presentation === "cartes";
  const barreComplete = useBarreComplete();
  // Hors application (tests, aperçus), pas de rangée d'exercice : elle a besoin du routeur.
  const dansRouteur = useInRouterContext();
  const avecExercice = dansRouteur && pied === undefined && exercice;
  // Le bandeau a sa propre rangée du bas (l'exercice, ou celle fournie par la page) : la rangée globale du haut s'efface.
  const rangeeDuBas = dansRouteur && pied !== null;
  const ajusterBandeau = useUi((s) => s.ajusterBandeauIntegre);
  // Avant l'affichage : la rangée globale du haut disparaît dès le premier rendu de la page (pas de saut).
  useLayoutEffect(() => {
    if (!rangeeDuBas) return;
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [rangeeDuBas, ajusterBandeau]);
  const boutons = actions ?? (action && (
    <button
      data-tour="page-primary-action"
      type="button"
      onClick={action.onClick}
      aria-label={action.label}
      className="flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-[13.5px] font-bold text-accent-foreground transition-colors hover:bg-accent/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
    >
      <Plus className="size-4" aria-hidden="true" />
      <span>{action.label}</span>
    </button>
  ));
  return (
    <header className={cn("page-head", cartes && "page-head--cartes", className)} aria-labelledby={titleId} {...(tourTarget ? { "data-tour": tourTarget } : {})}>
      {haut && <div className="page-head-haut">{haut}</div>}
      <div className="page-head-main">
        <div className="page-head-id" data-tour="page-identity">
          {eyebrow !== false && (
            <p className="page-head-eyebrow">
              {eyebrow ?? (cartes ? dateCompleteDuJour() : dateDuJour())}
              {eyebrowSuite && (
                <>
                  <span className="page-head-eyebrow__sep" aria-hidden="true">·</span>
                  <span className="page-head-eyebrow__suite">{eyebrowSuite}</span>
                </>
              )}
            </p>
          )}
          <h1 id={titleId} className="sr-only">{title}</h1>
          {titreSuite || avatar ? (
            <div className="page-head-titre-ligne">
              {/* Initiales sur la même ligne que le nom, centrées sur lui. */}
              {avatar && <div className="page-head-avatar" aria-hidden="true">{avatar}</div>}
              <div className="page-head-title" aria-hidden="true">{visibleTitle ?? title}</div>
              {titreSuite}
            </div>
          ) : (
            <div className="page-head-title" aria-hidden="true">{visibleTitle ?? title}</div>
          )}
          {description && <p className="page-head-desc">{description}</p>}
        </div>
      {metrics.length > 0 && cartes && (
          <dl className="page-head-cartes" style={{ "--nb-cartes": metrics.length } as React.CSSProperties}>
            {metrics.map((m) => {
              const interactif = Boolean(m.onSelect);
              return (
                <div
                  key={m.label}
                  data-tone={m.tone ?? "default"}
                  className={cn("page-head-carte", interactif && "page-head-carte--interactive")}
                  {...(interactif
                    ? {
                        role: "button",
                        tabIndex: 0,
                        "aria-pressed": Boolean(m.active),
                        onClick: m.onSelect,
                        onKeyDown: (e: React.KeyboardEvent) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            m.onSelect?.();
                          }
                        },
                      }
                    : {})}
                >
                  <dt>
                    <span className="truncate">{m.label}</span>
                    {m.icon && <m.icon className="page-head-carte__icone" aria-hidden="true" />}
                  </dt>
                  <dd>
                    {m.loading ? (
                      <><span className="sr-only">Chargement</span><SqueletteOr className="inline-block h-6 w-12 align-middle" /></>
                    ) : (
                      <>
                        {m.value}
                        {m.unite && <small>{m.unite}</small>}
                      </>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      {metrics.length > 0 && !cartes && (
          <dl className="page-head-figs">
            {metrics.map((m) => {
              const interactif = Boolean(m.onSelect);
              return (
                <div
                  key={m.label}
                  data-tone={m.tone ?? "default"}
                  className={cn("page-head-fig", interactif && "page-head-fig--interactive")}
                  {...(interactif
                    ? {
                        role: "button",
                        tabIndex: 0,
                        "aria-pressed": Boolean(m.active),
                        onClick: m.onSelect,
                        onKeyDown: (e: React.KeyboardEvent) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            m.onSelect?.();
                          }
                        },
                      }
                    : {})}
                >
                  <dd className={cn(TON[m.tone ?? "default"], m.kind === "detail" && "page-head-fig__detail")}>
                    {m.icon && <m.icon className="mr-2 inline size-4 align-[-2px] opacity-70" aria-hidden="true" />}
                    {m.loading ? <><span className="sr-only">Chargement</span><SqueletteOr className="inline-block h-5 w-8 align-middle" /></> : m.value}
                  </dd>
                  <dt>{m.label}</dt>
                </div>
              );
            })}
          </dl>
        )}
        {boutons && (barreComplete || actionsSurPetitEcran) && (
          <div className="page-head-actions page-head-actions--bar no-print">{boutons}</div>
        )}
      </div>
      {complement && <div className="page-head-complement">{complement}</div>}
      {avecExercice ? <PiedExercice variante={cartes ? "pilules" : "standard"} societeId={exerciceSocieteId} /> : pied ? <div className="page-head-pied">{pied}</div> : null}
    </header>
  );
}

/** La rangée d'exercice du bandeau : seulement dans le module Collectes de pièces (rendue dans le routeur). */
function PiedExercice({ variante, societeId }: { variante: "pilules" | "standard"; societeId?: string | null }) {
  const { pathname } = useLocation();
  if (!estModuleCollectes(pathname)) return null;
  return (
    <div className="page-head-pied">
      <BandeExercice integree variante={variante} societeId={societeId} />
    </div>
  );
}
