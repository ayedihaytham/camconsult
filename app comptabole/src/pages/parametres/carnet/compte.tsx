import { useState } from "react";
import { toast } from "sonner";
import { Check, Copy, Download, Eye, EyeOff, KeyRound, Loader2, RefreshCw, ShieldAlert, ShieldCheck, Smartphone } from "lucide-react";
import { activer2fa, desactiver2fa, preparer2fa, regenererCodesSecours, type Statut2fa } from "@/lib/doubleAuth";
import { qrSvg } from "@/lib/facturation";
import { generatePassword, scorePassword } from "@/lib/password";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";

/* Paramètres, « le carnet » (docs/parametres-carnet.md) : les pages de « Votre compte ». */

/** Un champ de mot de passe : afficher ou masquer, générer, et la force du mot de passe pour un nouveau. */
export function ChampMotDePasse({ id, libelle, valeur, onChange, autoComplete, generer, force, aide }: { id: string; libelle: string; valeur: string; onChange: (v: string) => void; autoComplete: string; generer?: boolean; force?: boolean; aide?: string }) {
  const [visible, setVisible] = useState(false);
  const { score, level } = scorePassword(valeur);
  return (
    <div className="ef5-champ pm-mdp">
      <label htmlFor={id}>{libelle}</label>
      <span className="pm-mdp__ligne">
        <input id={id} type={visible ? "text" : "password"} value={valeur} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} spellCheck={false} className={cn(visible && "is-visible")} />
        {generer && (
          <button type="button" className="efq-b is-petit" onClick={() => (onChange(generatePassword()), setVisible(true))}>
            <RefreshCw aria-hidden="true" />
            Générer
          </button>
        )}
        <button type="button" className="efq-menu__bouton" aria-label={visible ? `Masquer ${libelle.toLowerCase()}` : `Afficher ${libelle.toLowerCase()}`} onClick={() => setVisible((v) => !v)}>
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </span>
      {force && valeur.length > 0 ? (
        <small className={cn("pm-force", `is-${score}`)}>
          <span aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={cn(i < score && "is-plein")} />)}</span>
          Mot de passe {level}
        </small>
      ) : (
        aide && <small>{aide}</small>
      )}
    </div>
  );
}

export function Profil({ onFait }: { onFait: () => void }) {
  const session = useAuth((s) => s.session);
  const updateAdminProfile = useAuth((s) => s.updateAdminProfile);
  const [nom, setNom] = useState(session?.nom ?? "");
  const [fonction, setFonction] = useState(session?.fonction ?? "");
  const [enCours, setEnCours] = useState(false);
  const modifie = nom.trim() !== (session?.nom ?? "") || fonction.trim() !== (session?.fonction ?? "");

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    const r = await updateAdminProfile({ nom: nom.trim(), role: fonction.trim() });
    setEnCours(false);
    if (!r.ok) return void toast.error(r.error ?? "Le profil n'a pas pu être enregistré");
    toast.success("Profil enregistré");
    onFait();
  }

  return (
    <form className="pm-form" onSubmit={enregistrer}>
      <div className="ef5-grille">
        <label className="ef5-champ">
          <span>Nom affiché</span>
          <input value={nom} onChange={(e) => setNom(e.target.value)} autoComplete="name" />
        </label>
        <label className="ef5-champ">
          <span>Fonction</span>
          <input value={fonction} onChange={(e) => setFonction(e.target.value)} placeholder="Expert-comptable, associé…" />
        </label>
      </div>
      <footer className="pm-pied">
        <span className="efq-doux">{modifie ? "Modifications à enregistrer" : "Rien à enregistrer"}</span>
        <button type="submit" className="efq-b is-plein" disabled={!modifie || !nom.trim() || enCours}>
          {enCours ? <Loader2 className="pm-tourne" aria-hidden="true" /> : <Check aria-hidden="true" />}
          Enregistrer
        </button>
      </footer>
    </form>
  );
}

