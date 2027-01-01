import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { etatCarte } from "@/lib/paie/accueil";
import { paieApi, type SyntheseSociete } from "@/lib/paie/donnees";
import { useSocietes } from "@/store/data";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "./paie.css";
import { parCodeClient } from "@/lib/societes/ordre";

type Synthese = Record<string, SyntheseSociete>;

/** Paie, l'entrée du cabinet : une carte par société, avec ses salariés et où en est le mois (docs/paie/README.md). */
export function PaieAccueil() {
  const { canSeeSociete, isAdmin } = usePermissions();
  const societeActive = useSocieteAOuvrir();
  const toutes = useSocietes();
  const [synthese, setSynthese] = useState<Synthese>({});
  const [q, setQ] = useState("");
  const mois = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    let actif = true;
    paieApi
      .synthese(mois)
      .then((s) => actif && s && typeof s === "object" && !Array.isArray(s) && setSynthese(s))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, [mois]);

  const visibles = useMemo(() => {
    const t = q.trim().toLocaleLowerCase("fr");
    return toutes
      .filter((s) => canSeeSociete(s.id))
      .filter((s) => !t || `${s.raisonSociale} ${s.code}`.toLocaleLowerCase("fr").includes(t))
      // Les sociétés qui ont des salariés d'abord : ce sont elles dont la paie se prépare.
      .sort((a, b) => Number(Boolean(synthese[b.id]?.salaries)) - Number(Boolean(synthese[a.id]?.salaries)) || parCodeClient(a, b));
  }, [toutes, canSeeSociete, q, synthese]);

  if (societeActive) return <Navigate to={`/paie/${societeActive.id}`} replace />;

  return (
    <div className="tt pa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Paie"
          phrase="Variables du mois, bulletins, clôture et déclarations de chaque société cliente."
          outils={
            <label className="tt-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher une société</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Société ou code" />
            </label>
          }
          actions={
            isAdmin ? (
              <Link className="tt-b" to="/paie/parametres">
                Paramètres de paie
              </Link>
            ) : undefined
          }
        />
        {visibles.length === 0 ? (
          <p className="pa-vide">{q ? "Aucune société ne correspond à cette recherche." : "Aucune société dans votre portefeuille."}</p>
        ) : (
          <RegistreSocietes aria-label="Sociétés" className="pa-socs" parPage={12}>
            {visibles.map((s) => {
              const l = synthese[s.id];
              const etat = etatCarte(l, mois);
              return (
                <li key={s.id}>
                  <Link className="pa-soc" to={etat.vue ? `/paie/${s.id}/${etat.vue}` : `/paie/${s.id}`}>
                    <b>{s.raisonSociale}</b>
                    <small>
                      {s.code} · {l?.salaries ? `${l.salaries} salarié${l.salaries > 1 ? "s" : ""}` : "aucun salarié"}
                    </small>
                    <span className={`pa-soc__etat is-${etat.ton}`}>{etat.pastille}</span>
                    <span className="pa-soc__detail">{etat.detail}</span>
                    <span className="pa-soc__aller">{etat.bouton} ›</span>
                  </Link>
                </li>
              );
            })}
          </RegistreSocietes>
        )}
      </div>
    </div>
  );
}
