import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { parSociete, type LigneSocieteSouche } from "@/lib/soucheCarnets";
import { fmtMontant, SEUIL_ATTENTE_JOURS } from "@/lib/soucheCheques/model";
import { useData, useSocietes } from "@/store/data";
import { useSoucheCheques } from "@/store/soucheCheques";
import type { Societe } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { initialesSociete, teinte } from "@/components/layout/tapis/RegistreSocietes";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./carnets.css";
import { parCodeClient } from "@/lib/societes/ordre";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Souche de chèques, l'entrée : pour chaque société, ce que la banque n'a pas encore débité ; lu en une seule synthèse (docs/souche-carnets.md). */
export function SoucheSocietes() {
  const { canSeeSociete } = usePermissions();
  const toutes = useSocietes();
  const hydrate = useData((s) => s.hydrated);
  const synthese = useSoucheCheques((s) => s.synthese);
  const chargee = useSoucheCheques((s) => s.syntheseChargee);
  const fetchSynthese = useSoucheCheques((s) => s.fetchSynthese);
  const [q, setQ] = useState("");
  const [toutesAffichees, setToutesAffichees] = useState(false);

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const lignes = useMemo(() => parSociete(synthese), [synthese]);
  const visibles = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);
  const cherchees = useMemo(() => {
    const t = sansAccents(q.trim());
    return t ? visibles.filter((s) => sansAccents(`${s.raisonSociale} ${s.code ?? ""} ${s.rne ?? ""}`).includes(t)) : visibles;
  }, [visibles, q]);
  const aDebiter = cherchees.filter((s) => (lignes[s.id]?.aDebiter ?? 0) > 0).sort((a, b) => (lignes[b.id]?.attente ?? 0) - (lignes[a.id]?.attente ?? 0));
  const aJour = cherchees.filter((s) => lignes[s.id] && lignes[s.id].aDebiter === 0);
  const sans = cherchees.filter((s) => !lignes[s.id]);
  const total = visibles.reduce((t, s) => ({ aDebiter: t.aDebiter + (lignes[s.id]?.aDebiter ?? 0), attente: t.attente + (lignes[s.id]?.attente ?? 0) }), { aDebiter: 0, attente: 0 });
  const chargement = !hydrate || !chargee;

  const ligne = (s: Societe) => {
    const l: LigneSocieteSouche | undefined = lignes[s.id];
    return (
      <li key={s.id}>
        <Link className="sc-soc" to={`/souche-cheques/${s.id}`}>
          <span className="sc-soc__ini" style={{ "--rg-teinte": teinte(s.raisonSociale) } as CSSProperties} aria-hidden="true">
            {initialesSociete(s.raisonSociale)}
          </span>
          <span className="sc-soc__nom">
            <b>{s.raisonSociale}</b>
            <small>
              {s.code ? `${s.code} · ` : ""}
              {l ? `${l.nb} chèque${l.nb > 1 ? "s" : ""} · ${l.aDebiter > 0 ? `${l.aDebiter} à débiter` : "à jour"}` : "Aucun chèque saisi"}
            </small>
            {l && l.attente > 0 && (
              <span className="sc-etat is-rouge">
                {l.attente} depuis plus de {SEUIL_ATTENTE_JOURS} jours
              </span>
            )}
          </span>
          <span className="sc-soc__mt">
            {l?.restes.length
              ? l.restes.map((r) => (
                  <span key={r.devise}>
                    <b>{fmtMontant(r.reste)}</b> <small>{r.devise}</small>
                  </span>
                ))
              : l && <small>Tout est débité</small>}
          </span>
          <span className="sc-soc__ouvrir">Ouvrir</span>
        </Link>
      </li>
    );
  };

  const groupes = [
    { id: "sc-g-debiter", titre: "À débiter", liste: aDebiter },
    { id: "sc-g-jour", titre: "À jour", liste: aJour },
    { id: "sc-g-sans", titre: "Sans chèque", liste: toutesAffichees ? sans : [] },
  ].filter((g) => g.liste.length > 0);
  const nbSocietes = aDebiter.length + aJour.length;
  const aDebiterTotal = visibles.filter((s) => (lignes[s.id]?.aDebiter ?? 0) > 0).length;

  return (
    <div className="tt ef bq sc">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          leger
          surtitre={chargement ? undefined : `${nbSocietes} société${nbSocietes > 1 ? "s" : ""}`}
          titre="Souches de chèques"
          phrase={chargement ? "Les souches arrivent sur la table…" : "Pour chaque société, ce que la banque n'a pas encore débité. Une société s'ouvre sur sa souche."}
          chargement={chargement}
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société, code ou RNE" />
              </label>
              <div className="ef2-choix is-sombre" role="group" aria-label="Sociétés affichées">
                <button type="button" aria-pressed={!toutesAffichees} onClick={() => setToutesAffichees(false)}>
                  Avec des chèques
                </button>
                <button type="button" aria-pressed={toutesAffichees} onClick={() => setToutesAffichees(true)}>
                  Toutes
                </button>
              </div>
            </>
          }
        />

        {!chargement && total.aDebiter > 0 && (
          <div className="sc-compte is-societes" role="group" aria-label="Les souches du cabinet">
            <span className="sc-compte__case is-large">
              <b>{total.aDebiter}</b>
              <span>{total.aDebiter > 1 ? "chèques à débiter" : "chèque à débiter"}</span>
            </span>
            {total.attente > 0 && (
              <span className="sc-compte__case">
                <b>{total.attente}</b>
                <span>depuis plus de {SEUIL_ATTENTE_JOURS} jours</span>
              </span>
            )}
            <span className="sc-compte__case">
              <b>{aDebiterTotal}</b>
              <span>{aDebiterTotal > 1 ? "sociétés à débiter" : "société à débiter"}</span>
            </span>
          </div>
        )}

        <div data-tour="cheques-societes">
          {!chargement && aDebiter.length + aJour.length + (toutesAffichees ? sans.length : 0) === 0 && (
            <div className="ef5-rien">
              <p>{visibles.length === 0 ? "Aucune société dans votre périmètre." : q ? "Aucune société ne correspond." : "Aucune société n'a encore de chèque dans sa souche. Affichez-les toutes pour en choisir une."}</p>
              {visibles.length > 0 && !toutesAffichees && (
                <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setToutesAffichees(true))}>
                  Afficher toutes les sociétés
                </button>
              )}
            </div>
          )}
          {groupes.map((g) => (
            <section key={g.id} id={g.id} className="sc-socs" aria-label={`${g.titre}, ${g.liste.length}`}>
              {groupes.length > 1 && <h2>{g.titre}</h2>}
              <ul>{g.liste.map(ligne)}</ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