/** Le nouvel identifiant (administrateur seulement), confirmé par le mot de passe actuel. */
export function Identifiant({ onFait }: { onFait: () => void }) {
  const changeCredentials = useAuth((s) => s.changeCredentials);
  const [identifiant, setIdentifiant] = useState("");
  const [actuel, setActuel] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setEnCours(true);
    setErreur("");
    const r = await changeCredentials(actuel, { identifiant: identifiant.trim() });
    setEnCours(false);
    if (!r.ok) return setErreur(r.error ?? "L'identifiant n'a pas pu être changé.");
    toast.success("Identifiant changé");
    onFait();
  }

  return (
    <form className="pm-form" onSubmit={enregistrer}>
      <div className="ef5-grille">
        <label className="ef5-champ">
          <span>Nouvel identifiant</span>
          <input value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} autoComplete="username" />
        </label>
        <ChampMotDePasse id="pm-actuel-id" libelle="Mot de passe actuel" valeur={actuel} onChange={setActuel} autoComplete="current-password" />
      </div>
      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
      <footer className="pm-pied">
        <button type="submit" className="efq-b is-plein" disabled={!actuel || !identifiant.trim() || enCours}>
          {enCours ? <Loader2 className="pm-tourne" aria-hidden="true" /> : <Check aria-hidden="true" />}
          Enregistrer
        </button>
      </footer>
    </form>
  );
}

export function MotDePasse({ onFait }: { onFait: () => void }) {
  // Un employé (responsable des collaborateurs) passe par la route des employés, l'administrateur par la sienne.
  const admin = useAuth((s) => s.session?.role === "admin");
  const changeCredentials = useAuth((s) => s.changeCredentials);
  const changePassword = useAuth((s) => s.changePassword);
  const [nouveau, setNouveau] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [actuel, setActuel] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const differents = nouveau.length > 0 && confirmation.length > 0 && nouveau !== confirmation;

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (nouveau !== confirmation) return setErreur("Le nouveau mot de passe et sa confirmation sont différents.");
    setEnCours(true);
    setErreur("");
    const r = admin ? await changeCredentials(actuel, { motDePasse: nouveau }) : await changePassword(nouveau, actuel);
    setEnCours(false);
    if (!r.ok) return setErreur(r.error ?? "Le mot de passe n'a pas pu être changé.");
    toast.success("Mot de passe changé");
    onFait();
  }

  return (
    <form className="pm-form" onSubmit={enregistrer}>
      <div className="pm-trois">
        <ChampMotDePasse id="pm-actuel" libelle="Mot de passe actuel" valeur={actuel} onChange={setActuel} autoComplete="current-password" />
        <ChampMotDePasse id="pm-nouveau" libelle="Nouveau mot de passe" valeur={nouveau} onChange={setNouveau} autoComplete="new-password" generer force />
        <ChampMotDePasse id="pm-confirmation" libelle="Le même, une seconde fois" valeur={confirmation} onChange={setConfirmation} autoComplete="new-password" aide={differents ? "Les deux mots de passe sont différents." : undefined} />
      </div>
      {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
      <footer className="pm-pied">
        <button type="submit" className="efq-b is-plein" disabled={!actuel || !nouveau || differents || enCours}>
          {enCours ? <Loader2 className="pm-tourne" aria-hidden="true" /> : <KeyRound aria-hidden="true" />}
          Enregistrer
        </button>
      </footer>
    </form>
  );
}

type Etape = null | "motdepasse" | "scan" | "codes" | "desactiver" | "regenerer";

/** La double authentification, chaque étape sur place. Les codes de secours ne se revoient jamais : la page reste bloquée tant
 * qu'ils ne sont pas confirmés conservés. */
