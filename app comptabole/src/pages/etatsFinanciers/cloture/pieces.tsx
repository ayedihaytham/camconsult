import { useEffect, useState, type ReactNode } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { FileSpreadsheet, FileText, MoreHorizontal, Plus, Printer, X, type LucideIcon } from "lucide-react";
import { RailCoin } from "@/components/layout/tapis/CoinTable";
import { GrandeCarte, GestesVisibles } from "@/components/layout/tapis/Cartes";
import { lireMontant, montant } from "@/lib/etatsFinanciers/cloture";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import "@/components/layout/tapis/tapis.css";
import "./cloture.css";

/* Les pièces communes de l'écran des états financiers (docs/etats-financiers-cloture.md). */

/** Le coin de la page : retour à gauche, outils du compte à droite (le même coin que la table de l'accueil). Un compte de société a la
 * même coque que le cabinet : il a aussi ce coin, mais son retour mène à son accueil (la liste des sociétés du cabinet ne le concerne pas). */
export function CoinEtats({ retour, precedent }: { retour: { libelle: string; to: string }; precedent?: string }) {
  const espaceSociete = useAuth((s) => s.session?.poste === "societe_employe");
  const cible = espaceSociete ? { libelle: "Accueil", to: "/" } : retour;
  return <RailCoin retour={cible} precedent={precedent} />;
}

export interface ChoixMenu {
  libelle: string;
  icone: LucideIcon;
  onChoisir: () => void;
  rouge?: boolean;
  desactive?: boolean;
}

