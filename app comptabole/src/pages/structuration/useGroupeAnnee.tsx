import { useMemo, useState, type ReactNode } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { anneeDuLibelle } from "@/lib/structurationMois";
import { useSocieteActiveStore } from "@/store/societeActive";
import type { Noeud, Societe } from "@/types";

export const COMMUN = "__commun__";

export interface GroupeSociete {
  cle: string;
  label: string;
  roots: Noeud[];
}

/** Société et année affichées par l'organigramme et la vue générale : une société à la fois (les arborescences sans société forment
 * l'entrée « Commun »), et l'année des dossiers « … 2026 » de cette société, la plus récente au départ.
 * La société est celle de la barre du haut : quand une société y est active, la page la suit (et ne montre jamais une autre) ; choisir une
 * société dans la page la rend active partout. Sans société active (« Toutes les sociétés »), la page garde son propre choix. */
export function useGroupeAnnee(nodes: Noeud[], roots: Noeud[], getSocieteById: (id: string | null) => Societe | null) {
  const groupes = useMemo(() => {
    const map = new Map<string, GroupeSociete>();
    for (const r of roots) {
      const cle = r.societeId ?? COMMUN;
      const label = r.societeId ? (getSocieteById(r.societeId)?.raisonSociale ?? r.libelle) : "Commun (sans société)";
      const g = map.get(cle) ?? { cle, label, roots: [] };
      g.roots.push(r);
      map.set(cle, g);
    }
    return [...map.values()].sort((a, b) =>
      a.cle === COMMUN ? 1 : b.cle === COMMUN ? -1 : a.label.localeCompare(b.label, "fr"),
    );
  }, [roots, getSocieteById]);
  const [choixLocal, setChoixLocal] = useState<string | null>(null);
  const societeActiveId = useSocieteActiveStore((s) => s.societeId);
  const definirSocieteActive = useSocieteActiveStore((s) => s.setSocieteId);
  const groupe = societeActiveId ? groupes.find((g) => g.cle === societeActiveId) : (groupes.find((g) => g.cle === choixLocal) ?? groupes[0]);
  /** La société active n'a aucune arborescence : on le dit, au lieu d'afficher celle d'une autre société. */
  const sansArborescence = Boolean(societeActiveId) && !groupe;
  const setChoix = (cle: string) => {
    setChoixLocal(cle);
    definirSocieteActive(cle === COMMUN ? null : cle);
  };

  const annees = useMemo(() => {
    const trouvees = new Set<number>();
    for (const r of groupe?.roots ?? []) {
      for (const n of nodes) {
        const a = n.parentId === r.id ? anneeDuLibelle(n.libelle) : null;
        if (a !== null) trouvees.add(a);
      }
    }
    return [...trouvees].sort((a, b) => b - a);
  }, [groupe, nodes]);
  const [anneeChoix, setAnneeChoix] = useState<number | null>(null);
  const annee = annees.includes(anneeChoix ?? -1) ? anneeChoix : (annees[0] ?? null);

  return { groupes, groupe, setChoix, annees, annee, setAnneeChoix, sansArborescence };
}

export type SelectionGroupeAnnee = ReturnType<typeof useGroupeAnnee>;

/** Fichiers sous un dossier, à tous les niveaux, avec le sous-dossier direct dont ils dépendent (null : directement dans le dossier). */
export function fichiersDe(dossier: Noeud, nodes: Noeud[]): { fichier: Noeud; sous: Noeud | null }[] {
  const sortie: { fichier: Noeud; sous: Noeud | null }[] = [];
  const parcourir = (id: string, sous: Noeud | null) => {
    for (const n of nodes) {
      if (n.parentId !== id) continue;
      if (n.type === "fichier") sortie.push({ fichier: n, sous });
      else parcourir(n.id, sous ?? n);
    }
  };
  parcourir(dossier.id, null);
  return sortie.sort((a, b) => b.fichier.majLe.localeCompare(a.fichier.majLe));
}

export interface ArmoireAnnee {
  root: Noeud;
  annuel: Noeud;
  tiroirs: { dossier: Noeud; fichiers: { fichier: Noeud; sous: Noeud | null }[] }[];
}

/** Armoires (dossiers d'année, et dossiers sans année comme le dossier permanent) de la société choisie pour l'année choisie, avec leurs tiroirs. */
export function armoiresDe(groupe: GroupeSociete | undefined, nodes: Noeud[], annee: number | null): ArmoireAnnee[] {
  const tri = (a: Noeud, b: Noeud) => a.libelle.localeCompare(b.libelle, "fr", { numeric: true });
  return (groupe?.roots ?? []).flatMap((root) =>
    nodes
      .filter((n) => n.parentId === root.id && n.type === "dossier" && (annee === null || (anneeDuLibelle(n.libelle) ?? annee) === annee))
      .sort(tri)
      .map((annuel) => ({
        root,
        annuel,
        tiroirs: nodes
          .filter((n) => n.parentId === annuel.id && n.type === "dossier")
          .sort(tri)
          .map((dossier) => ({ dossier, fichiers: fichiersDe(dossier, nodes) })),
      })),
  );
}

