import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { Download, LayoutGrid, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_GROUPS, isRouteActive } from "@/components/layout/sidebar/navigation";
import "./tapis.css";

/**
 * En-tête des modules : « la capsule de commande » (maquette P, section 18, choisie le 2026-12-19).
 * Une capsule réunit l'icône du module, le titre, la recherche, les filtres et les actions ; elle reste en haut quand
 * on fait défiler la page. Dessous, le ruban : chaque total compté est un segment dont la longueur suit le nombre
 * (hachuré à zéro), et les montants s'affichent en grand à droite.
 */
export type TotalEntete = {
  cle: string;
  valeur: ReactNode;
  libelle: string;
  /** Un total à surveiller (en retard, à saisir) : segment corail, le libellé dit pourquoi. */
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
  /** Le titre en texte (quand le titre est un menu). */
  titreReplie?: string;
  /** Phrase d'explication : lue par les lecteurs d'écran, plus affichée (maquette P). */
  phrase?: ReactNode;
  /** Ligne sous le titre, dans la capsule (code de société, rubrique). */
  surtitre?: ReactNode;
  totaux?: TotalEntete[];
  /** Nom accessible du ruban. */
  libelleTotaux?: string;
  /** Les totaux sont des onglets : la zone qu'ils commandent. */
  onglets?: { controle: string };
  outils?: ReactNode;
  actions?: ReactNode;
  /** Les onglets du module : une seconde ligne dans la même capsule, jamais posée dessous. */
  rangee?: ReactNode;
  /** La capsule ne colle pas en haut (page courte, ou rangée déjà collante ailleurs). */
  fixe?: boolean;
  dataTour?: string;
  /** Repères de la visite guidée posés sur les totaux et sur les outils. */
  tours?: { totaux?: string; outils?: string; actions?: string };
  className?: string;
  /** Les données arrivent : les totaux gardent leur place (valeur d'attente), pour que rien ne saute à l'arrivée des chiffres. */
  chargement?: boolean;
  /** En-tête court : ruban resserré. */
  leger?: boolean;
};

const mouvementReduit = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

function mener(id: string) {
  requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ behavior: mouvementReduit() ? "auto" : "smooth", block: "start" }));
}

/** L'icône du module de la page, celle du menu. */
function iconeModule(): LucideIcon {
  const chemin = typeof window === "undefined" ? "/" : window.location.pathname;
  let trouve: { to: string; icon: LucideIcon } | undefined;
  for (const g of NAV_GROUPS)
    for (const it of g.items)
      if (it.to && it.to !== "/" && isRouteActive(chemin, it.to) && (!trouve || it.to.length > trouve.to.length)) trouve = { to: it.to, icon: it.icon };
  return trouve?.icon ?? LayoutGrid;
}

/** Couleurs des segments, dans l'ordre ; l'alerte passe en corail. */
const TEINTES = ["#7389f5", "#56c2d6", "#5fc79a", "#b18cf2", "#e3b75e"];
const CORAIL = "#ef7d66";

export function EnteteModule({ titre, phrase, surtitre, totaux = [], libelleTotaux = "Totaux", onglets, outils, actions, rangee, fixe, dataTour, tours, className, chargement, leger }: Props) {
  const sentinelle = useRef<HTMLDivElement>(null);
  const [replie, setReplie] = useState(false);
  const Icone = iconeModule();

  // La capsule s'assombrit quand elle colle en haut : la sentinelle posée juste au-dessus est sortie par le haut.
  useEffect(() => {
    const el = sentinelle.current;
    if (!el || fixe || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setReplie(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [fixe]);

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

  // Les totaux comptés font les segments ; les montants (texte déjà mis en forme) vont à droite, en grand.
  const comptes = totaux.filter((t) => typeof t.valeur === "number");
  const montants = totaux.filter((t) => typeof t.valeur !== "number");
  const somme = comptes.reduce((s, t) => s + Math.max(0, t.valeur as number), 0);

  const total = (t: TotalEntete) => {
    const n = typeof t.valeur === "number" ? t.valeur : null;
    const vide = !chargement && n === 0;
    const teinte = t.alerte ? CORAIL : TEINTES[comptes.indexOf(t) % TEINTES.length];
    const style = (n === null ? undefined : { "--em-teinte": teinte }) as CSSProperties | undefined;
    const corps = (
      <>
        {n !== null && <span className="em-seg__barre" aria-hidden="true" />}
        <b aria-hidden={chargement || undefined}>{chargement ? "–" : t.valeur}</b>
        <small>{t.libelle}</small>
      </>
    );
    const classe = cn(n === null ? "em-total em-montant" : "em-total em-seg", t.alerte && "is-alerte", t.actif && "is-actif", vide && "is-vide", chargement && "is-attente");
    if (chargement || (!t.onChoisir && !t.vers))
      return (
        <span className={classe} style={style}>
          {corps}
        </span>
      );
    return (
      <button
        type="button"
        id={t.id}
        className={classe}
        style={style}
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

  const pousse = (t: TotalEntete) => (typeof t.valeur === "number" ? ({ flexGrow: chargement || !somme ? 1 : Math.max(0, t.valeur) } as CSSProperties) : undefined);
  const ligne = (liste: TotalEntete[], classe: string) =>
    onglets ? (
      <div className={classe} role={chargement ? undefined : "tablist"} aria-label={libelleTotaux}>
        {liste.map((t) => (
          <span key={t.cle} className="em-ruban__case" style={pousse(t)}>
            {total(t)}
          </span>
        ))}
      </div>
    ) : (
      <ul className={classe} aria-label={libelleTotaux}>
        {liste.map((t) => (
          <li key={t.cle} className="em-ruban__case" style={pousse(t)}>
            {total(t)}
          </li>
        ))}
      </ul>
    );

  return (
    <>
      <div ref={sentinelle} className="em-sentinelle" aria-hidden="true" />
      <header className={cn("em", leger && "is-leger", fixe && "is-fixe", replie && "is-replie", className)} data-tour={dataTour}>
        <span className="em__icone" aria-hidden="true">
          <Icone />
        </span>
        <div className="em__texte">
          <h1>{titre}</h1>
          {surtitre && <span className="em__surtitre">{surtitre}</span>}
          {phrase && <p className="sr-only">{phrase}</p>}
        </div>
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
        {rangee && <div className="em-rangee">{rangee}</div>}
      </header>
      {totaux.length > 0 && (
        <section className={cn("em-ruban", leger && "is-leger", !comptes.length && "sans-segments")} aria-busy={chargement || undefined} data-tour={tours?.totaux}>
          {comptes.length > 0 && ligne(comptes, "em-compte")}
          {montants.length > 0 && ligne(montants, "em-montants")}
        </section>
      )}
    </>
  );
}

/** Bouton d'export : « Exporter en Excel ». */
export function ExportDouble({ onExporter, desactive }: { onExporter: (format: "xlsx") => void; desactive?: boolean }) {
  return (
    <button type="button" className="em-b" disabled={desactive} onClick={() => onExporter("xlsx")}>
      <Download aria-hidden="true" />
      Exporter en Excel
    </button>
  );
}
