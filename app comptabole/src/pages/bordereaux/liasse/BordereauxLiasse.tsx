import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Search } from "lucide-react";
import { formatTnd } from "@/lib/facturation";
import {
  COMPTE_VOLET,
  compteurs,
  garde,
  joursDepuis,
  moisDe,
  nomMois,
  parMois,
  pointageEnRetard,
  tiersDe,
  totalBordereau,
  TYPE_COURT,
  TYPE_UN,
  JOURS_POINTAGE,
} from "@/lib/bordereauxLiasse";
import { cn, formatDate } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useBordereaux, type BordereauInput } from "@/store/bordereaux";
import type { Bordereau, BordereauType, BordereauVolet } from "@/types";
import { ChoixListe } from "@/components/layout/tapis/ChoixListe";
import { CoinEtats, Confirmer } from "@/pages/etatsFinanciers/cloture/pieces";
import { FeuilleLecture, FeuilleSaisie } from "./Feuille";
import { exporterBordereaux } from "./exportBordereaux";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/soucheCheques/carnets/carnets.css";
import "./liasse.css";

const TOUS = "tous";
const VOLET_COURT: Record<BordereauVolet, string> = { client: "Clients", fournisseur: "Fournisseurs" };
const pluriel = (n: number) => `${n} bordereau${n > 1 ? "x" : ""}`;
const somme = (bs: Bordereau[]) => Math.round(bs.reduce((s, b) => s + totalBordereau(b), 0) * 1000) / 1000;

