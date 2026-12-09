import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { usePermissions } from "@/hooks/usePermissions";
import { useAuth } from "@/store/auth";
import { useSocietes } from "@/store/data";
import { useUi } from "@/store/ui";
import { useNavigationGroups } from "../sidebar/useNavigationGroups";
import { moduleDuChemin, piocher, type CartePiochee } from "../shell/pioche";
import { OutilsCasier } from "./OutilsCasier";
import { cibleRetour } from "./retour";
import "./casier.css";

/**
 * Barre des modules « casier de tri » (docs/casier-de-tri.md). À gauche la poignée du tiroir (le Sommaire) et le porte-étiquette :
 * le chemin (Accueil, et le retour à la liste sur une page de détail) dans le cadre, le module ouvert sur l'étiquette. Au centre le
 * ruban d'étiqueteuse pour piocher un module ou un client (« / »). À droite les outils : société active, aide, courrier, compte.
 */
export function BarreCasier() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const espaceSociete = useAuth((s) => s.session?.poste === "societe_employe");
  const ouvrirSommaire = useUi((s) => s.setSommaireOpen);
  const precedente = useUi((s) => s.pagePrecedente);
  const groupes = useNavigationGroups();
  const courant = useMemo(() => moduleDuChemin(groupes, pathname), [groupes, pathname]);

  // Page de détail d'une section : le cadre propose le retour à la liste (ou à la page de la même section d'où l'on vient).
  const retour = cibleRetour(pathname, search, precedente);

  return (
    <header className="cs-barre no-print">
      <button
        type="button"
        className="cs-poignee"
        // Cabinet : l'accueil montre déjà tous les modules, la poignée y ramène. Compte de société : elle ouvre le Sommaire.
        onClick={() => (espaceSociete ? ouvrirSommaire(true) : navigate("/"))}
        aria-keyshortcuts="Escape"
        title={espaceSociete ? "Sommaire : tous les modules (Échap)" : "Accueil : tous les modules (Échap)"}
        aria-label={espaceSociete ? "Sommaire" : "Tous les modules"}
      >
        <span aria-hidden="true" />
      </button>
      <nav className="cs-porte" aria-label="Fil d'Ariane">
        <Link to="/" className="cs-porte__lien" title="Revenir à l'accueil" aria-label="Accueil">
          <span aria-hidden="true">⌂</span>
          <span>Accueil</span>
        </Link>
        {retour && (
          <Link to={retour} className="cs-porte__lien" title="Retour à la liste" aria-label="Retour">
            <span aria-hidden="true">‹</span>
            <span>Retour</span>
          </Link>
        )}
        <b className="cs-porte__etiquette" aria-current="page">
          {courant.libelle}
        </b>
      </nav>
      <Ruban />
      <OutilsCasier />
    </header>
  );
}

/** Le ruban d'étiqueteuse : « / » le rejoint de n'importe où ; flèches pour choisir, Entrée pour ouvrir, Échap pour vider. */
function Ruban() {
  const navigate = useNavigate();
  const groupes = useNavigationGroups();
  const societes = useSocietes();
  const { canSeeSociete, lectureSeule } = usePermissions();
  const [saisie, setSaisie] = useState("");
  const [actif, setActif] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const idListe = useId();
  const idAide = useId();

  const visibles = useMemo(() => (lectureSeule ? [] : societes.filter((s) => canSeeSociete(s.id))), [societes, canSeeSociete, lectureSeule]);
  const cartes = useMemo(() => piocher(groupes, visibles, saisie), [groupes, visibles, saisie]);
  const ouvert = saisie.trim().length > 0;

  useEffect(() => setActif(0), [saisie]);

  useEffect(() => {
    const surTouche = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
      const cible = e.target as HTMLElement | null;
      if (cible?.closest("input, textarea, select, [contenteditable='true'], [role='dialog'], [role='menu']")) return;
      if (useUi.getState().sommaireOpen || useUi.getState().paletteOpen) return;
      e.preventDefault();
      champ.current?.focus();
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  const prendre = (carte: CartePiochee | undefined) => {
    if (!carte) return;
    setSaisie("");
    champ.current?.blur();
    navigate(carte.to);
  };

  const surTouche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" && cartes.length) {
      e.preventDefault();
      setActif((i) => (i + 1) % cartes.length);
    } else if (e.key === "ArrowUp" && cartes.length) {
      e.preventDefault();
      setActif((i) => (i - 1 + cartes.length) % cartes.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      prendre(cartes[actif]);
    } else if (e.key === "Escape") {
      // Échap vide le ruban ; depuis le champ, il n'ouvre pas le Sommaire.
      e.preventDefault();
      setSaisie("");
      e.currentTarget.blur();
    }
  };

  return (
    <div className="cs-ruban">
      <label className="sr-only" htmlFor={`${idListe}-champ`}>
        Piocher un module ou un dossier client
      </label>
      <input
        id={`${idListe}-champ`}
        ref={champ}
        type="search"
        role="combobox"
        value={saisie}
        onChange={(e) => setSaisie(e.target.value)}
        onKeyDown={surTouche}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.contains(e.relatedTarget as Node | null)) setSaisie("");
        }}
        placeholder="Piocher un module ou un client"
        autoComplete="off"
        spellCheck={false}
        aria-expanded={ouvert}
        aria-controls={idListe}
        aria-describedby={idAide}
        aria-activedescendant={ouvert && cartes[actif] ? `${idListe}-${actif}` : undefined}
        aria-keyshortcuts="/"
      />
      <kbd aria-hidden="true">/</kbd>
      <span id={idAide} className="sr-only">
        Flèches pour choisir, Entrée pour ouvrir, Échap pour fermer.
      </span>
      {ouvert &&
        (cartes.length > 0 ? (
          <ul id={idListe} role="listbox" aria-label="Cartes piochées" className="cs-ruban__tirage">
            {cartes.map((c, i) => (
              <li key={c.id} id={`${idListe}-${i}`} role="option" aria-selected={i === actif} onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActif(i)} onClick={() => prendre(c)}>
                <b>{c.libelle}</b>
                <small>{c.detail}</small>
              </li>
            ))}
          </ul>
        ) : (
          <p id={idListe} role="status" className="cs-ruban__vide">
            Rien ne correspond à « {saisie.trim()} ». Essayez le nom d'un module ou d'un client.
          </p>
        ))}
    </div>
  );
}
