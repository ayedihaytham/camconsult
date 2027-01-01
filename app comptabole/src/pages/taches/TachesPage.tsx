import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { GestesVisibles } from "@/components/layout/tapis/Cartes";
import {
  Building2,
  CalendarDays,
  Plus,
  SlidersHorizontal,
  Check,
  ChevronDown,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { actionTache, peutChangerStatut } from "@/lib/tachePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { exportRows, type ExportFormat } from "@/lib/export";
import { ExportDouble } from "@/components/layout/tapis/EnteteModule";
import { useMediaQuery } from "@/hooks/use-media-query";
import { cn } from "@/lib/utils";
import {
  chercherFiches,
  construireFiches,
  rangerFiches,
  TRIS_FICHES,
  trierRayons,
  type TriFiches,
  type Fiche,
} from "@/lib/taches/boiteAFiches";
import {
  useCollaborateurs,
  useConversations,
  useData,
  useEmployes,
  useSocietes,
  useTaches,
} from "@/store/data";
import type { Employe, Tache, TacheModule, TacheStatut } from "@/types";
import { TACHE_STATUT_LABELS } from "@/types";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import {
  RACCOURCIS_DATES,
  TITRE_MAX,
  TacheFormSheet,
  jourLocal,
  resumePrevu,
} from "./TacheFormSheet";
import { taskPlanningError } from "../../../shared/taskPlanning.js";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import "./taches.css";
import { lienSociete } from "@/lib/societeContext";
import { tempsPasse } from "@/lib/taches/tempsPasse";

const TOUS = "tous";
const REMETTRE = {
  vers: "a_faire" as const,
  libelle: "Remettre à faire",
  message: "Tâche remise à faire",
};
/** Les trois piles, dans l'ordre du travail. */
const PILES: TacheStatut[] = ["a_faire", "en_cours", "termine"];
const LIBELLE_PILE: Record<TacheStatut, string> = {
  a_faire: "À faire",
  en_cours: "En cours",
  termine: "Terminées",
};
/** « Exporter en Excel » masqué à la demande de l'utilisateur (28/12/2026) ; repasser à true pour le réafficher. */
const EXPORT_EXCEL: boolean = false;
/** Tâches terminées visibles avant « Afficher les autres ». */
const TERMINEES_VISIBLES = 12;
const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) =>
  `${n} ${n > 1 ? motPluriel : mot}`;

const VIDE: Record<TacheStatut, string> = {
  a_faire: "Rien à faire.",
  en_cours: "Rien en cours.",
  termine: "Aucune tâche terminée.",
};

type Valeurs = {
  titre: string;
  description: string;
  societeId: string;
  assigneId: string | null;
  module: TacheModule | null;
  debutPrevu: string | null;
  finPrevue: string | null;
};

const initiales = (nom: string) =>
  nom
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((m) => m[0])
    .join("")
    .toLocaleUpperCase("fr-FR");

/**
 * « Tâches » (docs/taches-boite-a-fiches.md), version simplifiée validée le 28/12/2026 : une ligne pour ajouter, trois onglets
 * (À faire, En cours, Terminées), les filtres derrière « Filtrer ». Sur ordinateur, une carte par tâche ; sur téléphone, une ligne
 * par tâche qu'on touche pour la déplier, et « + Nouvelle tâche » ouvre la saisie en bas de l'écran.
 * Droits inchangés : le serveur reste seul juge (`PATCH /api/taches/:id`), et la page n'offre que les gestes que `peutChangerStatut`
 * autorise.
 */
