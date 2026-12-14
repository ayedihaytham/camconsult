import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  AtSign,
  Building2,
  Check,
  CheckCheck,
  Download,
  FileText,
  FolderInput,
  FolderOpen,
  ListPlus,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Send,
  SmilePlus,
  Trash2,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { ConfirmationCarte, GrandeCarte, MenuCarte, RangTable, ReposerCarte, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { RACINE_SOCIETE_DESCRIPTION } from "@/lib/classement";
import { contenuNoeud, contenuPieceJointe, noeudADuContenu } from "@/lib/contenus";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { estDeMoi, jourDuFil } from "@/lib/messagerie/courrier";
import { rangerClients, rangerEquipe, rangerGroupes, type CarteClient, type Correspondant } from "@/lib/messagerie/correspondants";
import { TEINTE_TYPE } from "@/lib/societes/cartesVisite";
import { cn, formatRelative, formatTime, initials, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useConversations, useData, useEmployes, useNoeuds, useSocietes, useTaches } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { COLLECTE_STATUT_LABELS } from "@/lib/collecte/tabs";
import type { Collecte } from "@/types";
import type { Conversation, Message, Noeud } from "@/types";
import "./courrier.css";
import { lienSociete } from "@/lib/societeContext";

const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const MAX_OCTETS = 8 * 1024 * 1024;
const REACTIONS = ["👍", "✅", "🙏"];
/** Teinte de repère : client, équipe ou groupe (catégories, jamais un état). */
const TEINTE = { client: "var(--cs-kraft)", equipe: "hsl(var(--chart-4))", groupe: "hsl(var(--chart-2))" };
type Genre = keyof typeof TEINTE;
type Cote = "clients" | "cabinet";

type PieceJointe = NonNullable<Message["pieceJointe"]>;

/**
 * Messagerie : « les correspondants » (docs/messagerie-correspondants.md). Une carte par client ; elle se déplie sur place sur son
 * responsable et ses délégués, puis la conversation s'ouvre en grand ; une pièce jointe s'y agrafe et se classe dans le dossier du client.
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
  const [recherche, setRecherche] = useState("");
  // Filtres d'app comptabole : toutes, non lues, sans échange (les groupes ont leur rangée).
  const [filtreConv, setFiltreConv] = useState<"toutes" | "non_lues" | "sans_echange">("toutes");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState("");
  const [nouveauGroupe, setNouveauGroupe] = useState(false);
  const [deplie, setDepliee] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const cote: Cote = params.get("cote") === "cabinet" ? "cabinet" : "clients";

  // Lien venu d'ailleurs (tableau de bord…) : ouvre la conversation demandée, avec un message déjà préparé, une seule fois.
  useEffect(() => {
    const cible = params.get("conversation");
    if (!cible || !conversations.some((c) => c.id === cible)) return;
    setOuverte(cible);
    setBrouillon(params.get("brouillon") ?? "");
    setParams(params.get("cote") === "cabinet" ? { cote: "cabinet" } : {}, { replace: true });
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

  const garde = (c: Conversation, dernier: Message | null) =>
    filtreConv === "toutes" || (filtreConv === "non_lues" ? (c.nonLus ?? 0) > 0 : !dernier);
  const clientsBruts = useMemo(
    () =>
      isAdmin
        ? rangerClients({
            societes,
            employes,
            conversations,
            messages,
            recherche,
          })
        : [],
    [isAdmin, societes, employes, conversations, messages, recherche],
  );
  const clients = clientsBruts
    .map((k) => ({ ...k, personnes: k.personnes.filter((p) => garde(p.conversation, p.dernier)) }))
    .filter((k) => filtreConv === "toutes" || k.personnes.length > 0);
  const equipe = (isAdmin ? rangerEquipe({ employes, conversations, messages, recherche }) : []).filter((p) => garde(p.conversation, p.dernier));
  const groupes = rangerGroupes(conversations, messages, recherche).filter((g) => garde(g.conversation, g.dernier));
  const nonLus = conversations.reduce((n, c) => n + (c.nonLus ?? 0), 0);
  const choisie = conversations.find((c) => c.id === ouverte) ?? null;
  const avecCabinet = isAdmin ? null : (conversations.find((c) => c.type === "direct" && c.employeId === employeId) ?? null);
  const basculer = (id: string) => setDepliee((d) => (d === id ? null : id));
  const choisirCote = (c: Cote) => {
    setDepliee(null);
    setParams(c === "cabinet" ? { cote: "cabinet" } : {}, { replace: true });
  };
  const nonLusEquipe = equipe.reduce((n, p) => n + p.conversation.nonLus, 0);
  const nonLusGroupesTous = groupes.reduce((n, g) => n + g.conversation.nonLus, 0);
  const cotes: { id: Cote; libelle: string; aide: string; nonLus: number; teinte: string }[] = [
    { id: "clients", libelle: "Vos clients", aide: pluriel(clients.length, "société"), nonLus: clients.reduce((n, c) => n + c.nonLus, 0), teinte: TEINTE.client },
    { id: "cabinet", libelle: "Le cabinet", aide: "L'équipe et les groupes", nonLus: nonLusEquipe + nonLusGroupesTous, teinte: TEINTE.equipe },
  ];

  if (!(isAdmin || can("messagerie")))
    return (
      <div className="tt sc">
        <div className="tt__large">
          <CoinTable />
          <EnteteModule titre="Messagerie" phrase="Votre compte n'a pas accès à la messagerie. Demandez ce droit au responsable du cabinet." />
        </div>
      </div>
    );

  const apercu = (m: Message | null, deQui: string | null) =>
    m ? `${estDeMoi(m, moi, isAdmin, monAdminId) ? "Vous : " : deQui ? `${deQui.split(" ")[0]} : ` : ""}${m.contenu || m.pieceJointe?.libelle || ""}` : null;
  const quand = (m: Message) => (jourDuFil(m.envoyeLe) === "Aujourd'hui" ? formatTime(m.envoyeLe) : `${jourDuFil(m.envoyeLe)}, ${formatTime(m.envoyeLe)}`);
  const ligne = (p: Correspondant): LignePersonne => ({
    id: p.conversation.id,
    nom: `${p.employe.prenom} ${p.employe.nom}`,
    qui: `${p.role}, ${p.conversation.enLigne ? "en ligne" : p.employe.derniereConnexion ? `vu ${formatRelative(p.employe.derniereConnexion)}` : "jamais connecté"}`,
    conversation: p.conversation,
    enLigne: p.conversation.enLigne,
    apercu: apercu(p.dernier, p.dernier?.auteurId === p.employe.id ? `${p.employe.prenom}` : null),
    quand: p.dernier ? quand(p.dernier) : null,
  });

  const carteClient = (c: CarteClient, k: number) => {
    const id = c.societe.id;
    const depliee = deplie === id;
    const responsable = c.personnes.find((p) => p.role === "Responsable");
    const delegues = c.personnes.filter((p) => p.role === "Délégué").length;
    const texte = apercu(c.dernier, c.dernierDe ? c.dernierDe.employe.prenom : null);
    return (
      <Fragment key={id}>
        <li
          style={
            {
              "--k": k,
              "--ct-teinte": TEINTE_TYPE[c.societe.theme],
            } as CSSProperties
          }
        >
          <button
            type="button"
            className={cn("sc-client", depliee && "is-depliee", c.nonLus > 0 && "is-nouveau")}
            aria-expanded={depliee}
            aria-controls={depliee ? `sc-depli-${id}` : undefined}
            onClick={() => basculer(id)}
          >
            <span className="sc-client__haut">
              <b className="sc-client__code">{c.societe.code || "···"}</b>
              {c.nonLus > 0 && (
                <span className="sc-compte" aria-label={pluriel(c.nonLus, "message non lu", "messages non lus")}>
                  {c.nonLus}
                </span>
              )}
            </span>
            <span className="sc-client__nom">{c.societe.raisonSociale}</span>
            <span className="sc-client__qui">
              {c.enLigne && <i className="sc-present is-ligne" aria-hidden="true" />}
              {responsable
                ? `${responsable.employe.prenom} ${responsable.employe.nom}${delegues ? `, et ${pluriel(delegues, "délégué")}` : ""}`
                : c.personnes.length
                  ? pluriel(c.personnes.length, "délégué")
                  : "Aucun compte client"}
            </span>
            <span className={cn("sc-client__dernier", !texte && "is-vide")}>{texte ?? "Aucun échange pour l'instant"}</span>
            {c.dernier && <span className="sc-client__quand">{quand(c.dernier)}</span>}
          </button>
        </li>
        {depliee && (
          <Depli
            id={`sc-depli-${id}`}
            titre={c.societe.raisonSociale}
            aide="À qui écrire ?"
            teinte={TEINTE_TYPE[c.societe.theme]}
            lien={{
              vers: lienSociete(id),
              libelle: `Ouvrir ${c.societe.code || c.societe.raisonSociale}`,
            }}
            personnes={c.personnes.map(ligne)}
            vide={
              <>
                Cette société n'a pas encore de compte client. Créez celui du responsable depuis sa carte, dans{" "}
                <Link to="/societes" className="tt-lien">
                  Sociétés
                </Link>
                .
              </>
            }
            onEcrire={setOuverte}
            onFermer={() => setDepliee(null)}
          />
        )}
      </Fragment>
    );
  };

  const carteRegroupee = ({
    id,
    titre,
    sous,
    texte,
    nonLu,
    icone: Icone,
    teinte,
    k,
    onClick,
  }: {
    id: string;
    titre: string;
    sous: string;
    texte: string | null;
    nonLu: number;
    icone: typeof Users;
    teinte: string;
    k: number;
    onClick?: () => void;
  }) => (
    <li key={id} style={{ "--k": k, "--ct-teinte": teinte } as CSSProperties}>
      <button
        type="button"
        className={cn("sc-client is-cabinet", deplie === id && "is-depliee", nonLu > 0 && "is-nouveau")}
        aria-expanded={onClick ? undefined : deplie === id}
        aria-controls={!onClick && deplie === id ? `sc-depli-${id}` : undefined}
        onClick={onClick ?? (() => basculer(id))}
      >
        <span className="sc-client__haut">
          <Icone className="sc-client__icone" aria-hidden="true" />
          {nonLu > 0 && (
            <span className="sc-compte" aria-label={pluriel(nonLu, "message non lu", "messages non lus")}>
              {nonLu}
            </span>
          )}
        </span>
        <span className="sc-client__nom">{titre}</span>
        <span className="sc-client__qui">{sous}</span>
        <span className={cn("sc-client__dernier", !texte && "is-vide")}>{texte ?? "Aucun échange pour l'instant"}</span>
      </button>
    </li>
  );

  const depliGroupes = deplie === "groupes" && (
    <Depli
      key="depli-groupes"
      id="sc-depli-groupes"
      titre="Les groupes"
      aide={isAdmin ? "Choisissez un groupe, ou créez-en un." : "Choisissez un groupe."}
      teinte={TEINTE.groupe}
      personnes={groupes.map((g) => ({
        id: g.conversation.id,
        nom: toTitleCase(g.conversation.titre ?? "Groupe"),
        qui: pluriel(g.conversation.membreIds?.length ?? 0, "membre"),
        conversation: g.conversation,
        enLigne: false,
        apercu: apercu(g.dernier, g.dernier ? auteurDe(g.dernier) : null),
        quand: g.dernier ? quand(g.dernier) : null,
      }))}
      vide="Aucun groupe pour l'instant."
      enPlus={
        isAdmin ? (
          <button type="button" className="tt-b is-petit" onClick={() => setNouveauGroupe(true)}>
            <Plus aria-hidden="true" />
            Créer un groupe
          </button>
        ) : null
      }
      onEcrire={setOuverte}
      onFermer={() => setDepliee(null)}
    />
  );
  const nonLusGroupes = groupes.reduce((n, g) => n + g.conversation.nonLus, 0);
  const dernierGroupe = groupes.find((g) => g.dernier);
  const carteGroupes = (k: number) =>
    carteRegroupee({
      id: "groupes",
      titre: "Les groupes",
      sous: groupes.length ? pluriel(groupes.length, "groupe") : "Aucun groupe",
      texte: dernierGroupe
        ? `${toTitleCase(dernierGroupe.conversation.titre ?? "Groupe")} : ${dernierGroupe.dernier!.contenu || dernierGroupe.dernier!.pieceJointe?.libelle || ""}`
        : null,
      nonLu: nonLusGroupes,
      icone: Users,
      teinte: TEINTE.groupe,
      k,
    });
  const rien = recherche.trim() && clients.length + equipe.length + groupes.length === 0;

  return (
    <div className="tt sc">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre="Messagerie"
          phrase={isAdmin ? "Choisissez un client, puis la personne à qui écrire." : "Écrivez au cabinet, ou à un groupe dont vous faites partie."}
          libelleTotaux="Messages"
          totaux={[{ cle: "nonlus", valeur: nonLus, libelle: nonLus > 1 ? "messages non lus" : "message non lu", alerte: nonLus > 0 }]}
          outils={
            <>
            <label className="tt-recherche sc-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher dans la messagerie</span>
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, une personne, un mot" />
            </label>
            <ChoixTable
              ton="sombre"
              aria-label="Filtrer les conversations"
              className="sc-filtre"
              value={filtreConv}
              onChange={(v) => setFiltreConv(v as typeof filtreConv)}
              options={[
                { value: "toutes", label: "Toutes les conversations" },
                { value: "non_lues", label: "Non lues" },
                { value: "sans_echange", label: "Sans échange" },
              ]}
            />
            </>
          }
        />

        {isAdmin ? (
          <>
            <div className="sc-onglets" role="tablist" aria-label="Vos clients ou le cabinet">
              {cotes.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  role="tab"
                  id={`sc-onglet-${o.id}`}
                  aria-selected={cote === o.id}
                  aria-controls="sc-rangement"
                  tabIndex={cote === o.id ? 0 : -1}
                  className="sc-onglet"
                  style={{ "--ct-teinte": o.teinte } as CSSProperties}
                  onClick={() => choisirCote(o.id)}
                  onKeyDown={(e) => {
                    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
                    e.preventDefault();
                    const autre = cotes.find((x) => x.id !== o.id)!;
                    choisirCote(autre.id);
                    document.getElementById(`sc-onglet-${autre.id}`)?.focus();
                  }}
                >
                  <b>{o.libelle}</b>
                  <small>{o.aide}</small>
                  {o.nonLus > 0 && (
                    <span className="sc-compte" aria-label={pluriel(o.nonLus, "message non lu", "messages non lus")}>
                      {o.nonLus}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="sc-rangement" role="tabpanel" id="sc-rangement" aria-labelledby={`sc-onglet-${cote}`}>
              {cote === "clients" ? (
                clients.length > 0 ? (
                  <ul className="sc-clients" data-tour="page-primary-action">
                    {clients.map(carteClient)}
                  </ul>
                ) : (
                  <Ailleurs recherche={recherche} trouves={equipe.length + groupes.length} libelle="Le cabinet" onVoir={() => choisirCote("cabinet")} vide="Aucun client pour l'instant." />
                )
              ) : equipe.length > 0 || groupes.length > 0 || !recherche.trim() ? (
                <ul className="sc-clients">
                  {(equipe.length > 0 || !recherche.trim()) &&
                    carteRegroupee({
                      id: "equipe",
                      titre: "L'équipe du cabinet",
                      sous: pluriel(equipe.length, "personne"),
                      texte: (() => {
                        const d = [...equipe].filter((p) => p.dernier).sort((a, b) => b.dernier!.envoyeLe.localeCompare(a.dernier!.envoyeLe))[0];
                        return d ? apercu(d.dernier, d.dernier!.auteurId === d.employe.id ? d.employe.prenom : null) : null;
                      })(),
                      nonLu: nonLusEquipe,
                      icone: UsersRound,
                      teinte: TEINTE.equipe,
                      k: 0,
                    })}
                  {deplie === "equipe" && (
                    <Depli
                      key="depli-equipe"
                      id="sc-depli-equipe"
                      titre="L'équipe du cabinet"
                      aide="À qui écrire ?"
                      teinte={TEINTE.equipe}
                      personnes={equipe.map(ligne)}
                      vide="Personne dans l'équipe pour l'instant."
                      onEcrire={setOuverte}
                      onFermer={() => setDepliee(null)}
                    />
                  )}
                  {(groupes.length > 0 || !recherche.trim()) && carteGroupes(1)}
                  {depliGroupes}
                </ul>
              ) : (
                <Ailleurs recherche={recherche} trouves={clients.length} libelle="Vos clients" onVoir={() => choisirCote("clients")} vide="" />
              )}
            </div>
          </>
        ) : (
          <RangTable id="sc-cabinet" titre="Vos conversations">
            <ul className="sc-clients" data-tour="page-primary-action">
              {avecCabinet &&
                carteRegroupee({
                  id: "cabinet",
                  titre: cabinetNom,
                  sous: `Le cabinet, ${cabinetEnLigne ? "en ligne" : `vu ${formatRelative(cabinetVu)}`}`,
                  texte: apercu(
                    messages.filter((m) => m.conversationId === avecCabinet.id).sort((a, b) => b.envoyeLe.localeCompare(a.envoyeLe))[0] ?? null,
                    "Cabinet",
                  ),
                  nonLu: avecCabinet.nonLus,
                  icone: Building2,
                  teinte: TEINTE.client,
                  k: 0,
                  onClick: () => setOuverte(avecCabinet.id),
                })}
              {(groupes.length > 0 || !recherche.trim()) && carteGroupes(1)}
              {depliGroupes}
            </ul>
          </RangTable>
        )}
        {!isAdmin && rien && <p className="sc-vide">Aucun client, aucune personne ni aucun message ne répond à « {recherche.trim()} ».</p>}
      </div>

      <GrandeCarte
        ouverte={Boolean(choisie)}
        onFermer={() => {
          setOuverte(null);
          setBrouillon("");
        }}
        titre={choisie ? `Conversation avec ${nomDe(choisie)}` : "Conversation"}
        teinte={choisie ? TEINTE[genre(choisie)] : undefined}
        className="sc-grande"
      >
        {choisie && (
          <Lettre
            c={choisie}
            nom={nomDe(choisie)}
            qui={quiDe(choisie)}
            enLigne={enLigne(choisie)}
            societe={societeDe(choisie)}
            moi={moi}
            admin={isAdmin}
            monAdminId={monAdminId}
            auteurDe={auteurDe}
            brouillonInitial={brouillon}
            peutJoindreDuDossier={Boolean(choisie.societeId && (isAdmin ? empById(choisie.employeId)?.role === "societe_employe" : true))}
            onFermee={() => setOuverte(null)}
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
                if (id) setOuverte(id);
              }}
            />
          </>
        )}
      </GrandeCarte>
    </div>
  );
}

/** Rien de ce côté-ci pour la recherche : on dit combien il y en a de l'autre côté, et on y mène. */
function Ailleurs({ recherche, trouves, libelle, onVoir, vide }: { recherche: string; trouves: number; libelle: string; onVoir: () => void; vide: string }) {
  if (!recherche.trim()) return vide ? <p className="sc-vide">{vide}</p> : null;
  return (
    <p className="sc-vide">
      Rien ici pour « {recherche.trim()} ».{" "}
      {trouves > 0 && (
        <button type="button" className="tt-lien" onClick={onVoir}>
          {pluriel(trouves, "résultat")} dans « {libelle} »
        </button>
      )}
    </p>
  );
}

interface LignePersonne {
  id: string;
  nom: string;
  qui: string;
  conversation: Conversation;
  enLigne: boolean;
  apercu: string | null;
  quand: string | null;
}

/** Une carte dépliée sur place, sous sa rangée : les personnes à qui écrire ; un clic ouvre la conversation. */
function Depli({
  id,
  titre,
  aide,
  teinte,
  lien,
  personnes,
  vide,
  enPlus,
  onEcrire,
  onFermer,
}: {
  id: string;
  titre: string;
  aide: string;
  teinte: string;
  lien?: { vers: string; libelle: string };
  personnes: LignePersonne[];
  vide: ReactNode;
  enPlus?: ReactNode;
  onEcrire: (conversationId: string) => void;
  onFermer: () => void;
}) {
  const premier = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    premier.current?.focus({ preventScroll: true });
    premier.current?.closest("li")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, []);
  return (
    <li id={id} className="sc-depli" style={{ "--ct-teinte": teinte } as CSSProperties}>
      <section aria-label={`${titre} : ${aide}`} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onFermer())}>
        <header className="sc-depli__tete">
          <div>
            <h3>{titre}</h3>
            <p>{aide}</p>
          </div>
          {lien && (
            <Link className="sc-etiquette" to={lien.vers}>
              <FolderOpen aria-hidden="true" />
              {lien.libelle}
            </Link>
          )}
          {enPlus}
          <button type="button" className="ct-fermer" aria-label={`Refermer ${titre}`} onClick={onFermer}>
            <X aria-hidden="true" />
          </button>
        </header>
        {personnes.length === 0 ? (
          <p className="sc-depli__vide">{vide}</p>
        ) : (
          <ul className="sc-depli__liste">
            {personnes.map((p, i) => (
              <li key={p.id}>
                <button
                  type="button"
                  ref={i === 0 ? premier : undefined}
                  className={cn("sc-personne", p.conversation.nonLus > 0 && "is-nouveau")}
                  onClick={() => onEcrire(p.id)}
                >
                  <Visage c={p.conversation} nom={p.nom} enLigne={p.enLigne} />
                  <span className="sc-personne__qui">
                    <b>{p.nom}</b>
                    <small>{p.qui}</small>
                  </span>
                  <span className="sc-personne__dernier">
                    {p.apercu ?? <em>Aucun message : écrivez le premier.</em>}
                    {p.quand && <small>{p.quand}</small>}
                  </span>
                  {p.conversation.nonLus > 0 ? (
                    <span className="sc-compte" aria-label={pluriel(p.conversation.nonLus, "message non lu", "messages non lus")}>
                      {p.conversation.nonLus}
                    </span>
                  ) : (
                    <span className="sc-personne__sans" aria-hidden="true" />
                  )}
                  <span className="sc-personne__ecrire" aria-hidden="true">
                    <Send />
                    Écrire
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </li>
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

/** La conversation ouverte en grand : le fil, les pièces agrafées, la ligne pour répondre. */
function Lettre({
  c,
  nom,
  qui,
  enLigne,
  societe,
  moi,
  admin,
  monAdminId,
  auteurDe,
  brouillonInitial,
  peutJoindreDuDossier,
  onFermee,
}: {
  c: Conversation;
  nom: string;
  qui: string;
  enLigne: boolean;
  societe: { id: string; code: string; raisonSociale: string } | null;
  moi: string;
  admin: boolean;
  monAdminId?: string | null;
  auteurDe: (m: Message) => string;
  brouillonInitial: string;
  peutJoindreDuDossier: boolean;
  onFermee: () => void;
}) {
  const navigate = useNavigate();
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
  const collectes = useCollectes((s) => s.list);
  const chargerCollectes = useCollectes((s) => s.fetchList);
  const taches = useTaches();
  const { isAdmin: estAdmin, canManageCollaborateurs } = usePermissions();
  const cabinet = estAdmin || canManageCollaborateurs;
  useEffect(() => {
    if (cabinet && societe && collectes.length === 0) void chargerCollectes().catch(() => undefined);
  }, [cabinet, societe, collectes.length, chargerCollectes]);
  const fichier = useRef<HTMLInputElement>(null);
  const bas = useRef<HTMLDivElement>(null);
  const fil = useMemo(() => messages.filter((m) => m.conversationId === c.id).sort((a, b) => a.envoyeLe.localeCompare(b.envoyeLe)), [messages, c.id]);
  const cleReaction = admin ? (monAdminId ? `admin:${monAdminId}` : null) : moi;
  // Comme app comptabole : dossier lié (dernière collecte et tâches ouvertes du client), réponses prêtes, mentions, fichiers échangés.
  const collecteLiee = cabinet ? collecteDuFil(collectes, societe?.id) : null;
  const tachesOuvertes = cabinet && societe ? taches.filter((t) => t.societeId === societe.id && t.statut !== "termine").length : 0;
  const reponsesPretes = cabinet ? ["Pièces bien reçues ✓", "Il manque un document…", "Pouvez-vous confirmer le montant ?"] : ["Voici les pièces demandées.", "Pouvez-vous me rappeler ?"];
  const mentionnables = cabinet ? employes.filter((e) => e.role !== "societe_employe" && e.statut === "actif").map((e) => `${e.prenom} ${e.nom}`) : [];
  const fichiers = fil.filter((m) => m.pieceJointe);
  const ajouter = (bout: string) => setTexte((t) => (t && !t.endsWith(" ") ? `${t} ${bout}` : `${t}${bout}`));
  const dernierRecu = [...fil].reverse().find((m) => !estDeMoi(m, moi, admin, monAdminId) && m.contenu);
  function tacheDepuisMessage() {
    if (!societe) return;
    const source = texte.trim() || dernierRecu?.contenu || "";
    const q = new URLSearchParams({ nouvelle: "1", societe: societe.id });
    if (source) {
      q.set("titre", source.replace(/\s+/g, " ").slice(0, 80));
      q.set("description", source);
    }
    navigate(`/taches?${q.toString()}`);
  }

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
    ...(societe && cabinet ? [{ libelle: texte.trim() || dernierRecu ? "Créer une tâche à partir de ce message" : "Créer une tâche pour ce client", icone: ListPlus, onChoisir: tacheDepuisMessage }] : []),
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
      <header className="sc-grande__tete">
        <Visage c={c} nom={nom} enLigne={enLigne} />
        <div>
          <h2>{nom}</h2>
          <small>{qui}</small>
        </div>
        {societe && (
          <Link className="sc-etiquette" to={lienSociete(societe.id)}>
            <FolderOpen aria-hidden="true" />
            Ouvrir {societe.code || societe.raisonSociale}
          </Link>
        )}
        <MenuCarte libelle={`Autres actions : ${nom}`} actions={actions} />
        <ReposerCarte libelle="Reposer la conversation" />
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
      {societe && cabinet && (collecteLiee || tachesOuvertes > 0) && (
        <div className="sc-dossier" role="status">
          <FolderOpen aria-hidden="true" />
          <span>
            <small>Dossier lié</small>
            <b>
              {collecteLiee ? `Collecte ${collecteLiee.periode}` : societe.raisonSociale}
              {collecteLiee && <i className={`sc-dossier__statut is-${collecteLiee.statut}`}>{COLLECTE_STATUT_LABELS[collecteLiee.statut]}</i>}
            </b>
          </span>
          {tachesOuvertes > 0 && (
            <Link to="/taches" className="sc-dossier__lien">
              {tachesOuvertes} tâche{tachesOuvertes > 1 ? "s" : ""} ouverte{tachesOuvertes > 1 ? "s" : ""}
            </Link>
          )}
          {collecteLiee && (
            <Link to={`/collectes/${collecteLiee.id}`} className="sc-dossier__lien">
              Ouvrir la collecte <ArrowRight aria-hidden="true" />
            </Link>
          )}
        </div>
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
            <div className="sc-pretes" role="group" aria-label="Réponses prêtes">
              {reponsesPretes.map((r) => (
                <button key={r} type="button" onClick={() => ajouter(r)}>{r}</button>
              ))}
            </div>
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
            <div className="sc-ecrire__ligne">
              <input ref={fichier} type="file" hidden onChange={(e) => (e.target.files?.[0] && void joindre(e.target.files[0]), (e.target.value = ""))} />
              <button type="button" className="sc-ecrire__bouton" aria-label="Joindre un fichier de l'ordinateur" onClick={() => fichier.current?.click()}>
                <Paperclip aria-hidden="true" />
              </button>
              {fichiersDuClient.length > 0 && (
                <button type="button" className="sc-ecrire__bouton" aria-label="Joindre un document du dossier" aria-expanded={choixDossier} onClick={() => setChoixDossier((v) => !v)}>
                  <FolderOpen aria-hidden="true" />
                </button>
              )}
              {mentionnables.length > 0 && (
                <button type="button" className="sc-ecrire__bouton" aria-label="Mentionner une personne" aria-expanded={mention} onClick={() => setMention((v) => !v)}>
                  <AtSign aria-hidden="true" />
                </button>
              )}
              <label className="sr-only" htmlFor="sc-ecrire">
                Écrire à {nom}
              </label>
              <textarea
                id="sc-ecrire"
                rows={1}
                value={texte}
                autoFocus
                onChange={(e) => setTexte(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && envoyer(e)}
                placeholder={c.type === "groupe" ? "Écrire à tout le groupe…" : `Écrire à ${nom.split(" ")[0]}…`}
              />
              <button type="submit" className="sc-ecrire__envoyer" disabled={!texte.trim() && !piece}>
                <Send aria-hidden="true" />
                <span>Envoyer</span>
              </button>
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

/** La collecte dont on parle avec ce client : la plus récente encore ouverte, sinon la plus récente (archives exclues). */
export function collecteDuFil(collectes: Collecte[], societeId: string | null | undefined): Collecte | null {
  if (!societeId) return null;
  const siennes = collectes.filter((c) => c.societeId === societeId && c.statut !== "archive");
  const tri = (a: Collecte, b: Collecte) => (b.creeLe ?? "").localeCompare(a.creeLe ?? "");
  return [...siennes.filter((c) => c.statut !== "valide")].sort(tri)[0] ?? [...siennes].sort(tri)[0] ?? null;
}
