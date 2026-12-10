import { useRef } from "react";
import { toast } from "sonner";
import { Copy, KeyRound } from "lucide-react";
import { ETAT_EMAIL, type LienAcces } from "@/components/common/LienAccesDialog";

/**
 * Le lien d'accès à usage unique, posé dans la carte juste après sa création : la personne choisit elle-même son mot de passe. Il n'est
 * affiché qu'une fois (jamais conservé) : on le copie ou on le laisse partir par e-mail.
 */
export function LienPret({ acces, onFermer }: { acces: LienAcces; onFermer: () => void }) {
  const champ = useRef<HTMLInputElement>(null);
  async function copier() {
    try {
      await navigator.clipboard.writeText(acces.lien);
      toast.success("Lien copié");
    } catch {
      champ.current?.select();
      toast.info("Sélectionnez le lien puis copiez-le (Ctrl+C).");
    }
  }
  return (
    <div className="ct-lien" role="status">
      <b>
        <KeyRound aria-hidden="true" />
        {acces.but === "reset" ? "Nouveau mot de passe" : "Accès créé"} pour {acces.nom}
      </b>
      <p>
        La personne ouvre ce lien et choisit son mot de passe. Il ne sert qu'une fois et expire dans{" "}
        {acces.but === "reset" ? "24 heures" : "72 heures"}.
      </p>
      <div className="ct-lien__ligne">
        <input ref={champ} readOnly value={acces.lien} aria-label="Lien d'accès" onFocus={(e) => e.target.select()} />
        <button type="button" className="tt-b is-petit" onClick={() => void copier()}>
          <Copy aria-hidden="true" />
          Copier
        </button>
      </div>
      {acces.emailEnvoi && <small>{ETAT_EMAIL[acces.emailEnvoi]}</small>}
      <small>Ce lien ne sera plus affiché ensuite.</small>
      <button type="button" className="tt-lien" onClick={onFermer}>
        C'est noté
      </button>
    </div>
  );
}