export function TachesPage() {
  const {
    isAdmin,
    employeId,
    isResponsableSociete,
    isDelegue,
    societeIds,
    canManageCollaborateurs,
  } = usePermissions();
  const societeActive = useSocieteActive();
  const toutesLesTaches = useTaches();
  // Société active : seules les tâches de ce dossier.
  const taches = useMemo(
    () =>
      societeActive
        ? toutesLesTaches.filter((t) => t.societeId === societeActive.id)
        : toutesLesTaches,
    [toutesLesTaches, societeActive],
  );
  const societes = useSocietes();
  const collaborateurs = useCollaborateurs();
  // Tâches internes au cabinet : l'administrateur confie au responsable des collaborateurs ou à un collaborateur,
  // le responsable des collaborateurs aux collaborateurs (même règle que le serveur).
  const equipe = useMemo(
    () => (isAdmin ? collaborateurs : collaborateurs.filter((e) => e.role === "collaborateur")),
    [isAdmin, collaborateurs],
  );
  const employes = useEmployes();
  // Cabinet (admin ou responsable des collaborateurs) : tâches du cabinet. Responsable de société : tâches de ses délégués.
  const isManager = canManageCollaborateurs || isResponsableSociete;
  const ownSocieteId = isResponsableSociete ? (societeIds?.[0] ?? null) : null;
  const delegues = useMemo(
    () =>
      employes.filter(
        (e) =>
          e.role === "societe_employe" &&
          e.delegue &&
          e.statut === "actif" &&
          e.societeId === ownSocieteId,
      ),
    [employes, ownSocieteId],
  );
  const conversations = useConversations(isAdmin ? "me" : (employeId ?? "me"));
  const addTache = useData((s) => s.addTache);
  const updateTache = useData((s) => s.updateTache);
  const setTacheStatut = useData((s) => s.setTacheStatut);
  const deleteTache = useData((s) => s.deleteTache);

  const [recherche, setRecherche] = useState("");
  const [societeFiltre, setSocieteFiltre] = useState(TOUS);
  useEffect(() => setSocieteFiltre(TOUS), [societeActive?.id]);
  const [personneFiltre, setPersonneFiltre] = useState(TOUS);
  const [origineFiltre, setOrigineFiltre] = useState(TOUS);
  // Filtre « Sans échéance » et tri d'app comptabole.
  const [echeanceFiltre, setEcheanceFiltre] = useState(TOUS);
  const [tri, setTri] = useState<TriFiches>("boite");
  const [toutesTerminees, setToutesTerminees] = useState(false);
  const [enAttente, setEnAttente] = useState<Set<string>>(() => new Set());

  const [editing, setEditing] = useState<Tache | null>(null);
  const [toDelete, setToDelete] = useState<Tache | null>(null);
  const [deletePending, setDeletePending] = useState(false);

  const presence = useMemo(
    () =>
      new Map(
        conversations.flatMap((c) =>
          c.type === "direct" && c.employeId
            ? [[c.employeId, c.enLigne] as const]
            : [],
        ),
      ),
    [conversations],
  );
  const fiches = useMemo(
    () => construireFiches({ taches, societes, employes, presence }),
    [taches, societes, employes, presence],
  );
  const voitOrigines =
    canManageCollaborateurs && fiches.some((f) => f.deLaSociete);
  const filtrees = useMemo(() => {
    const parFiltres = fiches.filter((f) => {
      const t = f.tache;
      if (societeFiltre !== TOUS && t.societeId !== societeFiltre) return false;
      if (
        canManageCollaborateurs &&
        personneFiltre !== TOUS &&
        (personneFiltre === "personne"
          ? t.assigneId
          : t.assigneId !== personneFiltre)
      )
        return false;
      if (voitOrigines && origineFiltre !== TOUS && t.origine !== origineFiltre)
        return false;
      if (echeanceFiltre === "sans" && t.finPrevue) return false;
      if (echeanceFiltre === "avec" && !t.finPrevue) return false;
      return true;
    });
    return chercherFiches(parFiltres, recherche);
  }, [
    fiches,
    societeFiltre,
    personneFiltre,
    origineFiltre,
    echeanceFiltre,
    recherche,
    canManageCollaborateurs,
    voitOrigines,
  ]);
  const piles = useMemo(() => trierRayons(rangerFiches(filtrees), tri), [filtrees, tri]);
  const totaux = useMemo(() => rangerFiches(fiches), [fiches]);
  // La pile ouverte au départ : ce qui est en cours, sinon ce qui est à faire.
  const [pile, setPile] = useState<TacheStatut>(() =>
    totaux.en_cours.length > 0 ? "en_cours" : "a_faire",
  );
  const filtresActifs =
    (societeFiltre !== TOUS ? 1 : 0) +
    (canManageCollaborateurs && personneFiltre !== TOUS ? 1 : 0) +
    (voitOrigines && origineFiltre !== TOUS ? 1 : 0) +
    (echeanceFiltre !== TOUS ? 1 : 0) +
    (recherche.trim() ? 1 : 0);

  const droits = {
    isResponsableSociete,
    isDelegue,
    canManageCollaborateurs,
    employeId,
  };
  const peutStatut = (t: Tache, s: TacheStatut) =>
    s !== t.statut && peutChangerStatut(t, s, droits);
  const peutModifier = (t: Tache) =>
    isManager && (t.origine === "societe") === isResponsableSociete;

  async function changerStatut(t: Tache, statut: TacheStatut, message: string) {
    if (enAttente.has(t.id) || !peutStatut(t, statut)) return;
    const avant = t.statut;
    setEnAttente((e) => new Set(e).add(t.id));
    try {
      await setTacheStatut(t.id, statut);
      // « Annuler » remet le statut d'avant, seulement si ce retour est permis (l'assigné ne peut pas reculer).
      const retourPermis = peutChangerStatut({ ...t, statut }, avant, droits);
      toast.success(message, {
        description: t.titre,
        action: retourPermis
          ? {
              label: "Annuler",
              onClick: () =>
                void setTacheStatut(t.id, avant).catch(() => undefined),
            }
          : undefined,
      });
    } catch {
      // Le magasin affiche l'erreur du serveur ; la tâche reste dans sa pile.
    } finally {
      setEnAttente((e) => {
        const n = new Set(e);
        n.delete(t.id);
        return n;
      });
    }
  }

  async function handleSubmit(values: Valeurs) {
    if (editing) {
      await updateTache(editing.id, values);
      toast.success("Tâche modifiée", { description: values.titre });
    } else {
      await addTache(values);
      toast.success("Tâche créée", { description: values.titre });
    }
  }

  async function handleDelete() {
    if (!toDelete || deletePending) return;
    setDeletePending(true);
    try {
      await deleteTache(toDelete.id);
      toast.success("Tâche supprimée", { description: toDelete.titre });
      setToDelete(null);
    } catch {
      // Le magasin affiche l'erreur ; la confirmation et la tâche restent visibles.
    } finally {
      setDeletePending(false);
    }
  }

  const telephone = useMediaQuery("(max-width: 767px)");
  const [saisie, setSaisie] = useState(false);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  const [depliee, setDepliee] = useState<string | null>(null);
  const champAjout = useRef<HTMLInputElement>(null);
  // Tâche préparée ailleurs (messagerie : depuis un message) : société, titre et précisions déjà remplis.
  const [prepa, setPrepa] = useState<{ societe: string | null; titre: string; description: string } | null>(null);
  function openCreate() {
    if (telephone) setSaisie(true);
    else requestAnimationFrame(() => champAjout.current?.focus());
  }

  // « Nouvelle tâche » d'un autre écran : /taches?nouvelle=1 place le curseur dans la ligne d'ajout (téléphone : ouvre la saisie).
  // /taches?personne=<id> (charge de l'équipe, tableau de bord) : les tâches de cette personne seulement.
  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    const nouvelle = searchParams.get("nouvelle") === "1";
    const personne = searchParams.get("personne");
    if (!nouvelle && personne === null) return;
    if (nouvelle && isManager) {
      const titre = searchParams.get("titre") ?? "";
      const description = searchParams.get("description") ?? "";
      const societe = searchParams.get("societe");
      if (titre || description || societe) setPrepa({ societe, titre, description });
      openCreate();
    }
    if (personne && canManageCollaborateurs) {
      setPersonneFiltre(personne);
      setFiltresOuverts(true);
    }
    const next = new URLSearchParams(searchParams);
    for (const k of ["nouvelle", "personne", "titre", "description", "societe"]) next.delete(k);
    setSearchParams(next, { replace: true });
    // openCreate ne dépend que de setters : seul le paramètre d'adresse compte.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  function exporter(format: ExportFormat) {
    exportRows(
      "mes-taches",
      filtrees,
      [
        { header: "Société", value: (f: Fiche) => f.societe },
        { header: "Titre", value: (f: Fiche) => f.tache.titre },
        { header: "Précisions", value: (f: Fiche) => f.tache.description },
        { header: "Module", value: (f: Fiche) => f.module ?? "" },
        { header: "Confiée à", value: (f: Fiche) => f.personne?.nom ?? "" },
        {
          header: "Statut",
          value: (f: Fiche) => TACHE_STATUT_LABELS[f.tache.statut],
        },
        {
          header: "Début prévu",
          value: (f: Fiche) => f.tache.debutPrevu ?? "",
        },
        { header: "Fin prévue", value: (f: Fiche) => f.tache.finPrevue ?? "" },
        {
          header: "Mise à jour",
          value: (f: Fiche) => f.tache.majLe.slice(0, 10),
        },
      ],
      format,
    );
  }

  const titre = isManager ? "Tâches" : "Mes tâches";
  const vider = () => {
    setRecherche("");
    setSocieteFiltre(TOUS);
    setPersonneFiltre(TOUS);
    setOrigineFiltre(TOUS);
    setEcheanceFiltre(TOUS);
  };
  const liste =
    pile === "termine" && !toutesTerminees
      ? piles.termine.slice(0, TERMINEES_VISIBLES)
      : piles[pile];
  const cachees = piles[pile].length - liste.length;
  const nbFiltres = filtresActifs - (recherche.trim() ? 1 : 0);
  const aujourdHui = jourLocal(new Date());

  // Les onglets se parcourent aux flèches, comme des onglets.
  function fleches(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const pas = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!pas) return;
    e.preventDefault();
    const s = PILES[(i + pas + PILES.length) % PILES.length];
    setPile(s);
    document.getElementById(`kt-pile-${s}`)?.focus();
  }

  /** Les gestes d'une tâche, les mêmes sur une carte et sur une ligne. */
  const gestesDe = (f: Fiche) => ({
    geste: peutStatut(f.tache, actionTache(f.tache.statut).vers) ? actionTache(f.tache.statut) : null,
    retour: f.tache.statut === "en_cours" && peutStatut(f.tache, "a_faire") ? REMETTRE : null,
    modifiable: peutModifier(f.tache),
    enAttente: enAttente.has(f.tache.id),
    onStatut: (g: Geste) => void changerStatut(f.tache, g.vers, g.message),
    onModifier: () => setEditing(f.tache),
    onSupprimer: () => setToDelete(f.tache),
  });

  const ajout = (empile: boolean) => (
    <AjoutLigne
      key={prepa ? `${prepa.societe}-${prepa.titre}` : "ajout"}
      empile={empile}
      prepa={prepa}
      societeParDefaut={ownSocieteId ?? prepa?.societe ?? societeActive?.id ?? (societeFiltre !== TOUS ? societeFiltre : null)}
      verrouillee={Boolean(ownSocieteId)}
      personnes={isResponsableSociete ? delegues : equipe}
      champ={champAjout}
      onCreer={async (v) => {
        await addTache(v);
        setSaisie(false);
      }}
    />
  );

  // Onglets et recherche : dans la carte du titre (sur la même ligne à l'ordinateur, dessous au téléphone).
  const barre = (
    <div className="kt-barre">
      <div className="kt-onglets" role="tablist" aria-label="Statut des tâches" data-tour="tasks-board">
        {PILES.map((s, i) => (
          <button
            key={s}
            id={`kt-pile-${s}`}
            type="button"
            role="tab"
            aria-selected={pile === s}
            aria-controls="kt-cartes"
            tabIndex={pile === s ? 0 : -1}
            onClick={() => setPile(s)}
            onKeyDown={(e) => fleches(e, i)}
          >
            <b>{piles[s].length}</b>
            {telephone && s === "termine" ? "Finies" : LIBELLE_PILE[s]}
          </button>
        ))}
      </div>
      <label className="kt-chercher" data-tour={telephone ? "page-search-mobile" : "page-search-desktop"}>
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher une tâche</span>
        <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher" autoComplete="off" />
      </label>
      {filtresActifs > 0 && (
        <button type="button" className="tt-lien kt-vider" onClick={vider}>
          Tout afficher
        </button>
      )}
    </div>
  );

  return (
    <div className="tt kt">
      <div className="tt__large">
        <CoinTable />
        <header className="kt-tete" data-tour="page-identity">
          <h1>{titre}</h1>
          {societeActive && <span className="sr-only">Pour {societeActive.raisonSociale}.</span>}
          {barre}
          {EXPORT_EXCEL && <ExportDouble desactive={filtrees.length === 0} onExporter={exporter} />}
          <button type="button" className="kt-bouton" aria-expanded={filtresOuverts} aria-controls="kt-filtres" onClick={() => setFiltresOuverts((o) => !o)}>
            <SlidersHorizontal aria-hidden="true" />
            Filtrer
            {nbFiltres > 0 && <span className="kt-nb">{nbFiltres}</span>}
          </button>
          <div id="kt-filtres" className="kt-filtres" hidden={!filtresOuverts}>
            {canManageCollaborateurs && (
              <ChoixTable
                ton="sombre"
                aria-label="Filtrer par collaborateur"
                icone={<Users aria-hidden="true" />}
                className="kt-filtre"
                value={personneFiltre}
                onChange={setPersonneFiltre}
                options={[
                  { value: TOUS, label: "Toute l'équipe" },
                  { value: "personne", label: "Sans personne" },
                  ...collaborateurs.map((c) => ({ value: c.id, label: `${c.prenom} ${c.nom}` })),
                ]}
              />
            )}
            {!societeActive && !ownSocieteId && (
              <ChoixTable
                ton="sombre"
                aria-label="Filtrer par société"
                icone={<Building2 aria-hidden="true" />}
                className="kt-filtre"
                value={societeFiltre}
                onChange={setSocieteFiltre}
                options={[{ value: TOUS, label: "Toutes les sociétés" }, ...societes.map((x) => ({ value: x.id, label: x.raisonSociale }))]}
              />
            )}
            {voitOrigines && (
              <ChoixTable
                ton="sombre"
                aria-label="Filtrer par origine"
                className="kt-filtre"
                value={origineFiltre}
                onChange={setOrigineFiltre}
                options={[
                  { value: TOUS, label: "Cabinet et sociétés" },
                  { value: "cabinet", label: "Tâches du cabinet" },
                  { value: "societe", label: "Tâches des sociétés" },
                ]}
              />
            )}
            <ChoixTable
              ton="sombre"
              aria-label="Filtrer par échéance"
              className="kt-filtre"
              value={echeanceFiltre}
              onChange={setEcheanceFiltre}
              options={[
                { value: TOUS, label: "Toutes les échéances" },
                { value: "avec", label: "Avec échéance" },
                { value: "sans", label: "Sans échéance" },
              ]}
            />
            <ChoixTable ton="sombre" aria-label="Trier les tâches" className="kt-filtre" value={tri} onChange={(v) => setTri(v as TriFiches)} options={TRIS_FICHES} />
          </div>
        </header>


        {isManager && !telephone && ajout(false)}

        <div id="kt-cartes" role="tabpanel" aria-labelledby={`kt-pile-${pile}`}>
          <ul className={telephone ? "kt-rangees" : "kt-cartes"}>
            {liste.map((f, i) => (
              <li key={f.tache.id} style={{ "--k": Math.min(i, 8) } as CSSProperties}>
                {telephone ? (
                  <RangeeTache
                    fiche={f}
                    montrerPersonne={isManager}
                    enRetard={f.tache.statut !== "termine" && Boolean(f.tache.finPrevue) && f.tache.finPrevue! < aujourdHui}
                    ouverte={depliee === f.tache.id}
                    onBasculer={() => setDepliee((d) => (d === f.tache.id ? null : f.tache.id))}
                    {...gestesDe(f)}
                  />
                ) : (
                  <CarteTache fiche={f} montrerPersonne={isManager} {...gestesDe(f)} />
                )}
              </li>
            ))}
            {liste.length === 0 && (
              <li className="kt-vide">
                {taches.length === 0 ? (
                  <b>
                    {!isManager
                      ? "Aucune tâche ne vous est confiée pour l'instant."
                      : telephone
                        ? "Aucune tâche pour l'instant. Ajoutez la première avec « Nouvelle tâche »."
                        : "Aucune tâche pour l'instant. Ajoutez la première dans la ligne ci-dessus."}
                  </b>
                ) : filtrees.length === 0 ? (
                  <>
                    <b>Aucune tâche ne correspond.</b>
                    <button type="button" className="tt-lien" onClick={vider}>
                      Tout afficher
                    </button>
                  </>
                ) : (
                  <b>{VIDE[pile]}</b>
                )}
              </li>
            )}
            {cachees > 0 && (
              <li className="kt-plus">
                <button type="button" className="kt-bouton" onClick={() => setToutesTerminees(true)}>
                  Afficher {pluriel(cachees, "autre tâche terminée", "autres tâches terminées")}
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>

      {isManager && telephone && (
        <DialogPrimitive.Root open={saisie} onOpenChange={setSaisie}>
          <DialogPrimitive.Trigger className="kt-bouton is-plein kt-flottant" data-tour="page-primary-action">
            <Plus aria-hidden="true" />
            Nouvelle tâche
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="kt-voile" />
            <DialogPrimitive.Content className="tt-jetons kt-feuille" aria-describedby={undefined}>
              <DialogPrimitive.Title>Nouvelle tâche</DialogPrimitive.Title>
              <DialogPrimitive.Close className="kt-feuille__fermer" aria-label="Fermer">
                ×
              </DialogPrimitive.Close>
              {ajout(true)}
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      )}

      {isManager && (
        <TacheFormSheet
          open={Boolean(editing)}
          onOpenChange={(open) => !open && setEditing(null)}
          tache={editing}
          assignees={isResponsableSociete ? delegues : equipe}
          lockedSocieteId={ownSocieteId}
          onSubmit={handleSubmit}
        />
      )}

      <DialogPrimitive.Root
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && !deletePending && setToDelete(null)}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="kt-voile" />
          <DialogPrimitive.Content className="kt-confirmer" role="alertdialog">
            <DialogPrimitive.Title>
              Supprimer cette tâche ?
            </DialogPrimitive.Title>
            <DialogPrimitive.Description>
              « {toDelete?.titre} » sera supprimée pour toute l'équipe. Ce n'est
              pas réversible.
            </DialogPrimitive.Description>
            <div className="kt-confirmer__pied">
              <DialogPrimitive.Close className="tt-b" disabled={deletePending}>
                Garder la tâche
              </DialogPrimitive.Close>
              <button
                type="button"
                className="tt-b is-rouge"
                disabled={deletePending}
                onClick={() => void handleDelete()}
              >
                {deletePending ? "Suppression…" : "Supprimer la tâche"}
              </button>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  );
}

