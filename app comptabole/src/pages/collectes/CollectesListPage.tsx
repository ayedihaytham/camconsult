import { virementDepuisLigne } from "@/lib/collecte/grandLivre";
import { virementDejaPresent } from "@/lib/swiftDoublons";
import { useEtatSwift } from "@/store/etatSwift";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertCircle, ArrowLeft, TriangleAlert, Building2, CalendarDays, CircleAlert, Clock3, ClipboardList, Columns3, FileSpreadsheet, FileText, LayoutList, X } from "lucide-react";
import { MOIS_LONGS, moisDeCollecte } from "@/lib/collecte/moisExercice";
import { toast } from "sonner";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { OperationalFab } from "@/components/ledger/OperationalFab";
import { LedgerSearchFilter } from "@/components/ledger/LedgerSearchFilter";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useSocietes } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { useUi } from "@/store/ui";
import { cn, initials } from "@/lib/utils";
import { isOverdueCollection } from "@/lib/dashboard/dashboardData";
import { COLLECTE_STATUT_LABELS } from "@/lib/collecte/tabs";
import {
  filterCollectes,
  getCollecteLensCounts,
  type CollecteDeadlineFilter,
  type CollecteLens,
} from "@/lib/collecte/collectionList";
import type { Collecte, CollecteStatut } from "@/types";
import { lignesEnregistrables } from "@/lib/collecte/grandLivre";
import { TAB_BY_KEY } from "@/lib/collecte/tabs";
import { CollecteFormDrawer } from "./CollecteFormDrawer";
import { CollectesClientPage } from "./CollectesClientPage";
import { CollectesPipeline } from "./CollectesPipeline";
import { CollectesSocietes, tableauxRecus } from "./CollectesSocietes";
import { CollectesSocieteVue, FiltreCarte } from "./CollectesSocieteVue";
import { SocieteViewSheet } from "@/pages/societes/SocieteViewSheet";
import {
  BoutonNouvelleCollecte,
  CollectesSocietesMobile,
  CompteMobile,
  FiltresMobile,
  PuceActive,
  PucesFiltre,
  RechercheMobile,
  TuilesMobile,
  usePetitEcran,
} from "./CollectesMobile";

