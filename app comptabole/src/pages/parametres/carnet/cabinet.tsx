import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, KeyRound, Loader2, Monitor, MonitorOff, RotateCcw, ShieldCheck, ShieldOff, Smartphone, Upload, UserCheck, UserMinus, UserPlus } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import {
  agirSurAdministrateur,
  creerAdministrateur,
  listerSessionsAdministrateur,
  reinitialiserAdministrateur,
  revoquerSessionAdministrateur,
  type ActionAdministrateur,
  type Administrateur,
} from "@/lib/administrateurs";
import type { SessionAppareil } from "@/lib/appareils";
import { cn, formatNumber, formatRelative } from "@/lib/utils";
import { useConfig } from "@/store/config";
import { useData } from "@/store/data";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { ChampMotDePasse } from "./compte";
import { Ligne } from "./Ligne";

/* Paramètres, « le carnet » (docs/parametres-carnet.md) : les pages du « Cabinet » et la zone sensible. */

type Geste = ActionAdministrateur | "reinitialiser";
const GESTES: Record<Geste, { titre: (a: Administrateur) => string; texte: string; bouton: string }> = {
  desactiver: { titre: (a) => `Désactiver ${a.nom}`, texte: "Son accès est coupé aussitôt, sessions ouvertes comprises. Vous pourrez le réactiver.", bouton: "Désactiver" },
  reactiver: { titre: (a) => `Réactiver ${a.nom}`, texte: "Le compte pourra de nouveau se connecter avec son mot de passe.", bouton: "Réactiver" },
  reinitialiser: { titre: (a) => `Réinitialiser le mot de passe de ${a.nom}`, texte: "Vous recevez un mot de passe provisoire à lui transmettre ; ses sessions sont fermées et il choisira le sien à la prochaine connexion.", bouton: "Réinitialiser" },
  "retirer-2fa": { titre: (a) => `Retirer la double authentification de ${a.nom}`, texte: "Si son téléphone est perdu et ses codes de secours épuisés. Ses sessions sont fermées ; il pourra la réactiver.", bouton: "Retirer" },
};

type Ouvert = { id: string; quoi: Geste | "appareils" } | null;
interface Provisoire {
  nom: string;
  identifiant: string;
  motDePasse: string;
  creation: boolean;
}

