import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { Link } from "react-router-dom";
import { api } from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocietes } from "@/store/data";
import { etatDeclaration, groupesSocietes, montant, MOIS_TRIMESTRE, TRIMESTRES } from "@/lib/apurementAutorisations";
import type { ApurementSummary, Quarter } from "@/types/apurement";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { annee0, messageErreur, trimestre0 } from "./donnees";
import { Periode } from "./Periode";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./autorisations.css";

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Apurement TVA, l'entrée : les sociétés du trimestre, en une seule synthèse ; une société s'ouvre sur ses autorisations (docs/apurement-autorisations.md). */
export function ApurementSocietes() {
  const { canSeeSociete } = usePermissions();
  const societes = useSocietes();
  const codes = useMemo(() => new Map(societes.map((s) => [s.id, s.code])), [societes]);
  const [params, setParams] = useSearchParams();
  const annee = Number(params.get("annee")) || annee0();
  const trimestre = (TRIMESTRES.includes(params.get("trimestre") as Quarter) ? params.get("trimestre") : trimestre0()) as Quarter;
  const [lignes, setLignes] = useState<ApurementSummary[] | null>(null);
  const [erreur, setErreur] = useState("");
  const [q, setQ] = useState("");
  const [tour, setTour] = useState(0);
  const [volet, setVolet] = useState<"toutes" | "reprendre" | "sansbc">("toutes");

  useEffect(() => {
    let vivant = true;
    setLignes(null);
    setErreur("");
    api.get<ApurementSummary[]>(`/apurement/synthese?annee=${annee}&trimestre=${trimestre}`).then(
      (r) => vivant && setLignes(r),
      (e) => vivant && setErreur(messageErreur(e, "Les sociétés n'ont pas pu être lues.")),
    );
    return () => {
      vivant = false;
    };
  }, [annee, trimestre, tour]);

  const periode = (a: number, t: Quarter) => setParams({ annee: String(a), trimestre: t }, { replace: true });
  const visibles = useMemo(() => {
    const t = sansAccents(q.trim());
    return (lignes ?? []).filter((l) => canSeeSociete(l.id) && (!t || sansAccents(l.raisonSociale).includes(t)));
  }, [lignes, q, canSeeSociete]);
  const tous = groupesSocietes(visibles);
  const sansBc = visibles.reduce((n, l) => n + (l.sansBc ?? 0), 0);
  const groupes = volet === "reprendre" ? tous.slice(0, 1) : volet === "sansbc" ? tous.map((g) => ({ ...g, lignes: g.lignes.filter((l) => (l.sansBc ?? 0) > 0) })) : tous;
  const chargement = lignes == null && !erreur;
  const onglets = [
    { cle: "toutes", titre: "Toutes", valeur: visibles.length, unite: visibles.length > 1 ? "sociétés" : "société" },
    { cle: "reprendre", titre: "À reprendre", valeur: tous[0].lignes.length, unite: tous[0].lignes.length > 1 ? "sociétés" : "société" },
    { cle: "sansbc", titre: "Sans bon de commande", valeur: sansBc, unite: sansBc > 1 ? "factures" : "facture" },
  ] as const;

  return (
    <div className="tt ef bq ap ap-sombre">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="ap-haut-c" data-tour="page-identity">
          <div className="ap-haut-c__titre">
            <h1>Apurement TVA</h1>
            <p>
              Achats en suspension · {MOIS_TRIMESTRE[trimestre]} {annee}
            </p>
          </div>
          <label className="ap-chercher" data-tour="page-recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher une société</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société" />
          </label>
        </header>

        <div className="ap-liste-c">
          <div className="ap-volets" role="group" aria-label="Sociétés à montrer">
            {onglets.map((o) => (
              <button key={o.cle} type="button" aria-pressed={volet === o.cle} onClick={() => setVolet(o.cle)}>
                <span>{o.titre}</span>
                <b>{chargement ? "…" : o.valeur}</b>
                <small>{o.unite}</small>
              </button>
            ))}
          </div>
          <div className="ap-barre">
            <Periode annee={annee} trimestre={trimestre} onChoisir={periode} />
          </div>

          {chargement && <p className="ap-rien">Chargement…</p>}
          {erreur && (
            <div className="ap-rien">
              <p role="alert">{erreur}</p>
              <button type="button" className="ap-b" onClick={() => setTour((n) => n + 1)}>
                Réessayer
              </button>
            </div>
          )}
          {!chargement && !erreur && !groupes.some((g) => g.lignes.length) && (
            <p className="ap-rien">{q || volet !== "toutes" ? "Aucune société ne correspond." : "Aucune société dans votre périmètre."}</p>
          )}
          <div data-tour="apurement-societes">
            {groupes.map(
              (g) =>
                g.lignes.length > 0 && (
                  <section key={g.cle} aria-labelledby={`ap-g-${g.cle}`}>
                    <div className="ap-groupe">
                      <h2 id={`ap-g-${g.cle}`}>{g.titre}</h2>
                      <span>
                        {g.lignes.length} société{g.lignes.length > 1 ? "s" : ""}
                      </span>
                    </div>
                    <ul className="ap-factures">
                      {g.lignes.map((l) => {
                        const e = etatDeclaration(l.declaration, l.depot);
                        const code = codes.get(l.id);
                        return (
                          <li key={l.id}>
                            <Link className="ap-li is-societe" to={`/apurement/${l.id}?annee=${annee}&trimestre=${trimestre}`}>
                              <span className="ap-li__qui">
                                <b>{l.raisonSociale}</b>
                                <small>
                                  {code ? `${code} · ` : ""}
                                  {l.factures ? `${l.factures} facture${l.factures > 1 ? "s" : ""}, ${l.bcs} BC` : "Aucune facture ce trimestre"}
                                  {(l.sansBc ?? 0) > 0 && `, ${l.sansBc} sans BC`}
                                </small>
                              </span>
                              <span className="ap-li__mt">
                                {l.factures > 0 && (
                                  <>
                                    {montant(l.tva)} <small>TVA</small>
                                  </>
                                )}
                              </span>
                              {l.factures > 0 || l.declaration ? (
                                <span className={`ap-point ${e.ton}`}>
                                  {e.libelle}
                                  {l.declarationVersion && l.declarationVersion > 1 ? ` (v${l.declarationVersion})` : ""}
                                </span>
                              ) : (
                                <span />
                              )}
                              <span className="ap-b">Ouvrir</span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
