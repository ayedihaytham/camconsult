import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Download } from "lucide-react";
import { cn } from "@/lib/utils";
import "./tapis.css";

/**
 * En-tête des modules : « la ligne de compte » (prototypes/zc-entetes.html, proposition 1, choisie le 2026-12-11).
 * Le titre et sa phrase à gauche, les totaux en ligne de registre à droite ; dessous, une seule rangée d'outils (recherche,
 * filtres) et d'actions. Quand on fait défiler la page, cette rangée reste en haut et le titre s'y replie.
 */
export type TotalEntete = {
  cle: string;
  valeur: ReactNode;
  libelle: string;
  /** Un total à surveiller (en retard, à saisir) : chiffre en rouge, le libellé dit pourquoi. */
  alerte?: boolean;
  /** Filtre ou onglet : choisi ou non (bouton à bascule). Sans valeur, le total est un simple lien. */
  actif?: boolean;
  /** Un clic choisit ce total (filtre, onglet). */
  onChoisir?: () => void;
  /** Un clic mène à la rangée portant cet id (après onChoisir s'il y en a un). */
  vers?: string;
  /** Id du bouton (onglets : la zone affichée s'y rattache par aria-labelledby). */
  id?: string;
};

type Props = {
  titre: ReactNode;
  /** Le titre en texte, pour la rangée repliée (quand le titre est un menu). */
  titreReplie?: string;
  phrase?: ReactNode;
  /** Ligne au-dessus du titre (code de société, rubrique). */
  surtitre?: ReactNode;
  totaux?: TotalEntete[];
  /** Nom accessible de la ligne de totaux. */
  libelleTotaux?: string;
  /** Les totaux sont des onglets : la zone qu'ils commandent. */
  onglets?: { controle: string };
  outils?: ReactNode;
  actions?: ReactNode;
  /** Pas de repli (page courte, ou rangée déjà collante ailleurs). */
  fixe?: boolean;
  dataTour?: string;
  /** Repères de la visite guidée posés sur les totaux et sur les outils. */
  tours?: { totaux?: string; outils?: string; actions?: string };
  className?: string;
  /** Les données arrivent : les totaux gardent leur place (valeur d'attente), pour que rien ne saute à l'arrivée des chiffres. */
  chargement?: boolean;
  /** En-tête court (section 11, « plus léger ») : titre réduit suivi du surtitre, sans phrase, totaux en puces. */
  leger?: boolean;
};

const mouvementReduit = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function mener(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: mouvementReduit() ? "auto" : "smooth", block: "start" }));
}

export function EnteteModule({ titre, titreReplie, phrase, surtitre, totaux = [], libelleTotaux = "Totaux", onglets, outils, actions, fixe, dataTour, tours, className, chargement, leger }: Props) {
  const sentinelle = useRef<HTMLDivElement>(null);
  const [replie, setReplie] = useState(false);
  const barre = Boolean(outils || actions);

  // La rangée se replie quand la sentinelle posée juste au-dessus sort par le haut.
  useEffect(() => {
    const el = sentinelle.current;
    if (!el || fixe || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setReplie(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [fixe, barre]);

  const choisir = (t: TotalEntete) => {
    t.onChoisir?.();
    if (t.vers) mener(t.vers);
  };
  const actifs = totaux.filter((t) => t.onChoisir || t.vers);
  const flecher = (e: KeyboardEvent<HTMLButtonElement>, t: TotalEntete) => {
    if (!onglets || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const i = actifs.indexOf(t);
    const j = e.key === "Home" ? 0 : e.key === "End" ? actifs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + actifs.length) % actifs.length;
    choisir(actifs[j]);
    if (actifs[j].id) document.getElementById(actifs[j].id!)?.focus();
  };

  const total = (t: TotalEntete) => {
    if (chargement)
      return (
        <span className="em-total is-attente">
          <b aria-hidden="true">–</b>
          <small>{t.libelle}</small>
        </span>
      );
    const corps = (
      <>
        <b>{t.valeur}</b>
        <small>{t.libelle}</small>
      </>
    );
    const classe = cn("em-total", t.alerte && "is-alerte", t.actif && "is-actif");
    if (!t.onChoisir && !t.vers) return <span className={classe}>{corps}</span>;
    return (
      <button
        type="button"
        id={t.id}
        className={classe}
        {...(onglets
          ? { role: "tab", "aria-selected": Boolean(t.actif), "aria-controls": onglets.controle, tabIndex: t.actif ? 0 : -1 }
          : t.actif !== undefined
            ? { "aria-pressed": t.actif }
            : {})}
        onClick={() => choisir(t)}
        onKeyDown={(e) => flecher(e, t)}
      >
        {corps}
      </button>
    );
  };

  return (
    <>
      <header className={cn("em", leger && "is-leger", className)} data-tour={dataTour}>
        {leger ? (
          <div className="em__texte">
            <h1>{titre}</h1>
            {surtitre && <span className="em__surtitre">{surtitre}</span>}
          </div>
        ) : (
          <div className="em__texte">
            {surtitre && <span className="em__surtitre">{surtitre}</span>}
            <h1>{titre}</h1>
            {phrase && <p>{phrase}</p>}
          </div>
        )}
        {totaux.length > 0 &&
          (onglets ? (
            <div className="em-compte" role={chargement ? undefined : "tablist"} aria-label={libelleTotaux} aria-busy={chargement || undefined} data-tour={tours?.totaux}>
              {totaux.map((t) => (
                <span key={t.cle}>{total(t)}</span>
              ))}
            </div>
          ) : (
            <ul className="em-compte" aria-label={libelleTotaux} aria-busy={chargement || undefined} data-tour={tours?.totaux}>
              {totaux.map((t) => (
                <li key={t.cle}>{total(t)}</li>
              ))}
            </ul>
          ))}
      </header>
      {barre && (
        <>
          <div ref={sentinelle} className="em-sentinelle" aria-hidden="true" />
          <div className={cn("em-barre", fixe && "is-fixe", replie && "is-replie")}>
            {(titreReplie ?? (typeof titre === "string" ? titre : null)) && (
              <span className="em-barre__titre" aria-hidden="true">
                {titreReplie ?? titre}
              </span>
            )}
            {outils && (
              <div className="em-outils" role="search" data-tour={tours?.outils}>
                {outils}
              </div>
            )}
            {actions && (
              <div className="em-actions" data-tour={tours?.actions}>
                {actions}
              </div>
            )}
          </div>
        </>
      )}
    </>
  );
}

/** Bouton double d'export : « Exporter en Excel | CSV ». */
export function ExportDouble({ onExporter, desactive }: { onExporter: (format: "xlsx" | "csv") => void; desactive?: boolean }) {
  return (
    <span className="em-groupe" role="group" aria-label="Exporter">
      <button type="button" className="em-b" disabled={desactive} onClick={() => onExporter("xlsx")}>
        <Download aria-hidden="true" />
        Exporter en Excel
      </button>
      <button type="button" className="em-b" disabled={desactive} onClick={() => onExporter("csv")} aria-label="Exporter en CSV">
        CSV
      </button>
    </span>
  );
}