/**
 * La ligne « Nouvelle tâche » : quoi, société, pour qui, date, « Ajouter ». Entrée suffit dès que l'intitulé et la société sont là.
 * Les dates et les précisions se déplient à la demande ; le module reste dans la fiche (Modifier). `empile` : la même saisie, les
 * champs les uns sous les autres, dans le panneau du bas sur téléphone. Mêmes règles que le serveur : titre et société requis, dates
 * prévues par paire (shared/taskPlanning.js).
 */
function AjoutLigne({
  empile,
  prepa,
  societeParDefaut,
  verrouillee,
  personnes,
  champ,
  onCreer,
}: {
  empile: boolean;
  prepa?: { titre: string; description: string } | null;
  societeParDefaut: string | null;
  verrouillee: boolean;
  personnes: Employe[];
  champ: RefObject<HTMLInputElement>;
  onCreer: (values: Valeurs) => Promise<unknown>;
}) {
  const societes = useSocietes();
  const [titre, setTitre] = useState(prepa?.titre ?? "");
  const [societe, setSociete] = useState(societeParDefaut ?? "");
  const [description, setDescription] = useState(prepa?.description ?? "");
  const [assigne, setAssigne] = useState("");
  const [debut, setDebut] = useState("");
  const [fin, setFin] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [voirDates, setVoirDates] = useState(false);
  const [voirPrecisions, setVoirPrecisions] = useState(Boolean(prepa?.description));
  useEffect(() => {
    if (societeParDefaut) setSociete(societeParDefaut);
  }, [societeParDefaut]);

  const erreurDates = taskPlanningError(debut, fin);
  const quoiFait = titre.trim().length >= 2;
  const pret = quoiFait && Boolean(societe) && !erreurDates && !envoi;
  const manque = !quoiFait ? "l'intitulé" : !societe ? "la société" : erreurDates ? "des dates valides" : null;
  const commence = Boolean(titre || description || assigne || debut || fin);
  const plage = (jours: number) => {
    const d = new Date();
    const f = new Date(d.getFullYear(), d.getMonth(), d.getDate() + jours);
    setDebut(jourLocal(d));
    setFin(jourLocal(f));
  };

  function vider() {
    setTitre("");
    setDescription("");
    setAssigne("");
    setDebut("");
    setFin("");
    setVoirDates(false);
    setVoirPrecisions(false);
  }

  async function creer(e: FormEvent) {
    e.preventDefault();
    if (!pret) return;
    setEnvoi(true);
    try {
      await onCreer({
        titre: titre.trim(),
        description: description.trim(),
        societeId: societe,
        assigneId: assigne || null,
        module: null,
        debutPrevu: debut || null,
        finPrevue: fin || null,
      });
      toast.success("Tâche créée", { description: titre.trim() });
      vider();
      champ.current?.focus();
    } catch {
      // Le magasin affiche l'erreur du serveur ; la saisie reste en place.
    } finally {
      setEnvoi(false);
    }
  }

  // Sur téléphone, les dates et les précisions s'ouvrent avant « Ajouter », près du bouton qui les demande.
  const complements = (
    <>
      <fieldset id="kt-ajout-dates" className="kt-ajout__dates" hidden={!voirDates}>
        <legend className="sr-only">Dates prévues</legend>
        <input type="date" aria-label="Début prévu" value={debut} onChange={(e) => setDebut(e.target.value)} aria-invalid={Boolean(erreurDates)} />
        <span aria-hidden="true">au</span>
        <input type="date" aria-label="Fin prévue" value={fin} min={debut || undefined} onChange={(e) => setFin(e.target.value)} aria-invalid={Boolean(erreurDates)} />
        {RACCOURCIS_DATES.map((r) => (
          <button key={r.label} type="button" className="kt-bouton is-petit" onClick={() => plage(r.jours)}>
            {r.label}
          </button>
        ))}
        {(debut || fin) && (
          <button type="button" className="tt-lien" onClick={() => (setDebut(""), setFin(""))}>
            Effacer les dates
          </button>
        )}
        {erreurDates && (
          <p className="kt-ajout__erreur" role="alert">
            {erreurDates}
          </p>
        )}
      </fieldset>

      {voirPrecisions && (
        <textarea
          className="kt-ajout__precisions"
          aria-label="Précisions"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          placeholder="Ce qu'il faut savoir pour la faire : pièces, contact, remarque…"
        />
      )}
    </>
  );

  return (
    <form className={cn("kt-ajout", empile && "is-empile")} onSubmit={creer} aria-label="Nouvelle tâche" data-tour={empile ? undefined : "page-primary-action"}>
      <div className="kt-ajout__ligne">
        <input
          ref={champ}
          className="kt-champ"
          aria-label="Intitulé de la tâche"
          value={titre}
          maxLength={TITRE_MAX}
          onChange={(e) => setTitre(e.target.value)}
          placeholder="Que faut-il faire ?"
          autoComplete="off"
        />
        {verrouillee ? (
          <b className="kt-champ kt-champ--fixe">{societes.find((x) => x.id === societe)?.raisonSociale ?? "Votre société"}</b>
        ) : (
          <ChoixTable
            aria-label="Société"
            className="kt-ajout__societe"
            value={societe}
            onChange={setSociete}
            placeholder="Société"
            options={societes.map((x) => ({ value: x.id, label: x.raisonSociale }))}
          />
        )}
        <ChoixTable
          aria-label="Pour qui"
          className="kt-ajout__personne"
          value={assigne}
          onChange={setAssigne}
          placeholder="Pour qui"
          options={personnes.map((p) => ({ value: p.id, label: `${p.prenom} ${p.nom}` }))}
        />
        <button type="button" className="kt-champ kt-ajout__date" aria-expanded={voirDates} aria-controls="kt-ajout-dates" onClick={() => setVoirDates((o) => !o)}>
          {debut && fin && !erreurDates ? resumePrevu(debut, fin) : empile ? "Date (facultative)" : "Date"}
          <ChevronDown aria-hidden="true" />
        </button>
        {empile && complements}
        <button type="submit" className="kt-bouton is-plein" disabled={!pret}>
          {envoi ? "Ajout…" : "Ajouter"}
        </button>
        {!empile && complements}
      </div>

      <p className="kt-ajout__pied">
        <span aria-live="polite">{commence && manque ? `Il manque : ${manque}` : "Écrivez, choisissez la société, appuyez sur Entrée."}</span>
        {!voirPrecisions && (
          <button type="button" className="tt-lien" onClick={() => setVoirPrecisions(true)}>
            Ajouter des précisions
          </button>
        )}
        {commence && (
          <button type="button" className="tt-lien" onClick={vider}>
            Annuler
          </button>
        )}
      </p>
    </form>
  );
}

