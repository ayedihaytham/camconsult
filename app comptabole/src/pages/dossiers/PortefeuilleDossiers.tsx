import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { DataTable, type DataTableColumn } from "@/components/common/DataTable";
import { cn, formatRelative } from "@/lib/utils";
import { LIBELLE_NIVEAU, type NiveauDossier, type ResumeDossier } from "@/lib/dossier/portefeuille";
import { usePortefeuille } from "./useDossier";
import "@/components/layout/casier/casier.css";
import "./registre.css";

const ONGLETS: Array<NiveauDossier | "tous"> = ["tous", "retard", "action", "suivi", "calme"];
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const jourCourt = (iso: string) => {
  const [, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MOIS[m - 1]}`;
};
const sansAccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("fr");
/** Le plus long retard du dossier, en jours : celui de sa plus ancienne échéance encore ouverte. */
const retardDe = (d: ResumeDossier) => (d.prochaine && d.prochaine.jours < 0 ? -d.prochaine.jours : 0);

function Tampon({ niveau }: { niveau: NiveauDossier }) {
  return <span className={cn("rg-tampon", `is-${niveau}`)}>{LIBELLE_NIVEAU[niveau]}</span>;
}

function Circuit({ d }: { d: ResumeDossier }) {
  if (d.ouvertes === 0) return <span className="rg-terne">Aucune</span>;
  return (
    <span className="rg-circuit">
      {d.chezClient > 0 && (
        <span>
          <b>{d.chezClient}</b> chez le client
        </span>
      )}
      {d.aValider > 0 && (
        <span>
          <b>{d.aValider}</b> à valider
        </span>
      )}
      {d.aCorriger > 0 && (
        <span>
          <b>{d.aCorriger}</b> à corriger
        </span>
      )}
    </span>
  );
}

/**
 * « Dossiers clients », le registre (docs/dossiers-registre.md) : un registre relié, une ligne dense par client, le plus urgent en haut.
 * Les onglets d'état sur la tranche et la recherche filtrent ; les en-têtes trient. Tableau partagé dès 1024 px, une fiche par client
 * en dessous. Les données viennent du portefeuille (une seule liste de collectes pour tout le cabinet).
 */
export function DossiersPage() {
  const { dossiers, chargement, erreur, recharger } = usePortefeuille();
  const navigate = useNavigate();
  const [niveau, setNiveau] = useState<NiveauDossier | "tous">("tous");
  const [recherche, setRecherche] = useState("");

  const filtres = useMemo(() => {
    const q = sansAccent(recherche.trim());
    return dossiers.filter(
      (d) => (niveau === "tous" || d.niveau === niveau) && (!q || sansAccent(`${d.societe.raisonSociale} ${d.societe.code ?? ""} ${d.societe.ville ?? ""}`).includes(q)),
    );
  }, [dossiers, niveau, recherche]);
  const compte = (n: NiveauDossier | "tous") => (n === "tous" ? dossiers.length : dossiers.filter((d) => d.niveau === n).length);
  const identite = (d: ResumeDossier) => [d.societe.code, d.societe.ville].filter(Boolean).join(" · ");

  const colonnes: DataTableColumn<ResumeDossier>[] = [
    {
      id: "client",
      header: "Client",
      sortable: true,
      sortAccessor: (d) => d.societe.raisonSociale,
      cell: (d) => (
        <Link to={`/dossiers/${d.societe.id}`} onClick={(e) => e.stopPropagation()} className="rg-client">
          <b>{d.societe.raisonSociale}</b>
          {identite(d) && <small>{identite(d)}</small>}
        </Link>
      ),
    },
    { id: "etat", header: "État", cell: (d) => <Tampon niveau={d.niveau} /> },
    { id: "collectes", header: "Collectes ouvertes", cell: (d) => <Circuit d={d} /> },
    {
      id: "retard",
      header: "Retard",
      align: "right",
      sortable: true,
      sortAccessor: (d) => retardDe(d),
      cell: (d) => (retardDe(d) ? <span className="rg-rouge">{retardDe(d)} j</span> : <span className="rg-terne">0</span>),
    },
    {
      id: "prochaine",
      header: "Prochaine échéance",
      sortable: true,
      sortAccessor: (d) => d.prochaine?.echeance ?? "9999",
      cell: (d) =>
        d.prochaine ? (
          <span className="rg-date">
            {jourCourt(d.prochaine.echeance)}
            <small>{d.prochaine.libelle}</small>
          </span>
        ) : (
          <span className="rg-terne">Aucune</span>
        ),
    },
    { id: "taches", header: "Tâches", align: "right", sortable: true, sortAccessor: (d) => d.tachesOuvertes, cell: (d) => <span className="rg-nombre">{d.tachesOuvertes}</span> },
    {
      id: "activite",
      header: "Activité",
      sortable: true,
      sortAccessor: (d) => d.derniereActivite ?? "",
      cell: (d) => <span className="rg-terne rg-nowrap">{d.derniereActivite ? formatRelative(d.derniereActivite) : "Aucune"}</span>,
    },
  ];

  const vide = <p className="rg-vide">{dossiers.length === 0 ? "Aucun dossier dans votre périmètre." : "Aucun dossier ne correspond."}</p>;

  return (
    <div className="rg">
      <div className="rg-page">
        <header className="rg-tete" data-tour="page-identity">
          <div>
            <h1>Le registre des dossiers</h1>
            <p>Une ligne par client, le plus urgent en haut. Les onglets de la tranche ne gardent qu'un état.</p>
          </div>
          <div className="rg-recherche" role="search" data-tour="dossiers-recherche">
            <label className="sr-only" htmlFor="rg-recherche">
              Chercher un client
            </label>
            <input id="rg-recherche" type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Chercher un client, un code, une ville" autoComplete="off" />
          </div>
        </header>

        <div className="rg-onglets" role="group" aria-label="État des dossiers" data-tour="dossiers-etats">
          {ONGLETS.map((n) => (
            <button key={n} type="button" className={`is-${n}`} aria-pressed={n === niveau} onClick={() => setNiveau(n)}>
              {n === "tous" ? "Tous" : LIBELLE_NIVEAU[n]}
              <span>{compte(n)}</span>
            </button>
          ))}
        </div>

        {erreur && (
          <p role="alert" className="rg-alerte">
            Les collectes n'ont pas pu être chargées : les états des dossiers sont incomplets.{" "}
            <button type="button" onClick={recharger}>
              Réessayer
            </button>
          </p>
        )}

        <div className="rg-table">
          <DataTable
            columns={colonnes}
            data={filtres}
            getRowId={(d) => d.societe.id}
            onRowClick={(d) => navigate(`/dossiers/${d.societe.id}`)}
            isLoading={chargement}
            hidePagination={filtres.length <= 25}
            pageSize={25}
            emptyState={vide}
          />
        </div>

        <ul className="rg-fiches" aria-label="Dossiers clients">
          {filtres.map((d) => (
            <li key={d.societe.id}>
              <Link to={`/dossiers/${d.societe.id}`}>
                <b>{d.societe.raisonSociale}</b>
                <span>
                  <Tampon niveau={d.niveau} />
                  {retardDe(d) > 0 && <span className="rg-rouge">{retardDe(d)} jours de retard</span>}
                </span>
                <small>
                  <Circuit d={d} />
                </small>
                {d.prochaine && <small>Prochaine échéance le {jourCourt(d.prochaine.echeance)}, {d.prochaine.libelle}</small>}
              </Link>
            </li>
          ))}
          {!chargement && filtres.length === 0 && <li>{vide}</li>}
        </ul>
      </div>
    </div>
  );
}