export function DoubleAuth({ statut, erreurStatut, recharger, verrouiller, onFermer }: { statut: Statut2fa | null; erreurStatut: boolean; recharger: () => void; verrouiller: (raison: string | null) => void; onFermer: () => void }) {
  // Inactive : le bouton « Activer » de la ligne mène droit à la confirmation du mot de passe.
  const [etape, setEtapeBrute] = useState<Etape>(statut && !statut.actif ? "motdepasse" : null);
  const [motDePasse, setMotDePasse] = useState("");
  const [code, setCode] = useState("");
  const [secret, setSecret] = useState("");
  const [uri, setUri] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [conserves, setConserves] = useState(false);
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  const setEtape = (e: Etape) => {
    setEtapeBrute(e);
    verrouiller(e === "codes" ? "Conservez d'abord vos codes de secours : ils ne seront plus affichés." : null);
  };
  const ouvrir = (e: Etape) => {
    setMotDePasse("");
    setCode("");
    setErreur("");
    setConserves(false);
    setEtape(e);
  };
  const fermer = () => {
    setSecret("");
    setUri("");
    setCodes([]);
    setEtape(null);
    recharger();
    onFermer();
  };
  async function faire<T>(appel: () => Promise<({ ok: true } & T) | { ok: false; error: string }>, ensuite: (r: T) => void) {
    setOccupe(true);
    setErreur("");
    const r = await appel();
    setOccupe(false);
    if (!r.ok) return setErreur(r.error);
    ensuite(r);
  }
  const lancer = () => faire(() => preparer2fa(motDePasse), (r) => (setSecret(r.secret), setUri(r.uri), setCode(""), setEtape("scan")));
  const confirmer = () => faire(() => activer2fa(code), (r) => (setCodes(r.codesSecours), setEtape("codes"), toast.success("Double authentification activée")));
  const desactiver = () => faire(() => desactiver2fa(motDePasse, code), () => (toast.success("Double authentification désactivée"), fermer()));
  const regenerer = () => faire(() => regenererCodesSecours(motDePasse, code), (r) => (setCodes(r.codesSecours), setConserves(false), setEtape("codes")));

  const texte = codes.join("\n");
  async function copier() {
    try {
      await navigator.clipboard.writeText(texte);
      toast.success("Codes copiés");
    } catch {
      toast.error("Copie impossible : sélectionnez les codes et copiez-les à la main.");
    }
  }
  function telecharger() {
    const lien = document.createElement("a");
    lien.href = URL.createObjectURL(new Blob([`Codes de secours, double authentification\n(chaque code ne sert qu'une fois)\n\n${texte}\n`], { type: "text/plain" }));
    lien.download = "codes-de-secours.txt";
    lien.click();
    URL.revokeObjectURL(lien.href);
  }

  return (
    <div className="pm-form">
      <p className="pm-intro">En plus du mot de passe, la connexion demande un code à 6 chiffres donné par une application de votre téléphone (Google Authenticator, Microsoft Authenticator, Authy…).</p>

      {erreurStatut ? (
        <p className="pm-erreur" role="alert">L'état de la double authentification n'a pas pu être chargé.</p>
      ) : !statut ? (
        <p className="pm-attente"><Loader2 className="pm-tourne" aria-hidden="true" />Chargement…</p>
      ) : etape === null && statut.actif ? (
        <>
          <p className="pm-etat is-ok"><ShieldCheck aria-hidden="true" />Active : un code est demandé à chaque connexion.</p>
          <p className="efq-doux">
            {statut.codesSecoursRestants} code{statut.codesSecoursRestants > 1 ? "s" : ""} de secours restant{statut.codesSecoursRestants > 1 ? "s" : ""}.
            {statut.codesSecoursRestants <= 3 && <b className="pm-ambre"> Il est temps d'en générer de nouveaux.</b>}
          </p>
          <div className="pm-gestes">
            <button type="button" className="efq-b" onClick={() => ouvrir("regenerer")}><KeyRound aria-hidden="true" />Nouveaux codes de secours</button>
            <button type="button" className="efq-b" onClick={() => ouvrir("desactiver")}><ShieldAlert aria-hidden="true" />Désactiver</button>
          </div>
        </>
      ) : etape === null ? (
        <>
          <p className="pm-etat is-ambre"><ShieldAlert aria-hidden="true" />Inactive : seul le mot de passe protège ce compte administrateur.</p>
          <div className="pm-gestes">
            <button type="button" className="efq-b is-plein" onClick={() => ouvrir("motdepasse")}><Smartphone aria-hidden="true" />Activer la double authentification</button>
          </div>
        </>
      ) : null}

      {etape === "motdepasse" && (
        <section className="pm-etape" aria-label="Activer la double authentification">
          <h3>Activer : confirmez votre mot de passe</h3>
          <p className="efq-doux">Un QR code à scanner avec votre application s'affichera ensuite.</p>
          <ChampMotDePasse id="pm-2fa-mdp" libelle="Mot de passe actuel" valeur={motDePasse} onChange={setMotDePasse} autoComplete="current-password" />
          {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
          <footer className="pm-pied">
            <button type="button" className="efq-b" onClick={fermer}>Annuler</button>
            <button type="button" className="efq-b is-plein" disabled={!motDePasse || occupe} onClick={() => void lancer()}>Continuer</button>
          </footer>
        </section>
      )}

      {etape === "scan" && (
        <section className="pm-etape pm-scan" aria-label="Enregistrer votre téléphone">
          {uri && <div className="pm-qr" role="img" aria-label="QR code à scanner" dangerouslySetInnerHTML={{ __html: qrSvg(uri) }} />}
          <ol>
            <li>Scannez ce QR code avec votre application d'authentification.</li>
            <li>
              Impossible de scanner ? Saisissez cette clé dans l'application :
              <b className="pm-code pm-cle">{secret.replace(/(.{4})/g, "$1 ").trim()}</b>
            </li>
            <li>
              <label className="ef5-champ">
                <span>Code à 6 chiffres</span>
                <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" inputMode="numeric" className="pm-code-otp" />
              </label>
            </li>
          </ol>
          {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
          <footer className="pm-pied">
            <button type="button" className="efq-b" onClick={fermer}>Annuler</button>
            <button type="button" className="efq-b is-plein" disabled={code.replace(/\s/g, "").length < 6 || occupe} onClick={() => void confirmer()}>Activer</button>
          </footer>
        </section>
      )}

      {etape === "codes" && (
        <section className="pm-etape is-garde" aria-label="Vos codes de secours">
          <h3>Vos codes de secours</h3>
          <p>Si vous perdez votre téléphone, chacun remplace une fois le code de l'application. <b>Ils ne seront plus jamais affichés</b> : gardez-les hors de cet ordinateur (coffre, papier).</p>
          <ul className="pm-codes" aria-label="Codes de secours">
            {codes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className="pm-gestes">
            <button type="button" className="efq-b is-petit" onClick={() => void copier()}><Copy aria-hidden="true" />Copier</button>
            <button type="button" className="efq-b is-petit" onClick={telecharger}><Download aria-hidden="true" />Télécharger</button>
          </div>
          <label className="pm-coche">
            <input type="checkbox" checked={conserves} onChange={(e) => setConserves(e.target.checked)} />
            J'ai conservé ces codes en lieu sûr.
          </label>
          <footer className="pm-pied">
            <button type="button" className="efq-b is-plein" disabled={!conserves} onClick={fermer}>Terminer</button>
          </footer>
        </section>
      )}

      {(etape === "desactiver" || etape === "regenerer") && (
        <section className="pm-etape" aria-label={etape === "desactiver" ? "Désactiver la double authentification" : "Nouveaux codes de secours"}>
          <h3>{etape === "desactiver" ? "Désactiver la double authentification" : "Nouveaux codes de secours"}</h3>
          <p className="efq-doux">
            {etape === "desactiver" ? "Le compte ne sera plus protégé que par le mot de passe, et vos autres sessions seront fermées." : "Les anciens codes de secours seront annulés."} Confirmez avec votre mot de passe et un code (application ou secours).
          </p>
          <div className="ef5-grille">
            <ChampMotDePasse id="pm-2fa-mdp2" libelle="Mot de passe actuel" valeur={motDePasse} onChange={setMotDePasse} autoComplete="current-password" />
            <label className="ef5-champ">
              <span>Code de l'application ou code de secours</span>
              <input value={code} onChange={(e) => setCode(e.target.value)} autoComplete="one-time-code" />
            </label>
          </div>
          {erreur && <p className="pm-erreur" role="alert">{erreur}</p>}
          <footer className="pm-pied">
            <button type="button" className="efq-b" onClick={fermer}>Annuler</button>
            <button type="button" className={cn("efq-b", etape === "desactiver" ? "is-rouge" : "is-plein")} disabled={!motDePasse || !code.trim() || occupe} onClick={() => void (etape === "desactiver" ? desactiver() : regenerer())}>
              {etape === "desactiver" ? "Désactiver" : "Générer"}
            </button>
          </footer>
        </section>
      )}
    </div>
  );
}
