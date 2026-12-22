import { useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Check, Printer } from "lucide-react";
import { NOM_FEUILLE, type CleFeuille } from "./exports";
import { Feuille } from "./feuilles";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Vide } from "./pieces";
import { useCloture } from "./useCloture";

/*
 * La liasse à imprimer : page de garde, sommaire, puis une page par état, en lecture. On choisit ce qu'elle contient ; l'impression
 * du navigateur ne garde que les pages (le coin, l'en-tête et les choix disparaissent).
 */

const SECTIONS: CleFeuille[] = ["actif", "passif", "resultat", "flux", "notes", "sig", "tdrf", "immo", "registre", "synthese", "controle"];
/** Les parties obligatoires des états financiers (22/12/2026) : toujours dans la liasse, on ne peut pas les retirer. */
const OBLIGATOIRES: CleFeuille[] = ["actif", "passif", "resultat", "flux", "notes", "sig", "tdrf", "immo", "registre"];
/** Documents de travail du cabinet : à ajouter si on le souhaite. */
const FACULTATIVES: CleFeuille[] = ["synthese", "controle"];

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

  return (
    <div className="tt ef ef5-impression">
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
              <article className="ef5-page ef5-garde">
                {c.societe?.code && <span>{c.societe.code}</span>}
                <h2>{nom}</h2>
                <p>États financiers de l'exercice clos le 31 décembre {c.exercice}</p>
                <small>{c.societe?.rne ? `RNE ${c.societe.rne}` : "RNE non renseigné"}, montants en dinars tunisiens</small>
              </article>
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
