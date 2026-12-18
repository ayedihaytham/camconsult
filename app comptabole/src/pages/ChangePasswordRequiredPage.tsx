import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { ChampAcces, FicheAcces } from "@/components/auth/FicheAcces";
import { useAuth } from "@/store/auth";
import { regleMotDePasse } from "../../shared/motDePasse.js";

/** Écran bloquant — 1ère connexion ou après une réinitialisation par
 * l'admin/le responsable des collaborateurs : impossible d'accéder au
 * reste de l'app tant que l'employé n'a pas choisi son propre mot de
 * passe (voir App.tsx, qui rend cet écran à la place des routes tant que
 * session.doitChangerMotDePasse est vrai). Pas d'option pour ignorer,
 * seule la déconnexion permet de sortir sans s'y soumettre. */
export function ChangePasswordRequiredPage() {
  const nom = useAuth((s) => s.session?.nom ?? "");
  const changePassword = useAuth((s) => s.changePassword);
  const logout = useAuth((s) => s.logout);

  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const refus = regleMotDePasse(motDePasse);
    if (refus) {
      setError(refus);
      return;
    }
    if (motDePasse !== confirmation) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    const res = await changePassword(motDePasse);
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Changement impossible.");
  }

  return (
    <FicheAcces
      titre="Choisissez votre mot de passe"
      texte={`Bonjour ${nom}, c'est votre première connexion (ou votre mot de passe vient d'être réinitialisé). Définissez-en un nouveau, connu de vous seul, pour accéder à votre espace.`}
      pied={
        <button type="button" onClick={() => logout()} className="lc-solo__sortie">
          Se déconnecter
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="lc-form">
        <ChampAcces
          label="Nouveau mot de passe"
          htmlFor="new-password"
          trailing={
            <button type="button" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"} aria-pressed={visible}>
              {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
            </button>
          }
        >
          <input
            id="new-password"
            type={visible ? "text" : "password"}
            autoFocus
            autoComplete="new-password"
            value={motDePasse}
            onChange={(e) => setMotDePasse(e.target.value)}
            placeholder="10 caractères minimum"
          />
        </ChampAcces>
        <ChampAcces label="Confirmer le mot de passe" htmlFor="confirm-password">
          <input
            id="confirm-password"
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
        <button type="submit" className="lc-entrer" disabled={busy}>
          {busy ? "Enregistrement…" : "Valider et continuer"}
        </button>
      </form>
    </FicheAcces>
  );
}
