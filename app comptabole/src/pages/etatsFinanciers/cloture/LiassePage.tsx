import { useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Check, Printer } from "lucide-react";
import { NOM_FEUILLE, type CleFeuille } from "./exports";
import { Feuille } from "./feuilles";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Vide } from "./pieces";
import { useCloture, type Cloture } from "./useCloture";
import { montant } from "@/lib/etatsFinanciers/cloture";
import { useNotes } from "@/store/notes";

/*
 * La liasse à imprimer : page de garde, sommaire, puis une page par état, en lecture. On choisit ce qu'elle contient ; l'impression
 * du navigateur ne garde que les pages (le coin, l'en-tête et les choix disparaissent).
 */

const SECTIONS: CleFeuille[] = ["actif", "passif", "resultat", "flux", "notes", "sig", "tdrf", "immo", "registre", "synthese", "controle"];
/** Les parties obligatoires des états financiers (22/12/2026) : toujours dans la liasse, on ne peut pas les retirer. */
const OBLIGATOIRES: CleFeuille[] = ["actif", "passif", "resultat", "flux", "notes", "sig", "tdrf", "immo", "registre"];
/** Documents de travail du cabinet : à ajouter si on le souhaite. */
const FACULTATIVES: CleFeuille[] = ["synthese", "controle"];

/** La page de garde : l'identité de la société et l'exercice (document de la société, sans marque du cabinet). */
function PageDeGarde({ c, nom }: { c: Cloture; nom: string }) {
  const fiche = useNotes((s) => s.fiche);
  const capital = Math.abs(c.postes?.postes["passif.capital_social"] ?? 0);
  const identite: [string, string][] = [
    ["Forme juridique", fiche?.formeJuridique ?? ""],
    ["Capital social", capital ? `${montant(capital)} DT` : ""],
    ["Adresse", c.societe?.adresse ?? ""],
    ["Matricule fiscal", c.societe?.tva ?? ""],
    ["Registre national des entreprises", c.societe?.rne ?? ""],
  ].filter(([, v]) => v.trim()) as [string, string][];
  return (
    <article className="ef5-page ef5-garde">
      <div className="ef5-garde__bande" aria-hidden="true" />
      <div className="ef5-garde__corps">
        {c.societe?.code && <span className="ef5-garde__code">{c.societe.code}</span>}
        <h2 className="ef5-garde__nom">{nom}</h2>
        <div className="ef5-garde__titre">
          <p>États financiers</p>
          <p className="ef5-garde__exercice">Exercice clos le 31 décembre {c.exercice}</p>
        </div>
        {identite.length > 0 && (
          <dl className="ef5-garde__identite">
            {identite.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <footer className="ef5-garde__pied">
        <span>Bilan, état de résultat, état des flux de trésorerie et notes aux états financiers</span>
        <span>Montants exprimés en dinars tunisiens</span>
      </footer>
    </article>
  );
}

export default function LiassePage() {
  const { societeId = "", section } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const c0 = useCloture(societeId, params.get("balance") ?? undefined);
  const c = { ...c0, lecture: true };
  const seule = section && (SECTIONS as string[]).includes(section) ? (section as CleFeuille) : null;
  const [ajouts, setAjouts] = useState<CleFeuille[]>([]);
  const retenues = seule ? [seule] : SECTIONS.filter((k) => OBLIGATOIRES.includes(k) || ajouts.includes(k));
  const nom = c.societe?.raisonSociale ?? "Société";
  const retour = (location.state as { retour?: string } | null)?.retour ?? `/etats-financiers/${societeId}${c.balance ? `/${c.balance.id}` : ""}`;

  // Pied des pages imprimées (sauf la garde) : la société et l'exercice à gauche, « Page x / y » à droite (marges de page CSS).
  const pied = `${nom} · États financiers ${c.exercice}`.replace(/["\\\n]/g, " ");
  return (
    <div className="tt ef ef5-impression">
      <style>{`@media print { @page { @bottom-left { content: "${pied}"; } } }`}</style>
      <div className="tt__large">
        <div className="ef5-sans-impr">
          <CoinEtats retour={{ libelle: nom, to: retour }} />
        </div>
        <EnteteModule
          className="ef5-sans-impr"
          surtitre={`${c.societe?.code ? `${c.societe.code}, ` : ""}liasse ${c.exercice}`}
          titre="La liasse à imprimer"
          phrase="Page de garde, sommaire, puis une page par état. Les parties obligatoires y sont toujours."
          actions={
            <button type="button" className="em-b is-plein" disabled={!c.postes || !retenues.length} onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Imprimer
            </button>
          }
        />

        {c.chargementListe || c.chargementBalance || c.chargementPostes ? (
          <div className="ef-chargement ef5-sans-impr" aria-busy="true" aria-label="Préparation de la liasse" />
        ) : !c.balance || !c.postes ? (
          <div className="ef5-pages">
            <article className="ef5-page">
              <Vide>{!c.balance ? "Aucun exercice pour ce dossier : la liasse se prépare après l'import d'une balance." : `Les états de ${c.exercice} ne sont pas encore calculés : importez et affectez la balance.`}</Vide>
            </article>
          </div>
        ) : (
          <>
            {!seule && (
              <div className="ef5-choix-liasse ef5-sans-impr" role="group" aria-label="Contenu de la liasse">
                {OBLIGATOIRES.map((k) => (
                  <span key={k} className="ef5-obligatoire" title="Partie obligatoire des états financiers">
                    <Check aria-hidden="true" />
                    {NOM_FEUILLE[k]}
                  </span>
                ))}
                <span className="ef5-choix-liasse__sep">À ajouter si besoin :</span>
                {FACULTATIVES.map((k) => (
                  <button key={k} type="button" aria-pressed={ajouts.includes(k)} onClick={() => setAjouts((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))}>
                    {ajouts.includes(k) && <Check aria-hidden="true" />}
                    {NOM_FEUILLE[k]}
                  </button>
                ))}
              </div>
            )}
            <div className="ef5-pages">
              <PageDeGarde c={c} nom={nom} />
              {retenues.length > 1 && (
                <article className="ef5-page">
                  <h2>Sommaire</h2>
                  <ol className="ef5-sommaire">
                    {retenues.map((k) => (
                      <li key={k}>
                        <span>{NOM_FEUILLE[k]}</span>
                      </li>
                    ))}
                  </ol>
                </article>
              )}
              {retenues.map((k) => (
                <article key={k} className="ef5-page">
                  <header>
                    <h2>{NOM_FEUILLE[k]}</h2>
                    <p>
                      {nom}, exercice {c.exercice}
                    </p>
                  </header>
                  <div className="ef-defile">
                    <Feuille f={k} c={c} onBien={() => undefined} />
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
