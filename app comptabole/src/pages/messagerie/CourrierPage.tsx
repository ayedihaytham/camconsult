import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  AtSign,
  Check,
  CheckCheck,
  Download,
  FileText,
  FolderInput,
  FolderOpen,
  Paperclip,
  Pencil,
  Plus,
  Search,
  SendHorizontal,
  SmilePlus,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { ConfirmationCarte, GrandeCarte, MenuCarte, ReposerCarte, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { useMediaQuery } from "@/hooks/use-media-query";
import { usePermissions } from "@/hooks/usePermissions";
import { RACINE_SOCIETE_DESCRIPTION } from "@/lib/classement";
import { contenuNoeud, contenuPieceJointe, noeudADuContenu } from "@/lib/contenus";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { estDeMoi, jourDuFil } from "@/lib/messagerie/courrier";
import { rangerClients, rangerEquipe, rangerGroupes, sansAccent, type CarteClient, type Correspondant } from "@/lib/messagerie/correspondants";
import { cn, formatRelative, formatTime, initials, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useConversations, useData, useEmployes, useNoeuds, useSocietes } from "@/store/data";
import type { Conversation, Message, Noeud } from "@/types";
import "./courrier.css";

const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const MAX_OCTETS = 8 * 1024 * 1024;
const REACTIONS = ["👍", "✅", "🙏"];
/** Repère de catégorie : client, équipe ou groupe (jamais un état). */
const TEINTE = { client: "var(--tt-encre)", equipe: "hsl(var(--chart-4))", groupe: "hsl(var(--chart-2))" };
type Genre = keyof typeof TEINTE;
type Filtre = "tout" | "non_lus" | "clients" | "cabinet" | "groupes";

type PieceJointe = NonNullable<Message["pieceJointe"]>;

/** Date courte d'une rangée : l'heure aujourd'hui, « Hier », sinon « 12 déc. ». */
function dateCourte(iso: string) {
  const j = jourDuFil(iso);
  if (j === "Aujourd'hui") return formatTime(iso);
  if (j === "Hier") return "Hier";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", ...(new Date(iso).getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

/** Une rangée de la boîte de réception : une conversation (une personne ou un groupe). */
interface Ligne {
  id: string;
  nom: string;
  genre: Genre;
  etiquette: string;
  apercu: string | null;
  quand: string | null;
  date: string;
  nonLus: number;
  enLigne: boolean;
  conversation: Conversation;
}

/**
 * Messagerie : la boîte de réception (docs/messagerie-correspondants.md). Une liste de conversations, la plus récente en haut ; un clic ouvre
 * la conversation à droite (en plein écran sur téléphone). « Nouveau message » choisit un client, une personne de l'équipe ou un groupe.
 * Les données restent celles de src/store/data.ts (conversations, non-lus, présence, statut lu).
 */
export function CourrierPage() {
  const { isAdmin, can, employeId } = usePermissions();
  const moi = isAdmin ? "me" : (employeId ?? "me");
  const monAdminId = useAuth((s) => s.session?.adminId);
  const cabinetNom = toTitleCase(useAuth((s) => s.session?.cabinetNom ?? "Cabinet"));
  const cabinetVu = useAuth((s) => s.session?.cabinetDerniereConnexion);
  const cabinetEnLigne = useData((s) => s.enLigneIds).includes("admin");
  const employes = useEmployes();
  const societes = useSocietes();
  const messages = useData((s) => s.messages);
  const toutes = useConversations(moi);
  const conversations = useMemo(
    () => (isAdmin ? toutes : toutes.filter((c) => c.type === "groupe" || c.employeId === employeId)),
    [toutes, isAdmin, employeId],
  );
  const large = useMediaQuery("(min-width: 900px)");
  const [recherche, setRecherche] = useState("");
  const [filtre, setFiltre] = useState<Filtre>("tout");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState("");
  const [nouveau, setNouveau] = useState(false);
  const [nouveauGroupe, setNouveauGroupe] = useState(false);
  const [voirSansEchange, setVoirSansEchange] = useState(false);
  const [params, setParams] = useSearchParams();

  // Lien venu d'ailleurs (tableau de bord…) : ouvre la conversation demandée, avec un message déjà préparé, une seule fois.
  useEffect(() => {
    const cible = params.get("conversation");
    if (!cible || !conversations.some((c) => c.id === cible)) return;
    setOuverte(cible);
    setBrouillon(params.get("brouillon") ?? "");
    setParams({}, { replace: true });
  }, [params, conversations, setParams]);

  const empById = (id: string | null) => (id ? (employes.find((e) => e.id === id) ?? null) : null);
  const genre = (c: Conversation): Genre =>
    c.type === "groupe" ? "groupe" : isAdmin && empById(c.employeId)?.role === "societe_employe" ? "client" : "equipe";
  const nomDe = (c: Conversation) => {
    if (c.type === "groupe") return toTitleCase(c.titre ?? "Groupe");
    if (!isAdmin) return cabinetNom;
    const e = empById(c.employeId);
    return e ? `${e.prenom} ${e.nom}` : "—";
  };
  const societeDe = (c: Conversation) => {
    const e = empById(c.employeId);
    const id = c.type === "groupe" ? null : !isAdmin || e?.role === "societe_employe" ? c.societeId : null;
    return id ? (societes.find((s) => s.id === id) ?? null) : null;
  };
  const quiDe = (c: Conversation) => {
    if (c.type === "groupe") return pluriel(c.membreIds?.length ?? 0, "membre");
    if (!isAdmin) return `Responsable du cabinet, ${cabinetEnLigne ? "en ligne" : `vu ${formatRelative(cabinetVu)}`}`;
    const e = empById(c.employeId);
    const soc = societeDe(c);
    const role = e?.role === "societe_employe" ? `${e.delegue ? "Délégué" : "Responsable"} chez ${soc?.raisonSociale ?? "le client"}` : e?.role === "responsable_collaborateurs" ? "Responsable des collaborateurs" : (e?.type ?? "");
    return `${role}, ${c.enLigne ? "en ligne" : `vu ${formatRelative(c.derniereConnexion)}`}`;
  };
  const enLigne = (c: Conversation) => (c.type === "groupe" ? false : isAdmin ? c.enLigne : cabinetEnLigne);
  const auteurDe = (m: Message) => {
    if (m.auteurId === "me") return m.auteurNom || cabinetNom;
    const e = empById(m.auteurId);
    return e ? `${e.prenom} ${e.nom}` : "—";
  };
  const apercu = (m: Message | null, deQui: string | null) =>
    m ? `${estDeMoi(m, moi, isAdmin, monAdminId) ? "Vous : " : deQui ? `${deQui.split(" ")[0]} : ` : ""}${m.contenu || m.pieceJointe?.libelle || ""}` : null;
  const quand = (m: Message) => dateCourte(m.envoyeLe);

  // Tout est rangé une fois, sans recherche, pour « Nouveau message » ; la liste applique ensuite la recherche et le filtre.
  const clientsTous = useMemo(() => (isAdmin ? rangerClients({ societes, employes, conversations, messages }) : []), [isAdmin, societes, employes, conversations, messages]);
  const equipeTous = useMemo(() => (isAdmin ? rangerEquipe({ employes, conversations, messages }) : []), [isAdmin, employes, conversations, messages]);
  const groupesTous = useMemo(() => rangerGroupes(conversations, messages), [conversations, messages]);
  const avecCabinet = isAdmin ? null : (conversations.find((c) => c.type === "direct" && c.employeId === employeId) ?? null);

  const personne = (p: Correspondant, etiquette: string, g: Genre): Ligne => ({
    id: p.conversation.id,
    nom: `${p.employe.prenom} ${p.employe.nom}`,
    genre: g,
    etiquette,
    apercu: apercu(p.dernier, p.dernier?.auteurId === p.employe.id ? p.employe.prenom : null),
    quand: p.dernier ? quand(p.dernier) : null,
    date: p.dernier?.envoyeLe ?? "",
    nonLus: p.conversation.nonLus ?? 0,
    enLigne: p.conversation.enLigne,
    conversation: p.conversation,
  });
  const lignes: Ligne[] = [];
  if (isAdmin) {
    for (const k of clientsTous) for (const p of k.personnes) lignes.push(personne(p, [k.societe.code, k.societe.raisonSociale].filter(Boolean).join(" · "), "client"));
    for (const p of equipeTous) lignes.push(personne(p, "Équipe du cabinet", "equipe"));
  } else if (avecCabinet) {
    const dernier = messages.filter((m) => m.conversationId === avecCabinet.id).sort((a, b) => b.envoyeLe.localeCompare(a.envoyeLe))[0] ?? null;
    lignes.push({
      id: avecCabinet.id,
      nom: cabinetNom,
      genre: "equipe",
      etiquette: `Le cabinet, ${cabinetEnLigne ? "en ligne" : `vu ${formatRelative(cabinetVu)}`}`,
      apercu: apercu(dernier, "Cabinet"),
      quand: dernier ? quand(dernier) : null,
      date: dernier?.envoyeLe ?? "9999",
      nonLus: avecCabinet.nonLus ?? 0,
      enLigne: cabinetEnLigne,
      conversation: avecCabinet,
    });
  }
  for (const g of groupesTous)
    lignes.push({
      id: g.conversation.id,
      nom: toTitleCase(g.conversation.titre ?? "Groupe"),
      genre: "groupe",
      etiquette: `Groupe · ${pluriel(g.conversation.membreIds?.length ?? 0, "membre")}`,
      apercu: apercu(g.dernier, g.dernier ? auteurDe(g.dernier) : null),
      quand: g.dernier ? quand(g.dernier) : null,
      date: g.dernier?.envoyeLe ?? "",
      nonLus: g.conversation.nonLus ?? 0,
      enLigne: false,
      conversation: g.conversation,
    });

  const q = sansAccent(recherche.trim());
  const garde = (l: Ligne) =>
    (!q || sansAccent(`${l.nom} ${l.etiquette} ${l.apercu ?? ""}`).includes(q)) &&
    (filtre === "tout" ||
      (filtre === "non_lus" && l.nonLus > 0) ||
      (filtre === "clients" && l.genre === "client") ||
      (filtre === "cabinet" && l.genre === "equipe") ||
      (filtre === "groupes" && l.genre === "groupe"));
  const visibles = lignes.filter(garde);
  // Une personne sans aucun échange se range à part, en bas ; le cabinet (côté client) et les groupes restent toujours dans la liste.
  const sansEchange = (l: Ligne) => !l.date && l.genre !== "groupe";
  const recentes = visibles.filter((l) => !sansEchange(l)).sort((a, b) => b.date.localeCompare(a.date));
  const muettes = visibles.filter(sansEchange).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const nonLus = conversations.reduce((n, c) => n + (c.nonLus ?? 0), 0);
  const choisie = conversations.find((c) => c.id === ouverte) ?? null;

  // Sur un grand écran, la conversation la plus récente s'ouvre d'elle-même : le volet de droite n'est jamais vide.
  const premiere = recentes[0]?.id ?? null;
  useEffect(() => {
    if (large && !ouverte && premiere && !params.get("conversation")) setOuverte(premiere);
  }, [large, ouverte, premiere, params]);

  if (!(isAdmin || can("messagerie")))
    return (
      <div className="tt sc">
        <div className="tt__large">
          <CoinTable />
          <EnteteModule titre="Messagerie" phrase="Votre compte n'a pas accès à la messagerie. Demandez ce droit au responsable du cabinet." />
        </div>
      </div>
    );

  const filtres: { id: Filtre; libelle: string; n?: number }[] = isAdmin
    ? [
        { id: "tout", libelle: "Tout" },
        { id: "non_lus", libelle: "Non lus", n: nonLus },
        { id: "clients", libelle: "Clients" },
        { id: "cabinet", libelle: "Cabinet" },
        { id: "groupes", libelle: "Groupes" },
      ]
    : [
        { id: "tout", libelle: "Tout" },
        { id: "non_lus", libelle: "Non lus", n: nonLus },
      ];
  const ouvrir = (id: string) => {
    setBrouillon("");
    setOuverte(id);
  };
  const rangee = (l: Ligne) => (
    <li key={l.id}>
      <button
        type="button"
        className={cn("sc-ligne", l.nonLus > 0 && "is-nouveau")}
        aria-current={ouverte === l.id ? "true" : undefined}
        style={{ "--ct-teinte": TEINTE[l.genre] } as CSSProperties}
        onClick={() => ouvrir(l.id)}
      >
        <Visage c={l.conversation} nom={l.nom} enLigne={l.enLigne} />
        <span className="sc-ligne__corps">
          <b>{l.nom}</b>
          <span className={`sc-tag is-${l.genre}`}>{l.etiquette}</span>
          <span className={cn("sc-ligne__dernier", !l.apercu && "is-vide")}>{l.apercu ?? "Aucun message : écrivez le premier."}</span>
        </span>
        <span className="sc-ligne__fin">
          {l.quand && <small>{l.quand}</small>}
          {l.nonLus > 0 && (
            <span className="sc-compte" aria-label={pluriel(l.nonLus, "message non lu", "messages non lus")}>
              {l.nonLus}
            </span>
          )}
        </span>
      </button>
    </li>
  );

  return (
    <div className="tt sc">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre="Messagerie"
          phrase={isAdmin ? "Vos conversations, la plus récente en haut. Cliquez pour lire et répondre." : "Écrivez au cabinet, ou à un groupe dont vous faites partie."}
          libelleTotaux="Messages"
          totaux={[{ cle: "nonlus", valeur: nonLus, libelle: nonLus > 1 ? "messages non lus" : "message non lu", alerte: nonLus > 0 }]}
          outils={
            isAdmin ? (
              <button type="button" className="em-b is-plein sc-nouveau" onClick={() => setNouveau(true)}>
                <Plus aria-hidden="true" />
                Nouveau message
              </button>
            ) : undefined
          }
        />

        <div className={cn("sc-boite", choisie && "is-ouverte")}>
          <section className="sc-boite__liste" aria-label="Conversations">
            <div className="sc-boite__outils">
              <label className="sc-chercher" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher dans la messagerie</span>
                <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher une personne, un client, un mot" />
              </label>
              <div className="sc-filtres" role="group" aria-label="Filtrer les conversations">
                {filtres.map((f) => (
                  <button key={f.id} type="button" aria-pressed={filtre === f.id} onClick={() => setFiltre(f.id)}>
                    {f.libelle}
                    {f.n ? <span>{f.n}</span> : null}
                  </button>
                ))}
              </div>
            </div>
            <ul className="sc-lignes" data-tour="page-primary-action">
              {recentes.map(rangee)}
              {muettes.length > 0 &&
                (voirSansEchange ? (
                  muettes.map(rangee)
                ) : (
                  <li className="sc-muettes">
                    <span>
                      <b>{pluriel(muettes.length, "contact")}</b> sans échange pour l'instant
                    </span>
                    <button type="button" className="tt-lien" onClick={() => setVoirSansEchange(true)}>
                      Afficher
                    </button>
                  </li>
                ))}
              {recentes.length + muettes.length === 0 && (
                <li className="sc-vide">{q ? `Aucune conversation ne répond à « ${recherche.trim()} ».` : filtre === "non_lus" ? "Aucun message non lu." : "Aucune conversation pour l'instant."}</li>
              )}
            </ul>
          </section>

          <section className="sc-volet" aria-label={choisie ? `Conversation avec ${nomDe(choisie)}` : "Conversation"}>
            {choisie ? (
              <Lettre
                key={choisie.id}
                c={choisie}
                nom={nomDe(choisie)}
                qui={quiDe(choisie)}
                enLigne={enLigne(choisie)}
                teinte={TEINTE[genre(choisie)]}
                societe={societeDe(choisie)}
                moi={moi}
                admin={isAdmin}
                monAdminId={monAdminId}
                auteurDe={auteurDe}
                brouillonInitial={brouillon}
                focus={large}
                peutJoindreDuDossier={Boolean(choisie.societeId && (isAdmin ? empById(choisie.employeId)?.role === "societe_employe" : true))}
                onRetour={() => setOuverte(null)}
                onFermee={() => setOuverte(null)}
              />
            ) : (
              <p className="sc-volet__vide">Choisissez une conversation dans la liste.</p>
            )}
          </section>
        </div>
      </div>

      <GrandeCarte ouverte={nouveau} onFermer={() => setNouveau(false)} titre="Nouveau message" className="sc-choix">
        {nouveau && (
          <NouveauMessage
            clients={clientsTous}
            equipe={equipeTous}
            groupes={groupesTous.map((g) => g.conversation)}
            onEcrire={(id) => {
              setNouveau(false);
              ouvrir(id);
            }}
            onCreerGroupe={() => {
              setNouveau(false);
              setNouveauGroupe(true);
            }}
          />
        )}
      </GrandeCarte>
      <GrandeCarte ouverte={nouveauGroupe} onFermer={() => setNouveauGroupe(false)} titre="Nouveau groupe">
        {nouveauGroupe && (
          <>
            <header className="ct-grande__tete">
              <b className="sc-nouvelle__titre">Un nouveau groupe</b>
              <ReposerCarte libelle="Fermer" />
            </header>
            <FormGroupe
              onFini={(id) => {
                setNouveauGroupe(false);
                if (id) ouvrir(id);
              }}
            />
          </>
        )}
      </GrandeCarte>
    </div>
  );
}

/** « Nouveau message » : un client (par société), une personne de l'équipe ou un groupe ; « Écrire » ouvre la conversation. */
function NouveauMessage({
  clients,
  equipe,
  groupes,
  onEcrire,
  onCreerGroupe,
}: {
  clients: CarteClient[];
  equipe: Correspondant[];
  groupes: Conversation[];
  onEcrire: (conversationId: string) => void;
  onCreerGroupe: () => void;
}) {
  const [cote, setCote] = useState<"clients" | "equipe" | "groupes">("clients");
  const [recherche, setRecherche] = useState("");
  const q = sansAccent(recherche.trim());
  const trouve = (t: string) => !q || sansAccent(t).includes(q);
  const date = (m: Message | null) => (m ? (jourDuFil(m.envoyeLe) === "Aujourd'hui" ? "Aujourd'hui" : dateCourte(m.envoyeLe)) : "Aucun échange");
  const ligne = (id: string, nom: string, role: string, c: Conversation, enLigne: boolean, quand: string) => (
    <li key={id}>
      <button type="button" className="sc-choix__personne" onClick={() => onEcrire(id)}>
        <Visage c={c} nom={nom} enLigne={enLigne} />
        <span>
          <b>{nom}</b>
          <small>{role}</small>
        </span>
        <small className="sc-choix__quand">{quand}</small>
        <span className="sc-choix__ecrire" aria-hidden="true">
          <SendHorizontal />
          Écrire
        </span>
      </button>
    </li>
  );
  const societes = [...clients]
    .sort((a, b) => a.societe.raisonSociale.localeCompare(b.societe.raisonSociale, "fr"))
    .map((k) => ({ ...k, personnes: trouve(`${k.societe.code} ${k.societe.raisonSociale}`) ? k.personnes : k.personnes.filter((p) => trouve(`${p.employe.prenom} ${p.employe.nom}`)) }))
    .filter((k) => k.personnes.length > 0 || trouve(`${k.societe.code} ${k.societe.raisonSociale}`));
  const membres = equipe.filter((p) => trouve(`${p.employe.prenom} ${p.employe.nom} ${p.role}`));
  const lesGroupes = groupes.filter((g) => trouve(g.titre ?? ""));
  const onglets = [
    { id: "clients" as const, libelle: "Clients" },
    { id: "equipe" as const, libelle: "Équipe du cabinet" },
    { id: "groupes" as const, libelle: "Groupes" },
  ];
  return (
    <div className="sc-choix__corps">
      <header className="sc-choix__tete">
        <div>
          <h2>Nouveau message</h2>
          <p>Choisissez la personne : la conversation s'ouvre, prête à écrire.</p>
        </div>
        <ReposerCarte libelle="Fermer" />
      </header>
      <label className="sc-chercher">
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher un client ou une personne</span>
        <input type="search" autoFocus value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client ou une personne" />
      </label>
      <div className="sc-filtres" role="group" aria-label="À qui écrire">
        {onglets.map((o) => (
          <button key={o.id} type="button" aria-pressed={cote === o.id} onClick={() => setCote(o.id)}>
            {o.libelle}
          </button>
        ))}
      </div>
      <div className="sc-choix__liste">
        {cote === "clients" &&
          (societes.length === 0 ? (
            <p className="sc-vide">Aucun client ne répond à cette recherche.</p>
          ) : (
            societes.map((k) => (
              <section key={k.societe.id} className="sc-choix__societe" aria-label={k.societe.raisonSociale}>
                <h3>
                  {k.societe.code && <span>{k.societe.code}</span>}
                  {k.societe.raisonSociale}
                </h3>
                {k.personnes.length === 0 ? (
                  <p className="sc-doux">
                    Pas encore de compte client.{" "}
                    <Link to="/societes" className="tt-lien">
                      Le créer dans Sociétés
                    </Link>
                  </p>
                ) : (
                  <ul>{k.personnes.map((p) => ligne(p.conversation.id, `${p.employe.prenom} ${p.employe.nom}`, p.role, p.conversation, p.conversation.enLigne, date(p.dernier)))}</ul>
                )}
              </section>
            ))
          ))}
        {cote === "equipe" &&
          (membres.length === 0 ? (
            <p className="sc-vide">Personne dans l'équipe ne répond à cette recherche.</p>
          ) : (
            <ul>{membres.map((p) => ligne(p.conversation.id, `${p.employe.prenom} ${p.employe.nom}`, p.role, p.conversation, p.conversation.enLigne, date(p.dernier)))}</ul>
          ))}
        {cote === "groupes" && (
          <>
            <button type="button" className="tt-b is-petit sc-choix__creer" onClick={onCreerGroupe}>
              <Plus aria-hidden="true" />
              Créer un groupe
            </button>
            {lesGroupes.length === 0 ? (
              <p className="sc-vide">Aucun groupe pour l'instant.</p>
            ) : (
              <ul>{lesGroupes.map((g) => ligne(g.id, toTitleCase(g.titre ?? "Groupe"), pluriel(g.membreIds?.length ?? 0, "membre"), g, false, ""))}</ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function Visage({ c, nom, enLigne }: { c: Conversation; nom: string; enLigne: boolean }) {
  return (
    <span className="sc-visage" aria-hidden="true">
      {c.type === "groupe" ? <Users /> : initials(nom)}
      {enLigne && <i className="sc-present" />}
    </span>
  );
}

/** La conversation ouverte dans le volet : le fil, les pièces agrafées, la ligne pour répondre. */
function Lettre({
  c,
  nom,
  qui,
  enLigne,
  teinte,
  societe,
  moi,
  admin,
  monAdminId,
  auteurDe,
  brouillonInitial,
  focus,
  peutJoindreDuDossier,
  onRetour,
  onFermee,
}: {
  c: Conversation;
  nom: string;
  qui: string;
  enLigne: boolean;
  teinte: string;
  societe: { id: string; code: string; raisonSociale: string } | null;
  moi: string;
  admin: boolean;
  monAdminId?: string | null;
  auteurDe: (m: Message) => string;
  brouillonInitial: string;
  /** Mettre le curseur dans la ligne pour répondre (grand écran) ; sur téléphone, le clavier ne s'ouvre pas tout seul. */
  focus: boolean;
  peutJoindreDuDossier: boolean;
  onRetour: () => void;
  onFermee: () => void;
}) {
  const messages = useData((s) => s.messages);
  const addMessage = useData((s) => s.addMessage);
  const toggleReaction = useData((s) => s.toggleReaction);
  const marquerLu = useData((s) => s.markConversationRead);
  const deleteGroupConversation = useData((s) => s.deleteGroupConversation);
  const noeuds = useNoeuds();
  const [texte, setTexte] = useState(brouillonInitial);
  const [piece, setPiece] = useState<PieceJointe | null>(null);
  const [groupe, setGroupe] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [choixDossier, setChoixDossier] = useState(false);
  const [mention, setMention] = useState(false);
  const [vueFichiers, setVueFichiers] = useState(false);
  const employes = useEmployes();
  const { isAdmin: estAdmin, canManageCollaborateurs } = usePermissions();
  const cabinet = estAdmin || canManageCollaborateurs;
  const fichier = useRef<HTMLInputElement>(null);
  const bas = useRef<HTMLDivElement>(null);
  const fil = useMemo(() => messages.filter((m) => m.conversationId === c.id).sort((a, b) => a.envoyeLe.localeCompare(b.envoyeLe)), [messages, c.id]);
  const cleReaction = admin ? (monAdminId ? `admin:${monAdminId}` : null) : moi;
  // Mentions et fichiers échangés ; la seule ouverture vers le dossier du client est sa structuration (décision du 18/12/2026).
  const mentionnables = cabinet ? employes.filter((e) => e.role !== "societe_employe" && e.statut === "actif").map((e) => `${e.prenom} ${e.nom}`) : [];
  const fichiers = fil.filter((m) => m.pieceJointe);
  const ajouter = (bout: string) => setTexte((t) => (t && !t.endsWith(" ") ? `${t} ${bout}` : `${t}${bout}`));


  // Ouvrir la carte, c'est lire : y compris un message arrivé pendant qu'elle est ouverte.
  useEffect(() => {
    marquerLu(c.id, moi);
  }, [c.id, fil.length, marquerLu, moi]);
  useEffect(() => {
    bas.current?.scrollIntoView({ block: "end" });
  }, [fil.length]);

  async function joindre(f: File) {
    if (f.size > MAX_OCTETS) return toast.error(`Fichier trop volumineux (${formatFileSize(f.size)}) : 8 Mo au plus.`);
    try {
      setPiece({ libelle: f.name, dataUrl: await readFileAsDataUrl(f), mime: f.type, tailleOctets: f.size });
    } catch {
      toast.error("Impossible de lire ce fichier.");
    }
  }
  async function joindreDuDossier(n: Noeud) {
    let dataUrl: string | undefined;
    try {
      dataUrl = await contenuNoeud(n);
    } catch {
      dataUrl = undefined;
    }
    setPiece({ libelle: n.libelle, noeudId: n.id, dataUrl });
    setChoixDossier(false);
    if (!dataUrl) toast.warning("Ce document n'a pas de contenu enregistré : il est joint en référence seule.");
  }
  function envoyer(e?: FormEvent) {
    e?.preventDefault();
    if (!texte.trim() && !piece) return;
    void addMessage({ conversationId: c.id, auteurId: moi, contenu: texte.trim(), envoyeLe: new Date().toISOString(), statut: "envoye", pieceJointe: piece ?? undefined });
    setTexte("");
    setPiece(null);
  }

  const actions: ActionCarte[] = [
    { libelle: vueFichiers ? "Revenir aux messages" : `Fichiers échangés (${fichiers.length})`, icone: FileText, onChoisir: () => setVueFichiers((v) => !v) },
    ...(admin && c.type === "groupe"
      ? [
          { libelle: "Modifier le groupe", icone: Pencil, onChoisir: () => setGroupe(true) },
          { libelle: "Supprimer le groupe", icone: Trash2, rouge: true, onChoisir: () => setSupprimer(true) },
        ]
      : []),
  ];
  const fichiersDuClient = peutJoindreDuDossier && societe ? noeuds.filter((n) => n.type === "fichier" && n.societeId === societe.id) : [];

  let jour = "";
  return (
    <>
      <header className="sc-grande__tete" style={{ "--ct-teinte": teinte } as CSSProperties}>
        <button type="button" className="sc-retour" aria-label="Revenir aux conversations" onClick={onRetour}>
          <ArrowLeft aria-hidden="true" />
        </button>
        <Visage c={c} nom={nom} enLigne={enLigne} />
        <div>
          <h2>{nom}</h2>
          <small>{qui}</small>
        </div>
        {societe && admin && (
          <Link className="sc-etiquette" to={`/structuration?societe=${encodeURIComponent(societe.id)}`}>
            <FolderOpen aria-hidden="true" />
            Ouvrir la structuration
          </Link>
        )}
        <MenuCarte libelle={`Autres actions : ${nom}`} actions={actions} />
      </header>
      {supprimer && (
        <ConfirmationCarte
          titre={`Supprimer le groupe ${nom} ?`}
          confirmer="Supprimer le groupe"
          onAnnuler={() => setSupprimer(false)}
          onConfirmer={() => void deleteGroupConversation(c.id).then(onFermee)}
        >
          <p>Le groupe et tous ses messages disparaissent, sans retour possible.</p>
        </ConfirmationCarte>
      )}
      {groupe ? (
        <FormGroupe groupe={c} onFini={() => setGroupe(false)} />
      ) : vueFichiers ? (
        <div className="sc-fichiers">
          <h3>Fichiers échangés <small>{fichiers.length}</small></h3>
          {fichiers.length === 0 ? (
            <p className="sc-fil__vide">Aucun fichier échangé. Les pièces jointes de cette conversation apparaîtront ici.</p>
          ) : (
            <ul aria-label="Fichiers échangés">
              {[...fichiers].reverse().map((m) => (
                <li key={m.id}>
                  <small>{estDeMoi(m, moi, admin, monAdminId) ? "Vous" : auteurDe(m)} · {jourDuFil(m.envoyeLe)} · {formatTime(m.envoyeLe)}</small>
                  <Agrafe m={m} societeId={admin ? (societe?.id ?? null) : null} noeuds={noeuds} />
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="tt-lien" onClick={() => setVueFichiers(false)}>Revenir aux messages</button>
        </div>
      ) : (
        <>
          <ol className="sc-fil" aria-label={`Messages avec ${nom}`}>
            {fil.length === 0 && <li className="sc-fil__vide">Aucun message pour l'instant : écrivez le premier.</li>}
            {fil.map((m) => {
              const j = jourDuFil(m.envoyeLe);
              const sep = j !== jour ? (jour = j) : null;
              const deMoi = estDeMoi(m, moi, admin, monAdminId);
              const reactions = Object.entries(m.reactions ?? {}).filter(([, p]) => p.length > 0);
              return (
                <li key={m.id} className={cn(deMoi && "is-moi")}>
                  {sep && <span className="sc-jour">{sep}</span>}
                  <div className="sc-bulle">
                    {!deMoi && (c.type === "groupe" || m.auteurId === "me") && <b className="sc-bulle__auteur">{auteurDe(m)}</b>}
                    {m.contenu && <p>{m.contenu}</p>}
                    {m.pieceJointe && <Agrafe m={m} societeId={admin ? (societe?.id ?? null) : null} noeuds={noeuds} />}
                    <small>
                      {formatTime(m.envoyeLe)}
                      {deMoi &&
                        (m.statut === "lu" ? (
                          <>
                            <CheckCheck aria-hidden="true" /> Lu
                          </>
                        ) : (
                          <>
                            <Check aria-hidden="true" /> Envoyé
                          </>
                        ))}
                    </small>
                  </div>
                  {(reactions.length > 0 || cleReaction) && (
                    <div className="sc-reactions">
                      {reactions.map(([emoji, p]) => (
                        <button
                          key={emoji}
                          type="button"
                          aria-pressed={Boolean(cleReaction && p.includes(cleReaction))}
                          disabled={!cleReaction}
                          onClick={() => cleReaction && void toggleReaction(m.id, emoji, cleReaction)}
                          aria-label={`${emoji} : ${p.length}`}
                        >
                          {emoji} {p.length}
                        </button>
                      ))}
                      {cleReaction && !deMoi && (
                        <span className="sc-reagir">
                          <SmilePlus aria-hidden="true" />
                          {REACTIONS.filter((r) => !reactions.some(([e]) => e === r)).map((r) => (
                            <button key={r} type="button" onClick={() => void toggleReaction(m.id, r, cleReaction)} aria-label={`Réagir avec ${r}`}>
                              {r}
                            </button>
                          ))}
                        </span>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
            <div ref={bas} />
          </ol>
          <form className="sc-ecrire" onSubmit={envoyer}>
            {mention && mentionnables.length > 0 && (
              <div className="sc-ecrire__dossier">
                <ChoixTable
                  aria-label="Mentionner une personne"
                  value=""
                  placeholder="Mentionner une personne du cabinet"
                  options={mentionnables.map((n) => ({ value: n, label: n }))}
                  onChange={(n) => {
                    ajouter(`@${n} `);
                    setMention(false);
                  }}
                />
              </div>
            )}
            {piece && (
              <span className="sc-ecrire__piece">
                <FileText aria-hidden="true" />
                {piece.libelle}
                <button type="button" onClick={() => setPiece(null)} aria-label="Retirer la pièce">
                  <X aria-hidden="true" />
                </button>
              </span>
            )}
            {choixDossier && (
              <div className="sc-ecrire__dossier">
                {fichiersDuClient.length === 0 ? (
                  <small>Aucun document dans le dossier de ce client.</small>
                ) : (
                  <ChoixTable
                    aria-label="Document du dossier à joindre"
                    value=""
                    placeholder="Choisir un document du dossier"
                    options={fichiersDuClient.map((n) => ({ value: n.id, label: n.libelle }))}
                    onChange={(id) => {
                      const n = fichiersDuClient.find((x) => x.id === id);
                      if (n) void joindreDuDossier(n);
                    }}
                  />
                )}
              </div>
            )}
            <div className="sc-ecrire__boite">
              <input ref={fichier} type="file" hidden onChange={(e) => (e.target.files?.[0] && void joindre(e.target.files[0]), (e.target.value = ""))} />
              <label className="sr-only" htmlFor="sc-ecrire">
                Écrire à {nom}
              </label>
              <textarea
                id="sc-ecrire"
                rows={2}
                value={texte}
                autoFocus={focus}
                onChange={(e) => setTexte(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && envoyer(e)}
                placeholder={c.type === "groupe" ? "Écrire à tout le groupe…" : `Écrire à ${nom.split(" ")[0]}…`}
              />
              <div className="sc-ecrire__ligne">
                <button type="button" className="sc-ecrire__bouton" aria-label="Joindre un fichier de l'ordinateur" title="Joindre un fichier" onClick={() => fichier.current?.click()}>
                  <Paperclip aria-hidden="true" />
                </button>
                {fichiersDuClient.length > 0 && (
                  <button type="button" className="sc-ecrire__bouton" aria-label="Joindre un document du dossier" title="Joindre un document du dossier" aria-expanded={choixDossier} onClick={() => setChoixDossier((v) => !v)}>
                    <FolderOpen aria-hidden="true" />
                  </button>
                )}
                {mentionnables.length > 0 && (
                  <button type="button" className="sc-ecrire__bouton" aria-label="Mentionner une personne" title="Mentionner une personne" aria-expanded={mention} onClick={() => setMention((v) => !v)}>
                    <AtSign aria-hidden="true" />
                  </button>
                )}
                <button type="submit" className="sc-ecrire__envoyer" disabled={!texte.trim() && !piece} aria-label="Envoyer">
                  <SendHorizontal aria-hidden="true" />
                  <span aria-hidden="true">Envoyer</span>
                </button>
              </div>
            </div>
          </form>
        </>
      )}
    </>
  );
}

/** Une pièce jointe agrafée au message : on la télécharge, et le cabinet la classe dans le dossier du client. */
function Agrafe({ m, societeId, noeuds }: { m: Message; societeId: string | null; noeuds: Noeud[] }) {
  const addNoeud = useData((s) => s.addNoeud);
  const pj = m.pieceJointe!;
  const [classer, setClasser] = useState(false);
  const [classee, setClassee] = useState(false);
  const propre = Boolean(pj.dataUrl || pj.aContenu);
  const noeud = !propre && pj.noeudId ? noeuds.find((n) => n.id === pj.noeudId) : undefined;
  const disponible = propre || noeudADuContenu(noeud);
  const dossiers = societeId ? noeuds.filter((n) => n.type === "dossier" && n.societeId === societeId) : [];
  const racine = dossiers.find((n) => n.parentId === null && n.description === RACINE_SOCIETE_DESCRIPTION) ?? dossiers.find((n) => !dossiers.some((p) => p.id === n.parentId));
  const [cible, setCible] = useState(racine?.id ?? "");
  const chemin = (id: string) => {
    const parts: string[] = [];
    let cur = noeuds.find((n) => n.id === id);
    while (cur) {
      parts.unshift(cur.libelle);
      const parent = cur.parentId;
      cur = parent ? noeuds.find((n) => n.id === parent) : undefined;
    }
    return parts.join(" › ");
  };
  const contenu = () => (propre ? contenuPieceJointe(m.id, pj) : noeud ? contenuNoeud(noeud) : Promise.resolve(undefined));

  async function telecharger() {
    try {
      const d = await contenu();
      if (d) downloadDataUrl(d, pj.libelle);
    } catch {
      toast.error("Téléchargement impossible.");
    }
  }
  async function poser() {
    let dataUrl: string | undefined;
    try {
      dataUrl = await contenu();
    } catch {
      dataUrl = undefined;
    }
    if (!dataUrl) return toast.error("Le contenu de cette pièce n'est pas disponible.");
    const parent = noeuds.find((n) => n.id === cible);
    try {
      await addNoeud({
        libelle: pj.libelle,
        description: "",
        type: "fichier",
        societeId: parent?.societeId ?? societeId,
        parentId: cible || null,
        format: fileExtension(pj.libelle),
        taille: pj.tailleOctets ? formatFileSize(pj.tailleOctets) : undefined,
        dataUrl,
      });
      setClassee(true);
      setClasser(false);
      toast.success("Classée dans le dossier", { description: pj.libelle });
    } catch {
      toast.error("Impossible de classer ce fichier.");
    }
  }

  return (
    <span className="sc-agrafe">
      <FileText aria-hidden="true" />
      <span className="sc-agrafe__nom">
        <b>{pj.libelle}</b>
        <small>{pj.tailleOctets ? formatFileSize(pj.tailleOctets) : disponible ? "Document" : "Référence seule, sans contenu"}</small>
      </span>
      {disponible && (
        <button type="button" className="tt-lien sc-agrafe__geste" onClick={() => void telecharger()}>
          <Download aria-hidden="true" />
          Télécharger
        </button>
      )}
      {societeId &&
        disponible &&
        (classee ? (
          <em>
            <Check aria-hidden="true" />
            Classée
          </em>
        ) : classer ? (
          <span className="sc-agrafe__classer">
            {dossiers.length === 0 ? (
              <small>Ce client n'a pas encore de dossiers.</small>
            ) : (
              <>
                <ChoixTable aria-label="Dossier où classer la pièce" value={cible} onChange={setCible} options={dossiers.map((d) => ({ value: d.id, label: chemin(d.id) }))} />
                <button type="button" className="tt-b is-petit is-plein" onClick={() => void poser()}>
                  Classer
                </button>
              </>
            )}
            <button type="button" className="tt-lien" onClick={() => setClasser(false)}>
              Annuler
            </button>
          </span>
        ) : (
          <button type="button" className="tt-lien sc-agrafe__geste" onClick={() => setClasser(true)}>
            <FolderInput aria-hidden="true" />
            Classer dans le dossier
          </button>
        ))}
    </span>
  );
}

/** Créer ou modifier un groupe : un titre et ses membres (administrateur). */
function FormGroupe({ groupe, onFini }: { groupe?: Conversation; onFini: (id?: string) => void }) {
  const employes = useEmployes();
  const addGroupConversation = useData((s) => s.addGroupConversation);
  const updateGroupConversation = useData((s) => s.updateGroupConversation);
  const [titre, setTitre] = useState(groupe?.titre ?? "");
  const [membres, setMembres] = useState<string[]>(groupe?.membreIds ?? []);
  const [erreur, setErreur] = useState<string | null>(null);
  const actifs = employes.filter((e) => e.statut !== "inactif").sort((a, b) => a.prenom.localeCompare(b.prenom, "fr"));
  async function valider(e: FormEvent) {
    e.preventDefault();
    if (titre.trim().length < 2) return setErreur("Donnez un nom au groupe.");
    if (membres.length === 0) return setErreur("Choisissez au moins une personne.");
    if (groupe) {
      await updateGroupConversation(groupe.id, { titre: titre.trim(), membreIds: membres });
      onFini(groupe.id);
    } else {
      const g = await addGroupConversation({ titre: titre.trim(), membreIds: membres });
      onFini(g.id);
    }
  }
  return (
    <form className="sc-groupe" onSubmit={(e) => void valider(e)}>
      <label className="ct-champ">
        Nom du groupe
        <input autoFocus value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Par exemple : Paie de décembre" />
      </label>
      <fieldset>
        <legend>Membres ({membres.length})</legend>
        <ul>
          {actifs.map((e) => {
            const on = membres.includes(e.id);
            return (
              <li key={e.id}>
                <button type="button" role="checkbox" aria-checked={on} onClick={() => setMembres((l) => (on ? l.filter((x) => x !== e.id) : [...l, e.id]))}>
                  <span className="sc-coche" aria-hidden="true">
                    <Check />
                  </span>
                  {e.prenom} {e.nom}
                  <small>{e.role === "societe_employe" ? "Client" : e.type}</small>
                </button>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
      <div className="sc-groupe__boutons">
        <button type="button" className="tt-b is-petit" onClick={() => onFini()}>
          Annuler
        </button>
        <button type="submit" className="tt-b is-petit is-plein">
          {groupe ? "Enregistrer le groupe" : "Créer le groupe"}
        </button>
      </div>
    </form>
  );
}
