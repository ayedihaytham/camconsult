import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { toast } from "sonner";
import { Briefcase, Check, Copy, FileText, KeyRound, Laptop, Mail, Plus, Search, Send, ShieldCheck, ShieldOff, Trash2 } from "lucide-react";
import { EnteteModule, ExportDouble } from "@/components/layout/tapis/EnteteModule";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { exportRows, type ExportFormat } from "@/lib/export";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import {
  ConfirmationCarte,
  FaceCarte,
  FacesCarte,
  GrandeCarte,
  MenuCarte,
  RangTable,
  ReposerCarte,
  TexteModifiable,
  type ActionCarte,
} from "@/components/layout/tapis/Cartes";
import { LienPret } from "@/components/layout/tapis/LienPret";
import type { LienAcces } from "@/lib/lienAcces";
import { usePermissions } from "@/hooks/usePermissions";
import { api, ApiError } from "@/lib/api";
import { listerSessionsEmploye, revoquerSessionEmploye, revoquerToutesSessionsEmploye, type SessionAppareil } from "@/lib/appareils";
import { IDENTIFIANT_RE, suggestIdentifiant } from "@/lib/identifiant";
import { cn, formatDate, formatRelative, initials } from "@/lib/utils";
import { defaultPermissions, PERMISSION_LABELS, useData, useSocietes, useTaches } from "@/store/data";
import { logJournal } from "@/store/journal";
import type { EmailEnvoi, Employe, EmployeType, PermissionKey } from "@/types";
import { openTasksByCollaborator } from "./teamLedger";
import "./badges.css";

