import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Download, Landmark, Pencil, Plus, RotateCcw, Search, Stamp, Trash2 } from "lucide-react";
import { formatTnd } from "@/lib/facturation";
import {
  COMPTE_VOLET,
  compteurs,
  garde,
  joursDepuis,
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
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { FeuilleLecture, FeuilleSaisie } from "./Feuille";
import { exporterBordereaux } from "./exportBordereaux";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./liasse.css";

/** Le tampon d'un bordereau : pointé, à pointer, ou à pointer depuis trop longtemps. Cliquable, il pointe ou dépointe. */
function Tampon({ b, onBasculer }: { b: Bordereau; onBasculer?: () => void }) {
  const retard = pointageEnRetard(b);
  const texte = b.pointe ? "Pointé" : retard ? `À pointer, ${joursDepuis(b.dateOperation)} j` : "À pointer";
  const classe = cn("bo-tampon", b.pointe ? "is-vert" : retard ? "is-rouge" : "is-ambre");
  if (!onBasculer) return <span className={classe}>{texte}</span>;
  return (
    <button type="button" className={classe} aria-pressed={b.pointe} aria-label={`${b.numero} : ${texte}. ${b.pointe ? "Dépointer" : "Marquer pointé"}`} onClick={onBasculer}>
      {b.pointe && <Check aria-hidden="true" />}
      {texte}
    </button>
  );
}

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
  const [aPointer, setAPointer] = useState(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [edition, setEdition] = useState(false);
  const [nouveau, setNouveau] = useState(false);
  const [aSupprimer, setASupprimer] = useState<Bordereau | null>(null);

  useEffect(() => {
    let courant = true;
    void fetchList()
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
    };
  }, [fetchList]);

  const c = useMemo(() => compteurs(list), [list]);
  const affiches = useMemo(() => list.filter((b) => garde(b, { type, volet, aPointer, q })), [list, type, volet, aPointer, q]);
  const mois = useMemo(() => parMois(affiches), [affiches]);
  const filtre = Boolean(type || volet || aPointer || q.trim());

  const ouvrir = (id: string | null) => {
    setOuvert(id);
    setEdition(false);
  };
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
    setOuvert(b.id);
  };
  const modifier = (b: Bordereau) => async (data: BordereauInput) => {
    await update(b.id, data);
    toast.success(`Bordereau ${data.numero} enregistré`);
  };

  const totaux: TotalEntete[] = [
        { cle: "apointer", valeur: c.aPointer, libelle: c.aPointer > 1 ? "bordereaux à pointer" : "bordereau à pointer", actif: aPointer, onChoisir: () => setAPointer((v) => !v) },
        { cle: "montant", valeur: formatTnd(c.montantAPointer), libelle: "TND pas encore vus en banque" },
        { cle: "retard", valeur: c.enRetard, libelle: `à pointer depuis plus de ${JOURS_POINTAGE} jours`, alerte: c.enRetard > 0 },
      ];

  return (
    <div className="tt ef bq bo">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Cabinet, remises à la banque"
          titre="Bordereaux"
          phrase="Les bordereaux portés à la banque, du plus récent au plus ancien. Cliquez un n° : la feuille s'ouvre dessous, telle qu'elle part au guichet."
          libelleTotaux="Le pointage"
          chargement={!aCharge}
          totaux={totaux}
          tours={{ outils: "bordereaux-filters", actions: "bordereaux-actions" }}
          outils={
            <>
              <label className="tt-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher un bordereau</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, tiers, chèque, facture" />
              </label>
              <span className="bo-choix is-sombre" role="group" aria-label="Type de bordereau">
                <button type="button" aria-pressed={!type} onClick={() => setType(null)}>
                  Tous
                </button>
                {(Object.keys(TYPE_COURT) as BordereauType[]).map((k) => (
                  <button key={k} type="button" aria-pressed={type === k} onClick={() => setType(type === k ? null : k)}>
                    {TYPE_COURT[k]}
                  </button>
                ))}
              </span>
              <span className="bo-choix is-sombre" role="group" aria-label="Volet">
                <button type="button" aria-pressed={!volet} onClick={() => setVolet(null)}>
                  411 et 401
                </button>
                <button type="button" aria-pressed={volet === "client"} onClick={() => setVolet(volet === "client" ? null : "client")}>
                  Clients
                </button>
                <button type="button" aria-pressed={volet === "fournisseur"} onClick={() => setVolet(volet === "fournisseur" ? null : "fournisseur")}>
                  Fournisseurs
                </button>
              </span>
            </>
          }
          actions={
            <>
              <button
                type="button"
                className="em-b"
                disabled={!affiches.length}
                onClick={() => void exporterBordereaux(affiches).then((ok) => (ok ? toast.success("Bordereaux_bancaires.xlsx : une feuille par type") : toast.error("Rien à exporter")))}
              >
                <Download aria-hidden="true" />
                Excel
              </button>
              {!lectureSeule && (
                <button type="button" className="em-b is-plein" data-tour="page-primary-action" onClick={() => (setNouveau(true), ouvrir(null))}>
                  <Plus aria-hidden="true" />
                  Nouveau bordereau
                </button>
              )}
            </>
          }
        />

        {nouveau && (
          <section className="bo-nouveau" aria-label="Nouveau bordereau">
            <FeuilleSaisie source={null} typeParDefaut={type ?? "remise_cheque"} voletParDefaut={volet ?? "client"} onEnregistrer={creer} onFermer={() => setNouveau(false)} />
          </section>
        )}

        <div data-tour="bordereaux-register">
          {!aCharge && loading ? (
            <p className="bq-attente is-sombre">Les bordereaux arrivent sur la table…</p>
          ) : list.length === 0 ? (
            <div className="bq-vide">
              <Landmark aria-hidden="true" />
              <h2>Aucun bordereau</h2>
              <p>Un bordereau, c'est un n°, une date d'opération et ses lignes : « Nouveau bordereau » ouvre la feuille en haut de la liasse.</p>
            </div>
          ) : mois.length === 0 ? (
            <p className="bo-vide">
              Aucun bordereau ne répond.{" "}
              {filtre && (
                <button type="button" className="efq-lien-sombre" onClick={() => (setType(null), setVolet(null), setAPointer(false), setQ(""))}>
                  Tout afficher
                </button>
              )}
            </p>
          ) : (
            mois.map((m) => (
              <section key={m.mois || "sans-date"} className="bo-mois" aria-labelledby={`bo-m-${m.mois || "sd"}`}>
                <h2 id={`bo-m-${m.mois || "sd"}`}>
                  {nomMois(m.mois)}{" "}
                  <small>
                    {m.bordereaux.length} bordereau{m.bordereaux.length > 1 ? "x" : ""}, {formatTnd(m.total)} TND
                  </small>
                </h2>
                <ol className="bo-liste">
                  {m.bordereaux.map((b) => {
                    const o = ouvert === b.id;
                    const tiers = tiersDe(b);
                    return (
                      <li key={b.id} className={cn("bo-ligne", o && "is-ouvert")}>
                        <div className="bo-ligne__tete">
                          <span className="bo-date" aria-hidden="true">
                            {b.dateOperation ? formatDate(b.dateOperation).slice(0, 5) : "–"}
                          </span>
                          <h3>
                            <button type="button" aria-expanded={o} aria-controls={`bo-f-${b.id}`} onClick={() => ouvrir(o ? null : b.id)}>
                              {b.numero || "Sans n°"}
                            </button>
                          </h3>
                          <small className="bo-objet">
                            <b>{TYPE_UN[b.type]}</b>
                            {tiers.length > 0 && `, ${tiers.slice(0, 2).join(", ")}`}
                            {tiers.length > 2 && ` et ${tiers.length - 2} autre${tiers.length > 3 ? "s" : ""}`}
                          </small>
                          <span className={cn("efq-ton", b.volet === "client" ? "is-bleu" : "is-gris")} title={b.volet === "client" ? "Clients" : "Fournisseurs"}>
                            {COMPTE_VOLET[b.volet]}
                          </span>
                          <b className="bo-mt">{formatTnd(totalBordereau(b))}</b>
                          <Tampon b={b} onBasculer={lectureSeule ? undefined : () => void basculer(b).catch(() => undefined)} />
                          <ChevronDown className="bo-fleche" aria-hidden="true" />
                        </div>
                        {o && (
                          <div id={`bo-f-${b.id}`} className="bo-ligne__corps">
                            {edition ? (
                              <FeuilleSaisie source={b} typeParDefaut={b.type} voletParDefaut={b.volet} onEnregistrer={modifier(b)} onFermer={() => setEdition(false)} />
                            ) : (
                              <>
                                <FeuilleLecture b={b} />
                                {!lectureSeule && (
                                  <div className="bo-gestes">
                                    <button type="button" className={cn("efq-b", !b.pointe && "is-plein")} onClick={() => void basculer(b).catch(() => undefined)}>
                                      {b.pointe ? <RotateCcw aria-hidden="true" /> : <Stamp aria-hidden="true" />}
                                      {b.pointe ? "Dépointer" : "Pointé avec le relevé"}
                                    </button>
                                    <button type="button" className="efq-b" onClick={() => setEdition(true)}>
                                      <Pencil aria-hidden="true" />
                                      Modifier
                                    </button>
                                    <MenuEtats
                                      libelle={`Autres gestes pour ${b.numero}`}
                                      choix={[{ libelle: "Supprimer le bordereau", icone: Trash2, rouge: true, onChoisir: () => setASupprimer(b) }]}
                                    />
                                  </div>
                                )}
                              </>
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
      {aSupprimer && (
        <Confirmer
          titre={`Supprimer le bordereau ${aSupprimer.numero} ?`}
          texte={`Ses ${aSupprimer.lignes.length} ligne${aSupprimer.lignes.length > 1 ? "s" : ""} (${formatTnd(totalBordereau(aSupprimer))} TND) disparaissent avec lui.`}
          action="Supprimer"
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id);
            toast.success(`Bordereau ${aSupprimer.numero} supprimé`);
            if (ouvert === aSupprimer.id) ouvrir(null);
          }}
        />
      )}
    </div>
  );
}
