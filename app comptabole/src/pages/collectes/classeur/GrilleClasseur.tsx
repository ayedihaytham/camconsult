import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { BellRing, FilePlus, Paperclip, Plus, Send, Trash2, Undo2, X } from "lucide-react";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { largeurColonne } from "@/lib/collecte/largeurs";
import { ecrireBrouillon, effacerBrouillon, lireBrouillon } from "@/lib/brouillons";
import { pluriel } from "@/lib/collecte/enveloppes";
import { ligneComplete } from "@/lib/collecte/manques";
import { lignesSouchePourEtat, plageNumeros } from "@/lib/collecte/souche";
import { cellNumber, estColonneMontant, repartitionGroupes, type TabColumn, type TabDef, type TabRow } from "@/lib/collecte/tabs";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { alleger, estImageDataUrl } from "@/lib/image";
import { cn } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import type { CollecteFull } from "@/types";

const MAX_PIECE = 8 * 1024 * 1024;
/** Pièce jointe d'une ligne quand le tableau n'a pas de colonne « pièce » : clés `_piece_fichier` et `_piece_fichier_nom`. */
const CLE_PIECE = "_piece";
/** Colonnes jamais demandées (même règle que les manques de la collecte). */
const SANS_MANQUE: Record<string, string[]> = { etat_caisse: ["solde"] };
const nf = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const vide = (v: unknown) => v === undefined || v === null || String(v).trim() === "";

interface Ligne {
  id?: string;
  data: TabRow;
  envoyeeLe?: string | null;
}

export interface GrilleRef {
  /** Enregistre les modifications en cours ; sans effet si rien n'a changé. */
  enregistrer: () => Promise<void>;
}

/** Une case telle qu'on la lit : montants groupés à trois décimales, dates en jj/mm/aaaa. */
function lire(col: TabColumn, v: unknown): string {
  if (vide(v)) return "";
  if (col.type === "number") return estColonneMontant(col.key) ? nf.format(cellNumber(v)) : String(v);
  if (col.type === "date") {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v));
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v);
  }
  return String(v);
}

/**
 * La grille d'une page du classeur : dense, montants alignés, total en pied. Une case vide est une précision demandée au client (« ? »).
 * Entrée ou ↓ descend (une ligne s'ajoute en bas), ↑ remonte, Ctrl+S enregistre. Les lignes saisies restent locales jusqu'à
 * l'enregistrement (bouton, Ctrl+S, ou changement de page).
 */