export function CollectesListPage() {
  const navigate = useNavigate();
  const { isAdmin, isCollaborateur: canCreate, canManageCollaborateurs, poste } = usePermissions();
  const isCabinet = isAdmin || canCreate;
  const isSocieteEmploye = poste === "societe_employe";
  const societes = useSocietes();
  const societeActive = useSocieteActive();
  const toutes = useCollectes((s) => s.list);
  // Société active : tout le registre (compteurs, filtres, bannière) porte sur son dossier.
  // Mois choisi dans la bande d'exercice (?mois=AAAA-MM) : la liste ne montre que les collectes de ce mois.
  const [params, setParams] = useSearchParams();
  const moisParam = /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(params.get("mois") ?? "");
  const moisChoisi = moisParam ? { annee: Number(moisParam[1]), mois: Number(moisParam[2]) - 1 } : null;
  // Page d'une société (maquette) : ouverte depuis la liste (?societe=<id>) ou imposée par la société active de la barre du haut.
  const societeParam = params.get("societe");
  const societeVueId = societeParam ?? societeActive?.id ?? null;
  const societeVue = societeVueId ? societes.find((s) => s.id === societeVueId) ?? null : null;
  const list = useMemo(() => {
    const deLaSociete = societeVueId ? toutes.filter((c) => c.societeId === societeVueId) : toutes;
    if (!moisChoisi) return deLaSociete;
    return deLaSociete.filter((c) => {
      const m = moisDeCollecte(c);
      return m?.annee === moisChoisi.annee && m.mois === moisChoisi.mois;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toutes, societeVueId, moisChoisi?.annee, moisChoisi?.mois]);
  const loading = useCollectes((s) => s.loadingList);
  const fetchList = useCollectes((s) => s.fetchList);
  const create = useCollectes((s) => s.create);
  const saveLignes = useCollectes((s) => s.saveLignes);
  const remove = useCollectes((s) => s.remove);

  const [createOpen, setCreateOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Collecte | null>(null);
  const [vue, setVue] = useState<CollecteLens>(params.get("mois") ? "toutes" : isCabinet ? "a_examiner" : "actives");
  const vueChoisie = useRef(false);
  const moisAffiche = moisChoisi ? `${MOIS_LONGS[moisChoisi.mois]} ${moisChoisi.annee}` : null;
  // Présentation : « liste et volet » (par défaut) ou pipeline ; gardée dans ce navigateur.
  const [affichage, setAffichage] = useState<"volet" | "pipeline">(() => {
    try {
      const v = window.localStorage.getItem("collectes:vue");
      return v === "pipeline" ? v : "volet";
    } catch {
      return "volet";
    }
  });
  const changerAffichage = (v: "volet" | "pipeline") => {
    setAffichage(v);
    try { window.localStorage.setItem("collectes:vue", v); } catch { /* stockage bloqué : le choix n'est pas gardé */ }
  };
  const [query, setQuery] = useState("");
  const [societeId, setSocieteId] = useState("all");
  const [periode, setPeriode] = useState("all");
  const [statut, setStatut] = useState<CollecteStatut | "all">("all");
  const [echeance, setEcheance] = useState<CollecteDeadlineFilter>("all");
  // Page d'une société : filtre « Type de pièce » (tableau demandé dans la collecte).
  const [typePiece, setTypePiece] = useState("all");
  const [ficheOuverte, setFicheOuverte] = useState(false);
  // Sous 1024 px : présentation mobile (même principe que Sociétés) ; au-dessus, la page grand écran reste inchangée.
  const petitEcran = usePetitEcran();
  // Petit écran : pas de bande d’exercice (mois et compteurs) au-dessus de la page, comme sur la maquette mobile.
  const ajusterBandeau = useUi((s) => s.ajusterBandeauIntegre);
  useLayoutEffect(() => {
    if (!petitEcran || isSocieteEmploye) return;
    ajusterBandeau(1);
    return () => ajusterBandeau(-1);
  }, [petitEcran, isSocieteEmploye, ajusterBandeau]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // Choisir un mois dans la bande d'exercice montre toutes ses collectes, quel que soit leur statut.
  // « Créer la première collecte » depuis la fiche d'une société (?nouvelle=<société>) : ouvre la création, société déjà choisie.
  const [societeNouvelle, setSocieteNouvelle] = useState<string | undefined>(undefined);
  const nouvelleParam = params.get("nouvelle");
  useEffect(() => {
    if (!nouvelleParam) return;
    if (canCreate) {
      setSocieteNouvelle(nouvelleParam);
      setCreateOpen(true);
    }
    const reste = new URLSearchParams(params);
    reste.delete("nouvelle");
    setParams(reste, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nouvelleParam, canCreate]);

  const moisCle = params.get("mois");
  useEffect(() => {
    if (moisCle) { vueChoisie.current = true; setVue("toutes"); }
  }, [moisCle]);

  // Le choix de la barre du haut (ou la société ouverte) remplace le filtre de société propre à la page.
  useEffect(() => {
    setSocieteId("all");
    setTypePiece("all");
  }, [societeVueId]);

  const societesById = useMemo(() => new Map(societes.map((societe) => [societe.id, societe.raisonSociale])), [societes]);
  const socNom = useCallback((id: string) => societesById.get(id) ?? "Société", [societesById]);
  const periodeLabel = (value: string) => value.trim() || "Période non renseignée";
  const counts = useMemo(() => getCollecteLensCounts(list), [list]);
  // Rien à examiner et aucun choix de vue : on ouvre les collectes actives plutôt qu'une liste vide.
  useEffect(() => {
    if (!loading && !vueChoisie.current && vue === "a_examiner" && counts.aExaminer === 0) setVue("toutes");
  }, [loading, vue, counts.aExaminer]);
  const collectionSummary = useMemo(() => {
    const now = new Date();
    return {
      enCours: list.filter((c) => c.statut === "brouillon" || c.statut === "transmis" || c.statut === "a_corriger").length,
      aExaminer: list.filter((c) => c.statut !== "archive" && (c.tableauxTransmis ?? Number(c.statut === "transmis")) > 0).length,
      enRetard: list.filter((c) => isOverdueCollection(c, now)).length,
      aCorriger: list.filter((c) => c.statut === "a_corriger").length,
    };
  }, [list]);

  const shown = useMemo(() => list.filter((collecte) =>
    vue === "toutes" ? true : vue === "archivees" ? collecte.statut === "archive" : collecte.statut !== "archive",
  ), [list, vue]);
  const visibleSocietes = useMemo(() => [...new Set(shown.map((c) => c.societeId))]
    .map((id) => ({ id, name: socNom(id) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr")), [shown, socNom]);
  const periodes = useMemo(() => [...new Set(shown.map((c) => c.periode.trim()).filter(Boolean))]
    .sort((a, b) => b.localeCompare(a, "fr")), [shown]);
  const filteredBase = useMemo(() => filterCollectes(list, {
    // Page d'une société : pas d'onglets de vue, toutes ses collectes passent par les filtres en cartes.
    lens: societeVueId ? "toutes" : vue,
    query,
    societeId: societeId === "all" ? "" : societeId,
    periode: periode === "all" ? "" : periode,
    statut,
    echeance,
  }, socNom, new Date()), [list, vue, societeVueId, query, societeId, periode, statut, echeance, socNom]);
  const filtered = useMemo(
    () => (societeVueId && typePiece !== "all" ? filteredBase.filter((c) => c.onglets?.includes(typePiece)) : filteredBase),
    [filteredBase, societeVueId, typePiece],
  );
  const typesPiece = useMemo(
    () => [...new Set(list.flatMap((c) => c.onglets ?? []))]
      .filter((k) => !TAB_BY_KEY[k]?.cabinetSeul)
      .map((k) => ({ key: k, label: TAB_BY_KEY[k]?.label ?? k }))
      .sort((a, b) => a.label.localeCompare(b.label, "fr")),
    [list],
  );
  const activeFilterCount = Number(societeId !== "all") + Number(periode !== "all") + Number(statut !== "all") + Number(echeance !== "all");
  const resetFilters = () => {
    setSocieteId("all");
    setPeriode("all");
    setStatut("all");
    setEcheance("all");
    setTypePiece("all");
  };

  // Statuts réels d'une collecte, dans l'ordre et les couleurs des onglets de la page.
  const statutsFiltre: { value: CollecteStatut | "all"; label: string; point: string }[] = [
    { value: "all", label: "Tous les statuts", point: "bg-accent" },
    { value: "transmis", label: isCabinet ? "À examiner" : "Transmis", point: "bg-[#0EA5E9]" },
    { value: "brouillon", label: "Chez le client", point: "bg-[#94A3B8]" },
    { value: "a_corriger", label: "À corriger", point: "bg-[#F59E0B]" },
    { value: "valide", label: "Validées", point: "bg-[#10B981]" },
    { value: "archive", label: "Archivées", point: "bg-[#CBD5E1]" },
  ];
  const echeancesFiltre: { value: CollecteDeadlineFilter; label: string }[] = [
    { value: "all", label: "Toutes" },
    { value: "late", label: "En retard" },
    { value: "today", label: "Aujourd’hui" },
    { value: "upcoming", label: "À venir" },
    { value: "none", label: "Sans échéance" },
  ];
  const filters = (
    <div className="grid min-w-0 gap-3.5">
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {!societeVueId && (
        <FilterSelect label="Société" icone={<Building2 className="size-3.5 text-[#B8862F]" aria-hidden="true" />} value={societeId} onValueChange={setSocieteId}>
          <SelectItem value="all">Toutes les sociétés ({visibleSocietes.length})</SelectItem>
          {visibleSocietes.map((societe) => <SelectItem key={societe.id} value={societe.id}>{societe.name}</SelectItem>)}
        </FilterSelect>
      )}
      <FilterSelect label="Période" icone={<CalendarDays className="size-3.5 text-[#0D2142]" aria-hidden="true" />} value={periode} onValueChange={setPeriode}>
        <SelectItem value="all">Toutes les périodes</SelectItem>
        {periodes.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
      </FilterSelect>
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0D2142]"><Clock3 className="size-3.5 text-[#0EA5E9]" aria-hidden="true" /> Statut</p>
        <div role="group" aria-label="Statut" className="flex flex-wrap gap-1.5">
          {statutsFiltre.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={statut === s.value}
              onClick={() => setStatut(s.value)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12.5px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                statut === s.value ? "border-[#0D2142] bg-[#0D2142] text-white" : "border-[#E2E8F0] bg-white text-[#334155] hover:border-[#CBD5E1]",
              )}
            >
              <span className={cn("size-1.5 rounded-full", s.point)} aria-hidden="true" />
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <div className="min-w-0 space-y-1.5">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0D2142]"><CircleAlert className="size-3.5 text-[#E11D48]" aria-hidden="true" /> Échéance</p>
        <div role="group" aria-label="Échéance" className="flex gap-0.5 overflow-x-auto rounded-lg border border-[#E6EBF1] bg-[#F1F5F9] p-0.5">
          {echeancesFiltre.map((e) => (
            <button
              key={e.value}
              type="button"
              aria-pressed={echeance === e.value}
              onClick={() => setEcheance(e.value)}
              className={cn(
                "h-7 flex-1 whitespace-nowrap rounded-md px-2 text-[12px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                echeance === e.value ? "bg-white text-[#0D2142] shadow-[0_1px_2px_rgba(13,33,66,0.12)]" : "text-[#475569] hover:text-[#0D2142]",
              )}
            >
              {e.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
  const nbSocietes = new Set(list.map((c) => c.societeId)).size;
  const nbSocietesFiltrees = new Set(filtered.map((c) => c.societeId)).size;
  const search = (
    <LedgerSearchFilter
      value={query}
      onValueChange={setQuery}
      onClearSearch={() => setQuery("")}
      placeholder="Rechercher une société, un code, une période ou un tableau…"
      mobilePlaceholder="Rechercher une société ou une période"
      searchLabel="Rechercher une société ou une période"
      filterLabel="Filtrer les collectes"
      activeFilterCount={activeFilterCount}
      onReset={resetFilters}
      variante="cartes"
      info={`${nbSocietes} société${nbSocietes > 1 ? "s" : ""}`}
      piedFiltres={<><b className="font-bold text-[#0D2142]">{filtered.length}</b> collecte{filtered.length > 1 ? "s" : ""} correspondante{filtered.length > 1 ? "s" : ""}</>}
    >
      {filters}
    </LedgerSearchFilter>
  );
  // Ordre et couleurs de la maquette : Toutes, puis le circuit, puis « En retard » (filtre d'échéance dépassée).
  const onglets: { value: CollecteLens; label: string; count: number; point: string }[] = [
    { value: "toutes", label: "Toutes", count: counts.toutes, point: "bg-accent" },
    ...(isCabinet ? [{ value: "a_examiner" as const, label: "À examiner", count: counts.aExaminer, point: "bg-[#0EA5E9]" }] : []),
    { value: "chez_client", label: "Chez le client", count: counts.chezClient, point: "bg-[#94A3B8]" },
    { value: "a_corriger", label: "À corriger", count: counts.aCorriger, point: "bg-[#F59E0B]" },
    { value: "validees", label: "Validées", count: counts.validees, point: "bg-[#10B981]" },
    { value: "archivees", label: "Archivées", count: counts.archivees, point: "bg-[#CBD5E1]" },
  ];
  const enRetardActif = echeance === "late";
  const choisirVue = (valeur: CollecteLens) => {
    vueChoisie.current = true;
    setVue(valeur);
    if (enRetardActif) setEcheance("all");
  };
  const basculerRetard = () => {
    vueChoisie.current = true;
    if (enRetardActif) {
      setEcheance("all");
      return;
    }
    setVue("toutes");
    setEcheance("late");
  };
  const recus = tableauxRecus(list);
  const societesParId = useMemo(() => new Map(societes.map((s) => [s.id, s])), [societes]);
  const ouvrirSociete = (id: string) => {
    const suite = new URLSearchParams();
    suite.set("societe", id);
    if (params.get("mois")) suite.set("mois", params.get("mois") as string);
    setParams(suite);
  };
  const retourSocietes = () => {
    const suite = new URLSearchParams(params);
    suite.delete("societe");
    setParams(suite);
  };
  const retirerMois = () => {
    const suite = new URLSearchParams(params);
    suite.delete("mois");
    setParams(suite);
  };
  const metrics = [
    { label: "Collectes", value: loading ? "…" : list.length, icon: ClipboardList },
    {
      label: "Tableaux reçus",
      value: loading ? "…" : `${recus.recus}/${recus.total}`,
      unite: loading ? undefined : `(${recus.pourcent}%)`,
      tone: "warning" as const,
      icon: FileSpreadsheet,
    },
    { label: "À examiner", value: loading ? "…" : counts.aExaminer, icon: Clock3 },
    { label: "En retard", value: loading ? "…" : collectionSummary.enRetard, tone: collectionSummary.enRetard > 0 ? ("destructive" as const) : undefined, icon: AlertCircle },
  ];

  if (isSocieteEmploye) {
    const unique = new Set(list.map((c) => c.societeId));
    return <CollectesClientPage list={list} loading={loading} societeNom={societeActive?.raisonSociale ?? (unique.size === 1 ? socNom([...unique][0]) : null)} />;
  }

  const etatVide = (
    <div className="px-5 py-6">
      <p className="text-[13.5px] text-muted-foreground">
        {query || activeFilterCount > 0
          ? "Aucune collecte ne correspond à ces critères."
          : list.length === 0
            ? "Aucune collecte."
            : vue === "a_examiner"
              ? "Aucun tableau transmis à examiner."
              : "Aucune collecte dans cette vue."}
      </p>
      {(query || activeFilterCount > 0) && <Button type="button" variant="link" className="h-auto px-0 pt-1" onClick={() => { setQuery(""); resetFilters(); }}>Effacer la recherche et les filtres</Button>}
    </div>
  );
  const puceMois = moisAffiche && (
    <button type="button" onClick={retirerMois} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#0D2142] px-3 text-[12.5px] font-bold capitalize text-white" aria-label={`Retirer le filtre du mois ${moisAffiche}`}>
      {moisAffiche} <X className="size-3.5" aria-hidden="true" />
    </button>
  );

  const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? "s" : ""}`;
  const libelleSociete = societeId !== "all" ? visibleSocietes.find((x) => x.id === societeId)?.name ?? "Société" : null;
  const libelleStatut = statut !== "all" ? statutsFiltre.find((x) => x.value === statut)?.label ?? statut : null;
  const libelleEcheance = echeance !== "all" && echeance !== "late" ? echeancesFiltre.find((x) => x.value === echeance)?.label ?? null : null;
  const selectMobile = (label: string, value: string, onChange: (v: string) => void, options: { value: string; label: string }[]) => (
    <section className="col-m-groupe" aria-label={label}>
      <h3>{label}</h3>
      <select className="col-m-select" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </section>
  );
  const listeMobile = (contenu: React.ReactNode) =>
    loading ? <p className="col-m-vide px-5 py-6 text-[14px] text-muted-foreground">Chargement…</p>
      : filtered.length === 0 ? <div className="col-m-vide">{etatVide}</div>
        : contenu;

  // Registre (toutes les sociétés) sur petit écran
  const vueOngletMobile = !enRetardActif && vue !== "toutes" && !(isCabinet && vue === "a_examiner") ? onglets.find((o) => o.value === vue)?.label : null;
  const registreMobile = (
    <div className="col-m">
      <RechercheMobile
        value={query}
        onChange={setQuery}
        placeholder="Rechercher une société…"
        label="Rechercher une société ou une période"
        filtres={
          <FiltresMobile
            titre="Filtrer les collectes"
            actifs={activeFilterCount + Number(Boolean(vueOngletMobile))}
            resultat={pluriel(filtered.length, "collecte")}
            onReinitialiser={() => { resetFilters(); vueChoisie.current = true; setVue("toutes"); }}
          >
            <PucesFiltre titre="Vue" value={vue} onChange={choisirVue} options={onglets.map((o) => ({ value: o.value, label: o.label, count: o.count, point: o.point }))} />
            <PucesFiltre titre="Échéance" value={echeance} onChange={(v) => { vueChoisie.current = true; if (v === "late") setVue("toutes"); setEcheance(v); }} options={echeancesFiltre.map((e) => ({ value: e.value, label: e.label }))} />
            <PucesFiltre titre="Statut" value={statut} onChange={setStatut} options={statutsFiltre.map((x) => ({ value: x.value, label: x.label, point: x.point }))} />
            {selectMobile("Société", societeId, setSocieteId, [{ value: "all", label: `Toutes les sociétés (${visibleSocietes.length})` }, ...visibleSocietes.map((x) => ({ value: x.id, label: x.name }))])}
            {selectMobile("Période", periode, setPeriode, [{ value: "all", label: "Toutes les périodes" }, ...periodes.map((p) => ({ value: p, label: p }))])}
            <PucesFiltre titre="Affichage" value={affichage} onChange={changerAffichage} options={[{ value: "volet", label: "Liste" }, { value: "pipeline", label: "Pipeline" }]} />
          </FiltresMobile>
        }
      />
      <TuilesMobile
        tuiles={[
          isCabinet
            ? { label: "À examiner", value: loading ? "…" : counts.aExaminer, icone: Clock3, ton: "bleu", actif: vue === "a_examiner" && !enRetardActif, onClick: () => choisirVue(vue === "a_examiner" && !enRetardActif ? "toutes" : "a_examiner") }
            : { label: "Chez le client", value: loading ? "…" : counts.chezClient, icone: Clock3, ton: "bleu", actif: vue === "chez_client" && !enRetardActif, onClick: () => choisirVue(vue === "chez_client" && !enRetardActif ? "toutes" : "chez_client") },
          { label: "En retard", value: loading ? "…" : collectionSummary.enRetard, icone: TriangleAlert, ton: "rouge", actif: enRetardActif, onClick: basculerRetard },
        ]}
      />
      <CompteMobile vue={enRetardActif ? "En retard" : vue === "toutes" ? "Toutes étapes" : onglets.find((o) => o.value === vue)?.label ?? "Toutes étapes"}>
        {pluriel(nbSocietesFiltrees, "société")} · {pluriel(filtered.length, "collecte")}
      </CompteMobile>
      <div className="col-m-actifs">
        {puceMois}
        {vueOngletMobile && <PuceActive label={vueOngletMobile} onRetirer={() => choisirVue("toutes")} />}
        {libelleSociete && <PuceActive label={libelleSociete} onRetirer={() => setSocieteId("all")} />}
        {periode !== "all" && <PuceActive label={periode} onRetirer={() => setPeriode("all")} />}
        {libelleStatut && <PuceActive label={libelleStatut} onRetirer={() => setStatut("all")} />}
        {libelleEcheance && <PuceActive label={libelleEcheance} onRetirer={() => setEcheance("all")} />}
      </div>
      {listeMobile(
        affichage === "pipeline"
          ? <CollectesPipeline collectes={filtered} socNom={socNom} />
          : <CollectesSocietesMobile collectes={filtered} socNom={socNom} societes={societesParId} isCabinet={isCabinet} onOuvrirSociete={ouvrirSociete} />,
      )}
    </div>
  );

  // Page d'une société sur petit écran
  const actifsSociete = Number(periode !== "all") + Number(statut !== "all") + Number(echeance !== "all") + Number(typePiece !== "all");
  const libelleType = typePiece !== "all" ? typesPiece.find((t) => t.key === typePiece)?.label ?? typePiece : null;
  const tableauxFiltres = tableauxRecus(filtered);
  const nomVue = societeVueId ? societeVue?.raisonSociale ?? socNom(societeVueId) : "";
  const societeMobile = (
    <div className="col-m">
      <div className="col-m-societe">
        {societeParam && (
          <button type="button" onClick={retourSocietes} className="col-m-retour" aria-label="Retour aux collectes">
            <ArrowLeft aria-hidden="true" />
          </button>
        )}
        {societeVue ? (
          <button type="button" className="col-m-societe__nom" onClick={() => setFicheOuverte(true)} aria-label={`${nomVue} — ouvrir la fiche société`}>
            <h1>{nomVue}</h1>
          </button>
        ) : (
          <h1 className="col-m-societe__nom">{nomVue}</h1>
        )}
      </div>
      <RechercheMobile
        value={query}
        onChange={setQuery}
        placeholder="Rechercher une période ou un tableau…"
        label="Rechercher une période ou un tableau"
        filtres={
          <FiltresMobile titre="Filtrer les collectes" actifs={actifsSociete} resultat={pluriel(filtered.length, "collecte")} onReinitialiser={resetFilters}>
            <PucesFiltre
              titre="État"
              value={statut}
              onChange={setStatut}
              options={[{ value: "all" as const, label: "Tous" }, ...(["brouillon", "transmis", "a_corriger", "valide", "archive"] as const).map((v) => ({ value: v, label: COLLECTE_STATUT_LABELS[v] }))]}
            />
            <PucesFiltre titre="Échéance" value={echeance} onChange={setEcheance} options={echeancesFiltre.map((e) => ({ value: e.value, label: e.value === "late" ? "Date dépassée" : e.label }))} />
            {selectMobile("Période", periode, setPeriode, [{ value: "all", label: "Toutes les périodes" }, ...periodes.map((p) => ({ value: p, label: p }))])}
            {selectMobile("Type de pièce", typePiece, setTypePiece, [{ value: "all", label: "Tous les types" }, ...typesPiece.map((t) => ({ value: t.key, label: t.label }))])}
          </FiltresMobile>
        }
      />
      <TuilesMobile
        tuiles={[
          { label: "À examiner", value: loading ? "…" : counts.aExaminer, icone: Clock3, ton: "bleu", actif: statut === "transmis", onClick: () => setStatut(statut === "transmis" ? "all" : "transmis") },
          { label: "En retard", value: loading ? "…" : collectionSummary.enRetard, icone: TriangleAlert, ton: "rouge", actif: echeance === "late", onClick: () => setEcheance(echeance === "late" ? "all" : "late") },
        ]}
      />
      <CompteMobile vue={periode === "all" ? "Toutes périodes" : periode}>
        {pluriel(filtered.length, "collecte")} · {tableauxFiltres.recus}/{tableauxFiltres.total} tableaux ({tableauxFiltres.pourcent}%)
      </CompteMobile>
      <div className="col-m-actifs">
        {puceMois}
        {statut !== "all" && statut !== "transmis" && <PuceActive label={COLLECTE_STATUT_LABELS[statut]} onRetirer={() => setStatut("all")} />}
        {libelleEcheance && <PuceActive label={libelleEcheance} onRetirer={() => setEcheance("all")} />}
        {libelleType && <PuceActive label={libelleType} onRetirer={() => setTypePiece("all")} />}
      </div>
      {listeMobile(<CollectesSocieteVue mobile collectes={filtered} onDelete={isAdmin || canManageCollaborateurs ? setToDelete : undefined} />)}
    </div>
  );

  return (
    <div className={`collectes-page flex min-w-0 flex-1 flex-col ${canCreate ? "pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:pb-0" : ""}`}>
      {petitEcran ? (societeVueId ? societeMobile : registreMobile) : (<>
      {societeVueId ? (
        <PageHeaderBar
          exercice
          presentation="cartes"
          title={`Collectes de pièces — ${societeVue?.raisonSociale ?? socNom(societeVueId)}`}
          visibleTitle={societeVue?.raisonSociale ?? socNom(societeVueId)}
          avatar={initials(societeVue?.raisonSociale ?? socNom(societeVueId))}
          // Pas de ligne au-dessus du nom : le fil d'Ariane du haut dit déjà où l'on est.
          eyebrow={false}
          titreSuite={
            societeVue ? (
              <button type="button" onClick={() => setFicheOuverte(true)} className="collectes-fiche-btn">
                <Building2 className="size-4" aria-hidden="true" />
                Fiche Société
              </button>
            ) : undefined
          }
          description={
            societeVue && (societeVue.email || societeVue.telephone)
              ? `Contact : ${[societeVue.email, societeVue.telephone].filter(Boolean).join(" · ")}`
              : undefined
          }
          haut={
            <>
              {societeParam && (
                <button type="button" onClick={retourSocietes} className="collectes-retour-btn">
                  <ArrowLeft className="size-4" aria-hidden="true" />
                  Retour aux collectes
                </button>
              )}
              <nav aria-label="Fil d'Ariane" className="collectes-fil">
                {societeParam ? (
                  <button type="button" onClick={retourSocietes} className="collectes-fil__lien">Collectes de pièces</button>
                ) : (
                  <span>Collectes de pièces</span>
                )}
                <span className="collectes-fil__sep" aria-hidden="true">·</span>
                <b>{societeVue?.raisonSociale ?? socNom(societeVueId)}</b>
                {societeVue?.code && (
                  <>
                    <span className="collectes-fil__sep" aria-hidden="true">·</span>
                    <span className="collectes-eyebrow__code">{societeVue.code}</span>
                  </>
                )}
              </nav>
            </>
          }
          exerciceSocieteId={societeVueId}
          metrics={metrics}
          actionsSurPetitEcran={false}
          action={canCreate ? { label: "Nouvelle collecte", onClick: () => setCreateOpen(true) } : undefined}
        />
      ) : (
        <PageHeaderBar
          exercice
          presentation="cartes"
          title="Collectes de pièces"
          description="Suivi des pièces comptables et tableaux à collecter auprès de vos clients, dossier par dossier."
          metrics={metrics}
          actionsSurPetitEcran={false}
          action={canCreate ? { label: "Nouvelle collecte", onClick: () => setCreateOpen(true) } : undefined}
        />
      )}

      {societeVueId ? (
        <section aria-label="Collectes de la société" className="mt-3 overflow-hidden rounded-2xl border border-[#E6EBF1] bg-card shadow-[0_1px_2px_rgba(13,33,66,0.04)]">
          <div className="grid gap-2.5 border-b border-[#EEF2F6] bg-gradient-to-r from-[#FBFCFD] via-[#FDFBF6] to-[#FBF5E8] px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
            <FiltreCarte label="État" icon={Clock3} couleur="text-[#0EA5E9]" value={statut} onValueChange={(v) => setStatut(v as CollecteStatut | "all")}>
              <SelectItem value="all">Tous les états</SelectItem>
              {(["brouillon", "transmis", "a_corriger", "valide", "archive"] as const).map((v) => <SelectItem key={v} value={v}>{COLLECTE_STATUT_LABELS[v]}</SelectItem>)}
            </FiltreCarte>
            <FiltreCarte label="Période" icon={CalendarDays} couleur="text-[#0D2142]" value={periode} onValueChange={setPeriode}>
              <SelectItem value="all">Toutes les périodes</SelectItem>
              {periodes.map((value) => <SelectItem key={value} value={value}>{value}</SelectItem>)}
            </FiltreCarte>
            <FiltreCarte label="Type de pièce" icon={FileText} couleur="text-[#10B981]" value={typePiece} onValueChange={setTypePiece}>
              <SelectItem value="all">Tous les types</SelectItem>
              {typesPiece.map((t) => <SelectItem key={t.key} value={t.key}>{t.label}</SelectItem>)}
            </FiltreCarte>
            <FiltreCarte label="Échéance" icon={AlertCircle} couleur="text-[#F43F5E]" value={echeance} onValueChange={(v) => setEcheance(v as CollecteDeadlineFilter)}>
              <SelectItem value="all">Toutes les échéances</SelectItem>
              <SelectItem value="late">Date dépassée</SelectItem>
              <SelectItem value="today">Aujourd’hui</SelectItem>
              <SelectItem value="upcoming">À venir</SelectItem>
              <SelectItem value="none">Sans échéance</SelectItem>
            </FiltreCarte>
          </div>
          {puceMois && <div className="flex px-5 pt-4">{puceMois}</div>}
          {loading ? (
            <p className="px-6 py-6 text-sm text-muted-foreground">Chargement…</p>
          ) : filtered.length === 0 ? (
            etatVide
          ) : (
            <CollectesSocieteVue collectes={filtered} onDelete={isAdmin || canManageCollaborateurs ? setToDelete : undefined} />
          )}
        </section>
      ) : (
        <section aria-label="Registre des collectes" className="mt-3 overflow-hidden rounded-2xl border border-[#E6EBF1] bg-card shadow-[0_1px_2px_rgba(13,33,66,0.04)]">
          <div className="flex flex-wrap items-center gap-2.5 bg-gradient-to-r from-[#FBFCFD] via-[#FDFBF6] to-[#FBF5E8] px-5 py-3">
            <div className="min-w-0 flex-1 basis-[20rem] xl:max-w-[44rem]">{search}</div>
            {puceMois}
            <span className="inline-flex h-9 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-[#E2E8F0] bg-card px-3 text-[13px] font-semibold tabular-nums text-[#0D2142]" aria-live="polite">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
              {nbSocietesFiltrees} société{nbSocietesFiltrees > 1 ? "s" : ""} · {filtered.length} collecte{filtered.length > 1 ? "s" : ""}
            </span>
            <div role="group" aria-label="Affichage des collectes" className="inline-flex shrink-0 gap-0.5 rounded-xl border border-[#E2E8F0] bg-card p-1 xl:ml-auto">
              {([["volet", "Liste", LayoutList], ["pipeline", "Pipeline", Columns3]] as const).map(([valeur, label, Icone]) => (
                <button
                  key={valeur}
                  type="button"
                  aria-pressed={affichage === valeur}
                  onClick={() => changerAffichage(valeur)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    affichage === valeur ? "bg-[#0D2142] font-bold text-white shadow-sm" : "text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0D2142]",
                  )}
                >
                  <Icone className={cn("size-[15px]", affichage === valeur ? "text-accent" : "text-[#64748B]")} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="px-5 pb-1">
            <div data-tour="collecte-lenses" role="tablist" aria-label="Vue des collectes" className="flex items-stretch gap-0.5 overflow-x-auto rounded-xl border border-[#E6EBF1] bg-card p-1 [scrollbar-width:none]">
              {onglets.map((onglet) => {
                const actif = vue === onglet.value && !enRetardActif;
                return (
                  <button
                    key={onglet.value}
                    type="button"
                    role="tab"
                    aria-selected={actif}
                    onClick={() => choisirVue(onglet.value)}
                    className={cn(
                      "flex h-8 min-w-fit flex-1 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                      actif ? "bg-[#0D2142] font-bold text-white" : "text-[#334155] hover:bg-[#F8FAFC]",
                    )}
                  >
                    <span aria-hidden="true" className={cn("size-[7px] rounded-full", onglet.point)} />
                    {onglet.label}
                    <b className={cn("min-w-[20px] rounded px-1.5 py-px text-center text-[11.5px] font-bold tabular-nums", actif ? "bg-white/15 text-accent" : "bg-[#F1F5F9] text-[#0D2142]")}>{onglet.count}</b>
                  </button>
                );
              })}
              <span aria-hidden="true" className="mx-1 my-1 w-px shrink-0 bg-[#E2E8F0]" />
              <button
                type="button"
                role="tab"
                aria-selected={enRetardActif}
                onClick={basculerRetard}
                className={cn(
                  "flex h-8 min-w-fit shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-4 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                  enRetardActif ? "border-[#E11D48] bg-[#E11D48] text-white" : "border-[#FECDD3] bg-[#FFF1F2] text-[#E11D48] hover:bg-[#FFE4E6]",
                )}
              >
                <span aria-hidden="true" className={cn("size-[7px] rounded-full", enRetardActif ? "bg-white" : "bg-[#F43F5E]")} />
                En retard
                <b className={cn("min-w-[20px] rounded px-1.5 py-px text-center text-[11.5px] font-bold tabular-nums", enRetardActif ? "bg-white/20 text-white" : "bg-white text-[#E11D48]")}>{loading ? "…" : collectionSummary.enRetard}</b>
              </button>
            </div>
          </div>

          {!loading && filtered.length === 0 ? (
            etatVide
          ) : loading ? (
            <p className="px-6 py-6 text-sm text-muted-foreground">Chargement…</p>
          ) : affichage === "pipeline" ? (
            <div className="pt-3"><CollectesPipeline collectes={filtered} socNom={socNom} /></div>
          ) : (
            <CollectesSocietes collectes={filtered} socNom={socNom} societes={societesParId} onOuvrirSociete={ouvrirSociete} />
          )}
        </section>
      )}
      </>)}
      {societeVue && (
        <SocieteViewSheet
          open={ficheOuverte}
          onOpenChange={setFicheOuverte}
          societe={societeVue}
          onOpenDossiers={(s) => {
            setFicheOuverte(false);
            navigate(`/structuration?societe=${s.id}`);
          }}
          onCreerCollecte={
            canCreate
              ? (s) => {
                  setFicheOuverte(false);
                  setSocieteNouvelle(s.id);
                  setCreateOpen(true);
                }
              : undefined
          }
        />
      )}

      {canCreate && (petitEcran ? <BoutonNouvelleCollecte onClick={() => setCreateOpen(true)} /> : <OperationalFab label="Nouvelle collecte" onClick={() => setCreateOpen(true)} />)}
      {canCreate && <CollecteFormDrawer open={createOpen} onOpenChange={setCreateOpen} defaultSocieteId={societeNouvelle ?? societeVueId ?? undefined} onCreate={async (data, prerempli) => {
        const collecte = await create(data);
        // Grand-livre importé à la création : chaque tableau détecté est rempli et enregistré avant d'ouvrir la collecte.
        const echecs: string[] = [];
        for (const [onglet, lignes] of Object.entries(prerempli ?? {})) {
          try {
            if (TAB_BY_KEY[onglet]?.module) {
              // Virements SWIFT : créés dans le module (brouillons à vérifier par le cabinet avant envoi à la société), sauf ceux qui y sont déjà.
              await useEtatSwift.getState().fetch(collecte.societeId);
              for (const l of lignes) {
                // Le module garde les virements déjà créés (et ceux qu'on vient d'ajouter) : on les relit à chaque écriture.
                if (virementDejaPresent(l, useEtatSwift.getState().virements)) continue;
                await useEtatSwift.getState().create(collecte.societeId, virementDepuisLigne(l));
              }
              continue;
            }
            await saveLignes(collecte.id, onglet, lignesEnregistrables(onglet, [], lignes));
          } catch {
            echecs.push(TAB_BY_KEY[onglet]?.label ?? onglet);
          }
        }
        if (echecs.length > 0) toast.error(`Collecte créée, mais ces tableaux n'ont pas pu être pré-remplis : ${echecs.join(", ")}. Importez le grand-livre depuis Outils.`);
        // La nouvelle collecte est chez le client : elle se retrouve dans les collectes actives, pas dans « À examiner ».
        vueChoisie.current = true;
        setVue("chez_client");
        setQuery("");
        resetFilters();
        toast.success(`Nouvelle collecte créée pour ${socNom(collecte.societeId)} — ${periodeLabel(collecte.periode)}.`);
        navigate(`/collectes/${collecte.id}`);
      }} />}
      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => !open && setToDelete(null)}
        title="Supprimer cette collecte ?"
        description={<>La collecte <span className="font-medium text-foreground">{toDelete ? `${socNom(toDelete.societeId)} — ${periodeLabel(toDelete.periode)}` : ""}</span> et toutes les données saisies seront supprimées.</>}
        confirmLabel="Supprimer"
        onConfirm={() => { if (toDelete) remove(toDelete.id); setToDelete(null); }}
      />
    </div>
  );
}

function FilterSelect({ label, icone, value, onValueChange, children }: {
  label: string;
  icone?: React.ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
}) {
  const id = `collectes-filter-${label.toLocaleLowerCase("fr").replace(/\s+/g, "-")}`;
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="flex items-center gap-1.5 text-[12.5px] font-semibold text-[#0D2142]">{icone}{label}</Label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id} className="h-9 rounded-lg border-[#E2E8F0] bg-white text-[13px] data-[state=open]:border-accent"><SelectValue /></SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}
