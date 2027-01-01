import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Pencil } from "lucide-react";
import { adresseComposee } from "@/lib/societes/cartesVisite";
import { THEME_OPTIONS } from "@/lib/societeTheme";
import type { Societe, SocieteTheme } from "@/types";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type Volet = "carte" | "fiscal";

/** Une ligne « nom : valeur » de la fiche consultée ; « À compléter » quand rien n'est saisi. */
function Ligne({ nom, children, vide = "À compléter" }: { nom: string; children?: ReactNode; vide?: string }) {
  return (
    <div>
      <dt>{nom}</dt>
      <dd className={children ? undefined : "is-vide"}>{children || vide}</dd>
    </div>
  );
}

/** La fiche en consultation : le nom, les informations en liste et un bouton « Modifier ». */
export function FicheLecture({
  societe: s,
  volet,
  suiviePar,
  collecte,
  onModifier,
}: {
  societe: Societe;
  volet: Volet;
  suiviePar: string;
  collecte?: ReactNode;
  onModifier?: () => void;
}) {
  const adresse = [s.adresseRue || (s.ville || s.codePostal ? "" : s.adresse), [s.codePostal, s.ville].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return (
    <>
      <div className="cdv-f__tete">
        <div>
          <h2>{s.raisonSociale}</h2>
          <small>
            {[s.code, s.theme, `cliente depuis ${new Date(s.creeLe).getFullYear()}`].filter(Boolean).join(" · ")}
            {s.statut === "inactif" && " · désactivée"}
          </small>
        </div>
        {onModifier && (
          <button type="button" className="cdv-f__b is-bleu" onClick={onModifier}>
            <Pencil aria-hidden="true" />
            Modifier
          </button>
        )}
      </div>
      <section className="cdv-f__bloc">
        <h3>{volet === "carte" ? "Contact" : "Fiscal"}</h3>
        <dl>
          {volet === "carte" ? (
            <>
              <Ligne nom="Téléphone">{s.telephone}</Ligne>
              <Ligne nom="E-mail">{s.email}</Ligne>
              <Ligne nom="Adresse">{adresse}</Ligne>
              <Ligne nom="Suivie par">{suiviePar}</Ligne>
              {collecte && <Ligne nom="Collecte du mois">{collecte}</Ligne>}
            </>
          ) : (
            <>
              <Ligne nom="Identifiant RNE">{s.rne}</Ligne>
              <Ligne nom="Matricule fiscal" vide={s.theme === "Association" ? "Non assujettie" : undefined}>{s.tva}</Ligne>
              <Ligne nom="Pays">{s.pays ?? "TN"}</Ligne>
            </>
          )}
        </dl>
      </section>
    </>
  );
}

const depart = (s: Societe) => ({
  raisonSociale: s.raisonSociale,
  code: s.code,
  theme: s.theme as string,
  telephone: s.telephone,
  email: s.email,
  adresseRue: s.adresseRue || (s.ville || s.codePostal ? "" : s.adresse),
  codePostal: s.codePostal ?? "",
  ville: s.ville ?? "",
  rne: s.rne,
  tva: s.tva,
  pays: s.pays ?? "TN",
});

type Champs = ReturnType<typeof depart>;

/** Les champs changés, et rien d'autre ; l'adresse composée suit ses trois parties. */
export function changementsFiche(s: Societe, champs: Champs): Partial<Societe> {
  const avant = depart(s);
  const patch: Record<string, string> = {};
  for (const cle of Object.keys(avant) as (keyof Champs)[]) {
    const valeur = cle === "pays" ? champs[cle].trim().toUpperCase() : champs[cle].trim();
    if (valeur !== avant[cle]) patch[cle] = valeur;
  }
  if ("adresseRue" in patch || "codePostal" in patch || "ville" in patch) {
    patch.adresseRue = champs.adresseRue.trim();
    patch.codePostal = champs.codePostal.trim();
    patch.ville = champs.ville.trim();
    patch.adresse = adresseComposee(patch.adresseRue, patch.codePostal, patch.ville);
  }
  return patch as Partial<Societe>;
}

export function erreurFiche(c: Champs): string | null {
  if (c.raisonSociale.trim().length < 2) return "La raison sociale compte au moins 2 caractères.";
  if (c.code.trim().length < 2) return "Le code compte au moins 2 caractères.";
  if (c.email.trim() && !EMAIL_RE.test(c.email.trim())) return "Cette adresse e-mail n'est pas valide.";
  if (!/^[A-Za-z]{2}$/.test(c.pays.trim())) return "Code pays à 2 lettres, par exemple TN.";
  return null;
}

/** La fiche en modification : de vrais champs nommés, enregistrés seulement par « Enregistrer ». */
export function FicheFormulaire({
  societe: s,
  volet,
  onEnregistrer,
  onAnnuler,
}: {
  societe: Societe;
  volet: Volet;
  onEnregistrer: (patch: Partial<Societe>) => Promise<unknown>;
  onAnnuler: () => void;
}) {
  const [champs, setChamps] = useState(() => depart(s));
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  // Échap quitte la modification, pas la carte : écouté sur la fenêtre, avant la fermeture de la grande carte.
  const annuler = useRef(onAnnuler);
  annuler.current = onAnnuler;
  useEffect(() => {
    const echap = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      annuler.current();
    };
    window.addEventListener("keydown", echap, true);
    return () => window.removeEventListener("keydown", echap, true);
  }, []);

  async function valider(e: FormEvent) {
    e.preventDefault();
    const faute = erreurFiche(champs);
    setErreur(faute);
    if (faute) return;
    const patch = changementsFiche(s, champs);
    if (Object.keys(patch).length === 0) return onAnnuler();
    setOccupe(true);
    try {
      await onEnregistrer(patch);
      onAnnuler();
    } catch {
      setErreur("La fiche n'a pas pu être enregistrée. Vérifiez le code (il doit être unique) puis réessayez.");
    } finally {
      setOccupe(false);
    }
  }

  const champ = (cle: keyof Champs, nom: string, large = false, type = "text") => (
    <label className={large ? "is-large" : undefined}>
      {nom}
      <input type={type} value={champs[cle]} onChange={(e) => setChamps((c) => ({ ...c, [cle]: e.target.value }))} />
    </label>
  );

  return (
    <form className="cdv-f__form" noValidate onSubmit={(e) => void valider(e)}>
      <h2>{volet === "carte" ? "Modifier la société" : "Modifier le fiscal"}</h2>
      {volet === "carte" ? (
        <>
          <section className="cdv-f__bloc">
            <h3>Identité</h3>
            <div className="cdv-f__champs">
              {champ("raisonSociale", "Raison sociale", true)}
              {champ("code", "Code client")}
              <label>
                Type de structure
                <select value={champs.theme} onChange={(e) => setChamps((c) => ({ ...c, theme: e.target.value as SocieteTheme }))}>
                  {THEME_OPTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
            </div>
          </section>
          <section className="cdv-f__bloc">
            <h3>Contact</h3>
            <div className="cdv-f__champs">
              {champ("telephone", "Téléphone", false, "tel")}
              {champ("email", "E-mail", false, "email")}
              {champ("adresseRue", "Adresse", true)}
              {champ("codePostal", "Code postal")}
              {champ("ville", "Ville")}
            </div>
          </section>
        </>
      ) : (
        <section className="cdv-f__bloc">
          <h3>Fiscal</h3>
          <div className="cdv-f__champs">
            {champ("rne", "Identifiant RNE", true)}
            {champ("tva", "Matricule fiscal")}
            {champ("pays", "Pays (code à 2 lettres)")}
          </div>
        </section>
      )}
      {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
      <div className="cdv-f__boutons">
        <button type="button" className="cdv-f__b" onClick={onAnnuler}>Annuler</button>
        <button type="submit" className="cdv-f__b is-bleu" disabled={occupe}>Enregistrer</button>
      </div>
    </form>
  );
}
