import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import * as Dialog from "@radix-ui/react-dialog";
import { usePermissions } from "@/hooks/usePermissions";
import { useChoisirSociete } from "@/hooks/useSocieteActive";
import { cheminPourSociete } from "@/lib/societeContext";
import { cn } from "@/lib/utils";
import { useSocietes } from "@/store/data";
import { useUi } from "@/store/ui";
import { useNavigationGroups } from "./sidebar/useNavigationGroups";
import "./casier/casier.css";
import { parCodeClient } from "@/lib/societes/ordre";

interface Resultat {
  id: string;
  groupe: "Pages" | "Sociétés";
  libelle: string;
  detail?: string;
  ouvrir: () => void;
}

/** Minuscules sans accents : « societes » trouve « Sociétés ». */
export const normaliser = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Tous les mots saisis doivent se retrouver dans le texte ; un texte qui commence par la saisie passe devant. Null : pas de correspondance. */
export function correspond(texte: string, saisie: string): number | null {
  const t = normaliser(texte);
  const mots = normaliser(saisie).split(/\s+/).filter(Boolean);
  if (mots.length === 0) return 0;
  if (!mots.every((m) => t.includes(m))) return null;
  return t.startsWith(mots[0]) ? 0 : 1;
}

/** « Aller à… » (Ctrl K / ⌘ K), en fichier à tiroir du casier de tri (docs/casier-de-tri.md) : une page ou une société, au clavier. Les pages sont celles du menu du compte connecté ; une société choisie devient la société active. */
export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const groupes = useNavigationGroups();
  const societes = useSocietes();
  const { canSeeSociete, lectureSeule } = usePermissions();
  const choisir = useChoisirSociete();
  const [saisie, setSaisie] = useState("");
  const [actif, setActif] = useState(0);
  const liste = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useUi.getState().setPaletteOpen(!useUi.getState().paletteOpen);
      }
    };
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
  }, []);

  useEffect(() => {
    if (!open) {
      setSaisie("");
      setActif(0);
    }
  }, [open]);

  const resultats = useMemo<Resultat[]>(() => {
    // Palette fermée : rien à préparer (le tri des sociétés se refaisait à chaque navigation).
    if (!open) return [];
    const fermerEt = (fn: () => void) => () => {
      setOpen(false);
      fn();
    };
    const pages: Resultat[] = [];
    for (const g of groupes) {
      for (const item of g.items) {
        if (item.to) pages.push({ id: `p-${item.to}`, groupe: "Pages", libelle: item.label, detail: g.label, ouvrir: fermerEt(() => navigate(item.to!)) });
        for (const c of item.children ?? [])
          pages.push({ id: `p-${c.to}`, groupe: "Pages", libelle: c.label, detail: item.label, ouvrir: fermerEt(() => navigate(c.to)) });
      }
    }
    const lignes: Resultat[] = lectureSeule
      ? []
      : societes
          .filter((s) => canSeeSociete(s.id))
          .sort((a, b) => parCodeClient(a, b))
          .map((s) => ({
            id: `s-${s.id}`,
            groupe: "Sociétés" as const,
            libelle: s.raisonSociale,
            detail: s.code,
            ouvrir: fermerEt(() => {
              choisir(s.id);
              if (!cheminPourSociete(pathname, s.id)) navigate("/");
            }),
          }));
    const filtre = (items: Resultat[], max: number) =>
      items
        .map((r) => ({ r, rang: correspond(`${r.libelle} ${r.detail ?? ""}`, saisie) }))
        .filter((x): x is { r: Resultat; rang: number } => x.rang !== null)
        .sort((a, b) => a.rang - b.rang)
        .slice(0, max)
        .map((x) => x.r);
    const q = saisie.trim();
    return [...filtre(pages, q ? 8 : 12), ...filtre(lignes, q ? 8 : 5)];
    // choisir/canSeeSociete changent à chaque rendu : seules les données comptent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, groupes, societes, saisie, pathname, lectureSeule]);

  useEffect(() => {
    setActif(0);
  }, [saisie]);
  useEffect(() => {
    liste.current?.querySelector<HTMLElement>(`[data-index="${actif}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [actif]);

  function surTouche(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActif((i) => (resultats.length ? (i + 1) % resultats.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActif((i) => (resultats.length ? (i - 1 + resultats.length) % resultats.length : 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      resultats[actif]?.ouvrir();
    }
  }

  let dernierGroupe = "";
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="cs-palette-voile" />
        <Dialog.Content className="cs-palette-tiroir" aria-describedby="palette-aide" onInteractOutside={() => setOpen(false)}>
          <Dialog.Title className="sr-only">Aller à…</Dialog.Title>
          <Dialog.Description id="palette-aide" className="sr-only">
            Cherchez une page ou une société, puis validez avec Entrée.
          </Dialog.Description>
          <div className="cs-palette-face">
            <span className="cs-palette-poignee" aria-hidden="true" />
            <div className="cs-ruban cs-palette-ruban">
              <input
                autoFocus
                role="combobox"
                aria-expanded="true"
                aria-controls="palette-liste"
                aria-activedescendant={resultats[actif] ? `palette-opt-${actif}` : undefined}
                aria-label="Aller à"
                value={saisie}
                onChange={(e) => setSaisie(e.target.value)}
                onKeyDown={surTouche}
                placeholder="Une page, une société…"
                autoComplete="off"
                spellCheck={false}
              />
            </div>
          </div>
          <ul id="palette-liste" role="listbox" ref={liste} aria-label="Résultats" className="cs-palette-fiches">
            {resultats.length === 0 && (
              <li role="presentation" className="cs-palette-vide">
                Aucun résultat pour « {saisie.trim()} ». Essayez le nom d'un module ou d'une société.
              </li>
            )}
            {resultats.map((r, i) => {
              const intercalaire = r.groupe !== dernierGroupe;
              dernierGroupe = r.groupe;
              return (
                <li key={r.id} role="presentation">
                  {intercalaire && (
                    <p className="cs-palette-intercalaire" aria-hidden="true">
                      <span>{r.groupe}</span>
                    </p>
                  )}
                  <div
                    id={`palette-opt-${i}`}
                    role="option"
                    aria-selected={i === actif}
                    data-index={i}
                    onMouseMove={() => setActif(i)}
                    onClick={r.ouvrir}
                    className={cn("cs-palette-fiche", r.groupe === "Sociétés" && "is-societe")}
                  >
                    <b>{r.libelle}</b>
                    {r.detail && <small>{r.detail}</small>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="cs-palette-pied" aria-hidden="true">
            <span>
              <kbd>↑</kbd>
              <kbd>↓</kbd> choisir
            </span>
            <span>
              <kbd>Entrée</kbd> ouvrir
            </span>
            <span>
              <kbd>Échap</kbd> fermer
            </span>
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
