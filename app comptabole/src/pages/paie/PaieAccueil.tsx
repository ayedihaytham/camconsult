import { useEffect, useMemo, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Search } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { RangSociete, RegistreSocietes } from "@/components/layout/tapis/RegistreSocietes";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteAOuvrir } from "@/hooks/useSocieteAOuvrir";
import { paieApi } from "@/lib/paie/donnees";
import { libelleMois } from "@/lib/paie/mois";
import { useData, useSocietes } from "@/store/data";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import "@/components/layout/tapis/tapis.css";
import "./paie.css";
import { parCodeClient } from "@/lib/societes/ordre";

type Synthese = Record<string, { salaries: number; dernierCloture: string | null }>;

/** Paie, l'entrée du cabinet : une chemise par société, avec ses salariés et son dernier mois clôturé (docs/paie/README.md). */
export function PaieAccueil() {
  const { canSeeSociete, isAdmin } = usePermissions();
  const societeActive = useSocieteAOuvrir();
  const toutes = useSocietes();
  const chargement = useData((s) => !s.hydrated);
  const [synthese, setSynthese] = useState<Synthese>({});
  const [q, setQ] = useState("");

  useEffect(() => {
    let actif = true;
    paieApi
      .synthese()
      .then((s) => actif && s && typeof s === "object" && !Array.isArray(s) && setSynthese(s))
      .catch(() => undefined);
    return () => {
      actif = false;
    };
  }, []);

  const visibles = useMemo(() => {
    const t = q.trim().toLocaleLowerCase("fr");
    return toutes
      .filter((s) => canSeeSociete(s.id))
      .filter((s) => !t || `${s.raisonSociale} ${s.code}`.toLocaleLowerCase("fr").includes(t))
      // Les sociétés qui ont des salariés d'abord : ce sont elles dont la paie se prépare.
      .sort((a, b) => Number(Boolean(synthese[b.id]?.salaries)) - Number(Boolean(synthese[a.id]?.salaries)) || parCodeClient(a, b));
  }, [toutes, canSeeSociete, q, synthese]);

  if (societeActive) return <Navigate to={`/paie/${societeActive.id}`} replace />;

  const salaries = Object.values(synthese).reduce((n, s) => n + (Number(s?.salaries) || 0), 0);
  const avec = Object.values(synthese).filter((s) => s.salaries > 0).length;

  return (
    <div className="tt pa">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Paie"
          phrase="Variables du mois, bulletins, clôture et déclarations de chaque société cliente."
          libelleTotaux="La paie du cabinet"
          chargement={chargement}
          totaux={[
            { cle: "salaries", valeur: salaries, libelle: salaries > 1 ? "salariés" : "salarié" },
            { cle: "societes", valeur: avec, libelle: avec > 1 ? "sociétés en paie" : "société en paie" },
          ]}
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
          <RegistreSocietes aria-label="Sociétés">
            {visibles.map((s) => {
              const l = synthese[s.id];
              return (
                <RangSociete
                  key={s.id}
                  to={`/paie/${s.id}`}
                  nom={s.raisonSociale}
                  code={s.code}
                  vide={!l?.salaries}
                  detail={
                    <>
                      {l?.salaries ? `${l.salaries} salarié${l.salaries > 1 ? "s" : ""}` : "Aucun salarié"}
                      {l?.dernierCloture ? ` · ${libelleMois(l.dernierCloture)} clôturé` : ""}
                    </>
                  }
                />
              );
            })}
          </RegistreSocietes>
        )}
      </div>
    </div>
  );
}
