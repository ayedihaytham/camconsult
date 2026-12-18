import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { ChampAcces, FicheAcces } from "@/components/auth/FicheAcces";
import { useAuth } from "@/store/auth";
import { regleMotDePasse } from "../../shared/motDePasse.js";

/** Page ouverte depuis le lien reçu du cabinet : la personne choisit son mot de passe (activation d'un compte ou nouveau mot de passe).
 * Le lien est à usage unique et expire ; une fois le mot de passe enregistré, elle est connectée. */
export function ActivationPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const activer = useAuth((s) => s.activer);
  const [jeton] = useState(() => params.get("token") ?? "");
  // Le jeton est retiré de la barre d'adresse dès la lecture : il ne reste ni dans l'historique ni dans une capture d'écran.
  useEffect(() => {
    if (params.has("token")) window.history.replaceState(null, "", window.location.pathname);
  }, [params]);

  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(jeton ? null : "Ce lien est incomplet. Ouvrez-le tel que vous l'avez reçu.");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const refus = regleMotDePasse(motDePasse);
    if (refus) return setError(refus);
    if (motDePasse !== confirmation) return setError("Les deux mots de passe ne correspondent pas.");
    setBusy(true);
    const res = await activer(jeton, motDePasse);
    setBusy(false);
    if (res.ok) navigate("/", { replace: true });
    else setError(res.error ?? "Activation impossible.");
  }

  return (
    <FicheAcces titre="Choisissez votre mot de passe" texte="Il restera connu de vous seul. Une fois enregistré, vous accédez à votre espace.">
      <form onSubmit={handleSubmit} className="lc-form">
        <ChampAcces
          label="Nouveau mot de passe"
          htmlFor="activation-mdp"
          trailing={
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible}>
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          }
        >
          <input
            id="activation-mdp"
            type={visible ? "text" : "password"}
            autoFocus
            autoComplete="new-password"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            placeholder="10 caractères minimum"
          />
        </ChampAcces>
        <ChampAcces label="Confirmer le mot de passe" htmlFor="activation-confirmation">
          <input
            id="activation-confirmation"
            type={visible ? "text" : "password"}
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="Retapez le mot de passe"
          />
        </ChampAcces>
        {error && (
          <p role="alert" className="lc-erreur">
            {error}
          </p>
        )}
        <button type="submit" className="lc-entrer" disabled={busy || !jeton}>
          {busy ? "Enregistrement…" : "Enregistrer et continuer"}
        </button>
      </form>
    </FicheAcces>
  );
}
