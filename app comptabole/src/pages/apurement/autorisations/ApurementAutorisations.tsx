import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ArrowRight, Check, ChevronDown, FolderOpen, Plus, Search, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import {
  compteurs,
  dateFacture,
  garde,
  montant,
  table,
  TRIMESTRES,
  vues,
  type FactureVue,
} from "@/lib/apurementAutorisations";
import { cn } from "@/lib/utils";
import { useSocieteById, useSocietes } from "@/store/data";
import type { ApurementRecord, Quarter } from "@/types/apurement";
import { CoinEtats, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { DeclarationBande } from "./DeclarationBande";
import { Periode } from "./Periode";
import { Dossier, type Onglet } from "./Dossier";
import { CarteFacture } from "./FicheFacture";
import { ImportAchats } from "./ImportAchats";
import { SaisieFacture, type AchatStock } from "./SaisieFacture";
import { annee0, trimestre0, useDossierApurement, type Ctx } from "./donnees";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./autorisations.css";
import { parCodeClient } from "@/lib/societes/ordre";

const REGISTRES: Record<string, Onglet> = { autorisations: "autorisations", bcs: "bcs", fournisseurs: "fournisseurs" };

/**
 * L'apurement TVA d'une société pour un trimestre (docs/apurement-autorisations.md). La liste ne montre que l'essentiel : la ligne de la
 * déclaration, puis une ligne par facture (« à affecter » d'abord). Une facture s'ouvre en carte par-dessus la liste, un point à régler
 * à la fois. La saisie et le dossier (autorisations, plafonds, BC…) ont leur propre écran ; l'écran ouvert est dans l'adresse, la flèche
 * du haut y revient.
 */
export function ApurementAutorisations() {
  const { societeId = "", factureId, bcId, declarationId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { canSeeSociete, canManageCollaborateurs, lectureSeule } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);
  const nom = societe?.raisonSociale ?? "Société";

  const annee = Number(params.get("annee")) || annee0();
  const trimestre = (TRIMESTRES.includes(params.get("trimestre") as Quarter) ? params.get("trimestre") : trimestre0()) as Quarter;
  const periode = (a: number, t: Quarter) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        n.set("annee", String(a));
        n.set("trimestre", t);
        return n;
      },
      { replace: true },
    );

  const { refs, factures, controles, plafonds, charge, erreur, recharger } = useDossierApurement(societeId, annee, trimestre);


  const [q, setQ] = useState("");
  const [importer, setImporter] = useState(location.pathname.endsWith("/imports"));
  const [achat, setAchat] = useState<AchatStock | null>(null);
  const [version, setVersion] = useState<string | null>(declarationId ?? params.get("declaration"));

  // L'écran ouvert se lit dans l'adresse.
  const ouverte = params.get("facture") ?? (params.get("ferme") ? null : (factureId ?? null));
  const saisieDe = params.get("saisie");
  const dossierDe: { onglet: Onglet; ouvert?: string | null } | null = params.get("dossier")
    ? { onglet: params.get("dossier") as Onglet, ouvert: params.get("ouvert") }
    : bcId
      ? { onglet: "bcs", ouvert: bcId }
      : params.get("vue") === "registre" && REGISTRES[params.get("registre") ?? ""]
        ? { onglet: REGISTRES[params.get("registre") ?? ""] }
        : null;

  const changer = (modifs: Record<string, string | null | undefined>, remplacer = false) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        for (const [k, v] of Object.entries(modifs)) if (v == null) n.delete(k);
        else n.set(k, v);
        return n;
      },
      { replace: remplacer, state: remplacer ? location.state : { ap: true } },
    );
  /** Ferme l'écran ouvert : retour d'un cran si on l'a ouvert d'ici, sinon (lien direct) on retire ses paramètres. */
  const fermer = (cles: Record<string, null | string>) => ((location.state as { ap?: boolean } | null)?.ap ? navigate(-1) : changer(cles, true));
  const fermerFacture = () => fermer({ facture: null, ferme: factureId ? "1" : null });

  // Lien profond vers une facture sans trimestre : on le lit sur la facture.
  useEffect(() => {
    const id = factureId ?? params.get("facture");
    if (!id || params.get("annee")) return;
    let vivant = true;
    api.get<ApurementRecord>(`/apurement/factures/${id}`).then(
      (f) => vivant && f.annee && f.trimestre && periode(f.annee, f.trimestre),
      () => undefined,
    );
    return () => {
      vivant = false;
    };
    // Lecture unique à l'arrivée.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Arrivée depuis Stock (« Voir dans l'apurement TVA ») : la facture déjà liée à cet achat s'ouvre ; sinon la saisie, préremplie avec l'achat.
  const stockId = params.get("stockId");
  const stockVu = useRef<string | null>(null);
  useEffect(() => {
    if (!stockId || !societeId || !charge || stockVu.current === stockId) return;
    stockVu.current = stockId;
    const liee = factures.find((f) => f.stockMouvementId === stockId);
    if (liee) {
      changer({ facture: liee.id }, true);
      return;
    }
    api.get<AchatStock>(`/apurement/stock/${stockId}`).then(setAchat, () => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stockId, societeId, charge, factures]);

  const toutesVues = useMemo(() => vues(factures, refs, controles), [factures, refs, controles]);
  const autorisationsMap = useMemo(() => new Map(refs.autorisations.map((a) => [a.id, a])), [refs.autorisations]);
  // « À affecter » d'abord, puis dans l'ordre des autorisations et de leurs BC.
  const lignes = useMemo(() => {
    const t = table(toutesVues.filter((v) => garde(v, q, null, autorisationsMap)), refs, plafonds, Boolean(q.trim()));
    return [...t.aAffecter, ...t.chemises.flatMap((c) => c.intercalaires.flatMap((i) => i.factures))];
  }, [toutesVues, q, autorisationsMap, refs, plafonds]);
  const cpt = useMemo(() => compteurs(toutesVues), [toutesVues]);
  const vide = charge && !erreur && factures.length === 0 && refs.autorisations.length === 0 && refs.bcs.length === 0;

  const ctx: Ctx = {
    societeId,
    refs,
    manager: canManageCollaborateurs,
    recharger,
    ouvrirDossier: (onglet, id) => changer({ dossier: onglet, ouvert: id }),
  };

  const ouvrirNouveau = () => changer({ saisie: "nouveau" });
  const aModifier = saisieDe && saisieDe !== "nouveau" ? factures.find((f) => f.id === saisieDe) : undefined;
  const enSaisie = Boolean(achat || saisieDe === "nouveau" || aModifier);
  const fermerSaisie = () => {
    if (achat) {
      setAchat(null);
      changer({ stockId: null, vue: null, registre: null }, true);
    } else fermer({ saisie: null });
  };
  const apresSaisie = (f: ApurementRecord) => {
    const ailleurs = Boolean(f.annee && f.trimestre && (f.annee !== annee || f.trimestre !== trimestre));
    const suite = ailleurs ? { annee: String(f.annee), trimestre: f.trimestre } : {};
    setAchat(null);
    // Après une modification on revient à la carte d'où l'on venait ; après un ajout la nouvelle facture s'ouvre.
    if (aModifier && !ailleurs && (location.state as { ap?: boolean } | null)?.ap) navigate(-1);
    else changer({ saisie: null, stockId: null, vue: null, registre: null, facture: f.id, ...suite }, true);
    if (!ailleurs) void recharger();
  };
  const ouvrirFacture = (id: string, a: number, t: Quarter) => changer({ dossier: null, ouvert: null, facture: id, annee: String(a), trimestre: t });
  const vueOuverte = toutesVues.find((v) => v.f.id === ouverte);

  const ligne = (v: FactureVue) => {
    const { f } = v;
    const reste = v.controles.filter((c) => c.severity === "blocage" || !c.ack).length;
    return (
      <li key={f.id} className={cn("ap-li", ouverte === f.id && "is-ouverte")}>
        <b className="ap-li__num">{f.numeroFacture}</b>
        <span className="ap-li__qui">
          <b>{v.fournisseur?.raisonSociale ?? "Fournisseur inconnu"}</b>
          <small>{v.bc ? `${v.bc.numero} · ${dateFacture(f)}` : "Sans bon de commande"}</small>
        </span>
        <span className="ap-li__mt">
          {montant(f.tvaSuspendueMillimes)} <small>TVA</small>
        </span>
        <span className={cn("ap-point", v.etat === "prete" && "is-vert")}>
          {v.etat === "prete" ? "Prête" : v.etat === "revoir" ? `${reste} à faire revoir` : reste === 1 ? "1 point à régler" : `${reste} points à régler`}
        </span>
        <button type="button" className="ap-b" aria-label={`Ouvrir ${f.numeroFacture}`} onClick={() => changer({ facture: f.id, ferme: null })}>
          Ouvrir
        </button>
      </li>
    );
  };

  const titre =
    autres.length > 1 ? (
      <MenuEtats
        libelle="Changer de société"
        texte={nom}
        icone={ChevronDown}
        inverse
        classe="ap-titre-choix"
        choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/apurement/${s.id}?annee=${annee}&trimestre=${trimestre}`) }))}
      />
    ) : (
      nom
    );

  return (
    <div className="tt ef bq ap ap-sombre">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Apurement", to: `/apurement?annee=${annee}&trimestre=${trimestre}` }} />

        {dossierDe ? (
          <Dossier
            ctx={ctx}
            societeNom={nom}
            plafonds={plafonds}
            annee={annee}
            trimestre={trimestre}
            onglet={dossierDe.onglet}
            ouvert={dossierDe.ouvert}
            onOnglet={(o) => changer({ dossier: o, ouvert: null }, true)}
            onFacture={ouvrirFacture}
          />
        ) : enSaisie ? (
          <div className="ap-ecran">
            <SaisieFacture
              key={aModifier?.id ?? achat?.id ?? "nouveau"}
              ctx={ctx}
              f={aModifier}
              stock={achat}
              annee={annee}
              trimestre={trimestre}
              onFermer={fermerSaisie}
              onEnregistre={apresSaisie}
            />
          </div>
        ) : (
          <>
            <header className="ap-haut-c" data-tour="page-identity">
              <div className="ap-haut-c__titre">
                <h1>{titre}</h1>
                <p>
                  Apurement TVA · {trimestre} {annee}
                </p>
              </div>
              <div className="ap-haut-c__gestes" data-tour="apurement-actions">
                <button type="button" className="ap-b" onClick={() => changer({ dossier: "autorisations", ouvert: null })}>
                  <FolderOpen aria-hidden="true" />
                  Dossier
                </button>
                {!lectureSeule && (
                  <button type="button" className="ap-b" onClick={() => setImporter(true)} data-tour="apurement-import">
                    <Upload aria-hidden="true" />
                    Importer des achats
                  </button>
                )}
                {!lectureSeule && (
                  <button type="button" data-tour="page-primary-action" className="ap-b is-plein" onClick={ouvrirNouveau}>
                    <Plus aria-hidden="true" />
                    Ajouter une facture
                  </button>
                )}
              </div>
            </header>

            <div className="ap-liste-c">
              <div className="ap-barre" data-tour="apurement-filtres">
                <Periode annee={annee} trimestre={trimestre} onChoisir={periode} />
                {factures.length > 0 && (
                  <label className="ap-chercher">
                    <Search aria-hidden="true" />
                    <span className="sr-only">Chercher une facture</span>
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Facture, fournisseur, BC" />
                  </label>
                )}
              </div>

              {!charge ? (
                <p className="ap-rien">Chargement…</p>
              ) : erreur ? (
                <div className="ap-rien">
                  <p role="alert">{erreur}</p>
                  <button type="button" className="ap-b" onClick={() => void recharger()}>
                    Réessayer
                  </button>
                </div>
              ) : (
                <>
                  <DeclarationBande ctx={ctx} annee={annee} trimestre={trimestre} aCorriger={cpt.corriger} aRevoir={cpt.revoir} declarationId={version ?? undefined} onVersion={setVersion} />
                  <div data-tour="apurement-table">
                    {lignes.length > 0 ? (
                      <ul className="ap-factures" aria-label="Factures du trimestre">
                        {lignes.map(ligne)}
                      </ul>
                    ) : (
                      <p className="ap-rien">{q.trim() ? "Aucune facture ne correspond." : vide ? `Rien encore pour ${nom} : ajoutez une facture ou importez le fichier du trimestre.` : "Aucune facture ce trimestre."}</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </>
        )}
      </div>

      {vueOuverte && !dossierDe && !enSaisie && (
        <DialogPrimitive.Root open onOpenChange={(o) => !o && fermerFacture()}>
          <CarteFacture key={vueOuverte.f.id} vue={vueOuverte} ctx={ctx} onModifier={() => changer({ saisie: vueOuverte.f.id })} />
        </DialogPrimitive.Root>
      )}

      {importer && (
        <ImportAchats
          societeId={societeId}
          societeNom={nom}
          annee={annee}
          trimestre={trimestre}
          bcs={refs.bcs}
          onFermer={() => {
            setImporter(false);
            if (location.pathname.endsWith("/imports")) navigate(`/apurement/${societeId}?annee=${annee}&trimestre=${trimestre}`, { replace: true });
          }}
          onImporte={() => void recharger()}
        />
      )}
    </div>
  );
}
