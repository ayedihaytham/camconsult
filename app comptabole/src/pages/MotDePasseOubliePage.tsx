import { useState } from "react";
import { Link } from "react-router-dom";
import { ChampAcces, FicheAcces } from "@/components/auth/FicheAcces";
import { api, ApiError } from "@/lib/api";

const EMAIL_VALIDE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** « Mot de passe oublié » : le responsable ou le délégué d'une société saisit son adresse email et reçoit un lien à usage unique.
 * La réponse est la même que l'adresse soit connue ou non : la page ne révèle jamais si un compte existe. */
export function MotDePasseOubliePage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [envoye, setEnvoye] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const adresse = email.trim();
    if (!EMAIL_VALIDE.test(adresse)) return setError("Saisissez une adresse email valide.");
    setBusy(true);
    try {
      const res = await api.post<{ message: string }>("/auth/mot-de-passe-oublie", { email: adresse });
      setEnvoye(res.message);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Envoi impossible. Réessayez dans un instant.");
    } finally {
      setBusy(false);
    }
  }

  if (envoye) {
    return (
      <FicheAcces titre="Vérifiez votre boîte email" texte={envoye} cachet="Envoyé">
        <div className="lc-form">
          <p className="lc-note" role="status">
            Le lien ne fonctionne qu'une seule fois. Pensez à regarder dans vos courriers indésirables. Cette procédure concerne les comptes de société :
            pour un compte du cabinet, contactez votre administrateur.
          </p>
          <Link to="/login" className="lc-lien">
            Retour à la connexion
          </Link>
        </div>
      </FicheAcces>
    );
  }

  return (
    <FicheAcces
      titre="Mot de passe oublié"
      texte="Saisissez l'adresse email de votre compte de société : vous recevrez un lien pour choisir un nouveau mot de passe."
    >
      <form onSubmit={handleSubmit} className="lc-form" noValidate>
        <ChampAcces label="Adresse email" htmlFor="oubli-email">
          <input
            id="oubli-email"
            type="email"
            autoFocus
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="vous@societe.tn"
            maxLength={254}
          />
        </ChampAcces>
        {error && (
          <p role="alert" className="lc-erreur">
            {error}
          </p>
        )}
        <button type="submit" className="lc-entrer" disabled={busy || !email.trim()}>
          {busy ? "Envoi…" : "Envoyer le lien"}
        </button>
        <Link to="/login" className="lc-lien">
          Retour à la connexion
        </Link>
      </form>
    </FicheAcces>
  );
}