/**
 * Une tâche sur une ligne (téléphone) : l'intitulé, « société, personne, date », et son geste. Toucher la ligne la déplie : les
 * précisions en entier, le module, les dates, le dossier, puis « Remettre à faire », « Modifier » et « Supprimer ».
 */
function RangeeTache({
  fiche,
  montrerPersonne,
  enRetard,
  ouverte,
  onBasculer,
  ...actions
}: {
  fiche: Fiche;
  montrerPersonne: boolean;
  enRetard: boolean;
  ouverte: boolean;
  onBasculer: () => void;
} & ActionsTache) {
  const t = fiche.tache;
  const fin = t.finPrevue
    ? new Date(`${t.finPrevue}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })
    : null;
  return (
    <article className={cn("kt-rangee", `is-${t.statut}`)} aria-labelledby={`kt-t-${t.id}`}>
      <button type="button" className="kt-rangee__tete" aria-expanded={ouverte} onClick={onBasculer}>
        <h3 id={`kt-t-${t.id}`} className="kt-carte__titre">
          {t.titre}
        </h3>
        <span className="kt-rangee__sous">
          {fiche.societe}
          {montrerPersonne && `, ${fiche.personne ? fiche.personne.nom.split(" ")[0] : "Personne"}`}
          {fin && (
            <>
              , <span className={cn(enRetard && "is-retard")}>jusqu'au {fin}</span>
            </>
          )}
          {fiche.deLaSociete && <span className="kt-origine">Tâche de la société</span>}
        </span>
      </button>
      {ouverte && (
        <div className="kt-rangee__plus">
          {t.description && <p className="kt-carte__desc">{t.description}</p>}
          <span className="kt-carte__meta">
            {fiche.module && <span className="kt-module">{fiche.module}</span>}
            {fiche.prevue && (
              <span>
                <CalendarDays aria-hidden="true" />
                {fiche.prevue}
              </span>
            )}
            <span>{fiche.activite}</span>
          </span>
          <PastilleTemps tache={t} />
          <Link className="kt-carte__societe" to={lienSociete(t.societeId)}>
            <Building2 aria-hidden="true" />
            <span>Ouvrir le dossier</span>
          </Link>
          <GestesTache titre={t.titre} {...actions} />
        </div>
      )}
      <BoutonGeste tache={t} {...actions} />
    </article>
  );
}

/** Le temps passé (maquette 13) : « En cours depuis … » qui avance chaque minute, puis « Faite en … », figé à « Terminer ». */
function PastilleTemps({ tache }: { tache: Tache }) {
  const [maintenant, setMaintenant] = useState(() => new Date());
  const enCours = tache.statut === "en_cours" && Boolean(tache.commenceLe);
  useEffect(() => {
    if (!enCours) return;
    setMaintenant(new Date());
    const id = window.setInterval(() => setMaintenant(new Date()), 60_000);
    return () => window.clearInterval(id);
  }, [enCours]);
  const temps = tempsPasse(tache, maintenant);
  if (!temps) return null;
  return (
    <div className="kt-temps">
      <span className={cn("kt-temps__duree", temps.enCours ? "is-en-cours" : "is-fait")}>
        {temps.enCours ? <span className="kt-temps__point" aria-hidden="true" /> : <Check aria-hidden="true" />}
        {temps.duree}
      </span>
      <small>{temps.detail}</small>
    </div>
  );
}

function Personne({
  personne,
  court = false,
}: {
  personne: Fiche["personne"];
  court?: boolean;
}) {
  if (!personne) return <span className="kt-personne is-vide">Personne</span>;
  return (
    <span className="kt-personne" title={personne.nom}>
      <span
        className={cn("kt-ini", personne.enLigne && "is-en-ligne")}
        aria-hidden="true"
      >
        {initiales(personne.nom)}
      </span>
      {court ? <span className="sr-only">{personne.nom}</span> : personne.nom}
      {personne.enLigne && <span className="sr-only">, en ligne</span>}
    </span>
  );
}

type Geste = { vers: TacheStatut; libelle: string; message: string };
type ActionsTache = {
  enAttente: boolean;
  geste: Geste | null;
  retour: Geste | null;
  modifiable: boolean;
  onStatut: (g: Geste) => void;
  onModifier: () => void;
  onSupprimer: () => void;
};

/** « Remettre à faire », « Modifier » et « Supprimer », selon les droits ; rien si aucun n'est permis. */
function GestesTache({ titre, enAttente, retour, modifiable, onStatut, onModifier, onSupprimer }: ActionsTache & { titre: string }) {
  if (!retour && !modifiable) return null;
  return (
    <GestesVisibles
      className="kt-carte__gestes"
      libelle={`Actions : ${titre}`}
      gestes={[
        ...(retour ? [{ libelle: retour.libelle, icone: RotateCcw, onChoisir: () => onStatut(retour), desactive: enAttente }] : []),
        ...(modifiable
          ? [
              { libelle: "Modifier", icone: Pencil, onChoisir: onModifier },
              { libelle: "Supprimer", icone: Trash2, rouge: true, onChoisir: onSupprimer },
            ]
          : []),
      ]}
    />
  );
}

/** Le geste principal d'une tâche : Commencer, Terminer ou Rouvrir. */
function BoutonGeste({ tache, geste, enAttente, onStatut }: ActionsTache & { tache: Tache }) {
  if (!geste) return null;
  return (
    <button
      type="button"
      className={cn("tt-b is-petit", tache.statut === "en_cours" && "is-plein")}
      disabled={enAttente}
      onClick={() => onStatut(geste)}
      aria-label={`${geste.libelle} : ${tache.titre}`}
    >
      {geste.vers === "termine" ? <Check aria-hidden="true" /> : geste.vers === "en_cours" ? <Play aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
      {enAttente ? "…" : geste.libelle}
    </button>
  );
}

/** Une tâche, entière sur sa carte : le dossier (lien), le titre, les précisions, qui la porte, et ses gestes. */
function CarteTache({ fiche, montrerPersonne, ...actions }: { fiche: Fiche; montrerPersonne: boolean } & ActionsTache) {
  const t = fiche.tache;
  return (
    <article
      className={cn("tt-carte kt-carte", `is-${t.statut}`)}
      aria-labelledby={`kt-t-${t.id}`}
    >
      <header className="kt-carte__haut">
        <Link className="kt-carte__societe" to={lienSociete(t.societeId)}>
          <Building2 aria-hidden="true" />
          <span>{fiche.societe}</span>
        </Link>
        {fiche.deLaSociete && (
          <span className="kt-origine">Tâche de la société</span>
        )}
      </header>
      <h3 id={`kt-t-${t.id}`} className="kt-carte__titre">
        {t.titre}
      </h3>
      {t.description && (
        <p className="kt-carte__desc" title={t.description}>
          {t.description}
        </p>
      )}
      {(fiche.module || fiche.prevue) && (
        <span className="kt-carte__meta">
          {fiche.module && <span className="kt-module">{fiche.module}</span>}
          {fiche.prevue && (
            <span>
              <CalendarDays aria-hidden="true" />
              {fiche.prevue}
            </span>
          )}
        </span>
      )}
      <PastilleTemps tache={t} />
      <GestesTache titre={t.titre} {...actions} />
      <footer>
        {montrerPersonne && <Personne personne={fiche.personne} court />}
        <span className="kt-carte__activite">{fiche.activite}</span>
        <BoutonGeste tache={t} {...actions} />
      </footer>
    </article>
  );
}
