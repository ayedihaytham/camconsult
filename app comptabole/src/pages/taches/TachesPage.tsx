import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { GestesVisibles } from "@/components/layout/tapis/Cartes";
import {
  Building2,
  CalendarDays,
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
import { EnteteModule, ExportDouble } from "@/components/layout/tapis/EnteteModule";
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
  a_faire: "à faire",
  en_cours: "en cours",
  termine: "terminées",
};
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
 * « Mes tâches » (docs/taches-boite-a-fiches.md), sur la table de l'accueil : une ligne d'ajout, trois piles (À faire, En cours,
 * Terminées) et une carte par tâche, qui porte son geste (Commencer, Terminer, Rouvrir). La carte se suffit : le reste est dans son menu « ⋯ ».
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

  const [ajoutDeplie, setAjoutDeplie] = useState(false);
  const champAjout = useRef<HTMLInputElement>(null);
  // Tâche préparée ailleurs (messagerie : depuis un message) : société, titre et précisions déjà remplis.
  const [prepa, setPrepa] = useState<{ societe: string | null; titre: string; description: string } | null>(null);
  function openCreate() {
    setAjoutDeplie(true);
    requestAnimationFrame(() => champAjout.current?.focus());
  }

  // « Nouvelle tâche » d'un autre écran : /taches?nouvelle=1 déplie la ligne d'ajout et place le curseur sur le titre.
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
    if (personne && canManageCollaborateurs) setPersonneFiltre(personne);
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

  const titre = canManageCollaborateurs
    ? "Les tâches de l'équipe"
    : isResponsableSociete
      ? "Les tâches de vos délégués"
      : "Mes tâches";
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

  return (
    <div className="tt kt">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre={titre}
          phrase={
            <>
              {societeActive && <>Pour {societeActive.raisonSociale}. </>}Une tâche avance d'un clic.
            </>
          }
          libelleTotaux="Statut des tâches"
          tours={{ totaux: "tasks-board", outils: "page-search-mobile" }}
          onglets={{ controle: "kt-cartes" }}
          totaux={PILES.map((s) => ({
            cle: s,
            id: `kt-pile-${s}`,
            valeur: piles[s].length,
            libelle: LIBELLE_PILE[s],
            actif: pile === s,
            onChoisir: () => setPile(s),
          }))}
          outils={
            <>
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
                    ...collaborateurs.map((c) => ({
                      value: c.id,
                      label: `${c.prenom} ${c.nom}`,
                    })),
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
                  options={[
                    { value: TOUS, label: "Toutes les sociétés" },
                    ...societes.map((x) => ({
                      value: x.id,
                      label: x.raisonSociale,
                    })),
                  ]}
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
              <ChoixTable
                ton="sombre"
                aria-label="Trier les tâches"
                className="kt-filtre"
                value={tri}
                onChange={(v) => setTri(v as TriFiches)}
                options={TRIS_FICHES}
              />
              <label
                className="tt-recherche kt-recherche"
                data-tour="page-search-desktop"
              >
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une tâche</span>
                <input
                  type="search"
                  value={recherche}
                  onChange={(e) => setRecherche(e.target.value)}
                  placeholder="Chercher"
                  autoComplete="off"
                />
              </label>
              {filtresActifs > 0 && (
                <button
                  type="button"
                  className="tt-lien kt-vider"
                  onClick={vider}
                >
                  Tout afficher
                </button>
              )}
            </>
          }
          actions={<ExportDouble desactive={filtrees.length === 0} onExporter={exporter} />}
        />

        {isManager && (
          <AjoutRapide
            key={prepa ? `${prepa.societe}-${prepa.titre}` : "ajout"}
            prepa={prepa}
            societeParDefaut={
              ownSocieteId ??
              prepa?.societe ??
              societeActive?.id ??
              (societeFiltre !== TOUS ? societeFiltre : null)
            }
            verrouillee={Boolean(ownSocieteId)}
            personnes={isResponsableSociete ? delegues : equipe}
            deplie={ajoutDeplie}
            onDeplie={setAjoutDeplie}
            champ={champAjout}
            onCreer={addTache}
          />
        )}

        <div id="kt-cartes" role="tabpanel" aria-labelledby={`kt-pile-${pile}`}>
          <ul className="kt-cartes">
            {liste.map((f, i) => (
              <li
                key={f.tache.id}
                style={{ "--k": Math.min(i, 8) } as CSSProperties}
              >
                <CarteTache
                  fiche={f}
                  montrerPersonne={isManager}
                  enAttente={enAttente.has(f.tache.id)}
                  geste={
                    peutStatut(f.tache, actionTache(f.tache.statut).vers)
                      ? actionTache(f.tache.statut)
                      : null
                  }
                  retour={
                    f.tache.statut === "en_cours" &&
                    peutStatut(f.tache, "a_faire")
                      ? REMETTRE
                      : null
                  }
                  modifiable={peutModifier(f.tache)}
                  onStatut={(g) =>
                    void changerStatut(f.tache, g.vers, g.message)
                  }
                  onModifier={() => {
                    setEditing(f.tache);
                  }}
                  onSupprimer={() => setToDelete(f.tache)}
                />
              </li>
            ))}
            {liste.length === 0 && (
              <li className="kt-vide">
                {taches.length === 0 ? (
                  <b>
                    {isManager
                      ? "Aucune tâche pour l'instant. Ajoutez la première dans la ligne ci-dessus."
                      : "Aucune tâche ne vous est confiée pour l'instant."}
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
                <button
                  type="button"
                  className="tt-b kt-sombre"
                  onClick={() => setToutesTerminees(true)}
                >
                  Afficher{" "}
                  {pluriel(
                    cachees,
                    "autre tâche terminée",
                    "autres tâches terminées",
                  )}
                </button>
              </li>
            )}
          </ul>
        </div>
      </div>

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
 * La carte « Nouvelle tâche », en trois questions numérotées (maquette 12) : 1 Quoi ? (intitulé, précisions), 2 Pour qui ?
 * (société, personne), 3 Quand ? (dates prévues). « Détails » déplie sur place les précisions, la personne et les dates : il n'y a
 * pas d'autre formulaire de création. Le module ne se choisit plus ici : il reste dans la fiche de la tâche (Modifier). Mêmes
 * règles que le serveur : titre et société requis, dates prévues par paire (shared/taskPlanning.js), qui ne sont pas une échéance.
 * Le bouton dit ce qui manque ; l'aperçu montre la carte telle qu'elle apparaîtra dans la liste.
 */
function AjoutRapide({
  prepa,
  societeParDefaut,
  verrouillee,
  personnes,
  deplie,
  onDeplie,
  champ,
  onCreer,
}: {
  prepa?: { titre: string; description: string } | null;
  societeParDefaut: string | null;
  verrouillee: boolean;
  personnes: Employe[];
  deplie: boolean;
  onDeplie: (ouvert: boolean) => void;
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
  useEffect(() => {
    if (societeParDefaut) setSociete(societeParDefaut);
  }, [societeParDefaut]);

  const erreurDates = taskPlanningError(debut, fin);
  const quoiFait = titre.trim().length >= 2;
  const pourQuiFait = Boolean(societe);
  const quandFait = Boolean(debut && fin && !erreurDates);
  const pret = quoiFait && pourQuiFait && !erreurDates && !envoi;
  const manque = !quoiFait
    ? "l'intitulé"
    : !pourQuiFait
      ? "la société"
      : erreurDates
        ? "des dates valides"
        : null;
  const nomSociete = societes.find((x) => x.id === societe)?.raisonSociale;
  const personne = personnes.find((p) => p.id === assigne);
  const plage = (jours: number) => {
    const d = new Date();
    const f = new Date(d.getFullYear(), d.getMonth(), d.getDate() + jours);
    setDebut(jourLocal(d));
    setFin(jourLocal(f));
  };
  const complements = [
    description.trim() && "précisions",
    assigne && "personne",
    quandFait && "dates",
  ].filter(Boolean).length;

  function vider() {
    setTitre("");
    setDescription("");
    setAssigne("");
    setDebut("");
    setFin("");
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

  return (
    <form
      className={cn("tt-carte kt-ajout kt-nt", deplie && "is-deplie")}
      onSubmit={creer}
      aria-label="Nouvelle tâche"
      data-tour="page-primary-action"
    >
      <div className="kt-nt__carte">
        <header className="kt-nt__tete">
          <h2>Nouvelle tâche</h2>
          <small>Entrée crée la tâche dès que 1 et 2 sont remplis</small>
          <button
            type="button"
            className="kt-ajout__details"
            aria-expanded={deplie}
            aria-controls="kt-ajout-details"
            onClick={() => onDeplie(!deplie)}
          >
            Détails
            {!deplie && complements > 0 && (
              <span className="kt-ajout__nb">{complements}</span>
            )}
            <ChevronDown aria-hidden="true" />
          </button>
        </header>

        <Etape n={1} titre="Quoi ?" requis fait={quoiFait} aide="Une phrase qui commence par un verbe : on comprend la tâche sans l'ouvrir.">
          <label className="kt-ajout__champ">
            <span>Intitulé de la tâche</span>
            <input
              id="kt-nouvelle"
              ref={champ}
              className="kt-nt__champ"
              value={titre}
              maxLength={TITRE_MAX}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Ex. Relancer les relevés bancaires de novembre"
              autoComplete="off"
            />
          </label>
          {deplie && (
            <label className="kt-ajout__champ kt-ajout__precisions">
              <span>Précisions</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Ce qu'il faut savoir pour la faire : pièces, contact, remarque…"
              />
            </label>
          )}
        </Etape>

        <Etape n={2} titre="Pour qui ?" requis fait={pourQuiFait} aide="La société concernée est obligatoire ; la personne peut être choisie plus tard.">
          <div className="kt-nt__deux">
            {verrouillee ? (
              <p className="kt-ajout__champ">
                <span>Société</span>
                <b className="kt-nt__fixe">{nomSociete ?? "Votre société"}</b>
              </p>
            ) : (
              <div className="kt-ajout__champ">
                <label htmlFor="kt-nouvelle-societe">Société</label>
                <ChoixTable
                  id="kt-nouvelle-societe"
                  value={societe}
                  onChange={setSociete}
                  placeholder="Choisir la société"
                  options={societes.map((x) => ({
                    value: x.id,
                    label: x.raisonSociale,
                  }))}
                />
              </div>
            )}
            {deplie && (
              <div className="kt-ajout__champ">
                <label htmlFor="kt-nouvelle-assigne">Confiée à</label>
                <ChoixTable
                  id="kt-nouvelle-assigne"
                  value={assigne}
                  onChange={setAssigne}
                  placeholder="Personne pour l'instant"
                  options={personnes.map((p) => ({
                    value: p.id,
                    label: `${p.prenom} ${p.nom}`,
                  }))}
                />
              </div>
            )}
          </div>
        </Etape>

        <div id="kt-ajout-details" hidden={!deplie}>
          <Etape n={3} titre="Quand ?" fait={quandFait} aide="Début et fin prévus, les deux ou aucun. Ce n'est pas une échéance.">
            <fieldset className="kt-ajout__champ kt-ajout__dates">
              <legend className="sr-only">Dates prévues</legend>
              <div className="kt-ajout__dates-ligne">
                <label>
                  <span className="sr-only">Début prévu</span>
                  <input
                    type="date"
                    value={debut}
                    onChange={(e) => setDebut(e.target.value)}
                    aria-invalid={Boolean(erreurDates)}
                    aria-describedby="kt-ajout-dates-aide"
                  />
                </label>
                <span aria-hidden="true">au</span>
                <label>
                  <span className="sr-only">Fin prévue</span>
                  <input
                    type="date"
                    value={fin}
                    min={debut || undefined}
                    onChange={(e) => setFin(e.target.value)}
                    aria-invalid={Boolean(erreurDates)}
                    aria-describedby="kt-ajout-dates-aide"
                  />
                </label>
              </div>
              <div className="kt-ajout__dates-ligne">
                {RACCOURCIS_DATES.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    className="kt-pastille is-bouton"
                    onClick={() => plage(r.jours)}
                  >
                    {r.label}
                  </button>
                ))}
                {(debut || fin) && (
                  <button
                    type="button"
                    className="tt-lien kt-ajout__effacer"
                    onClick={() => (setDebut(""), setFin(""))}
                  >
                    Effacer les dates
                  </button>
                )}
              </div>
              <p
                id="kt-ajout-dates-aide"
                className={cn("kt-ajout__aide", erreurDates && "is-erreur")}
                role={erreurDates ? "alert" : undefined}
              >
                {erreurDates ??
                  (debut && fin
                    ? resumePrevu(debut, fin)
                    : "Un début et une fin, ou rien.")}
              </p>
            </fieldset>
          </Etape>
        </div>

        <footer className="kt-nt__pied">
          <span className={cn("kt-nt__etat", pret && "is-pret")} aria-live="polite">
            {envoi ? "Création…" : manque ? `Il manque : ${manque}` : "✓ Prête à créer"}
          </span>
          {(titre || description || assigne || debut || fin) && (
            <button type="button" className="tt-b" onClick={vider}>
              Annuler
            </button>
          )}
          <button type="submit" className="tt-b is-plein kt-nt__creer" disabled={!pret}>
            {envoi ? "Création…" : "Créer la tâche"}
          </button>
        </footer>
      </div>

      <aside className="kt-nt__apercu" aria-label="Aperçu dans la liste">
        <small>Aperçu dans la liste</small>
        <div className="kt-nt__apercu-haut">
          <b className={cn(!titre.trim() && "is-vide")}>{titre.trim() || "L'intitulé de la tâche"}</b>
          <span>À faire</span>
        </div>
        <p>
          <span>{nomSociete ?? "Société à choisir"}</span>
          {personne && <span>· Confiée à {personne.prenom} {personne.nom}</span>}
          {quandFait && <span>· {resumePrevu(debut, fin)}</span>}
        </p>
      </aside>
    </form>
  );
}

/** Une question de la carte : son numéro (✓ une fois remplie), obligatoire ou facultative, une phrase d'aide, puis ses champs. */
function Etape({
  n,
  titre,
  aide,
  requis = false,
  fait,
  children,
}: {
  n: number;
  titre: string;
  aide: string;
  requis?: boolean;
  fait: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn("kt-nt__etape", fait && "is-fait", requis && "is-requis")} aria-label={`${n}. ${titre}`}>
      <div className="kt-nt__etape-tete">
        <span className="kt-nt__num" aria-hidden="true">
          {fait ? <Check /> : n}
        </span>
        <b>{titre}</b>
        <span className="kt-nt__etiquette">{requis ? "obligatoire" : "facultatif"}</span>
        <small>{aide}</small>
      </div>
      <div className="kt-nt__etape-corps">{children}</div>
    </section>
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

/**
 * Une tâche, entière sur sa carte : le dossier (lien), le titre, les précisions, qui la porte, et ses gestes. Le geste principal
 * (Commencer, Terminer, Rouvrir) est un bouton ; « Remettre à faire », « Modifier » et « Supprimer » sont dans le menu « ⋯ ».
 */
function CarteTache({
  fiche,
  montrerPersonne,
  enAttente,
  geste,
  retour,
  modifiable,
  onStatut,
  onModifier,
  onSupprimer,
}: {
  fiche: Fiche;
  montrerPersonne: boolean;
  enAttente: boolean;
  geste: Geste | null;
  retour: Geste | null;
  modifiable: boolean;
  onStatut: (g: Geste) => void;
  onModifier: () => void;
  onSupprimer: () => void;
}) {
  const t = fiche.tache;
  const menu = Boolean(retour) || modifiable;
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
      {menu && (
        <GestesVisibles
          className="kt-carte__gestes"
          libelle={`Actions : ${t.titre}`}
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
      )}
      <footer>
        {montrerPersonne && <Personne personne={fiche.personne} court />}
        <span className="kt-carte__activite">{fiche.activite}</span>
        {geste && (
          <button
            type="button"
            className={cn(
              "tt-b is-petit",
              t.statut === "en_cours" && "is-plein",
            )}
            disabled={enAttente}
            onClick={() => onStatut(geste)}
            aria-label={`${geste.libelle} : ${t.titre}`}
          >
            {geste.vers === "termine" ? (
              <Check aria-hidden="true" />
            ) : geste.vers === "en_cours" ? (
              <Play aria-hidden="true" />
            ) : (
              <RotateCcw aria-hidden="true" />
            )}
            {enAttente ? "…" : geste.libelle}
          </button>
        )}
      </footer>
    </article>
  );
}