/** Les administrateurs : chaque geste s'ouvre sous la ligne concernée ; un mot de passe provisoire bloque la page jusqu'à ce qu'il soit transmis. */
export function Administrateurs({ liste, erreur, recharger, verrouiller }: { liste: Administrateur[] | null; erreur: boolean; recharger: () => void; verrouiller: (raison: string | null) => void }) {
  const [ouvert, setOuvert] = useState<Ouvert>(null);
  const [ajout, setAjout] = useState(false);
  const [provisoire, setProvisoireBrut] = useState<Provisoire | null>(null);
  const setProvisoire = (p: Provisoire | null) => {
    setProvisoireBrut(p);
    verrouiller(p ? "Transmettez d'abord le mot de passe provisoire : il ne sera plus affiché." : null);
  };
  const bloque = provisoire !== null;

  return (
    <div className="pm-form">
      <p className="pm-intro">Les comptes qui gèrent le cabinet. Chacun a son mot de passe, sa double authentification et ses appareils ; chaque geste est inscrit au journal.</p>

      {provisoire && <Provisoire p={provisoire} onTerminer={() => setProvisoire(null)} />}

      {!bloque && (ajout ? (
        <Ajout
          onFermer={() => setAjout(false)}
          onCree={(p) => {
            setAjout(false);
            setProvisoire(p);
            recharger();
          }}
        />
      ) : (
        <div className="pm-gestes">
          <button type="button" className="efq-b" onClick={() => (setAjout(true), setOuvert(null))}><UserPlus aria-hidden="true" />Ajouter un administrateur</button>
        </div>
      ))}

      {erreur ? (
        <p className="pm-erreur" role="alert">La liste des administrateurs n'a pas pu être chargée.</p>
      ) : !liste ? (
        <p className="pm-attente"><Loader2 className="pm-tourne" aria-hidden="true" />Chargement…</p>
      ) : (
        <ul className="pm-admins" aria-label="Liste des administrateurs">
          {liste.map((a) => {
            const o = ouvert?.id === a.id ? ouvert.quoi : null;
            const gestes = a.moi
              ? []
              : [
                  { libelle: "Appareils connectés", icone: Monitor, onChoisir: () => setOuvert({ id: a.id, quoi: "appareils" }) },
                  !a.principal && a.statut === "actif" && { libelle: "Réinitialiser le mot de passe", icone: KeyRound, onChoisir: () => setOuvert({ id: a.id, quoi: "reinitialiser" }) },
                  !a.principal && a.statut === "actif" && a.doubleAuthentification && { libelle: "Retirer la double authentification", icone: ShieldOff, onChoisir: () => setOuvert({ id: a.id, quoi: "retirer-2fa" }) },
                  !a.principal && a.statut === "actif" && { libelle: "Désactiver", icone: UserMinus, rouge: true, onChoisir: () => setOuvert({ id: a.id, quoi: "desactiver" }) },
                  !a.principal && a.statut === "desactive" && { libelle: "Réactiver", icone: UserCheck, onChoisir: () => setOuvert({ id: a.id, quoi: "reactiver" }) },
                ];
            return (
              <li key={a.id} className={cn(a.statut === "desactive" && "is-inactif", o && "is-ouvert")}>
                <div className="pm-admin">
                  <span className="pm-ini" aria-hidden="true">{a.nom.split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase()}</span>
                  <span className="pm-admin__nom">
                    <b>{a.nom}</b>
                    <small>
                      {a.identifiant}
                      {a.fonction ? `, ${a.fonction}` : ""}, {a.derniereConnexion ? `connecté ${formatRelative(a.derniereConnexion)}` : "jamais connecté"}
                    </small>
                  </span>
                  <span className="pm-admin__reperes">
                    {a.principal && <span className="efq-ton is-bleu">Principal</span>}
                    {a.moi && <span className="efq-ton pm-ton-vert">Vous</span>}
                    {a.statut === "desactive" && <span className="efq-ton is-rouge">Désactivé</span>}
                    {a.doitChangerMotDePasse && <span className="efq-ton is-ambre">Mot de passe provisoire</span>}
                    {a.doubleAuthentification && <span className="efq-ton pm-ton-vert"><ShieldCheck aria-hidden="true" />Double authentification</span>}
                  </span>
                  {!a.moi && !bloque && <MenuEtats libelle={`Gérer ${a.nom}`} choix={gestes} />}
                </div>
                {o === "appareils" && <Appareils admin={a} onFermer={() => setOuvert(null)} />}
                {o && o !== "appareils" && (
                  <GesteAdmin
                    admin={a}
                    geste={o}
                    onFermer={() => setOuvert(null)}
                    onFait={(motDePasse) => {
                      setOuvert(null);
                      recharger();
                      if (motDePasse) setProvisoire({ nom: a.nom, identifiant: a.identifiant, motDePasse, creation: false });
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function Confirmation({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  return (
    <div className="pm-garde">
      <ChampMotDePasse id="pm-admin-confirmation" libelle="Votre mot de passe" valeur={valeur} onChange={onChange} autoComplete="current-password" aide="Il confirme que c'est bien vous qui faites ce geste." />
    </div>
  );
}

function Ajout({ onFermer, onCree }: { onFermer: () => void; onCree: (p: Provisoire) => void }) {
  const [nom, setNom] = useState("");
  const [fonction, setFonction] = useState("");
  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    setOccupe(true);
    setErreur("");
    const r = await creerAdministrateur({ nom, fonction, identifiant, motDePasse });
    setOccupe(false);
    if (!r.ok) return setErreur(r.error);
    onCree({ nom: r.administrateur.nom, identifiant: r.administrateur.identifiant, motDePasse: r.motDePasseProvisoire, creation: true });
  }
  return (
    <form className="pm-etape" aria-label="Ajouter un administrateur" onSubmit={creer} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onFermer())}>
      <h3>Ajouter un administrateur</h3>
      <p className="efq-doux">Un mot de passe provisoire est créé ; la personne choisira le sien à sa première connexion.</p>
      <div className="ef5-grille">
        <label className="ef5-champ">
          <span>Nom complet</span>
          <input value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="off" />
        </label>
        <label className="ef5-champ">
          <span>Fonction</span>
          <input value={fonction} onChange={(e) => setFonction(e.target.value)} autoComplete="off" placeholder="Facultative" />
        </label>
        <label className="ef5-champ is-large">
          <span>Identifiant de connexion</span>
          <input value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="off" />
        </label>
      </div>
      <Confirmation valeur={motDePasse} onChange={setMotDePasse} />
      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
      <footer className="pm-pied">
        <button type="button" className="efq-b" onClick={onFermer}>Annuler</button>
        <button type="submit" className="efq-b is-plein" disabled={occupe || nom.trim().length < 2 || identifiant.trim().length < 3 || !motDePasse}>Créer le compte</button>
      </footer>
    </form>
  );
}

function GesteAdmin({ admin, geste, onFermer, onFait }: { admin: Administrateur; geste: Geste; onFermer: () => void; onFait: (motDePasseProvisoire?: string) => void }) {
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const t = GESTES[geste];

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setOccupe(true);
    setErreur("");
    if (geste === "reinitialiser") {
      const r = await reinitialiserAdministrateur(admin.id, motDePasse);
      setOccupe(false);
      if (!r.ok) return setErreur(r.error);
      return onFait(r.motDePasseProvisoire);
    }
    const r = await agirSurAdministrateur(admin.id, geste, motDePasse);
    setOccupe(false);
    if (!r.ok) return setErreur(r.error);
    toast.success(geste === "desactiver" ? `${admin.nom} est désactivé` : geste === "reactiver" ? `${admin.nom} est réactivé` : "Double authentification retirée");
    onFait();
  }
  return (
    <form className="pm-etape is-sous" aria-label={t.titre(admin)} onSubmit={valider} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onFermer())}>
      <h3>{t.titre(admin)}</h3>
      <p className="efq-doux">{t.texte}</p>
      <Confirmation valeur={motDePasse} onChange={setMotDePasse} />
      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
      <footer className="pm-pied">
        <button type="button" className="efq-b" onClick={onFermer}>Annuler</button>
        <button type="submit" className={cn("efq-b", geste === "reactiver" ? "is-plein" : "is-rouge")} disabled={occupe || !motDePasse}>{t.bouton}</button>
      </footer>
    </form>
  );
}

/** Le mot de passe provisoire n'est montré qu'ici, une fois : il reste affiché tant que l'on n'a pas confirmé l'avoir transmis. */
function Provisoire({ p, onTerminer }: { p: Provisoire; onTerminer: () => void }) {
  const [transmis, setTransmis] = useState(false);
  async function copier() {
    try {
      await navigator.clipboard.writeText(p.motDePasse);
      toast.success("Mot de passe copié");
    } catch {
      toast.error("Copie impossible : sélectionnez le mot de passe et copiez-le à la main.");
    }
  }
  return (
    <section className="pm-etape is-garde" aria-label="Accès à transmettre">
      <h3>{p.creation ? "Compte créé" : "Mot de passe réinitialisé"} : {p.nom}</h3>
      <p>Transmettez ces accès à la personne par un canal sûr. Le mot de passe provisoire ne sera plus jamais affiché ; elle en choisira un nouveau à sa première connexion.</p>
      <dl className="pm-acces">
        <div><dt>Identifiant</dt><dd className="pm-code">{p.identifiant}</dd></div>
        <div>
          <dt>Mot de passe provisoire</dt>
          <dd className="pm-code" data-testid="mdp-provisoire">
            {p.motDePasse}
            <button type="button" className="efq-menu__bouton" aria-label="Copier le mot de passe" onClick={() => void copier()}><Copy aria-hidden="true" /></button>
          </dd>
        </div>
      </dl>
      <label className="pm-coche">
        <input type="checkbox" checked={transmis} onChange={(e) => setTransmis(e.target.checked)} />
        J'ai transmis ces accès à la personne.
      </label>
      <footer className="pm-pied">
        <button type="button" className="efq-b is-plein" disabled={!transmis} onClick={onTerminer}>Terminer</button>
      </footer>
    </section>
  );
}

const estMobile = (appareil: string) => /iPhone|iPad|Android/.test(appareil);
const depuis = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Les sessions ouvertes d'un collègue, sous sa ligne ; on peut en fermer une. */
function Appareils({ admin, onFermer }: { admin: Administrateur; onFermer: () => void }) {
  const [sessions, setSessions] = useState<SessionAppareil[] | null>(null);
  const [erreur, setErreur] = useState(false);
  const [enCours, setEnCours] = useState<string | null>(null);
  const charger = useCallback(() => listerSessionsAdministrateur(admin.id).then((s) => (setSessions(s), setErreur(false))).catch(() => setErreur(true)), [admin.id]);
  useEffect(() => {
    void charger();
  }, [charger]);

  async function fermer(s: SessionAppareil) {
    setEnCours(s.id);
    try {
      await revoquerSessionAdministrateur(admin.id, s.id);
      toast.success("Appareil déconnecté");
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Déconnexion impossible.");
    }
    setEnCours(null);
    await charger();
  }

  return (
    <section className="pm-etape is-sous" aria-label={`Appareils connectés de ${admin.nom}`}>
      <h3>Appareils connectés de {admin.nom}</h3>
      {erreur ? (
        <p className="pm-erreur" role="alert">La liste des appareils n'a pas pu être chargée.</p>
      ) : !sessions ? (
        <p className="pm-attente"><Loader2 className="pm-tourne" aria-hidden="true" />Chargement…</p>
      ) : sessions.length === 0 ? (
        <p className="efq-doux">Aucune session ouverte pour ce compte.</p>
      ) : (
        <ul className="pm-appareils" aria-label="Appareils connectés">
          {sessions.map((s) => {
            const Icone = estMobile(s.appareil) ? Smartphone : Monitor;
            return (
              <li key={s.id}>
                <Icone aria-hidden="true" />
                <span>
                  <b>{s.appareil}</b>
                  <small>{s.adresse || "adresse inconnue"}, connecté le {depuis(s.creeLe)}, actif {formatRelative(s.derniereActivite)}</small>
                </span>
                {!s.courante && (
                  <button type="button" className="efq-b is-petit" disabled={enCours === s.id} onClick={() => void fermer(s)} aria-label={`Déconnecter ${s.appareil} (${s.adresse})`}>
                    <MonitorOff aria-hidden="true" />
                    Déconnecter
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <footer className="pm-pied">
        <button type="button" className="efq-b" onClick={onFermer}>Fermer</button>
      </footer>
    </section>
  );
}

type Restauration = Parameters<ReturnType<typeof useData.getState>["importAll"]>[0];

/** Les données du cabinet : ce qu'il contient, la sauvegarde et la restauration (confirmée sur place). */
export function Sauvegarde({ effacerOuvert }: { effacerOuvert?: boolean }) {
  const data = useData();
  const modifiables = useConfig((s) => s.donneesModifiables);
  const fichier = useRef<HTMLInputElement>(null);
  const [aRestaurer, setARestaurer] = useState<{ nom: string; contenu: Restauration } | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [effacer, setEffacer] = useState(effacerOuvert ?? false);
  const contenu = [
    ["Sociétés", data.societes.length],
    ["Employés", data.employes.length],
    ["Dossiers", data.noeuds.filter((n) => n.type === "dossier").length],
    ["Fichiers", data.noeuds.filter((n) => n.type === "fichier").length],
    ["Messages", data.messages.length],
  ] as const;

  async function sauvegarder() {
    try {
      const payload = await api.get<unknown>("/data/backup");
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
      const lien = document.createElement("a");
      lien.href = url;
      lien.download = `sauvegarde-cabinet-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(lien);
      lien.click();
      document.body.removeChild(lien);
      URL.revokeObjectURL(url);
      toast.success("Sauvegarde téléchargée");
    } catch {
      toast.error("La sauvegarde n'a pas pu être téléchargée");
    }
  }

  function lire(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    const lecteur = new FileReader();
    lecteur.onload = () => {
      try {
        const p = JSON.parse(String(lecteur.result));
        if (!p || typeof p !== "object" || !Array.isArray(p.societes)) throw new Error("format");
        setARestaurer({ nom: f.name, contenu: { societes: p.societes ?? [], employes: p.employes ?? [], noeuds: p.noeuds ?? [], messages: p.messages ?? [], conversations: p.conversations ?? [] } });
      } catch {
        toast.error("Ce fichier n'est pas une sauvegarde du cabinet");
      }
    };
    lecteur.readAsText(f);
  }

  return (
    <>
      <Ligne
        titre="Sauvegarder"
        valeur="Télécharger tout le cabinet dans un fichier."
        aide={`${contenu.map(([l, n]) => `${formatNumber(n)} ${l.toLowerCase()}`).join(", ")}. À garder hors de l'application.`}
        bouton={<button type="button" className="efq-b is-plein" onClick={() => void sauvegarder()}><Download aria-hidden="true" />Télécharger</button>}
      />
      <Ligne
        titre="Restaurer"
        valeur="Remplacer les données actuelles par un fichier de sauvegarde."
        aide={modifiables ? undefined : "Fermée sur ce serveur : la restauration est réservée à l'exploitation."}
        bouton={
          <>
            <button type="button" className="efq-b" disabled={!modifiables || aRestaurer !== null} onClick={() => fichier.current?.click()}><Upload aria-hidden="true" />Choisir le fichier</button>
            <input ref={fichier} type="file" accept="application/json,.json" hidden onChange={lire} />
          </>
        }
      />
      {aRestaurer && (
        <section className="pm-etape is-garde" aria-label="Restaurer cette sauvegarde">
          <h3>Restaurer « {aRestaurer.nom} » ?</h3>
          <p>
            {formatNumber((aRestaurer.contenu.societes?.length ?? 0))} sociétés, {formatNumber((aRestaurer.contenu.employes?.length ?? 0))} employés et {formatNumber((aRestaurer.contenu.noeuds?.length ?? 0))} dossiers et fichiers remplaceront ceux du cabinet.
            Cette sauvegarde ne contient ni collectes, ni stock, ni factures, ni banque : la restauration est refusée si de telles données existent. Les employés restaurés n'ont plus de mot de passe : ils reçoivent un lien d'accès.
          </p>
          <footer className="pm-pied">
            <button type="button" className="efq-b" disabled={enCours} onClick={() => setARestaurer(null)}>Annuler</button>
            <button
              type="button"
              className="efq-b is-plein"
              disabled={enCours}
              onClick={async () => {
                setEnCours(true);
                try {
                  await data.importAll(aRestaurer.contenu);
                  toast.success("Sauvegarde restaurée");
                  setARestaurer(null);
                } catch {
                  // le store a déjà signalé l'échec
                }
                setEnCours(false);
              }}
            >
              {enCours ? <Loader2 className="pm-tourne" aria-hidden="true" /> : <RotateCcw aria-hidden="true" />}
              Restaurer
            </button>
          </footer>
        </section>
      )}
      <Ligne titre="Tout effacer" valeur="Supprime toutes les données du cabinet." aide="La confirmation reste demandée avant d'effacer." geste="Afficher" ouvert={effacer} onBasculer={() => setEffacer((x) => !x)}>
        <Sensible />
      </Ligne>
    </>
  );
}

const PHRASE = "RÉINITIALISER";

/** La zone sensible : tout effacer, après avoir tapé la phrase de confirmation. */
function Sensible() {
  const resetAll = useData((s) => s.resetAll);
  const modifiables = useConfig((s) => s.donneesModifiables);
  const [ouvert, setOuvert] = useState(false);
  const [phrase, setPhrase] = useState("");
  const [enCours, setEnCours] = useState(false);
  return (
    <div className="pm-form">
      <p className="pm-intro">
        Efface <b>toutes</b> les données métier : sociétés, employés, dossiers, fichiers, messages, collectes, stock, factures, honoraires, suivi fournisseur et bancaire, virements SWIFT, souches et suivis en devise.
        Le compte administrateur reste. Téléchargez une sauvegarde avant.
      </p>
      {!modifiables && <p className="pm-etat is-ambre">Fermée sur ce serveur : la réinitialisation est réservée à l'exploitation.</p>}
      {!ouvert ? (
        <div className="pm-gestes">
          <button type="button" className="efq-b is-rouge" disabled={!modifiables} onClick={() => setOuvert(true)}><RotateCcw aria-hidden="true" />Tout réinitialiser…</button>
        </div>
      ) : (
        <section className="pm-etape is-danger" aria-label="Réinitialiser toutes les données">
          <h3>Réinitialiser toutes les données ?</h3>
          <p>Rien ne pourra être récupéré sans sauvegarde.</p>
          <label className="ef5-champ">
            <span>Tapez {PHRASE} pour confirmer</span>
            <input value={phrase} onChange={(e) => setPhrase(e.target.value)} autoComplete="off" spellCheck={false} />
          </label>
          <footer className="pm-pied">
            <button type="button" className="efq-b" disabled={enCours} onClick={() => (setOuvert(false), setPhrase(""))}>Annuler</button>
            <button
              type="button"
              className="efq-b is-rouge"
              disabled={phrase.trim() !== PHRASE || enCours}
              onClick={async () => {
                setEnCours(true);
                try {
                  await resetAll();
                  toast.success("Données réinitialisées");
                  setOuvert(false);
                  setPhrase("");
                } catch {
                  // le store a déjà signalé l'échec
                }
                setEnCours(false);
              }}
            >
              Tout supprimer
            </button>
          </footer>
        </section>
      )}
    </div>
  );
}