/** Un menu de carte titré (« Exporter », « Affecter ») ; sans titre, ses gestes s'affichent en boutons visibles. */
export function MenuEtats({
  libelle,
  texte,
  icone: Icone = MoreHorizontal,
  sombre,
  choix,
  inverse,
  classe,
}: {
  libelle: string;
  texte?: string;
  icone?: LucideIcon;
  sombre?: boolean;
  choix: (ChoixMenu | false | null | undefined)[];
  /** Icône après le texte (menus de choix, chevron). */
  inverse?: boolean;
  /** Classe du bouton, à la place des styles de la clôture (boutons de la rangée de l'en-tête : em-b). */
  classe?: string;
}) {
  const liste = choix.filter(Boolean) as ChoixMenu[];
  if (liste.length === 0) return null;
  // Sans titre, c'était un menu « ⋯ » : ses gestes sont désormais des boutons visibles (décision du 18/12/2026).
  if (!texte && !classe) return <GestesVisibles libelle={libelle} gestes={liste} sombre={sombre} />;
  return (
    <MenuPrimitive.Root modal={false}>
      <MenuPrimitive.Trigger
        className={classe ? cn(classe, inverse && "is-inverse") : texte ? cn("efq-b is-petit", sombre && "is-clair", inverse && "is-inverse") : cn("efq-menu__bouton", sombre && "is-sombre")}
        aria-label={texte ? (libelle.startsWith(texte) ? libelle : `${libelle} : ${texte}`) : libelle}
      >
        <Icone aria-hidden="true" />
        {texte}
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content align="end" sideOffset={6} collisionPadding={12} className="ct-menu__liste tt-jetons ef-menu">
          {liste.map((c) => (
            <MenuPrimitive.Item
              key={c.libelle}
              className={cn("ct-menu__choix", c.rouge && "is-rouge")}
              disabled={c.desactive}
              onSelect={c.onChoisir}
            >
              <c.icone aria-hidden="true" />
              {c.libelle}
            </MenuPrimitive.Item>
          ))}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

/** Les exercices de la société, en onglets ; « + » en crée un. */
export function ChoixExercice({
  exercices,
  courant,
  onChoisir,
  onNouveau,
  sombre,
}: {
  exercices: string[];
  courant: string;
  onChoisir: (exercice: string) => void;
  onNouveau?: () => void;
  sombre?: boolean;
}) {
  return (
    <div className={cn("ef-exercices", sombre && "is-sombre")} role="group" aria-label="Exercice">
      {exercices.map((a) => (
        <button key={a} type="button" aria-pressed={courant === a} onClick={() => onChoisir(a)}>
          {a}
        </button>
      ))}
      {onNouveau && (
        <button type="button" className="ef-exercices__plus" onClick={onNouveau}>
          <Plus aria-hidden="true" />
          Nouvel exercice
        </button>
      )}
    </div>
  );
}

/** Exporter une section (Excel, PDF), le classeur entier, ou préparer la liasse : un bouton visible par action, sans menu. */
export function Exporter({
  section,
  nom,
  sombre,
  onExcel,
  onPdf,
  onClasseur,
  onImprimer,
  libelleImprimer = "Imprimer la liasse",
}: {
  section: string;
  /** Nom répété sur les boutons (« Balance en Excel ») ; sans lui, « Excel » et « PDF », le titre de la feuille étant à côté. */
  nom?: string;
  libelleImprimer?: string;
  sombre?: boolean;
  onExcel?: () => void;
  onPdf?: () => void;
  onClasseur?: () => void;
  onImprimer?: () => void;
}) {
  const en = (format: string) => (nom ? `${nom} en ${format}` : format);
  const excel = onExcel ?? onClasseur;
  const gestes = [
    excel && { libelle: en("Excel"), icone: FileSpreadsheet, onChoisir: excel },
    onPdf && { libelle: en("PDF"), icone: FileText, onChoisir: onPdf },
    onImprimer && { libelle: libelleImprimer, icone: Printer, onChoisir: onImprimer },
  ].filter(Boolean) as ChoixMenu[];
  return <GestesVisibles libelle={`Exporter ${section}`} gestes={gestes} sombre={sombre ?? true} className="ef8-exports" />;
}

export const Vide = ({ children }: { children: ReactNode }) => <p className="ef5-vide">{children}</p>;

/** Une carte de saisie posée au-dessus de la table : titre, corps, pied d'actions. */
export function CarteSaisie({
  titre,
  sous,
  onFermer,
  pied,
  large,
  className,
  children,
}: {
  titre: string;
  sous?: ReactNode;
  onFermer: () => void;
  pied?: ReactNode;
  large?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <GrandeCarte ouverte onFermer={onFermer} titre={titre} teinte="var(--cs-kraft)" className={cn("ef-jetons ef-grande", large && "is-large", className)}>
      <div className="ef5-carte">
        <header>
          <div>
            <h2 aria-hidden="true">{titre}</h2>
            {sous && <p>{sous}</p>}
          </div>
          <DialogPrimitive.Close className="efq-fermer" aria-label="Fermer">
            <X aria-hidden="true" />
          </DialogPrimitive.Close>
        </header>
        <div className="ef5-carte__corps">{children}</div>
        {pied && <footer>{pied}</footer>}
      </div>
    </GrandeCarte>
  );
}

export function Champ({ libelle, aide, erreur, large, children }: { libelle: string; aide?: ReactNode; erreur?: string | null; large?: boolean; children: ReactNode }) {
  return (
    <label className={cn("ef5-champ", large && "is-large")}>
      <span>{libelle}</span>
      {children}
      {erreur ? <small className="is-erreur">{erreur}</small> : aide ? <small>{aide}</small> : null}
    </label>
  );
}

/** Confirmation d'un geste qui ne s'annule pas : ce qui va disparaître, puis les deux réponses. */
export function Confirmer({
  titre,
  texte,
  action,
  onOui,
  onFermer,
  className,
  principal = false,
}: {
  className?: string;
  /** L'action n'est pas une suppression : bouton bleu, pas rouge. */
  principal?: boolean;
  titre: string;
  texte: ReactNode;
  action: string;
  onOui: () => Promise<unknown> | void;
  onFermer: () => void;
}) {
  const [occupe, setOccupe] = useState(false);
  return (
    <CarteSaisie
      titre={titre}
      className={className}
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer} autoFocus>
            Annuler
          </button>
          <button
            type="button"
            className={principal ? "efq-b is-plein" : "efq-b ef5-danger"}
            disabled={occupe}
            onClick={async () => {
              setOccupe(true);
              try {
                await onOui();
                onFermer();
              } catch {
                setOccupe(false);
              }
            }}
          >
            {action}
          </button>
        </>
      }
    >
      <p className="ef5-texte-carte">{texte}</p>
    </CarteSaisie>
  );
}

/** Un montant modifiable dans une feuille : il s'enregistre en sortant du champ, Échap annule. */
export function ChampMontant({
  valeur,
  libelle,
  onEnregistrer,
  lecture,
}: {
  valeur: number;
  libelle: string;
  onEnregistrer: (n: number) => Promise<unknown> | void;
  lecture?: boolean;
}) {
  const affiche = (n: number) => (Math.abs(n) < 0.0005 ? "" : montant(n));
  const [v, setV] = useState(affiche(valeur));
  const [erreur, setErreur] = useState(false);
  useEffect(() => setV(affiche(valeur)), [valeur]);
  if (lecture) return <span className="ef5-montant is-lecture">{montant(valeur)}</span>;
  return (
    <input
      className={cn("ef5-montant", erreur && "is-erreur")}
      inputMode="decimal"
      aria-label={libelle}
      aria-invalid={erreur}
      value={v}
      placeholder="0,000"
      onChange={(e) => setV(e.target.value)}
      onFocus={(e) => e.target.select()}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setV(affiche(valeur));
          setErreur(false);
          e.currentTarget.blur();
        }
      }}
      onBlur={() => {
        const n = lireMontant(v);
        if (n === null) {
          setErreur(true);
          return;
        }
        setErreur(false);
        setV(affiche(n));
        if (Math.abs(n - valeur) > 0.0005) void onEnregistrer(n);
      }}
    />
  );
}
