import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { MoreHorizontal, X, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import "./cartes.css";

/*
 * Les cartes posées sur la table (docs/cartes-table.md) : Sociétés (cartes de visite), Équipe (badges) et Messagerie (courrier).
 * Une carte s'ouvre en grand au-dessus de la table, se retourne entre ses faces, et se corrige là où on la lit.
 */

/** La carte ouverte en grand : fenêtre modale (focus piégé, Échap la repose), liseré de la couleur de la carte. */
export function GrandeCarte({
  ouverte,
  onFermer,
  titre,
  teinte,
  className,
  children,
}: {
  ouverte: boolean;
  onFermer: () => void;
  /** Nom accessible de la fenêtre. */
  titre: string;
  teinte?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={ouverte} onOpenChange={(o) => !o && onFermer()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ct-voile tt-jetons" />
        <DialogPrimitive.Content
          className={cn("ct-grande tt-jetons", className)}
          style={teinte ? ({ "--ct-teinte": teinte } as CSSProperties) : undefined}
          aria-describedby={undefined}
          // Échap pendant la correction d'un texte annule la correction ; la carte reste ouverte.
          onEscapeKeyDown={(e) => {
            if ((e.target as HTMLElement | null)?.closest?.(".ct-ed__champ, .mb-renommer, .mb-nouveau")) e.preventDefault();
          }}
        >
          <DialogPrimitive.Title className="sr-only">{titre}</DialogPrimitive.Title>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Le bouton qui repose la carte. */
export function ReposerCarte({ libelle }: { libelle: string }) {
  return (
    <DialogPrimitive.Close className="ct-fermer" aria-label={libelle}>
      <X aria-hidden="true" />
    </DialogPrimitive.Close>
  );
}

export interface Face {
  id: string;
  libelle: string;
  /** Nom court, montré sur téléphone pour que les faces tiennent sur une ligne. */
  court?: string;
}

/** Les faces d'une carte, en onglets ; la face choisie se retourne à l'écran. */
export function FacesCarte({
  faces,
  face,
  onFace,
  libelle,
}: {
  faces: Face[];
  face: string;
  onFace: (id: string) => void;
  libelle: string;
}) {
  return (
    <div className="ct-faces" role="tablist" aria-label={libelle}>
      {faces.map((f) => (
        <button
          key={f.id}
          type="button"
          role="tab"
          id={`ct-face-${f.id}`}
          aria-selected={face === f.id}
          aria-controls="ct-face"
          onClick={() => onFace(f.id)}
          aria-label={f.court ? f.libelle : undefined}
        >
          {f.court ? (
            <>
              <span className="ct-long">{f.libelle}</span>
              <span className="ct-court">{f.court}</span>
            </>
          ) : (
            f.libelle
          )}
        </button>
      ))}
    </div>
  );
}

/** Le contenu de la face choisie (rejoue l'animation de retournement à chaque changement). */
export function FaceCarte({ face, className, children }: { face: string; className?: string; children: ReactNode }) {
  return (
    <div key={face} id="ct-face" role="tabpanel" aria-labelledby={`ct-face-${face}`} className={cn("ct-face", className)}>
      {children}
    </div>
  );
}

/**
 * Un texte qui devient champ quand on clique dessus : on corrige la fiche là où on la lit. Il s'enregistre en sortant du champ ou avec
 * Entrée ; Échap annule. Sans droit de modifier, c'est un simple texte.
 */
export function TexteModifiable({
  valeur,
  onEnregistrer,
  libelle,
  vide = "À compléter",
  modifiable,
  className,
  type = "text",
  verifier,
}: {
  valeur: string;
  onEnregistrer: (v: string) => void | Promise<unknown>;
  libelle: string;
  vide?: string;
  modifiable: boolean;
  className?: string;
  type?: "text" | "email" | "tel";
  /** Renvoie un message si la valeur est refusée (la valeur n'est pas enregistrée). */
  verifier?: (v: string) => string | null;
}) {
  const [edition, setEdition] = useState(false);
  const [v, setV] = useState(valeur);
  const [erreur, setErreur] = useState<string | null>(null);
  const annule = useRef(false);
  useEffect(() => setV(valeur), [valeur]);

  if (!modifiable) return <span className={cn("ct-ed", !valeur && "is-vide", className)}>{valeur || vide}</span>;
  if (edition) {
    const finir = () => {
      if (annule.current) {
        annule.current = false;
        setV(valeur);
        setErreur(null);
        setEdition(false);
        return;
      }
      const propre = v.trim();
      const probleme = verifier?.(propre) ?? null;
      if (probleme) {
        setErreur(probleme);
        return;
      }
      setErreur(null);
      setEdition(false);
      if (propre !== valeur) void onEnregistrer(propre);
    };
    return (
      <span className="ct-ed__zone">
        <input
          className={cn("ct-ed__champ", className)}
          aria-label={libelle}
          aria-invalid={Boolean(erreur)}
          autoFocus
          type={type}
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={finir}
          onKeyDown={(e) => {
            if (e.key === "Enter") (e.target as HTMLInputElement).blur();
            if (e.key === "Escape") {
              e.stopPropagation();
              annule.current = true;
              (e.target as HTMLInputElement).blur();
            }
          }}
        />
        {erreur && (
          <span className="ct-ed__erreur" role="alert">
            {erreur}
          </span>
        )}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={cn("ct-ed", !valeur && "is-vide", className)}
      onClick={() => setEdition(true)}
      aria-label={`${libelle} : ${valeur || "vide"}, modifier`}
    >
      {valeur || vide}
    </button>
  );
}

export interface ActionCarte {
  libelle: string;
  icone: LucideIcon;
  onChoisir: () => void;
  rouge?: boolean;
}

/**
 * Les gestes d'une carte, montrés en boutons dans la barre (décision du 18/12/2026 : plus de menu « ⋯ » à ouvrir, pour la clarté).
 * Même liste qu'avant (dupliquer, mettre en sommeil, supprimer…) ; un geste rouge reste rouge.
 */
export function MenuCarte({ libelle, actions, sombre }: { libelle: string; actions: ActionCarte[]; sombre?: boolean }) {
  return <GestesVisibles libelle={libelle} gestes={actions} sombre={sombre} />;
}

export interface GesteVisible {
  libelle: string;
  icone: LucideIcon;
  onChoisir: () => void;
  rouge?: boolean;
  desactive?: boolean;
}

/** Une rangée de boutons clairs (icône et texte), qui passe à la ligne si la place manque. */
export function GestesVisibles({ libelle, gestes, sombre, className }: { libelle: string; gestes: GesteVisible[]; sombre?: boolean; className?: string }) {
  if (gestes.length === 0) return null;
  return (
    <div className={cn("ct-gestes", sombre && "is-sombre", className)} role="group" aria-label={libelle}>
      {gestes.map((g) => (
        <button key={g.libelle} type="button" className={cn("ct-geste", g.rouge && "is-rouge")} disabled={g.desactive} onClick={g.onChoisir}>
          <g.icone aria-hidden="true" />
          {g.libelle}
        </button>
      ))}
    </div>
  );
}

/**
 * Les gestes d'une carte rangés sous « ⋯ », à côté de la croix (Sociétés et Équipe, maquette validée le 29/12/2026) ;
 * le geste rouge est à part, en bas. L'en-tête de la carte porte alors la classe « is-points ».
 */
export function MenuPoints({ libelle, actions }: { libelle: string; actions: ActionCarte[] }) {
  // Le geste part une fois le menu refermé : la confirmation qu'il ouvre peut alors prendre le curseur (« Annuler »).
  const choisi = useRef<(() => void) | null>(null);
  if (actions.length === 0) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="ct-points" aria-label={libelle}>
        <MoreHorizontal aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="ct-points__liste tt-jetons"
        onCloseAutoFocus={(e) => {
          const geste = choisi.current;
          choisi.current = null;
          if (!geste) return;
          e.preventDefault();
          geste();
        }}
      >
        {actions.map((a) => (
          <DropdownMenuItem
            key={a.libelle}
            className={cn("ct-points__geste", a.rouge && "is-rouge")}
            onSelect={() => {
              choisi.current = a.onChoisir;
            }}
          >
            <a.icone aria-hidden="true" />
            {a.libelle}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Confirmation dans la carte même (pas de seconde fenêtre) : ce qui va se passer, et les deux réponses. */
export function ConfirmationCarte({
  titre,
  children,
  confirmer,
  onConfirmer,
  onAnnuler,
  occupe,
}: {
  titre: string;
  children?: ReactNode;
  confirmer: string;
  onConfirmer: () => void;
  onAnnuler: () => void;
  occupe?: boolean;
}) {
  return (
    <div className="ct-confirme" role="alertdialog" aria-label={titre}>
      <b>{titre}</b>
      {children}
      <div className="ct-confirme__boutons">
        <button type="button" className="tt-b is-petit" onClick={onAnnuler} autoFocus>
          Annuler
        </button>
        <button type="button" className="tt-b is-petit is-rouge-plein" onClick={onConfirmer} disabled={occupe}>
          {confirmer}
        </button>
      </div>
    </div>
  );
}

/** Le titre d'un rang de cartes sur la table. */
export function RangTable({ id, titre, aide, children }: { id: string; titre: string; aide?: ReactNode; children: ReactNode }) {
  return (
    <section className="ct-rang" aria-labelledby={id}>
      <h2 id={id}>
        {titre}
        {aide && <span>{aide}</span>}
      </h2>
      {children}
    </section>
  );
}
