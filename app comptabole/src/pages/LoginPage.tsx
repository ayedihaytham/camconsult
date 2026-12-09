import { useEffect, useState } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "@/store/auth";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { EcranAcces } from "@/components/auth/EcranAcces";
import { cn } from "@/lib/utils";

/** Initiales et prénom déduits de l'identifiant saisi (« mohamed.ayedi » → MA, Mohamed) ; vides tant que la saisie ne contient aucune lettre. */
function accueilDepuis(identifiant: string): { initiales: string; prenom: string } {
  const local = identifiant.trim().split("@")[0];
  const parts = local.split(/[^\p{L}]+/u).filter(Boolean);
  if (parts.length === 0) return { initiales: "", prenom: "" };
  const initiales = (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toLocaleUpperCase("fr-FR");
  const prenom = parts[0].charAt(0).toLocaleUpperCase("fr-FR") + parts[0].slice(1).toLocaleLowerCase("fr-FR");
  return { initiales, prenom: prenom.length > 16 ? `${prenom.slice(0, 15)}…` : prenom };
}

export function LoginPage() {
  const status = useAuth((s) => s.status);
  const login = useAuth((s) => s.login);
  const verifier2fa = useAuth((s) => s.verifier2fa);
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [identifiant, setIdentifiant] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** Deuxième étape (double authentification) : le ticket prouve que le mot de passe est bon, le code ouvre la session. */
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [majActive, setMajActive] = useState(false);
  /** Entrée : la carte annonce l'ouverture un court instant, puis l'espace s'ouvre (tout de suite si l'utilisateur a demandé moins de mouvement). */
  const [enAttente, setEnAttente] = useState(false);
  const [reussi, setReussi] = useState(false);
  useEffect(() => {
    if (!reussi) return;
    const t = setTimeout(() => navigate(from, { replace: true }), 650);
    return () => clearTimeout(t);
  }, [reussi, navigate, from]);
  const ouvrir = () => {
    const reduit = typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduit) navigate(from, { replace: true });
    else setReussi(true);
  };

  // Le sixième chiffre valide le code sans cliquer sur « Vérifier » (le bouton reste disponible).
  useEffect(() => {
    if (!ticket || busy || enAttente || !/^\d{6}$/.test(code.replace(/\s/g, ""))) return;
    // court délai : on voit le sixième chiffre se poser, et un clic sur « Vérifier » pris entre-temps annule cet envoi
    const t = setTimeout(() => void handleCode(), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, ticket, busy, enAttente]);

  if (status === "authed" && !enAttente) return <Navigate to={from} replace />;

  const { initiales, prenom } = accueilDepuis(identifiant);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    setEnAttente(true);
    const res = await login(identifiant, motDePasse);
    setBusy(false);
    if (res.ok) ouvrir();
    else if (res.etape === "2fa" && res.ticket) {
      setEnAttente(false);
      setTicket(res.ticket);
      setCode("");
    } else {
      setEnAttente(false);
      setError(res.error ?? "Identifiant ou mot de passe incorrect.");
    }
  }

  async function handleCode(e?: React.FormEvent) {
    e?.preventDefault();
    if (!ticket) return;
    setError(null);
    setBusy(true);
    setEnAttente(true);
    const res = await verifier2fa(ticket, code);
    setBusy(false);
    if (res.ok) ouvrir();
    else {
      setEnAttente(false);
      setError(res.error ?? "Code incorrect.");
      // ticket expiré : il faut reprendre depuis le mot de passe
      if (res.error?.includes("expiré")) setTicket(null);
      setCode("");
    }
  }

  const chiffres = code.replace(/\s/g, "");
  const boitesCode = /^\d{0,6}$/.test(chiffres);
  const jour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" }).format(new Date());

  return (
    <EcranAcces date={jour.charAt(0).toUpperCase() + jour.slice(1)}>
      <h1>
        {initiales && (
          <span className="ac-initiales" aria-hidden="true">
            {initiales}
          </span>
        )}
        {prenom ? `Bon retour, ${prenom}` : "Connexion"}
      </h1>
      <p className="lc-aide">{ticket ? "Un dernier contrôle protège les dossiers du cabinet." : "Avec l'identifiant remis par le cabinet."}</p>

      {reussi && (
        <p className="ac-bienvenue" role="status">
          {prenom ? `Bienvenue, ${prenom}. Ouverture de votre espace…` : "Bienvenue. Ouverture de votre espace…"}
        </p>
      )}

      {ticket && !reussi && (
        <form onSubmit={handleCode} className="lc-form" aria-label="Vérification en deux étapes">
          <p className="lc-note">
            <ShieldCheck aria-hidden="true" className="mr-1 inline h-4 w-4 align-[-3px]" />
            Saisissez le code à 6 chiffres de votre application d'authentification, ou l'un de vos codes de secours.
          </p>
          <div className="lc-champ">
            <label htmlFor="code2fa">Code de vérification</label>
            {/* Six cases pour un code à chiffres ; un code de secours (lettres, plus long) retrouve un champ simple. Le champ est le même. */}
            <div className={cn("lc-code", !boitesCode && "is-secours")}>
              {boitesCode && (
                <span className="lc-cellules" aria-hidden="true">
                  {Array.from({ length: 6 }, (_, i) => (
                    <span key={i} className={cn(chiffres[i] && "is-pleine", i === Math.min(chiffres.length, 5) && "is-courante")}>
                      {chiffres[i] ?? ""}
                    </span>
                  ))}
                </span>
              )}
              <input
                id="code2fa"
                autoFocus
                inputMode={boitesCode ? "numeric" : "text"}
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder={boitesCode ? undefined : "Code de secours"}
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="lc-erreur">
              {error}
            </p>
          )}
          <button type="submit" className="lc-entrer" disabled={busy || code.trim() === ""}>
            {busy ? "Vérification…" : "Vérifier"}
          </button>
          <button
            type="button"
            onClick={() => {
              setTicket(null);
              setCode("");
              setError(null);
            }}
            className="lc-lien"
          >
            Revenir au mot de passe
          </button>
        </form>
      )}

      <form onSubmit={handleSubmit} className={cn("lc-form", (ticket || reussi) && "hidden")}>
        <div className="lc-champ">
          <label htmlFor="identifiant">Identifiant</label>
          <input id="identifiant" autoFocus autoComplete="username" value={identifiant} onChange={(e) => setIdentifiant(e.target.value)} placeholder="prenom.nom" spellCheck={false} aria-invalid={Boolean(error)} />
        </div>
        <div className="lc-champ">
          <label htmlFor="motdepasse">Mot de passe</label>
          <span className="lc-mdp">
            <input
              id="motdepasse"
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
              onKeyDown={(e) => setMajActive(e.getModifierState("CapsLock"))}
              onKeyUp={(e) => setMajActive(e.getModifierState("CapsLock"))}
              onBlur={() => setMajActive(false)}
              aria-invalid={Boolean(error)}
            />
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible}>
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          </span>
        </div>
        {majActive && (
          <p role="status" className="lc-majuscules">
            Verrouillage majuscules activé
          </p>
        )}
        {error && !ticket && (
          <p role="alert" className="lc-erreur">
            {error}
          </p>
        )}
        <button type="submit" className="lc-entrer" disabled={busy}>
          {busy ? "Connexion…" : "Se connecter"}
        </button>
        <button type="button" className="lc-lien" onClick={() => navigate("/mot-de-passe-oublie")}>
          Mot de passe oublié ?
        </button>
      </form>
    </EcranAcces>
  );
}
