import { useState } from "react";
import { useLocation, useParams, useSearchParams } from "react-router-dom";
import { Check, Printer } from "lucide-react";
import { NOM_FEUILLE, type CleFeuille } from "./exports";
import { Feuille } from "./feuilles";
import { CoinEtats, Vide } from "./pieces";
import { useCloture } from "./useCloture";

/*
 * La liasse à imprimer : page de garde, sommaire, puis une page par état, en lecture. On choisit ce qu'elle contient ; l'impression
 * du navigateur ne garde que les pages (le coin, l'en-tête et les choix disparaissent).
 */

const SECTIONS: CleFeuille[] = ["actif", "passif", "resultat", "flux", "notes", "sig", "tdrf", "immo", "registre", "synthese", "controle"];
const PAR_DEFAUT = SECTIONS.filter((k) => k !== "synthese" && k !== "controle");

export default function LiassePage() {
  const { societeId = "", section } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const c0 = useCloture(societeId, params.get("balance") ?? undefined);
  const c = { ...c0, lecture: true };
  const seule = section && (SECTIONS as string[]).includes(section) ? (section as CleFeuille) : null;
  const [choix, setChoix] = useState<CleFeuille[]>(seule ? [seule] : PAR_DEFAUT);
  const retenues = SECTIONS.filter((k) => choix.includes(k));
  const nom = c.societe?.raisonSociale ?? "Société";
  const retour = (location.state as { retour?: string } | null)?.retour ?? `/etats-financiers/${societeId}${c.balance ? `/${c.balance.id}` : ""}`;

  return (
    <div className="tt ef ef5-impression">
      <div className="tt__large">
        <div className="ef5-sans-impr">
          <CoinEtats retour={{ libelle: nom, to: retour }} />
        </div>
        <header className="efu-tete ef5-sans-impr">
          <div>
            <span className="efu-code">
              {c.societe?.code ? `${c.societe.code}, ` : ""}liasse {c.exercice}
            </span>
            <h1>La liasse à imprimer</h1>
            <p>Page de garde, sommaire, puis une page par état. Choisissez ce qu'elle contient.</p>
          </div>
          <span className="efu-tete__actions">
            <button type="button" className="efq-b is-clair" disabled={!c.postes || !retenues.length} onClick={() => window.print()}>
              <Printer aria-hidden="true" />
              Imprimer
            </button>
          </span>
        </header>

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
            <div className="ef5-choix-liasse ef5-sans-impr" role="group" aria-label="Contenu de la liasse">
              {SECTIONS.map((k) => (
                <button key={k} type="button" aria-pressed={choix.includes(k)} onClick={() => setChoix((x) => (x.includes(k) ? x.filter((y) => y !== k) : [...x, k]))}>
                  {choix.includes(k) && <Check aria-hidden="true" />}
                  {NOM_FEUILLE[k]}
                </button>
              ))}
            </div>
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
