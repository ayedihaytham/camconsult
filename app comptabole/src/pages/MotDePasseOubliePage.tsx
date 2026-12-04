import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, MailCheck, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthSolo, IconField } from "@/components/auth/LoginField";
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
      <AuthSolo icon={MailCheck} eyebrow="Accès sécurisé" titre="Vérifiez votre boîte email" texte={envoye}>
        <div className="lx-form">
          <p className="lx-ok" role="status">
            Le lien ne fonctionne qu'une seule fois. Pensez à regarder dans vos courriers indésirables. Cette procédure concerne les comptes de société :
            pour un compte du cabinet, contactez votre administrateur.
          </p>
          <Link to="/login" className="lx-back">
            <ArrowLeft aria-hidden="true" /> Retour à la connexion
          </Link>
        </div>
      </AuthSolo>
    );
  }

  return (
    <AuthSolo
      icon={Mail}
      eyebrow="Accès sécurisé"
      titre="Mot de passe oublié"
      texte="Saisissez l'adresse email de votre compte de société : vous recevrez un lien pour choisir un nouveau mot de passe."
    >
      <form onSubmit={handleSubmit} className="lx-form" noValidate>
        <IconField label="Adresse email" htmlFor="oubli-email" icon={Mail}>
          <input
            id="oubli-email"
            type="email"
            autoFocus
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="lx-input"
            placeholder="vous@societe.tn"
            maxLength={254}
          />
        </IconField>
        {error && (
          <p role="alert" className="lx-err">
            {error}
          </p>
        )}
        <Button type="submit" className="lx-go" disabled={busy || !email.trim()}>
          {busy ? <span className="lx-spin" aria-hidden="true" /> : null}
          {busy ? "Envoi…" : "Envoyer le lien"}
          {!busy && <Send aria-hidden="true" />}
        </Button>
        <Link to="/login" className="lx-back">
          <ArrowLeft aria-hidden="true" /> Retour à la connexion
        </Link>
      </form>
    </AuthSolo>
  );
}