export function BordereauxLiasse() {
  const list = useBordereaux((s) => s.list);
  const loading = useBordereaux((s) => s.loading);
  const fetchList = useBordereaux((s) => s.fetchList);
  const create = useBordereaux((s) => s.create);
  const update = useBordereaux((s) => s.update);
  const remove = useBordereaux((s) => s.remove);
  const { lectureSeule } = usePermissions();
  const [aCharge, setACharge] = useState(false);
  const [q, setQ] = useState("");
  const [type, setType] = useState<BordereauType | null>(null);
  const [volet, setVolet] = useState<BordereauVolet | null>(null);
  const [pointage, setPointage] = useState<"apointer" | "retard" | null>(null);
  const [choixMois, setChoixMois] = useState(TOUS);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [aSupprimer, setASupprimer] = useState<Bordereau | null>(null);
  // La saisie est un écran à part, porté par l'adresse : la flèche du haut ramène à la liste.
  const [params, setParams] = useSearchParams();
  const saisie = lectureSeule ? null : params.get("saisie");
  const source = list.find((b) => b.id === saisie) ?? null;
  const enSaisie = saisie === "nouveau" || source !== null;

  useEffect(() => {
    let courant = true;
    void fetchList()
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
    };
  }, [fetchList]);

  const tousMois = useMemo(() => parMois(list), [list]);
  // Un mois vidé par une suppression ne reste pas choisi.
  const mois = tousMois.some((m) => m.mois === choixMois) ? choixMois : null;
  const duMois = useMemo(() => (mois === null ? list : list.filter((b) => moisDe(b) === mois)), [list, mois]);
  const c = useMemo(() => compteurs(duMois), [duMois]);
  const affiches = useMemo(
    () => duMois.filter((b) => garde(b, { type, volet, aPointer: pointage === "apointer", retard: pointage === "retard", q })),
    [duMois, type, volet, pointage, q],
  );
  const groupes = useMemo(() => parMois(affiches), [affiches]);
  const filtre = Boolean(type || volet || pointage || mois !== null || q.trim());
  const toutAfficher = () => (setType(null), setVolet(null), setPointage(null), setChoixMois(TOUS), setQ(""));

  const fermerSaisie = () => setParams({}, { replace: true });

  const basculer = async (b: Bordereau) => {
    const avant = b.pointe;
    await update(b.id, { pointe: !avant });
    toast.success(avant ? `${b.numero} dépointé` : `${b.numero} pointé avec le relevé`, {
      action: { label: "Annuler", onClick: () => void update(b.id, { pointe: avant }) },
    });
  };
  const creer = async (data: BordereauInput) => {
    const b = await create(data);
    toast.success(`Bordereau ${b.numero} créé, ${formatTnd(totalBordereau(b))} TND`);
    toutAfficher();
    setOuvert(b.id);
  };
  const modifier = (b: Bordereau) => async (data: BordereauInput) => {
    await update(b.id, data);
    toast.success(`Bordereau ${data.numero} enregistré`);
    setOuvert(b.id);
  };

  if (enSaisie)
    return (
      <div className="tt ef bq bo">
        <div className="tt__large">
          <CoinEtats retour={{ libelle: "Bordereaux", to: "/bordereaux" }} precedent="Bordereaux" />
          <FeuilleSaisie
            key={saisie}
            source={source}
            typeParDefaut={source?.type ?? type ?? "remise_cheque"}
            voletParDefaut={source?.volet ?? volet ?? "client"}
            numeros={list.filter((b) => b.id !== source?.id).map((b) => b.numero)}
            onEnregistrer={source ? modifier(source) : creer}
            onFermer={fermerSaisie}
          />
        </div>
      </div>
    );

  const libMois = (m: string) => <span className="bo-capitale">{nomMois(m)}</span>;

  return (
    <div className="tt ef bq bo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <header className="bo-haut" data-tour="page-identity">
          <div className="bo-haut__titre">
            <h1>Bordereaux</h1>
            <p>Remises à la banque{aCharge && ` · ${formatTnd(c.montantAPointer)} TND à pointer`}</p>
          </div>
          <label className="tt-recherche bo-haut__recherche">
            <Search aria-hidden="true" />
            <span className="sr-only">Chercher un bordereau</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, tiers, chèque, facture" />
          </label>
          <span className="bo-haut__sep" aria-hidden="true" />
          <div className="bo-haut__gestes" data-tour="bordereaux-actions">
            <button
              type="button"
              className="bo-b"
              aria-label="Exporter en Excel"
              disabled={!affiches.length}
              onClick={() => void exporterBordereaux(affiches).then((ok) => (ok ? toast.success("Bordereaux_bancaires.xlsx : une feuille par type") : toast.error("Rien à exporter")))}
            >
              <span className="bo-court">Excel</span>
              <span className="bo-long">Exporter en Excel</span>
            </button>
            {!lectureSeule && (
              <button type="button" className="bo-b is-plein" data-tour="page-primary-action" onClick={() => setParams({ saisie: "nouveau" })}>
                Nouveau bordereau
              </button>
            )}
          </div>
        </header>

        <div className="bo-carte">
          <div data-tour="bordereaux-filters">
            <div className="bo-onglets" role="group" aria-label="Type de bordereau">
              {([null, ...Object.keys(TYPE_COURT)] as (BordereauType | null)[]).map((k) => {
                const bs = k ? duMois.filter((b) => b.type === k) : duMois;
                return (
                  <button key={k ?? "tous"} type="button" className="bo-onglet" aria-pressed={type === k} onClick={() => setType(type === k ? null : k)}>
                    <b>{k ? TYPE_COURT[k] : "Tous"}</b>
                    <em>
                      {formatTnd(somme(bs))} <i>TND</i>
                    </em>
                    <small>{pluriel(bs.length)}</small>
                  </button>
                );
              })}
            </div>
            <div className="bo-outils">
              <div className="bo-filtres" role="group" aria-label="Pointage et volet">
                <button type="button" aria-pressed={!volet && !pointage} onClick={() => (setVolet(null), setPointage(null))}>
                  Tous
                </button>
                <button type="button" aria-pressed={pointage === "apointer"} onClick={() => setPointage(pointage === "apointer" ? null : "apointer")}>
                  À pointer ({c.aPointer})
                </button>
                <button type="button" aria-pressed={pointage === "retard"} onClick={() => setPointage(pointage === "retard" ? null : "retard")}>
                  Plus de {JOURS_POINTAGE} jours ({c.enRetard})
                </button>
                {(Object.keys(COMPTE_VOLET) as BordereauVolet[]).map((k) => (
                  <button key={k} type="button" aria-pressed={volet === k} onClick={() => setVolet(volet === k ? null : k)}>
                    {VOLET_COURT[k]} {COMPTE_VOLET[k]}
                  </button>
                ))}
              </div>
              <ChoixListe
                nom="Mois"
                className="bo-mois-choix"
                valeur={mois ?? TOUS}
                onChoisir={setChoixMois}
                options={[
                  { valeur: TOUS, libelle: "Tous les mois", detail: pluriel(list.length) },
                  ...tousMois.map((m) => ({ valeur: m.mois, libelle: libMois(m.mois), detail: `${m.bordereaux.length} · ${formatTnd(m.total)}` })),
                ]}
              />
            </div>
          </div>

          <div data-tour="bordereaux-register">
            {!aCharge && loading ? (
              <p className="bo-vide">Les bordereaux arrivent…</p>
            ) : list.length === 0 ? (
              <p className="bo-vide">Aucun bordereau.</p>
            ) : groupes.length === 0 ? (
              <p className="bo-vide">
                Aucun bordereau ne répond.{" "}
                {filtre && (
                  <button type="button" className="bo-b" onClick={toutAfficher}>
                    Tout afficher
                  </button>
                )}
              </p>
            ) : (
              groupes.map((m) => (
                <section key={m.mois || "sans-date"} aria-labelledby={`bo-m-${m.mois || "sd"}`}>
                  <div className="bo-mois">
                    <h2 id={`bo-m-${m.mois || "sd"}`} className="bo-capitale">
                      {nomMois(m.mois)}
                    </h2>
                    <span>
                      {pluriel(m.bordereaux.length)} · {formatTnd(m.total)} TND
                    </span>
                  </div>
                  <ol className="bo-liste">
                    {m.bordereaux.map((b) => {
                      const o = ouvert === b.id;
                      const tiers = tiersDe(b);
                      const retard = pointageEnRetard(b);
                      const jour = b.dateOperation ? formatDate(b.dateOperation).slice(0, 5) : "–";
                      return (
                        <li key={b.id} className={cn("bo-ligne", o && "is-ouvert")}>
                          <div className="bo-ligne__tete">
                            <span className="bo-date" aria-hidden="true">
                              {jour}
                            </span>
                            <h3>{b.numero || "Sans n°"}</h3>
                            <div className="bo-qui">
                              <b>
                                {tiers.length ? tiers.slice(0, 2).join(", ") : "Sans tiers"}
                                {tiers.length > 2 && ` et ${tiers.length - 2} autre${tiers.length > 3 ? "s" : ""}`}
                              </b>
                              <small>
                                <span className="bo-date-tel">{jour} · </span>
                                {TYPE_UN[b.type]} · {VOLET_COURT[b.volet]} {COMPTE_VOLET[b.volet]}
                              </small>
                            </div>
                            <span className="bo-mt">
                              {formatTnd(totalBordereau(b))} <i>TND</i>
                            </span>
                            <span className={cn("bo-etat", b.pointe ? "is-vert" : retard ? "is-ambre" : "")}>
                              {b.pointe ? "Pointé" : retard ? `À pointer · ${joursDepuis(b.dateOperation)} j` : "À pointer"}
                            </span>
                            <span className="bo-gestes">
                              {!lectureSeule && (
                                <button type="button" className={cn("bo-b is-petit", !b.pointe && "is-action")} aria-label={`${b.pointe ? "Dépointer" : "Pointer"} ${b.numero}`} onClick={() => void basculer(b).catch(() => undefined)}>
                                  {b.pointe ? "Dépointer" : "Pointer"}
                                </button>
                              )}
                              <button type="button" className="bo-b is-petit bo-ouvrir" aria-label={`${o ? "Fermer" : "Ouvrir"} ${b.numero}`} aria-expanded={o} aria-controls={`bo-f-${b.id}`} onClick={() => setOuvert(o ? null : b.id)}>
                                {o ? "Fermer" : "Ouvrir"}
                              </button>
                            </span>
                          </div>
                          {o && (
                            <div id={`bo-f-${b.id}`} className="bo-ligne__corps">
                              <FeuilleLecture b={b} />
                              {!lectureSeule && (
                                <div className="bo-corps__gestes">
                                  <button type="button" className="bo-b" onClick={() => setParams({ saisie: b.id })}>
                                    Modifier
                                  </button>
                                  <button type="button" className="bo-b is-rouge" aria-label={`Supprimer le bordereau ${b.numero}`} onClick={() => setASupprimer(b)}>
                                    Supprimer
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))
            )}
          </div>
        </div>
      </div>
      {aSupprimer && (
        <Confirmer
          className="sc-fen"
          titre={`Supprimer le bordereau ${aSupprimer.numero} ?`}
          texte={`Ses ${aSupprimer.lignes.length} ligne${aSupprimer.lignes.length > 1 ? "s" : ""} (${formatTnd(totalBordereau(aSupprimer))} TND) disparaissent avec lui.`}
          action="Supprimer"
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id);
            toast.success(`Bordereau ${aSupprimer.numero} supprimé`);
            if (ouvert === aSupprimer.id) setOuvert(null);
          }}
        />
      )}
    </div>
  );
}