const SIGLES: Array<[RegExp, string]> = [
  [/^achat/, "ACH"],
  [/^vente/, "VTE"],
  [/^banque/, "BQ"],
  [/^caisse/, "CS"],
  [/^cnss/, "CNSS"],
  [/^credit|^leasing/, "CRD"],
  [/^immobilisation/, "IMM"],
  [/^divers/, "DIV"],
  [/^dmi/, "DMI"],
  [/^juridique/, "JUR"],
  [/^fiscal/, "FISC"],
  [/^social|^paie/, "SOC"],
  [/^tva/, "TVA"],
];

/** Sigle court d'un tiroir (ACH, BQ, CS…), pour sa pastille. */
export function sigleTiroir(libelle: string): string {
  const nom = libelle.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const trouve = SIGLES.find(([motif]) => motif.test(nom));
  if (trouve) return trouve[1];
  const mot = nom.replace(/^[^a-z0-9]+/, "").split(/[^a-z0-9]+/)[0] ?? "";
  return (mot.slice(0, 3) || "—").toUpperCase();
}

/** Monogramme et « code · type » de la société choisie, pour la barre de contexte. */
export function contexteDe(groupe: GroupeSociete | undefined, getSocieteById: (id: string | null) => Societe | null): { monogramme: string; detail: string } {
  const societe = groupe ? getSocieteById(groupe.roots[0]?.societeId ?? null) : null;
  const nom = societe?.raisonSociale ?? groupe?.label ?? "";
  const mots = nom.replace(/\(.*?\)/g, "").trim().split(/\s+/).filter(Boolean);
  const monogramme = (mots.length > 1 ? mots[0][0] + mots[1][0] : (mots[0] ?? "").slice(0, 2)).toUpperCase() || "—";
  return { monogramme, detail: societe ? [societe.code, societe.theme].filter(Boolean).join(" · ") : "" };
}

/** Barre « Société / Année » commune à l'organigramme et à la vue générale, avec des actions à droite. */
export function SelecteursSocieteAnnee({ groupes, groupe, onGroupe, annees, annee, onAnnee, droite, contexte }: {
  groupes: GroupeSociete[];
  groupe: GroupeSociete | undefined;
  onGroupe: (cle: string) => void;
  annees: number[];
  annee: number | null;
  onAnnee: (annee: number) => void;
  droite?: ReactNode;
  /** Présentation « barre de contexte » (à côté des onglets) : monogramme, société avec son code et son type, puis l'année. */
  contexte?: { monogramme: string; detail: string };
}) {
  if (contexte) {
    return (
      <>
        <Select value={groupe?.cle} onValueChange={onGroupe}>
          <SelectTrigger className="struct-champ" aria-label="Organigramme de la société">
            <span className="struct-champ__mono" aria-hidden="true">{contexte.monogramme}</span>
            <span className="struct-champ__texte">
              <b><SelectValue placeholder="Aucune arborescence" /></b>
              {contexte.detail && <small>{contexte.detail}</small>}
            </span>
          </SelectTrigger>
          <SelectContent>
            {groupes.map((g) => (
              <SelectItem key={g.cle} value={g.cle}>
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {annees.length > 0 && (
          <div role="group" aria-label="Année de l'organigramme" className="struct-annees">
            {annees.map((a) => (
              <button key={a} type="button" aria-pressed={a === annee} onClick={() => onAnnee(a)} className="struct-annees__btn">
                {a}
              </button>
            ))}
          </div>
        )}
        {droite}
      </>
    );
  }
  return (
    <div className="flex shrink-0 flex-wrap items-end gap-4 px-0 py-3">
      <div className="grid gap-1.5">
        <span className="text-xs font-semibold text-muted-foreground">Société</span>
        <Select value={groupe?.cle} onValueChange={onGroupe}>
          <SelectTrigger className="h-10 w-64 rounded-[10px] bg-card" aria-label="Organigramme de la société">
            <SelectValue placeholder="Aucune arborescence" />
          </SelectTrigger>
          <SelectContent>
            {groupes.map((g) => (
              <SelectItem key={g.cle} value={g.cle}>
                {g.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {annees.length > 0 && (
        <div className="grid gap-1.5">
          <span className="text-xs font-semibold text-muted-foreground">Année</span>
          <Select value={String(annee)} onValueChange={(v) => onAnnee(Number(v))}>
            <SelectTrigger className="h-10 w-40 rounded-[10px] bg-card" aria-label="Année de l'organigramme">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {annees.map((a) => (
                <SelectItem key={a} value={String(a)}>
                  {a}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {droite && <div className="ml-auto flex flex-wrap items-center gap-2">{droite}</div>}
    </div>
  );
}
