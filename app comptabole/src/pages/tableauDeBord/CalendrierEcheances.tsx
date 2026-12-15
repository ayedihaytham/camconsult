import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { DashboardDeadline } from "@/lib/dashboard/dashboardData";
import { calendarDate, calendarDateKey, deadlineCalendarDays, shiftCalendarMonth } from "@/lib/dashboard/deadlineCalendar";
import { cn } from "@/lib/utils";

/**
 * Le calendrier des échéances (onglet Échéances d'app comptobole, vue du cabinet), dans le dessin de la table : le mois en grille,
 * le jour choisi et ses collectes à côté (dessous sur mobile), raccourcis vers la prochaine échéance et les retards. Mêmes règles
 * que le composant DeadlineCalendar d'app comptobole (dates civiles locales, semaines du lundi au dimanche, clavier).
 */
const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const dateLongue = (d: Date) => d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const ETAT: Record<DashboardDeadline["bucket"], string> = { overdue: "is-retard", today: "is-action", week: "is-suivi", later: "is-calme" };
const collectes = (n: number) => `${n} collecte${n > 1 ? "s" : ""}`;

export function CalendrierEcheances({ echeances, now, aucune }: { echeances: DashboardDeadline[]; now: Date; aucune: string }) {
  const titreId = useId();
  const aujourdhui = calendarDateKey(now);
  const [choisi, setChoisi] = useState(aujourdhui);
  const [mois, setMois] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const grille = useRef<HTMLDivElement>(null);
  const focusDemande = useRef(false);

  const parJour = useMemo(() => {
    const m = new Map<string, DashboardDeadline[]>();
    for (const e of echeances) m.set(e.echeance, [...(m.get(e.echeance) ?? []), e]);
    return m;
  }, [echeances]);
  const jours = deadlineCalendarDays(mois);
  const duJour = parJour.get(choisi) ?? [];
  const cleMois = calendarDateKey(mois).slice(0, 7);
  const nMois = echeances.filter((e) => e.echeance.startsWith(cleMois)).length;
  const triees = [...echeances].sort((a, b) => a.echeance.localeCompare(b.echeance));
  const prochaine = triees.find((e) => e.echeance >= aujourdhui);
  const retards = triees.filter((e) => e.echeance < aujourdhui);

  useEffect(() => {
    if (!focusDemande.current) return;
    grille.current?.querySelector<HTMLButtonElement>(`[data-date="${choisi}"]`)?.focus();
    focusDemande.current = false;
  }, [choisi, mois]);

  const choisir = (cle: string, focus = false) => {
    const d = calendarDate(cle);
    focusDemande.current = focus;
    setChoisi(cle);
    setMois(new Date(d.getFullYear(), d.getMonth(), 1));
  };
  const changerMois = (n: number) => choisir(calendarDateKey(shiftCalendarMonth(calendarDate(choisi), n)));
  const clavier = (e: KeyboardEvent<HTMLButtonElement>, d: Date) => {
    const pas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -((d.getDay() + 6) % 7), End: 6 - ((d.getDay() + 6) % 7) };
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      choisir(calendarDateKey(shiftCalendarMonth(d, e.key === "PageUp" ? -1 : 1)), true);
    } else if (e.key in pas) {
      e.preventDefault();
      choisir(calendarDateKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + pas[e.key])), true);
    }
  };

  return (
    <div className="tdb-cal">
      <section className="tdb-cal__mois" aria-labelledby={titreId}>
        <header className="tdb-cal__tete">
          <div>
            <h3 id={titreId} aria-live="polite">{mois.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}</h3>
            <p>{nMois} échéance{nMois > 1 ? "s" : ""} ce mois</p>
          </div>
          <div className="tdb-cal__nav">
            <button type="button" aria-label="Mois précédent" onClick={() => changerMois(-1)}><ChevronLeft aria-hidden="true" /></button>
            <button type="button" className="is-texte" onClick={() => choisir(aujourdhui)}>Aujourd'hui</button>
            <button type="button" aria-label="Mois suivant" onClick={() => changerMois(1)}><ChevronRight aria-hidden="true" /></button>
          </div>
        </header>
        <div className="tdb-cal__semaine" aria-hidden="true">
          {JOURS.map((j) => <span key={j}>{j}</span>)}
        </div>
        <div ref={grille} className="tdb-cal__grille" role="group" aria-label="Calendrier des échéances">
          {jours.map((j) => {
            const items = parJour.get(j.key) ?? [];
            const retard = items.length > 0 && j.key < aujourdhui;
            return (
              <button
                key={j.key}
                type="button"
                data-date={j.key}
                tabIndex={j.key === choisi ? 0 : -1}
                aria-label={`${dateLongue(j.date)}, ${items.length} échéance${items.length > 1 ? "s" : ""}`}
                aria-pressed={choisi === j.key}
                aria-current={aujourdhui === j.key ? "date" : undefined}
                className={cn("tdb-cal__jour", !j.inMonth && "is-dehors", choisi === j.key && "is-choisi", aujourdhui === j.key && "is-aujourdhui", retard && "is-retard")}
                onClick={() => choisir(j.key)}
                onKeyDown={(e) => clavier(e, j.date)}
              >
                <span className="tdb-cal__n">{j.date.getDate()}</span>
                {items.length > 0 && (
                  <>
                    <span className="tdb-cal__compte">{collectes(items.length)}</span>
                    <span className="tdb-cal__societe">{items[0].societeName}{items.length > 1 ? ` +${items.length - 1}` : ""}</span>
                    <i className="tdb-cal__point" aria-hidden="true" />
                  </>
                )}
              </button>
            );
          })}
        </div>
        <p className="tdb-cal__aide">Choisissez un jour pour voir ses collectes. Les flèches du clavier déplacent la sélection, Page préc. et Page suiv. changent de mois.</p>
      </section>

      <aside className="tdb-cal__jourchoisi" aria-labelledby={`${titreId}-jour`}>
        <div>
          <h3 id={`${titreId}-jour`}>{dateLongue(calendarDate(choisi))}</h3>
          <p aria-live="polite">{collectes(duJour.length)} à cette date</p>
        </div>
        {duJour.length > 0 ? (
          <ul className="tdb-cal__collectes">
            {duJour.map((e) => (
              <li key={e.id}>
                <Link to={e.route}>
                  <b>{e.societeName}</b>
                  <small>Collecte {e.periode}</small>
                  <span className={cn("tt-etat", ETAT[e.bucket])}>{e.statut === "transmis" ? "Déjà transmise · à examiner" : e.badge}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="tdb-cal__vide">{echeances.length === 0 ? aucune : "Aucune collecte à cette date."}</p>
        )}
        {(prochaine || retards.length > 0) && (
          <div className="tdb-cal__raccourcis">
            {prochaine && (
              <button type="button" onClick={() => choisir(prochaine.echeance)}>
                Prochaine échéance : {calendarDate(prochaine.echeance).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}
                <ChevronRight aria-hidden="true" />
              </button>
            )}
            {retards.length > 0 && (
              <button type="button" className="is-retard" onClick={() => choisir(retards[0].echeance)}>
                {retards.length} échéance{retards.length > 1 ? "s" : ""} en retard
                <ChevronRight aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