export const GrilleClasseur = forwardRef<GrilleRef, {
  c: CollecteFull;
  def: TabDef;
  editable: boolean;
  client: boolean;
  onModifie: (modifie: boolean) => void;
}>(function GrilleClasseur({ c, def, editable, client, onModifie }, ref) {
  const saveLignes = useCollectes((s) => s.saveLignes);
  const joindreFichier = useCollectes((s) => s.joindreFichier);
  const demanderPieceLigne = useCollectes((s) => s.demanderPieceLigne);
  const reprendreLigne = useCollectes((s) => s.reprendreLigne);
  const onglet = def.key;
  const depart = (source: CollecteFull = c): Ligne[] =>
    source.lignes
      .filter((l) => l.onglet === onglet)
      .sort((a, b) => a.ordre - b.ordre)
      .map((l) => ({ id: l.id, data: { ...l.data } as TabRow, envoyeeLe: l.envoyeeLe ?? null }));
  const signature = (l: Ligne[]) => JSON.stringify(l.map((x) => [x.id ?? null, x.data]));
  // Brouillon : la saisie non enregistrée survit à un changement de page ou à un rechargement de l'onglet. Il n'est repris que si le
  // tableau enregistré n'a pas changé depuis ; sinon il écraserait le travail de quelqu'un d'autre.
  const cleBrouillon = `collecte:${c.id}:${onglet}`;
  const base = useRef<string>("");
  const [restaure] = useState<Ligne[] | null>(() => {
    const initial = depart();
    base.current = signature(initial);
    const b = editable ? lireBrouillon<{ rows: Ligne[]; base: string }>(cleBrouillon) : null;
    if (b && b.base === base.current) return b.rows;
    if (b) effacerBrouillon(cleBrouillon);
    return null;
  });
  const [rows, setRows] = useState<Ligne[]>(() => restaure ?? depart());
  const [modifie, setModifie] = useState(Boolean(restaure));
  const [demande, setDemande] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [focus, setFocus] = useState<string | null>(null);
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [commun, setCommun] = useState("");
  const cadre = useRef<HTMLDivElement>(null);
  const fichier = useRef<HTMLInputElement>(null);
  // Prendre le focus d'un montant remplace son affichage groupé par sa valeur brute, ce qui renvoie le curseur à la fin : la frappe
  // s'ajoutait alors au montant. La case est sélectionnée en entier après ce remplacement, et le clic qui l'a ouverte garde la sélection.
  const aSelectionner = useRef<HTMLInputElement | null>(null);
  const gardeSelection = useRef(false);
  useLayoutEffect(() => {
    aSelectionner.current?.select();
    aSelectionner.current = null;
  }, [focus]);
  const cible = useRef<{ i: number; col: string } | null>(null);

  // La collecte change sur le serveur (enregistrement, import, autre poste) : on repart d'elle tant que rien n'est en cours de saisie.
  useEffect(() => {
    if (modifie) return;
    const l = depart();
    base.current = signature(l);
    setRows(l);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.lignes, onglet]);
  useEffect(() => {
    if (restaure) toast.info("Modifications non enregistrées retrouvées : enregistrez-les ou quittez sans enregistrer.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!editable) return;
    if (modifie) ecrireBrouillon(cleBrouillon, { rows, base: base.current });
    else effacerBrouillon(cleBrouillon);
  }, [editable, modifie, rows, cleBrouillon]);
  useEffect(() => onModifie(modifie), [modifie, onModifie]);
  useEffect(() => {
    if (!modifie) return undefined;
    const avertir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avertir);
    return () => window.removeEventListener("beforeunload", avertir);
  }, [modifie]);

  const colPiece = !def.columns.some((col) => col.piece);
  const derivees = useMemo(() => (def.derive ? def.derive(rows.map((r) => r.data)) : rows.map((r) => r.data)), [rows, def]);
  // Une ligne saisie ici sans case « montant du chèque » (pas encore touchée) compte quand même dans son bordereau ; seules les
  // anciennes lignes isolées (un bordereau par ligne, d'avant la colonne des chèques) restent hors contrôle.
  const groupes = useMemo(() => {
    const g = def.groupe;
    if (!g) return [];
    const nom = (d: TabRow) => String(d[g.cle] ?? "").trim().toLowerCase();
    const effectifs = new Map<string, number>();
    derivees.forEach((d) => effectifs.set(nom(d), (effectifs.get(nom(d)) ?? 0) + 1));
    const normalisees = derivees.map((d, i) => (!(g.montantCol in d) && (!rows[i]?.id || (effectifs.get(nom(d)) ?? 0) > 1) ? { ...d, [g.montantCol]: "" } : d));
    return repartitionGroupes(def, normalisees);
  }, [def, derivees, rows]);
  const total = def.totalKey ? derivees.reduce((s, r) => s + cellNumber(r[def.totalKey!]), 0) : null;
  const sansManque = new Set(SANS_MANQUE[onglet] ?? []);
  const figee = (r: Ligne) => client && Boolean(r.envoyeeLe);
  /** Ligne de suite d'un bordereau : son montant annoncé est déjà sur la première ligne du groupe. */
  const suites = useMemo(() => {
    const g = def.groupe;
    const vus = new Set<string>();
    return rows.map((r) => {
      const nom = g ? String(r.data[g.cle] ?? "").trim().toLowerCase() : "";
      const suite = Boolean(nom) && vus.has(nom);
      if (nom) vus.add(nom);
      return suite;
    });
  }, [rows, def.groupe]);
  /** En-tête d'un bordereau : sa 1re ligne, avec son n° et son montant, sans chèque. Elle n'a pas de n° de ligne. */
  const entetes = rows.map((r, i) => {
    const g = def.groupe;
    return Boolean(g) && !suites[i] && !vide(r.data[g!.cle]) && cellNumber(r.data[g!.totalCol]) > 0 && vide(r.data[g!.montantCol]);
  });
  /** N° affiché : rien sur l'en-tête d'un bordereau, puis les chèques 1, 2, 3… */
  const numeros = (() => {
    let n = 0;
    return rows.map((_, i) => (entetes[i] ? "" : String(++n)));
  })();
  /** Colonnes propres au chèque (n°, client, montant, échéance…) : vides et sans saisie sur l'en-tête d'un bordereau. */
  const colonneDeLigne = (key: string) => Boolean(def.groupe) && ![def.groupe!.cle, def.groupe!.totalCol, ...def.groupe!.prefill].includes(key);
  /** Nombre de chèques d'un bordereau : ses lignes, en-tête non comprise. */
  const piecesDe = (id: string) => rows.filter((r, i) => !entetes[i] && def.groupe && String(r.data[def.groupe.cle] ?? "").trim().toLowerCase() === id).length;
  /** Bordereaux suivis : ceux qui ont un montant annoncé, puis ceux dont le montant reste à saisir (on peut déjà y ajouter des chèques). */
  const suivis = useMemo(() => {
    const g = def.groupe;
    if (!g) return [];
    const sansMontant = new Map<string, { id: string; nom: string; total: number; reparti: number; reste: number; complet: boolean; nbLignes: number }>();
    derivees.forEach((d) => {
      const nom = String(d[g.cle] ?? "").trim();
      const id = nom.toLowerCase();
      if (!nom || groupes.some((x) => x.id === id)) return;
      const x = sansMontant.get(id) ?? { id, nom, total: 0, reparti: 0, reste: 0, complet: false, nbLignes: 0 };
      x.reparti += cellNumber(d[g.montantCol]);
      x.nbLignes += 1;
      sansMontant.set(id, x);
    });
    return [...groupes, ...sansMontant.values()];
  }, [def.groupe, derivees, groupes]);
  /** Ce que compte un bordereau : « chèque » ou « traite » (tiré de « Ajouter un chèque » / « Ajouter une traite »). */
  const piecesGroupe = def.groupe ? def.groupe.ajout.replace(/^Ajouter (un|une) /, "") : "ligne";
  // Côté société, à l'ouverture : un bordereau envoyé par le cabinet sans aucun chèque reçoit une ligne prête (date, n° et banque repris).
  const pretes = useRef(false);
  useEffect(() => {
    const g = def.groupe;
    if (pretes.current || !g || !client || !editable) return;
    pretes.current = true;
    const seules = rows.flatMap((r, i) => (entetes[i] && piecesDe(String(r.data[g.cle] ?? "").trim().toLowerCase()) === 0 ? [i] : []));
    if (seules.length === 0) return;
    setRows((l) => {
      const out = [...l];
      for (const i of [...seules].reverse()) out.splice(i + 1, 0, nouvelle(Object.fromEntries(g.prefill.map((k) => [k, l[i].data[k] ?? ""]))));
      return out;
    });
    // Une ligne vierge n'est pas une modification : elle n'est enregistrée que si on la remplit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** Bordereaux dont les chèques dépassent le montant annoncé : leurs montants de chèque passent en rouge. */
  const depasses = new Set(groupes.filter((x) => x.reste < 0).map((x) => x.id));
  /** Le bordereau de la dernière ligne, s'il n'a pas encore atteint son montant : « Ajouter un chèque » le continue. */
  const enCours = (() => {
    const derniere = rows[rows.length - 1];
    const id = def.groupe && derniere ? String(derniere.data[def.groupe.cle] ?? "").trim().toLowerCase() : "";
    const g = id ? suivis.find((x) => x.id === id) : undefined;
    return g && !g.complet && g.reste >= 0 ? g : null;
  })();
  const trou = (i: number, col: TabColumn) =>
    !col.computed && !sansManque.has(col.key) && !(def.groupe && suites[i] && (col.key === def.groupe.totalCol || def.groupe.prefill.includes(col.key))) &&
    !(entetes[i] && colonneDeLigne(col.key)) &&
    vide(rows[i]?.data[col.key]) && !(col.piece && !vide(rows[i]?.data[`${col.key}_fichier`]));
  const nonVide = (r: Ligne) => def.columns.some((col) => !col.computed && !vide(r.data[col.key]) && r.data[col.key] !== col.defaut) || !vide(r.data[`${CLE_PIECE}_fichier`]);

  const changer = (i: number, patch: TabRow) => {
    setModifie(true);
    setRows((l) => {
      const g = def.groupe;
      const nom = (r?: Ligne) => (g && r ? String(r.data[g.cle] ?? "").trim().toLowerCase() : "");
      const id = nom(l[i]);
      // Première ligne d'un bordereau : sa date, son n° et sa banque suivent sur les chèques du même bordereau.
      const entete = Boolean(g && id) && l.findIndex((r) => nom(r) === id) === i;
      const commun = entete ? Object.fromEntries(Object.entries(patch).filter(([k]) => g!.prefill.includes(k))) : {};
      return l.map((r, j) =>
        j === i ? { ...r, data: { ...r.data, ...patch } } : entete && Object.keys(commun).length && nom(r) === id ? { ...r, data: { ...r.data, ...commun } } : r,
      );
    });
  };
  // Dans un tableau à bordereaux, une ligne neuve porte toutes ses cases (dont le montant du chèque) : elle compte dans son bordereau.
  const nouvelle = (patch: TabRow = {}): Ligne => ({
    data: { ...Object.fromEntries(def.columns.filter((col) => col.defaut || (def.groupe && !col.computed)).map((col) => [col.key, col.defaut ?? ""])), ...patch },
  });
  const ajouter = (lignes: Ligne[], apres?: number) => {
    setModifie(true);
    setRows((l) => (apres === undefined ? [...l, ...lignes] : [...l.slice(0, apres + 1), ...lignes, ...l.slice(apres + 1)]));
  };
  // Case à atteindre au prochain rendu (la ligne visée peut ne pas exister encore).
  const [viser, setViser] = useState<{ i: number; col: string } | null>(null);
  const aller = (i: number, col: string) => setViser({ i, col });
  useEffect(() => {
    if (!viser) return;
    cadre.current?.querySelector<HTMLElement>(`[data-i="${viser.i}"][data-c="${viser.col}"]`)?.focus();
    setViser(null);
  }, [viser, rows]);

  async function enregistrer(envoyer = false) {
    if (!modifie && !envoyer) return;
    setOccupe(true);
    try {
      const garder = rows.filter(nonVide);
      const donnees = def.derive ? def.derive(garder.map((r) => r.data)) : garder.map((r) => r.data);
      await saveLignes(
        c.id,
        onglet,
        garder.map((r, ordre) => ({
          id: r.id,
          data: donnees[ordre],
          ordre,
          ...(envoyer && !r.envoyeeLe && ligneComplete(def, donnees[ordre], false) ? { envoyee: true } : {}),
        })),
      );
      // On repart de ce que le serveur a gardé (les lignes vides ne sont pas enregistrées).
      const apres = useCollectes.getState().current;
      if (apres?.id === c.id) {
        const l = depart(apres);
        base.current = signature(l);
        setRows(l);
      }
      setModifie(false);
      enCoursDeSaisie.current.modifie = false;
      effacerBrouillon(cleBrouillon);
    } finally {
      setOccupe(false);
    }
  }
  useImperativeHandle(ref, () => ({ enregistrer: () => enregistrer() }));

  // Quitter le tableau par la flèche de la barre du haut enregistre la saisie, comme le faisait le changement de page.
  const enCoursDeSaisie = useRef({ modifie, enregistrer });
  enCoursDeSaisie.current = { modifie: modifie && editable, enregistrer };
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
      // Différé d'un cran : un remontage immédiat (mode strict) n'est pas un départ.
      queueMicrotask(() => {
        const { modifie: aGarder, enregistrer: garder } = enCoursDeSaisie.current;
        if (!monte.current && aGarder) void garder().catch(() => undefined);
      });
    };
  }, []);

  function clavier(e: KeyboardEvent<HTMLElement>, i: number, col: string) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      void enregistrer().then(() => toast.success(`« ${def.label} » enregistré`), () => undefined);
    } else if (e.key === "Enter" || e.key === "ArrowDown") {
      e.preventDefault();
      if (i === rows.length - 1) ajouter([nouvelle(prefill(i))]);
      aller(i + 1, col);
    } else if (e.key === "ArrowUp" && i > 0) {
      e.preventDefault();
      aller(i - 1, col);
    }
  }
  /** Dans un bordereau incomplet, la ligne suivante reprend sa date, son n° et sa banque. */
  function prefill(i: number): TabRow {
    const g = def.groupe;
    if (!g) return {};
    const r = rows[i]?.data ?? {};
    const nom = String(r[g.cle] ?? "").trim().toLowerCase();
    if (!nom || groupes.find((x) => x.id === nom)?.complet) return {};
    return Object.fromEntries(g.prefill.map((k) => [k, r[k] ?? ""]));
  }
  /** Première case propre au chèque (n° du chèque) : là où va le curseur sur une ligne ajoutée à un bordereau. */
  const colSuite = def.groupe ? (def.columns.find((x) => !x.computed && !def.groupe!.prefill.includes(x.key) && x.key !== def.groupe!.totalCol)?.key ?? "") : "";
  const colPremiere = def.columns.find((x) => !x.computed)?.key ?? "";
  const nomGroupe = (r: Ligne | undefined) => (def.groupe && r ? String(r.data[def.groupe.cle] ?? "").trim() : "");
  /** Ajoute un chèque au bordereau `id` : la ligne suit la dernière du bordereau, en reprend la date, le n° et la banque. */
  function ajouterAuGroupe(id: string) {
    const idx = rows.map((r) => nomGroupe(r).toLowerCase()).lastIndexOf(id);
    if (idx < 0) return;
    const r = rows[idx].data;
    ajouter([nouvelle(Object.fromEntries(def.groupe!.prefill.map((k) => [k, r[k] ?? ""])))], idx);
    aller(idx + 1, colSuite);
  }
  /** Nouveau bordereau, indépendant du précédent : une ligne vierge (ou la ligne vierge déjà en bas), curseur sur la date. */
  function nouveauGroupe() {
    const derniere = rows[rows.length - 1];
    if (derniere && !nonVide(derniere)) return aller(rows.length - 1, colPremiere);
    ajouter([nouvelle()]);
    aller(rows.length, colPremiere);
  }

  async function joindre(f: File) {
    const t = cible.current;
    if (!t) return;
    if (!f.type.startsWith("image/") && f.size > MAX_PIECE) return void toast.error(`Fichier trop volumineux (${formatFileSize(f.size)}) : 8 Mo au plus.`);
    try {
      let dataUrl = await readFileAsDataUrl(f);
      if (estImageDataUrl(dataUrl)) dataUrl = await alleger(dataUrl);
      const cree = await joindreFichier(c.id, { onglet, nom: f.name, format: fileExtension(f.name), taille: formatFileSize(f.size), dataUrl });
      changer(t.i, { [`${t.col}_fichier`]: cree.id, [`${t.col}_fichier_nom`]: cree.nom });
      toast.success("Pièce jointe : enregistrez le tableau pour la garder");
    } catch {
      // Le store affiche l'erreur.
    }
  }
  const voir = (id: unknown) => {
    const f = c.fichiers.find((x) => x.id === id);
    if (f?.dataUrl) downloadDataUrl(f.dataUrl, f.nom);
    else toast.info("Cette pièce n'est plus disponible.");
  };
  /** La pièce d'une ligne : la voir, la retirer, ou en joindre une. */
  const piece = (r: Ligne, i: number, col: string) => {
    const id = r.data[`${col}_fichier`];
    const nom = String(r.data[`${col}_fichier_nom`] ?? "pièce");
    if (!vide(id))
      return (
        <span className="cl-piece">
          <button type="button" className="cl-mini is-piece" title={`Voir la pièce : ${nom}`} aria-label={`Voir la pièce : ${nom}`} onClick={() => voir(id)}><Paperclip aria-hidden="true" /></button>
          {editable && <button type="button" className="cl-mini" aria-label={`Retirer la pièce de la ligne ${i + 1}`} onClick={() => changer(i, { [`${col}_fichier`]: "", [`${col}_fichier_nom`]: "" })}><X aria-hidden="true" /></button>}
        </span>
      );
    const quand = vide(r.data._piece_demandee) ? null : new Date(String(r.data._piece_demandee)).toLocaleDateString("fr-FR");
    // Pièce demandée par le cabinet : un repère pour le client ; pour le cabinet, le bouton qui la demande (ou la redemande).
    const cloche = client ? (
      quand && <span className="cl-mini is-demandee" title={`Le cabinet demande la pièce de cette ligne (le ${quand})`}><BellRing aria-hidden="true" /><span className="sr-only">Pièce demandée par le cabinet</span></span>
    ) : r.id && editable && col === (def.columns.find((x) => x.piece)?.key ?? CLE_PIECE) ? (
      <button
        type="button"
        className={cn("cl-mini", quand && "is-demandee")}
        disabled={demande !== null}
        title={quand ? `Pièce demandée le ${quand} : la redemander au client` : "Demander la pièce de cette ligne au client"}
        aria-label={`Demander la pièce de la ligne ${i + 1} au client`}
        onClick={() => {
          setDemande(r.id!);
          void demanderPieceLigne(c.id, onglet, r.id!).finally(() => setDemande(null));
        }}
      >
        <BellRing aria-hidden="true" />
      </button>
    ) : null;
    if (!editable) return cloche || null;
    return (
      <span className="cl-piece">
        <button type="button" className="cl-mini" title="Joindre une pièce" aria-label={`Joindre une pièce à la ligne ${i + 1}`} onClick={() => ((cible.current = { i, col }), fichier.current?.click())}>
          <Paperclip aria-hidden="true" />
        </button>
        {cloche}
      </span>
    );
  };

  const plage = def.plageNumeros && editable && rows.length === 0 ? plageNumeros(debut, fin) : null;
  const reprises = onglet === "etat_cheques_emis" && editable && !client ? lignesSouchePourEtat(c) : [];
  const aEnvoyer = client && c.envoiParLignes ? rows.filter((r, i) => !r.envoyeeLe && nonVide(r) && ligneComplete(def, derivees[i] ?? r.data, suites[i])).length : 0;
  const nbColonnes = def.columns.length + 2 + (colPiece ? 1 : 0);

  return (
    <div className="cl-grille">
      <input ref={fichier} type="file" hidden onChange={(e) => (e.target.files?.[0] && void joindre(e.target.files[0]), (e.target.value = ""))} />
      {def.groupe && suivis.length > 0 && (
        <ul className="cl-groupes" aria-label={`Avancement des ${def.groupe.libelle.toLowerCase()}s`}>
          {suivis.map((g) => (
            <li key={g.id} className={g.complet ? "is-ok" : g.reste < 0 ? "is-trop" : ""}>
              <b>{g.nom}</b>
              <span className="cl-jauge" aria-hidden="true"><i style={{ width: `${Math.min(100, (g.reparti / (g.total || 1)) * 100)}%` }} /></span>
              <small>
                {g.total === 0
                  ? `${pluriel(piecesDe(g.id), piecesGroupe)}, ${nf.format(g.reparti)} ; montant du ${def.groupe!.libelle.toLowerCase()} à saisir`
                  : g.complet
                    ? `${pluriel(piecesDe(g.id), piecesGroupe)}, ${nf.format(g.reparti)} : montant atteint`
                    : g.reste < 0
                      ? `${pluriel(piecesDe(g.id), piecesGroupe)}, ${nf.format(g.reparti)} : dépasse de ${nf.format(-g.reste)} le montant de ${nf.format(g.total)}`
                      : `${pluriel(piecesDe(g.id), piecesGroupe)}, ${nf.format(g.reparti)} sur ${nf.format(g.total)} ; reste ${nf.format(g.reste)}`}
              </small>
              {!g.complet && g.reste >= 0 && editable && (
                <button
                  type="button"
                  className="tt-lien"
                  aria-label={`${def.groupe!.ajout} au ${def.groupe!.libelle.toLowerCase()} ${g.nom}`}
                  onClick={() => ajouterAuGroupe(g.id)}
                >
                  {def.groupe!.ajout}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {plage && (
        <form
          className="cl-plage"
          onSubmit={(e) => {
            e.preventDefault();
            if (!plage.ok) return;
            const p = def.plageNumeros!;
            ajouter(plage.numeros.map((n) => nouvelle({ [p.col]: n, ...(p.commun && commun.trim() ? { [p.commun.col]: commun.trim() } : {}) })));
          }}
        >
          <span>Les numéros de la souche : une ligne sera créée pour chaque {def.plageNumeros!.libelle}.</span>
          <label>Premier n°<input value={debut} onChange={(e) => setDebut(e.target.value)} placeholder="4001001" /></label>
          <label>Dernier n°<input value={fin} onChange={(e) => setFin(e.target.value)} placeholder="4001025" /></label>
          {def.plageNumeros!.commun && (
            <label>{def.plageNumeros!.commun.label}<input value={commun} onChange={(e) => setCommun(e.target.value)} placeholder={def.plageNumeros!.commun.placeholder} /></label>
          )}
          <button type="submit" className="tt-b is-petit is-plein" disabled={!plage.ok}>{plage.ok ? `Créer ${pluriel(plage.numeros.length, "ligne")}` : "Créer les lignes"}</button>
          {debut && fin && !plage.ok && <p className="ct-erreur" role="alert">{plage.erreur}</p>}
        </form>
      )}
      {reprises.length > 0 && (
        <p className="cl-reprise">
          La souche compte {pluriel(reprises.length, "chèque")} pas encore dans cet état.
          <button type="button" className="tt-b is-petit" onClick={() => ajouter(reprises.map((d) => nouvelle(d)))}>Les reprendre</button>
        </p>
      )}
      <div className="cl-cadre" ref={cadre}>
        <table className="cl-table">
          <caption className="sr-only">{def.label}</caption>
          <colgroup>
            <col className="cl-n" />
            {def.columns.map((col) => <col key={col.key} style={{ width: largeurColonne(col, editable && !col.computed) }} />)}
            {colPiece && <col className="cl-act" />}
            <col className="cl-act" />
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="cl-n">#</th>
              {def.columns.map((col) => <th key={col.key} scope="col" className={cn(col.type === "number" && "is-nombre")}>{col.label}</th>)}
              {colPiece && <th scope="col" className="cl-act">Pièce</th>}
              <th scope="col" className="cl-act"><span className="sr-only">Supprimer</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={nbColonnes} className="cl-vide">{editable ? "Aucune ligne : ajoutez la première." : "Aucune ligne saisie."}</td></tr>}
            {rows.map((r, i) => {
              const fige = figee(r);
              const debutGroupe = def.groupe && i > 0 && !suites[i] && !vide(r.data[def.groupe.cle]);
              return (
                <tr key={r.id ?? `n${i}`} className={cn(debutGroupe && "is-groupe", r.envoyeeLe && "is-envoyee")}>
                  <td className="cl-n" title={r.envoyeeLe ? "Ligne envoyée au cabinet" : entetes[i] ? `${def.groupe!.libelle} ${String(r.data[def.groupe!.cle] ?? "")}` : undefined}>{def.groupe ? numeros[i] : i + 1}</td>
                  {def.columns.map((col) => {
                    const v = col.computed ? derivees[i]?.[col.key] : r.data[col.key];
                    const q = trou(i, col);
                    // Sur un chèque de suite, le montant, la date, le n° et la banque sont ceux du bordereau (1re ligne) : lecture seule.
                    const suiteTotal = def.groupe && suites[i] && (col.key === def.groupe.totalCol || def.groupe.prefill.includes(col.key));
                    // En-tête d'un bordereau : pas de chèque dessus ; côté société, une en-tête enregistrée ne se modifie pas.
                    const caseEntete = entetes[i] && (colonneDeLigne(col.key) || (client && Boolean(r.id)));
                    const trop = Boolean(def.groupe && col.key === def.groupe.montantCol && depasses.has(String(r.data[def.groupe.cle] ?? "").trim().toLowerCase()) && !vide(v));
                    const lib = `${col.label}, ligne ${i + 1}`;
                    const cle = `${i}:${col.key}`;
                    const saisie = editable && !fige && !col.computed && !suiteTotal && !caseEntete;
                    return (
                      <td key={col.key} data-l={col.label} className={cn(col.type === "number" && "is-nombre", col.type === "date" && "is-date", q && "is-trou", col.computed && "is-calcule", trop && "is-trop", suiteTotal && "is-suite")} title={trop ? `Les chèques dépassent le montant du ${def.groupe!.libelle.toLowerCase()}` : undefined}>
                        <span className="cl-case">
                          {saisie ? (
                            col.type === "select" && col.options ? (
                              <ChoixTable aria-label={lib} value={String(v ?? "")} onChange={(x) => changer(i, { [col.key]: x })} placeholder="?" options={col.options.map((o) => ({ value: o, label: o }))} />
                            ) : col.type === "text" ? (
                              // Un texte long passe à la ligne au lieu d'être coupé ; Entrée descend toujours d'une ligne.
                              <textarea
                                className="cl-texte"
                                rows={1}
                                data-i={i}
                                data-c={col.key}
                                aria-label={lib}
                                value={String(v ?? "")}
                                placeholder={q ? "?" : undefined}
                                onFocus={() => setFocus(cle)}
                                onBlur={() => setFocus(null)}
                                onChange={(e) => changer(i, { [col.key]: e.target.value.replace(/[\r\n]+/g, " ") })}
                                onKeyDown={(e) => clavier(e, i, col.key)}
                              />
                            ) : (
                              <input
                                data-i={i}
                                data-c={col.key}
                                aria-label={lib}
                                type={col.type === "date" ? "date" : "text"}
                                inputMode={col.type === "number" ? "decimal" : undefined}
                                value={col.type === "number" && focus !== cle ? lire(col, v) : String(v ?? "")}
                                placeholder={q ? "?" : undefined}
                                aria-invalid={trop || undefined}
                                onFocus={(e) => {
                                  if (col.type === "number") {
                                    aSelectionner.current = e.currentTarget;
                                    gardeSelection.current = true;
                                  }
                                  setFocus(cle);
                                }}
                                onMouseUp={(e) => {
                                  if (gardeSelection.current) e.preventDefault();
                                  gardeSelection.current = false;
                                }}
                                onBlur={() => {
                                  gardeSelection.current = false;
                                  setFocus(null);
                                }}
                                onChange={(e) => changer(i, { [col.key]: e.target.value })}
                                onKeyDown={(e) => clavier(e, i, col.key)}
                              />
                            )
                          ) : (suiteTotal && def.groupe && col.key === def.groupe.totalCol) || (entetes[i] && colonneDeLigne(col.key)) ? null : q && !client ? (
                            <span className="cl-q" aria-label="À compléter par le client">?</span>
                          ) : (
                            lire(col, v)
                          )}
                          {col.piece && piece(r, i, col.key)}
                        </span>
                      </td>
                    );
                  })}
                  {colPiece && <td className="cl-act" data-l="Pièce">{piece(r, i, CLE_PIECE)}</td>}
                  <td className="cl-act">
                    {fige && editable && r.id && (
                      <button
                        type="button"
                        className="cl-mini"
                        disabled={demande !== null || modifie}
                        title={modifie ? "Enregistrez d'abord vos modifications" : "Reprendre la ligne : elle redevient modifiable (en cas d'erreur)"}
                        aria-label={`Reprendre la ligne ${i + 1}`}
                        onClick={() => {
                          setDemande(r.id!);
                          void reprendreLigne(c.id, onglet, r.id!).then(() => toast.success("Ligne reprise : elle redevient modifiable"), () => undefined).finally(() => setDemande(null));
                        }}
                      >
                        <Undo2 aria-hidden="true" />
                      </button>
                    )}
                    {editable && !fige && !(client && r.id) && (
                      <button type="button" className="cl-mini" aria-label={`Supprimer la ligne ${i + 1}`} onClick={() => (setModifie(true), setRows((l) => l.filter((_, j) => j !== i)))}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td className="cl-n" />
                {def.columns.map((col, j) => (
                  <td key={col.key} className={cn(col.type === "number" && "is-nombre")}>
                    {j === 0 ? (def.groupe ? pluriel(numeros.filter(Boolean).length, piecesGroupe) : pluriel(rows.length, "ligne")) : col.key === def.totalKey && total !== null ? nf.format(total) : ""}
                  </td>
                ))}
                {colPiece && <td />}
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {editable && (
        <div className="cl-sous">
          {def.groupe ? (
            <>
              {enCours && (
                <button type="button" className="tt-lien" onClick={() => ajouterAuGroupe(enCours.id)}>
                  <Plus aria-hidden="true" />
                  {def.groupe.ajout} au {def.groupe.libelle.toLowerCase()} {enCours.nom}
                </button>
              )}
              {!client && <button type="button" className="tt-lien" onClick={nouveauGroupe}>
                <FilePlus aria-hidden="true" />
                {rows.length === 0 ? `Premier ${def.groupe.libelle.toLowerCase()}` : `Nouveau ${def.groupe.libelle.toLowerCase()}`}
              </button>}
            </>
          ) : (
            !(def.plageNumeros && rows.length === 0) && (
              <button type="button" className="tt-lien" onClick={() => (ajouter([nouvelle(rows.length ? prefill(rows.length - 1) : {})]), aller(rows.length, colPremiere))}>
                <Plus aria-hidden="true" />Ajouter une ligne
              </button>
            )
          )}
          <span className="cl-reste" />
          <span className="cl-etat" role="status">{occupe ? "Enregistrement…" : modifie ? "Modifications non enregistrées" : ""}</span>
          {aEnvoyer > 0 && (
            <button type="button" className="tt-b is-petit" disabled={occupe} onClick={() => void enregistrer(true).then(() => toast.success(`${pluriel(aEnvoyer, "ligne envoyée", "lignes envoyées")} au cabinet`), () => undefined)}>
              <Send aria-hidden="true" />Envoyer {pluriel(aEnvoyer, "ligne complète", "lignes complètes")}
            </button>
          )}
          {(modifie || occupe) && <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => void enregistrer().then(() => toast.success(`« ${def.label} » enregistré`), () => undefined)}>
            Enregistrer
          </button>}
        </div>
      )}
    </div>
  );
});
