import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { api } from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocietes } from "@/store/data";
import { etatDeclaration, groupesSocietes, montant, MOIS_TRIMESTRE, TRIMESTRES } from "@/lib/apurementAutorisations";
import type { ApurementSummary, Quarter } from "@/types/apurement";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RangSociete, RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { annee0, messageErreur, trimestre0 } from "./donnees";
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
  const groupes = groupesSocietes(visibles);
  const total = { factures: visibles.reduce((s, l) => s + l.factures, 0), sansBc: visibles.reduce((s, l) => s + (l.sansBc ?? 0), 0), aReprendre: groupes[0].lignes.length };
  const chargement = lignes == null && !erreur;

  return (
    <div className="tt ef bq ap">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre={`Cabinet, achats en suspension de TVA, ${MOIS_TRIMESTRE[trimestre]} ${annee}`}
          titre="Apurement TVA"
          phrase={chargement ? "Les sociétés arrivent sur la table…" : "Pour chaque société, les factures du trimestre et où en est sa déclaration. Une société s'ouvre sur ses autorisations."}
          libelleTotaux={`Le trimestre ${trimestre} ${annee}`}
          chargement={chargement}
          totaux={[
            { cle: "reprendre", valeur: total.aReprendre, libelle: total.aReprendre > 1 ? "sociétés à reprendre" : "société à reprendre", alerte: total.aReprendre > 0, ...(total.aReprendre ? { vers: "ap-g-agir" } : {}) },
            { cle: "factures", valeur: total.factures, libelle: total.factures > 1 ? "factures saisies" : "facture saisie" },
            { cle: "sansbc", valeur: total.sansBc, libelle: "sans bon de commande", alerte: total.sansBc > 0 },
          ]}
          outils={
            <>
              <div className="ap-periode is-sombre" data-tour="apurement-periode">
                <button type="button" className="efq-lien-sombre" aria-label={`Année ${annee - 1}`} onClick={() => periode(annee - 1, trimestre)}>
                  <ChevronLeft aria-hidden="true" />
                </button>
                <span>{annee}</span>
                <button type="button" className="efq-lien-sombre" aria-label={`Année ${annee + 1}`} onClick={() => periode(annee + 1, trimestre)}>
                  <ChevronRight aria-hidden="true" />
                </button>
                <div className="ef2-choix is-sombre" role="group" aria-label="Trimestre">
                  {TRIMESTRES.map((t) => (
                    <button key={t} type="button" aria-pressed={t === trimestre} onClick={() => periode(annee, t)}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher une société</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société" />
              </label>
            </>
          }
        />

        {erreur && (
          <div className="ef5-rien">
            <p role="alert">{erreur}</p>
            <button type="button" className="efq-b is-petit" onClick={() => setTour((n) => n + 1)}>
              Réessayer
            </button>
          </div>
        )}
        {!chargement && !erreur && visibles.length === 0 && (
          <div className="ef5-rien">
            <p>{q ? "Aucune société ne correspond." : "Aucune société dans votre périmètre."}</p>
          </div>
        )}
        <div data-tour="apurement-societes">
          {groupes.map(
            (g) =>
              g.lignes.length > 0 && (
                <section key={g.cle} className="ef5-groupe" aria-labelledby={`ap-g-${g.cle}`}>
                  <h2 id={`ap-g-${g.cle}`}>
                    {g.titre} <small>{g.lignes.length}</small>
                  </h2>
                  <RegistreSocietes>
                    {g.lignes.map((l) => {
                      const e = etatDeclaration(l.declaration, l.depot);
                      return (
                        <RangSociete
                          key={l.id}
                          to={`/apurement/${l.id}?annee=${annee}&trimestre=${trimestre}`}
                          nom={l.raisonSociale}
                          code={codes.get(l.id)}
                          vide={!l.factures}
                          detail={
                            <>
                              {l.factures ? `${l.factures} facture${l.factures > 1 ? "s" : ""}, ${l.bcs} BC` : "Aucune facture ce trimestre"}
                              {(l.sansBc ?? 0) > 0 && `, ${l.sansBc} sans BC`}
                            </>
                          }
                          montant={
                            l.factures ? (
                              <span>
                                {montant(l.tva)} <small>TVA suspendue</small>
                              </span>
                            ) : undefined
                          }
                          puces={
                            <span className={`efq-ton ${e.ton}`}>
                              {e.libelle}
                              {l.declarationVersion && l.declarationVersion > 1 ? ` (v${l.declarationVersion})` : ""}
                            </span>
                          }
                        />
                      );
                    })}
                  </RegistreSocietes>
                </section>
              ),
          )}
        </div>
      </div>
    </div>
  );
}
