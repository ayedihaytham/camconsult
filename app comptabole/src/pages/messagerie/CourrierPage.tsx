import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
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
  X,
} from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { ConfirmationCarte, GrandeCarte, MenuCarte, RangTable, ReposerCarte, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { RACINE_SOCIETE_DESCRIPTION } from "@/lib/classement";
import { contenuNoeud, contenuPieceJointe, noeudADuContenu } from "@/lib/contenus";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { estDeMoi, jourDuFil, trierCourrier, type LettreCourrier } from "@/lib/messagerie/courrier";
import { cn, formatRelative, formatTime, initials, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useConversations, useData, useEmployes, useNoeuds, useSocietes } from "@/store/data";
import type { Conversation, Employe, Message, Noeud } from "@/types";
import "./courrier.css";

const pluriel = (n: number, mot: string, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const MAX_OCTETS = 8 * 1024 * 1024;
const REACTIONS = ["👍", "✅", "🙏"];
const sansAccent = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** Teinte de repère : client, équipe ou groupe (catégories, jamais un état). */
const TEINTE = { client: "var(--cs-kraft)", equipe: "hsl(var(--chart-4))", groupe: "hsl(var(--chart-2))" };
type Genre = keyof typeof TEINTE;

type PieceJointe = NonNullable<Message["pieceJointe"]>;

/**
 * Messagerie : « le courrier » (docs/cartes-table.md). Chaque conversation est une carte posée sur la table ; celles où le dernier mot
 * est à l'autre passent devant. La carte s'ouvre en grand sur le fil ; une pièce jointe s'y agrafe et se classe dans le dossier du client.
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
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [brouillon, setBrouillon] = useState("");
  const [nouvelle, setNouvelle] = useState(false);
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

  const q = sansAccent(recherche.trim());
  const trouvees = conversations.filter(
    (c) => !q || sansAccent([nomDe(c), quiDe(c), c.dernierMessage, societeDe(c)?.raisonSociale ?? ""].join(" ")).includes(q),
  );
  const { aRepondre, repondu, vierges } = trierCourrier(trouvees, messages, moi);
  const nonLus = conversations.reduce((n, c) => n + (c.nonLus ?? 0), 0);
  const choisie = conversations.find((c) => c.id === ouverte) ?? null;

  if (!(isAdmin || can("messagerie")))
    return (
      <div className="tt sc">
        <div className="tt__large">
          <CoinTable />
          <header className="tt-tete">
            <div className="tt-tete__texte">
              <h1>Le courrier</h1>
              <p>Votre compte n'a pas accès à la messagerie. Demandez ce droit au responsable du cabinet.</p>
            </div>
          </header>
        </div>
      </div>
    );

  const carte = (l: LettreCourrier, k: number) => {
    const c = l.conversation;
    const m = l.dernier!;
    const soc = societeDe(c);
    const deMoi = estDeMoi(m, moi, isAdmin, monAdminId);
    return (
      <li key={c.id} style={{ "--k": k, "--ct-teinte": TEINTE[genre(c)] } as CSSProperties}>
        <button type="button" className={cn("sc-lettre", c.nonLus > 0 && "is-nouveau")} onClick={() => setOuverte(c.id)}>
          <span className="sc-lettre__tete">
            <Visage c={c} nom={nomDe(c)} enLigne={enLigne(c)} />
            <span className="sc-lettre__qui">
              <b>{nomDe(c)}</b>
              <small>{c.type === "groupe" ? "Groupe" : soc ? soc.code || soc.raisonSociale : isAdmin ? "Équipe" : "Cabinet"}</small>
            </span>
            {c.nonLus > 0 && (
              <span className="sc-compte" aria-label={pluriel(c.nonLus, "message non lu", "messages non lus")}>
                {c.nonLus}
              </span>
            )}
          </span>
          <span className="sc-lettre__texte">
            {deMoi ? "Vous : " : c.type === "groupe" ? `${auteurDe(m).split(" ")[0]} : ` : ""}
            {m.contenu || m.pieceJointe?.libelle}
          </span>
          <span className="sc-lettre__pied">
            {m.pieceJointe && (
              <span className="sc-trombone">
                <Paperclip aria-hidden="true" />1 pièce
              </span>
            )}
            <span>{jourDuFil(m.envoyeLe) === "Aujourd'hui" ? formatTime(m.envoyeLe) : `${jourDuFil(m.envoyeLe)}, ${formatTime(m.envoyeLe)}`}</span>
            {deMoi && <span>{m.statut === "lu" ? "Lu" : "Pas encore lu"}</span>}
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="tt sc">
      <div className="tt__large">
        <CoinTable />
        <header className="tt-tete sc-tete" data-tour="page-identity">
          <div className="tt-tete__texte">
            <h1>Le courrier</h1>
            <p>
              {nonLus
                ? `${pluriel(nonLus, "message non lu", "messages non lus")}, ${pluriel(aRepondre.length, "conversation attend", "conversations attendent")} votre réponse.`
                : aRepondre.length
                  ? `Tout est lu ; ${pluriel(aRepondre.length, "conversation attend", "conversations attendent")} encore une réponse.`
                  : "Tout est lu, personne n'attend de réponse."}
            </p>
          </div>
          <label className="tt-recherche sc-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher dans le courrier</span>
            <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher une personne, un mot" />
          </label>
        </header>

        {aRepondre.length > 0 && (
          <RangTable id="sc-repondre" titre="À répondre" aide="Le dernier mot est à l'autre.">
            <ul className="sc-lettres">{aRepondre.map(carte)}</ul>
          </RangTable>
        )}
        <RangTable id="sc-repondu" titre="Vous avez répondu" aide={pluriel(repondu.length, "conversation")}>
          <ul className="sc-lettres" data-tour="page-primary-action">
            {!recherche && (isAdmin || vierges.length > 0) && (
              <li>
                <button type="button" className="sc-lettre is-vierge" onClick={() => setNouvelle(true)}>
                  <Plus aria-hidden="true" />
                  <b>Nouvelle conversation</b>
                  <small>{isAdmin ? "À une personne de l'équipe, à un client, ou à un groupe" : "Écrire au cabinet"}</small>
                </button>
              </li>
            )}
            {repondu.map(carte)}
          </ul>
          {recherche && aRepondre.length + repondu.length === 0 && <p className="sc-vide">Aucune conversation ne répond à « {recherche} ».</p>}
        </RangTable>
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
      <GrandeCarte ouverte={nouvelle} onFermer={() => setNouvelle(false)} titre="Nouvelle conversation">
        {nouvelle && (
          <NouvelleConversation
            vierges={vierges}
            admin={isAdmin}
            employes={employes}
            nomDe={nomDe}
            quiDe={quiDe}
            onChoisir={(id) => {
              setNouvelle(false);
              setOuverte(id);
            }}
          />
        )}
      </GrandeCarte>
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
  const fichier = useRef<HTMLInputElement>(null);
  const bas = useRef<HTMLDivElement>(null);
  const fil = useMemo(() => messages.filter((m) => m.conversationId === c.id).sort((a, b) => a.envoyeLe.localeCompare(b.envoyeLe)), [messages, c.id]);
  const cleReaction = admin ? (monAdminId ? `admin:${monAdminId}` : null) : moi;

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
    ...(societe && admin ? [{ libelle: "Créer une tâche pour ce client", icone: ListPlus, onChoisir: () => navigate("/taches?nouvelle=1") }] : []),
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
          <Link className="sc-etiquette" to={`/dossiers/${societe.id}`}>
            <FolderOpen aria-hidden="true" />
            Dossier {societe.code || societe.raisonSociale}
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
      {groupe ? (
        <FormGroupe groupe={c} onFini={() => setGroupe(false)} />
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

/** Choisir à qui écrire : une personne sans conversation encore, ou un nouveau groupe (administrateur). */
function NouvelleConversation({
  vierges,
  admin,
  employes,
  nomDe,
  quiDe,
  onChoisir,
}: {
  vierges: Conversation[];
  admin: boolean;
  employes: Employe[];
  nomDe: (c: Conversation) => string;
  quiDe: (c: Conversation) => string;
  onChoisir: (id: string) => void;
}) {
  const [groupe, setGroupe] = useState(false);
  const [q, setQ] = useState("");
  const actifs = new Set(employes.filter((e) => e.statut !== "inactif").map((e) => e.id));
  const liste = vierges
    .filter((c) => c.type !== "groupe" && (!admin || (c.employeId && actifs.has(c.employeId))))
    .filter((c) => !q || sansAccent(`${nomDe(c)} ${quiDe(c)}`).includes(sansAccent(q)))
    .sort((a, b) => nomDe(a).localeCompare(nomDe(b), "fr"));
  return (
    <>
      <header className="ct-grande__tete">
        <b className="sc-nouvelle__titre">{groupe ? "Un nouveau groupe" : "À qui écrire ?"}</b>
        <ReposerCarte libelle="Fermer" />
      </header>
      {groupe ? (
        <FormGroupe onFini={(id) => (id ? onChoisir(id) : setGroupe(false))} />
      ) : (
        <div className="ct-face sc-nouvelle">
          {admin && (
            <button type="button" className="tt-b is-petit sc-nouvelle__groupe" onClick={() => setGroupe(true)}>
              <Users aria-hidden="true" />
              Créer un groupe
            </button>
          )}
          {liste.length > 0 ? (
            <>
              <label className="sc-chercher">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une personne</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Chercher une personne" />
              </label>
              <ul className="sc-personnes">
                {liste.map((c) => (
                  <li key={c.id}>
                    <button type="button" onClick={() => onChoisir(c.id)}>
                      <span className="ct-ini">{initials(nomDe(c))}</span>
                      <span>
                        <b>{nomDe(c)}</b>
                        <small>{quiDe(c)}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="sc-doux">Vous avez déjà une conversation avec chacun : retrouvez-la sur la table.</p>
          )}
        </div>
      )}
    </>
  );
}