const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const FONCTIONS: EmployeType[] = ["Comptable", "Gestionnaire de paie", "Assistant", "Stagiaire"];
const DROITS: PermissionKey[] = ["consulterDossiers", "deposerFichiers", "modifierSocietes", "supprimer", "messagerie"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Teinte de repère par fonction (catégories, jamais un état). */
const TEINTE_FONCTION: Record<EmployeType | "Responsable", string> = {
  Comptable: "hsl(var(--chart-4))",
  "Gestionnaire de paie": "hsl(var(--chart-2))",
  Assistant: "hsl(var(--chart-5))",
  Stagiaire: "hsl(var(--chart-3))",
  Responsable: "var(--cs-tampon)",
};
const estResponsable = (e: Employe) => e.role === "responsable_collaborateurs";
const teinte = (e: Employe) => TEINTE_FONCTION[estResponsable(e) ? "Responsable" : e.type];
const fonction = (e: Employe) => (estResponsable(e) ? "Responsable des collaborateurs" : e.type);
type Etat = "actif" | "lien" | "inactif";
const etat = (e: Employe): Etat => (e.statut === "inactif" ? "inactif" : e.accesActive ? "actif" : "lien");
const ETAT_COURT: Record<Etat, string> = { actif: "Actif", lien: "À activer", inactif: "Désactivé" };
const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Lien d'accès à usage unique : activation d'un nouveau compte ou nouveau mot de passe ; il n'est montré qu'une fois. */
async function emettreLien(e: Employe): Promise<LienAcces | null> {
  try {
    const r = await api.post<{ emailEnvoi: EmailEnvoi; lienAcces: string; but: "activation" | "reset" }>(`/employes/${e.id}/envoyer-acces`);
    return { nom: `${e.prenom} ${e.nom}`, lien: r.lienAcces, emailEnvoi: r.emailEnvoi, but: r.but };
  } catch (err) {
    toast.error(err instanceof ApiError ? err.message : "Lien d'accès impossible.");
    return null;
  }
}

/**
 * Équipe : « les badges » (docs/cartes-table.md). Un badge par personne du cabinet ; les accès à activer passent devant ; le badge s'ouvre
 * en grand et se retourne (la personne, ses clients, ses droits, son accès). Un second onglet range les comptes des sociétés clientes.
 */
export function EquipePage() {
  const employes = useData((s) => s.employes);
  const chargement = useData((s) => !s.hydrated);
  const societes = useSocietes();
  const taches = useTaches();
  const { isAdmin } = usePermissions();
  const [pile, setPile] = useState<"cabinet" | "clients">("cabinet");
  const [recherche, setRecherche] = useState("");
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState(false);

  const codeDe = useMemo(() => new Map(societes.map((s) => [s.id, s.code || s.raisonSociale])), [societes]);
  const tachesOuvertes = useMemo(() => openTasksByCollaborator(taches), [taches]);
  // Filtre « Type de collaborateur » d'app comptabole (le statut se lit par rangée : à activer, actifs, accès rendus).
  const [typeFiltre, setTypeFiltre] = useState("tous");
  const q = sansAccent(recherche.trim());
  const trouve = (e: Employe) =>
    !q || sansAccent(`${e.prenom} ${e.nom} ${e.identifiant} ${e.email} ${fonction(e)}`).includes(q);
  const cabinet = employes.filter((e) => e.role !== "societe_employe");
  const clients = employes.filter((e) => e.role === "societe_employe");
  const visibles = cabinet.filter((e) => typeFiltre === "tous" || e.type === typeFiltre).filter(trouve).sort((a, b) => Number(estResponsable(b)) - Number(estResponsable(a)) || a.prenom.localeCompare(b.prenom, "fr"));
  const aActiver = visibles.filter((e) => etat(e) === "lien");
  const actifs = visibles.filter((e) => etat(e) === "actif");
  const rendus = visibles.filter((e) => etat(e) === "inactif");
  const choisi = employes.find((e) => e.id === ouvert) ?? null;
  const types = [...new Set(cabinet.map((e) => e.type).filter(Boolean))].sort((x, y) => x.localeCompare(y, "fr"));
  // Export de l'équipe affichée (app comptabole) : Excel, CSV ou PDF à l'en-tête du cabinet.
  const libelleStatut = (e: Employe) => (e.statut === "inactif" ? "Inactif" : e.statut === "actif" ? "Actif" : "En attente");
  const exporter = (format: ExportFormat) => {
    exportRows(
      "employes",
      visibles,
      [
        { header: "Prénom", value: (e: Employe) => e.prenom },
        { header: "Nom", value: (e: Employe) => e.nom },
        { header: "Identifiant", value: (e: Employe) => e.identifiant },
        { header: "Type", value: (e: Employe) => e.type },
        { header: "Email", value: (e: Employe) => e.email },
        { header: "Statut", value: (e: Employe) => libelleStatut(e) },
        { header: "Sociétés assignées", value: (e: Employe) => e.societesAssignees.map((id) => codeDe.get(id) ?? id).join(" | ") },
        { header: "Permissions", value: (e: Employe) => (Object.keys(PERMISSION_LABELS) as PermissionKey[]).filter((k) => e.permissions?.[k]).map((k) => PERMISSION_LABELS[k]).join(" | ") },
      ],
      format,
    );
    toast.success(`Export ${format.toUpperCase()} généré`);
  };
  async function exporterPdf() {
    try {
      const { downloadTablesPdf } = await import("@/lib/pdfTables");
      await downloadTablesPdf({
        title: "Collaborateurs du cabinet",
        sheets: [{
          name: "Équipe",
          headerRow: true,
          rows: [
            ["Prénom", "Nom", "Identifiant", "Type", "Email", "Statut", "Sociétés", "Tâches ouvertes"],
            ...visibles.map((e) => [e.prenom, e.nom, e.identifiant, e.type, e.email, libelleStatut(e), e.societesAssignees.length, tachesOuvertes.get(e.id) ?? 0]),
          ],
        }],
        fileName: "equipe.pdf",
      });
    } catch {
      toast.error("PDF impossible");
    }
  }

  const badge = (e: Employe, k: number) => {
    const et = etat(e);
    return (
      <li key={e.id} style={{ "--k": k, "--ct-teinte": teinte(e) } as CSSProperties}>
        <button type="button" className={cn("bd-badge", et === "inactif" && "is-rendu")} onClick={() => setOuvert(e.id)}>
          <span className="bd-badge__fente" aria-hidden="true" />
          <span className="bd-badge__visage" aria-hidden="true">
            {initials(`${e.prenom} ${e.nom}`)}
          </span>
          <span className="bd-badge__nom">
            {e.prenom}
            <br />
            {e.nom}
          </span>
          <span className="bd-badge__fonction">{fonction(e)}</span>
          <span className="bd-badge__pied">
            {estResponsable(e) ? (
              "Toutes les sociétés"
            ) : e.societesAssignees.length ? (
              <span className="bd-codes">
                {e.societesAssignees.slice(0, 4).map((id) => (
                  <b key={id}>{codeDe.get(id) ?? "?"}</b>
                ))}
                {e.societesAssignees.length > 4 && <em>+{e.societesAssignees.length - 4}</em>}
              </span>
            ) : (
              <span className="bd-rouge">Aucun client</span>
            )}
          </span>
          <span className={cn("bd-badge__acces", `is-${et}`)}>
            {ETAT_COURT[et]}
            {et === "actif" && (e.derniereConnexion ? `, vu ${formatRelative(e.derniereConnexion)}` : ", jamais connecté")}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="tt bd">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre="L'équipe"
          phrase={chargement ? "Les badges arrivent sur la table…" : "Un badge par personne ; il s'ouvre en grand et se retourne."}
          libelleTotaux="Les badges, cabinet ou clients"
          tours={{ totaux: "equipe-onglets" }}
          totaux={[
            { cle: "cabinet", valeur: cabinet.length, libelle: "au cabinet", actif: pile === "cabinet", onChoisir: () => setPile("cabinet") },
            ...(aActiver.length
              ? [{ cle: "activer", valeur: aActiver.length, libelle: "accès à activer", alerte: true, onChoisir: () => setPile("cabinet"), vers: "bd-activer" }]
              : []),
            { cle: "clients", valeur: clients.length, libelle: "chez les clients", actif: pile === "clients", onChoisir: () => setPile("clients") },
          ]}
          outils={
            <>
            <label className="tt-recherche bd-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Trouver quelqu'un</span>
              <input type="search" value={recherche} onChange={(ev) => setRecherche(ev.target.value)} placeholder="Trouver quelqu'un" />
            </label>
            {types.length > 1 && (
              <ChoixTable
                ton="sombre"
                aria-label="Filtrer par type de collaborateur"
                icone={<Briefcase aria-hidden="true" />}
                className="bd-filtre"
                value={typeFiltre}
                onChange={setTypeFiltre}
                options={[{ value: "tous", label: "Tous les types" }, ...types.map((t) => ({ value: t, label: t }))]}
              />
            )}
            </>
          }
          actions={
            <>
              <ExportDouble desactive={visibles.length === 0} onExporter={exporter} />
              <button type="button" className="em-b" disabled={visibles.length === 0} onClick={() => void exporterPdf()}>
                <FileText aria-hidden="true" />
                PDF
              </button>
            </>
          }
        />

        {pile === "cabinet" ? (
          <>
            {aActiver.length > 0 && (
              <RangTable id="bd-activer" titre="À activer" aide="Le lien est parti ; la personne n'a pas encore choisi son mot de passe.">
                <ul className="bd-badges">{aActiver.map(badge)}</ul>
              </RangTable>
            )}
            <RangTable id="bd-travail" titre="Au travail" aide={pluriel(actifs.length, "personne")}>
              <ul className="bd-badges" data-tour="page-primary-action">
                {!recherche && (
                  <li>
                    <button type="button" data-tour="page-nouveau" className="bd-badge is-nouveau" onClick={() => setNouveau(true)}>
                      <span className="bd-badge__fente" aria-hidden="true" />
                      <Plus aria-hidden="true" />
                      <b>Nouveau badge</b>
                      <small>Prénom, nom, e-mail : le lien d'accès part tout seul</small>
                    </button>
                  </li>
                )}
                {actifs.map(badge)}
              </ul>
              {recherche && visibles.length === 0 && <p className="bd-vide">Personne ne répond à « {recherche} ».</p>}
            </RangTable>
            {rendus.length > 0 && (
              <RangTable id="bd-rendus" titre="Badges rendus" aide="L'accès est désactivé ; l'historique reste.">
                <ul className="bd-badges">{rendus.map(badge)}</ul>
              </RangTable>
            )}
          </>
        ) : (
          <ChezLesClients clients={clients.filter(trouve)} />
        )}
      </div>

      <GrandeCarte ouverte={Boolean(choisi)} onFermer={() => setOuvert(null)} titre={choisi ? `${choisi.prenom} ${choisi.nom}` : "Badge"} teinte={choisi ? teinte(choisi) : undefined} className="bd-grand">
        {choisi && <GrandBadge e={choisi} admin={isAdmin} taches={tachesOuvertes.get(choisi.id) ?? 0} onFermer={() => setOuvert(null)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={nouveau} onFermer={() => setNouveau(false)} titre="Nouveau badge">
        {nouveau && (
          <NouveauBadge
            employes={employes}
            onCree={(id) => {
              setNouveau(false);
              setOuvert(id);
            }}
          />
        )}
      </GrandeCarte>
    </div>
  );
}

function GrandBadge({ e, admin, taches, onFermer }: { e: Employe; admin: boolean; taches: number; onFermer: () => void }) {
  const updateEmploye = useData((s) => s.updateEmploye);
  const duplicateEmploye = useData((s) => s.duplicateEmploye);
  const deleteEmployes = useData((s) => s.deleteEmployes);
  const setEmployeAcces = useData((s) => s.setEmployeAcces);
  const societes = useSocietes();
  const [face, setFace] = useState("personne");
  const [lien, setLien] = useState<LienAcces | null>(null);
  const [supprimer, setSupprimer] = useState(false);
  const [chercher, setChercher] = useState("");
  const resp = estResponsable(e);
  const nom = `${e.prenom} ${e.nom}`;

  const enregistrer = (patch: Partial<Employe>) =>
    updateEmploye(e.id, patch).then(() => {
      logJournal("modification", "employe", nom);
      toast.success("Enregistré");
    });
  const acces = (societesAssignees: string[], permissions = e.permissions) =>
    setEmployeAcces(e.id, societesAssignees, permissions).then(() => toast.success("Accès mis à jour"));

  const actions: ActionCarte[] = [
    {
      libelle: "Dupliquer (mêmes clients et droits)",
      icone: Copy,
      onChoisir: () =>
        void duplicateEmploye(e.id).then(() => {
          logJournal("duplication", "employe", nom);
          toast.success("Badge dupliqué", { description: nom });
        }),
    },
    e.statut === "inactif"
      ? { libelle: "Réactiver l'accès", icone: ShieldCheck, onChoisir: () => void enregistrer({ statut: "actif" }) }
      : { libelle: "Désactiver l'accès", icone: ShieldOff, onChoisir: () => void enregistrer({ statut: "inactif" }) },
    ...(admin ? [{ libelle: "Retirer du cabinet", icone: Trash2, rouge: true, onChoisir: () => setSupprimer(true) }] : []),
  ];

  const faces = [
    { id: "personne", libelle: "La personne" },
    ...(resp ? [] : [{ id: "clients", libelle: `Ses clients (${e.societesAssignees.length})` }]),
    { id: "droits", libelle: "Ses droits" },
    { id: "acces", libelle: "Son accès" },
  ];
  const trouvees = societes
    .filter((s) => !chercher || sansAccent(`${s.raisonSociale} ${s.code}`).includes(sansAccent(chercher)))
    .sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr"));

  return (
    <>
      <header className="ct-grande__tete">
        <FacesCarte libelle="Faces du badge" faces={faces} face={face} onFace={setFace} />
        <MenuCarte libelle={`Autres actions : ${nom}`} actions={actions} />
        <ReposerCarte libelle="Reposer le badge" />
      </header>
      {supprimer && (
        <ConfirmationCarte
          titre={`Retirer ${nom} du cabinet ?`}
          confirmer="Retirer définitivement"
          onAnnuler={() => setSupprimer(false)}
          onConfirmer={() =>
            void deleteEmployes([e.id]).then(() => {
              logJournal("suppression", "employe", nom);
              toast.success("Retiré du cabinet", { description: nom });
              onFermer();
            })
          }
        >
          <p>Son compte est supprimé, sans retour possible. Pour garder son historique, désactivez plutôt son accès.</p>
        </ConfirmationCarte>
      )}
      <div className="bd-grand__corps">
        <span className="bd-grand__visage" aria-hidden="true">
          {initials(nom)}
        </span>
        <FaceCarte face={face}>
          {face === "personne" && (
            <>
              <span className="bd-grand__nom">
                <TexteModifiable valeur={e.prenom} onEnregistrer={(v) => enregistrer({ prenom: v })} libelle="Prénom" modifiable verifier={(v) => (v.length < 2 ? "Prénom requis." : null)} />{" "}
                <TexteModifiable valeur={e.nom} onEnregistrer={(v) => enregistrer({ nom: v })} libelle="Nom" modifiable verifier={(v) => (v.length < 2 ? "Nom requis." : null)} />
              </span>
              <div className="ct-pastilles" role="radiogroup" aria-label="Fonction">
                {FONCTIONS.map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={e.type === f} onClick={() => e.type !== f && void enregistrer({ type: f })} style={{ "--ct-teinte": TEINTE_FONCTION[f] } as CSSProperties}>
                    <i aria-hidden="true" />
                    {f}
                  </button>
                ))}
              </div>
              {admin && (
                <label className="bd-resp">
                  <input type="checkbox" checked={resp} onChange={(ev) => void enregistrer({ role: ev.target.checked ? "responsable_collaborateurs" : "collaborateur" })} />
                  Responsable des collaborateurs (gère l'équipe et voit toutes les sociétés)
                </label>
              )}
              <dl className="bd-infos">
                <div>
                  <dt>E-mail</dt>
                  <dd>
                    <Mail aria-hidden="true" />
                    <TexteModifiable
                      valeur={e.email}
                      onEnregistrer={(v) => enregistrer({ email: v })}
                      libelle="E-mail"
                      modifiable
                      type="email"
                      verifier={(v) => (EMAIL_RE.test(v) ? null : "Cette adresse e-mail n'est pas valide.")}
                    />
                  </dd>
                </div>
                <div>
                  <dt>Identifiant de connexion</dt>
                  <dd>
                    <TexteModifiable
                      valeur={e.identifiant}
                      onEnregistrer={(v) => enregistrer({ identifiant: v })}
                      libelle="Identifiant de connexion"
                      modifiable
                      verifier={(v) => (v.length >= 3 && IDENTIFIANT_RE.test(v) ? null : "Minuscules, chiffres, points ou tirets ; commence par une lettre.")}
                    />
                  </dd>
                </div>
                <div>
                  <dt>Au cabinet depuis</dt>
                  <dd>{formatDate(e.creeLe)}</dd>
                </div>
                <div>
                  <dt>En ce moment</dt>
                  <dd>{pluriel(taches, "tâche ouverte", "tâches ouvertes")}</dd>
                </div>
              </dl>
            </>
          )}
          {face === "clients" && (
            <>
              <p className="bd-doux">Cochez les sociétés que {e.prenom} suit ; l'enregistrement est immédiat.</p>
              <label className="bd-chercher">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={chercher} onChange={(ev) => setChercher(ev.target.value)} placeholder="Chercher une société" />
              </label>
              <ul className="bd-coches">
                {trouvees.map((s) => {
                  const on = e.societesAssignees.includes(s.id);
                  return (
                    <li key={s.id}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => void acces(on ? e.societesAssignees.filter((x) => x !== s.id) : [...e.societesAssignees, s.id])}
                      >
                        <span className="bd-coche" aria-hidden="true">
                          <Check />
                        </span>
                        <b>{s.code}</b>
                        {s.raisonSociale}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {face === "droits" && (
            <>
              <p className="bd-doux">{resp ? "Le responsable des collaborateurs a tous les droits ; ils ne se règlent pas." : `Ce que ${e.prenom} peut faire dans les dossiers de ses clients.`}</p>
              <ul className="bd-droits">
                {DROITS.map((d) => {
                  const on = Boolean(e.permissions?.[d]);
                  return (
                    <li key={d}>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={on}
                        disabled={resp}
                        onClick={() => void acces(e.societesAssignees, { ...e.permissions, [d]: !on })}
                      >
                        <i aria-hidden="true" />
                        <span>{PERMISSION_LABELS[d]}</span>
                        <small>{on ? "Oui" : "Non"}</small>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {face === "acces" && (
            <div className="bd-acces">
              <p className={cn("bd-acces__etat", `is-${etat(e)}`)}>
                <KeyRound aria-hidden="true" />
                {etat(e) === "actif" ? "Accès actif" : etat(e) === "lien" ? "Lien envoyé, mot de passe pas encore choisi" : "Accès désactivé"}
                {e.derniereConnexion && `, dernière connexion ${formatRelative(e.derniereConnexion)}`}
              </p>
              {lien ? (
                <LienPret acces={lien} onFermer={() => setLien(null)} />
              ) : (
                e.statut !== "inactif" && (
                  <button type="button" className="tt-b is-petit" onClick={() => void emettreLien(e).then(setLien)}>
                    <Send aria-hidden="true" />
                    {e.accesActive ? "Lui faire choisir un nouveau mot de passe" : "Envoyer un nouveau lien"}
                  </button>
                )
              )}
              {admin && e.accesActive && <Appareils employeId={e.id} />}
            </div>
          )}
        </FaceCarte>
      </div>
    </>
  );
}

/** Appareils connectés (administrateur) : on ferme une session en cas d'appareil perdu ou de doute. */
function Appareils({ employeId }: { employeId: string }) {
  const [sessions, setSessions] = useState<SessionAppareil[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const charger = () =>
    listerSessionsEmploye(employeId).then(
      (s) => setSessions(s),
      () => setErreur(true),
    );
  useEffect(() => {
    void charger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeId]);
  if (erreur) return <p className="bd-doux">Les appareils n'ont pas pu être lus.</p>;
  if (!sessions) return <p className="bd-doux">Lecture des appareils…</p>;
  if (sessions.length === 0) return <p className="bd-doux">Aucun appareil connecté en ce moment.</p>;
  return (
    <div className="bd-appareils">
      <ul>
        {sessions.map((s) => (
          <li key={s.id}>
            <Laptop aria-hidden="true" />
            <span>
              <b>{s.appareil}</b>
              <small>Actif {formatRelative(s.derniereActivite)}</small>
            </span>
            <button type="button" className="tt-lien bd-rouge" onClick={() => void revoquerSessionEmploye(employeId, s.id).then(charger, () => toast.error("Cette session n'a pas pu être fermée."))}>
              Fermer
            </button>
          </li>
        ))}
      </ul>
      {sessions.length > 1 && (
        <button type="button" className="tt-lien bd-rouge" onClick={() => void revoquerToutesSessionsEmploye(employeId).then(charger)}>
          Fermer toutes les sessions
        </button>
      )}
    </div>
  );
}

/** Les comptes des sociétés clientes, rangés par société comme un trousseau. */
function ChezLesClients({ clients }: { clients: Employe[] }) {
  const societes = useSocietes();
  const [lien, setLien] = useState<LienAcces | null>(null);
  const parSociete = useMemo(() => {
    const m = new Map<string, Employe[]>();
    for (const c of clients) if (c.societeId) m.set(c.societeId, [...(m.get(c.societeId) ?? []), c]);
    return [...m.entries()]
      .map(([id, cs]) => ({ societe: societes.find((s) => s.id === id), comptes: cs.sort((a, b) => Number(Boolean(a.delegue)) - Number(Boolean(b.delegue))) }))
      .filter((x) => x.societe)
      .sort((a, b) => a.societe!.raisonSociale.localeCompare(b.societe!.raisonSociale, "fr"));
  }, [clients, societes]);
  return (
    <section className="ct-rang" aria-label="Comptes des sociétés">
      <p className="bd-explique">
        Les personnes des sociétés clientes qui se connectent pour déposer leurs pièces. Le responsable reçoit les collectes ; un délégué reçoit
        les tâches que son responsable lui confie. On en ajoute depuis la carte de chaque société.
      </p>
      {lien && (
        <div className="bd-lien-client">
          <LienPret acces={lien} onFermer={() => setLien(null)} />
        </div>
      )}
      {parSociete.length === 0 ? (
        <p className="bd-vide">Aucun compte client pour le moment.</p>
      ) : (
        <div className="bd-trousseaux">
          {parSociete.map(({ societe, comptes }) => (
            <article key={societe!.id} className="bd-trousseau" aria-labelledby={`bd-t-${societe!.id}`}>
              <header>
                <b className="bd-trousseau__code">{societe!.code}</b>
                <h3 id={`bd-t-${societe!.id}`}>{societe!.raisonSociale}</h3>
              </header>
              <ul>
                {comptes.map((c) => {
                  const et = etat(c);
                  return (
                    <li key={c.id}>
                      <span className="ct-ini">{initials(`${c.prenom} ${c.nom}`)}</span>
                      <span className="bd-trousseau__qui">
                        <b>
                          {c.prenom} {c.nom}
                        </b>
                        <small>
                          {c.delegue ? "Délégué" : "Responsable"}, {c.derniereConnexion ? `vu ${formatRelative(c.derniereConnexion)}` : "jamais connecté"}
                        </small>
                      </span>
                      <span className={cn("ct-acces", `is-${et}`)}>{ETAT_COURT[et]}</span>
                      {et !== "inactif" && (
                        <button type="button" className="tt-lien bd-trousseau__lien" onClick={() => void emettreLien(c).then(setLien)} aria-label={`Envoyer un lien d'accès à ${c.prenom} ${c.nom}`}>
                          <Send aria-hidden="true" />
                          Lien
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

/** Le badge vierge : prénom, nom, e-mail et fonction ; le lien d'accès part dès la création. */
function NouveauBadge({ employes, onCree }: { employes: Employe[]; onCree: (id: string) => void }) {
  const addEmploye = useData((s) => s.addEmploye);
  const [prenom, setPrenom] = useState("");
  const [nom, setNom] = useState("");
  const [email, setEmail] = useState("");
  const [identifiant, setIdentifiant] = useState("");
  const [touche, setTouche] = useState(false);
  const [type, setType] = useState<EmployeType>("Comptable");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [lien, setLien] = useState<{ acces: LienAcces; id: string } | null>(null);
  const ident = touche ? identifiant : suggestIdentifiant(prenom, nom);

  async function creer(ev: FormEvent) {
    ev.preventDefault();
    if (prenom.trim().length < 2 || nom.trim().length < 2) return setErreur("Prénom et nom requis.");
    if (!EMAIL_RE.test(email.trim())) return setErreur("Donnez une adresse e-mail valide : le lien d'accès y part.");
    if (ident.length < 3 || !IDENTIFIANT_RE.test(ident)) return setErreur("Identifiant : minuscules, chiffres, points ou tirets ; commence par une lettre.");
    if (employes.some((e) => e.identifiant === ident)) return setErreur("Cet identifiant est déjà pris.");
    setErreur(null);
    setOccupe(true);
    try {
      const cree = await addEmploye({
        prenom: prenom.trim(),
        nom: nom.trim(),
        identifiant: ident,
        email: email.trim(),
        type,
        role: "collaborateur",
        statut: "actif",
        societesAssignees: [],
        permissions: defaultPermissions(type),
      });
      logJournal("creation", "employe", `${cree.prenom} ${cree.nom}`);
      toast.success("Badge créé", { description: `${cree.prenom} ${cree.nom}` });
      if (cree.lienAcces) setLien({ id: cree.id, acces: { nom: `${cree.prenom} ${cree.nom}`, lien: cree.lienAcces, emailEnvoi: cree.emailEnvoi, but: "activation" } });
      else onCree(cree.id);
    } catch (err) {
      setErreur(err instanceof ApiError ? err.message : "Le badge n'a pas pu être créé. Réessayez.");
    } finally {
      setOccupe(false);
    }
  }

  if (lien)
    return (
      <>
        <header className="ct-grande__tete">
          <b className="bd-nouveau__titre">Badge créé</b>
          <ReposerCarte libelle="Reposer le badge" />
        </header>
        <div className="ct-face">
          <LienPret acces={lien.acces} onFermer={() => onCree(lien.id)} />
        </div>
      </>
    );
  return (
    <form onSubmit={(ev) => void creer(ev)} className="bd-nouveau">
      <header className="ct-grande__tete">
        <b className="bd-nouveau__titre">Un nouveau badge</b>
        <ReposerCarte libelle="Reposer le badge vierge" />
      </header>
      <div className="ct-face bd-nouveau__champs">
        <label className="ct-champ">
          Prénom
          <input autoFocus value={prenom} onChange={(ev) => setPrenom(ev.target.value)} />
        </label>
        <label className="ct-champ">
          Nom
          <input value={nom} onChange={(ev) => setNom(ev.target.value)} />
        </label>
        <label className="ct-champ">
          E-mail
          <input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} />
        </label>
        <label className="ct-champ">
          Identifiant de connexion
          <input
            value={ident}
            onChange={(ev) => {
              setTouche(true);
              setIdentifiant(ev.target.value);
            }}
          />
        </label>
        <div className="ct-pastilles bd-nouveau__large" role="radiogroup" aria-label="Fonction">
          {FONCTIONS.map((f) => (
            <button key={f} type="button" role="radio" aria-checked={type === f} onClick={() => setType(f)} style={{ "--ct-teinte": TEINTE_FONCTION[f] } as CSSProperties}>
              <i aria-hidden="true" />
              {f}
            </button>
          ))}
        </div>
        {erreur && (
          <p className="ct-erreur bd-nouveau__large" role="alert">
            {erreur}
          </p>
        )}
      </div>
      <footer className="ct-grande__pied">
        <small>Les droits suivent la fonction ; ses clients se cochent ensuite au dos du badge.</small>
        <button type="submit" className="tt-b is-plein" disabled={occupe}>
          Créer le badge
        </button>
      </footer>
    </form>
  );
}
