import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Building2, CalendarDays, Check, ChevronDown, FileText, FileUp, Layers, LoaderCircle, Search, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { lignesParTableau, type EcritureLivre } from "@/lib/collecte/grandLivre";
import { lireGrandLivrePdf } from "@/lib/collecte/lireGrandLivrePdf";
import { periodesSuggerees } from "@/lib/collecte/periodes";
import { COLLECTE_TABS, TAB_BY_KEY, type TabRow } from "@/lib/collecte/tabs";
import { useSocietes } from "@/store/data";
import { useAuth } from "@/store/auth";
import { usePermissions } from "@/hooks/usePermissions";
import type { Societe } from "@/types";
import { CollecteTableSelection } from "./CollecteTableSelection";
import "./collecte-assistant.css";

interface CollecteFormData {
  societeId: string;
  periode: string;
  onglets: string[];
  devise: string;
  echeance: string | null;
  relanceCadenceJours: number;
  envoiParLignes?: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** `prerempli` : lignes à enregistrer dans chaque tableau de la nouvelle collecte (grand-livre importé à la création). */
  onCreate: (data: CollecteFormData, prerempli?: Record<string, TabRow[]>) => Promise<void>;
  /** présent = mode édition (société figée) */
  initial?: CollecteFormData;
  /** Société proposée à la création (société active). */
  defaultSocieteId?: string;
}

type Etape = 1 | 2 | 3;

const DEVISES = [
  { valeur: "TND", code: "DT", libelle: "DT (dinar tunisien)" },
  { valeur: "EUR", code: "EUR", libelle: "EUR (euro)" },
  { valeur: "USD", code: "USD", libelle: "USD (dollar US)" },
];

const ERREUR_SOCIETE = "Choisissez une société.";
const ERREUR_TABLEAUX = "Sélectionnez au moins un tableau.";

const codeDevise = (valeur: string) => DEVISES.find((d) => d.valeur === valeur)?.code ?? valeur;

/** Date du jour décalée, au format du champ date (aaaa-mm-jj, heure locale). */
function dateIso(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function dansJours(n: number) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return dateIso(d);
}
function finDuMois() {
  const d = new Date();
  return dateIso(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}
const dateFr = (iso: string) => {
  const [a, m, j] = iso.split("-");
  return a && m && j ? `${j}/${m}/${a}` : iso;
};

function initiales(nom: string) {
  const mots = nom.replace(/\b(SARL|SA|SUARL|SAS|Ste|Société)\b/gi, "").trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? mots[0]?.[1] ?? "")).toUpperCase() || "—";
}
const detailSociete = (s: Societe) => [s.code, s.theme].filter(Boolean).join(" · ");

/** Champ de recherche de la société cliente : suggestions à la frappe, liste complète avec la flèche. */
function ChoixSociete({ societes, valeur, onChange, verrouille, invalide }: {
  societes: Societe[];
  valeur: string;
  onChange: (id: string) => void;
  verrouille: boolean;
  invalide: boolean;
}) {
  const [texte, setTexte] = useState("");
  const [ouvert, setOuvert] = useState(false);
  const choisie = societes.find((s) => s.id === valeur);
  const q = texte.trim().toLowerCase();
  const liste = q
    ? societes.filter((s) => [s.raisonSociale, s.code, s.theme].some((v) => v?.toLowerCase().includes(q)))
    : societes;
  const choisir = (id: string) => {
    onChange(id);
    setTexte("");
    setOuvert(false);
  };
  return (
    <div className="ca-societe" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOuvert(false); }}>
      <div className={cn("ca-societe__champ", ouvert && "is-ouvert", invalide && "is-invalide")}>
        <span className="ca-societe__loupe" aria-hidden="true"><Search /></span>
        <input
          id="collecte-societe"
          role="combobox"
          aria-expanded={ouvert}
          aria-controls="collecte-societe-liste"
          aria-invalid={invalide || undefined}
          aria-describedby={invalide ? "collecte-societe-error" : undefined}
          aria-label="Société cliente"
          autoComplete="off"
          disabled={verrouille}
          value={texte}
          placeholder={choisie ? `${choisie.raisonSociale} — rechercher une autre société…` : "Rechercher une société (nom, code, secteur)…"}
          onChange={(e) => { setTexte(e.target.value); setOuvert(true); }}
          onFocus={() => { if (texte) setOuvert(true); }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOuvert(false);
            if (e.key === "Enter" && ouvert && liste[0]) { e.preventDefault(); choisir(liste[0].id); }
          }}
        />
        <button type="button" disabled={verrouille} className="ca-societe__fleche" aria-label={ouvert ? "Masquer les sociétés" : "Afficher toutes les sociétés"} onClick={() => setOuvert((o) => !o)}>
          <ChevronDown aria-hidden="true" />
        </button>
      </div>
      {ouvert && (
        <div className="ca-societe__panneau">
          <div className="ca-societe__tete">
            <span>{q ? `${liste.length} résultat${liste.length > 1 ? "s" : ""}` : `Toutes les sociétés (${societes.length})`}</span>
            {valeur && !verrouille && (
              <button type="button" onClick={() => choisir("")}>Tout désélectionner</button>
            )}
          </div>
          <ul id="collecte-societe-liste" role="listbox" aria-label="Sociétés" className="ca-societe__liste">
            {liste.length === 0 && <li className="ca-societe__vide">Aucune société ne correspond.</li>}
            {liste.map((s) => {
              const actif = s.id === valeur;
              return (
                <li key={s.id} role="option" aria-selected={actif}>
                  <button type="button" className={cn("ca-societe__option", actif && "is-actif")} onClick={() => choisir(s.id)}>
                    <span className="ca-mono" aria-hidden="true">{initiales(s.raisonSociale)}</span>
                    <span className="min-w-0 flex-1">
                      <b>{s.raisonSociale}</b>
                      {detailSociete(s) && <small>{detailSociete(s)}</small>}
                    </span>
                    {actif && <span className="ca-societe__coche" aria-hidden="true"><Check /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export function CollecteFormDrawer({
  open,
  onOpenChange,
  onCreate,
  initial,
  defaultSocieteId,
}: Props) {
  const { canSeeSociete } = usePermissions();
  const toutes = useSocietes();
  const societes = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)), [toutes, canSeeSociete]);
  const cabinetNom = useAuth((s) => s.session?.cabinetNom);
  const isEdit = Boolean(initial);
  const [etape, setEtape] = useState<Etape>(1);
  const [societeId, setSocieteId] = useState("");
  const [periode, setPeriode] = useState("");
  const [devise, setDevise] = useState("TND");
  const [echeance, setEcheance] = useState("");
  const [relanceCadenceJours, setRelanceCadenceJours] = useState(3);
  const [envoiParLignes, setEnvoiParLignes] = useState(false);
  const [onglets, setOnglets] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const submissionError =
    error ===
    "Enregistrement impossible. Vérifiez votre connexion puis réessayez."
      ? error
      : null;
  const [submitting, setSubmitting] = useState(false);
  /** Grand-livre(s) importé(s) à la création : les écritures indiquent quels tableaux seront remplis. */
  const [livres, setLivres] = useState<{ nom: string; ecritures: EcritureLivre[] }[]>([]);
  const [lectureLivre, setLectureLivre] = useState(false);
  const [erreurLivre, setErreurLivre] = useState("");
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const corpsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setEtape(1);
    setSocieteId(initial?.societeId ?? defaultSocieteId ?? "");
    setPeriode(initial ? initial.periode : "");
    setDevise(initial?.devise ?? "TND");
    setEcheance(initial?.echeance ?? "");
    setRelanceCadenceJours(initial?.relanceCadenceJours ?? 3);
    setEnvoiParLignes(initial?.envoiParLignes ?? false);
    setOnglets(initial?.onglets ?? []);
    setError(null);
    setLivres([]);
    setErreurLivre("");
  }, [open]);

  // Changement d'étape : le contenu repart du haut.
  useEffect(() => {
    corpsRef.current?.scrollTo?.({ top: 0 });
  }, [etape]);

  // Une écriture lue deux fois (même fichier choisi deux fois) ne compte qu'une fois.
  const ecritures = [...new Map(livres.flatMap((l) => l.ecritures).map((e) => [e.origine, e])).values()];
  const detectes = Object.entries(lignesParTableau(ecritures)).map(([onglet, lignes]) => ({ onglet, n: lignes.length }));
  const nonImportables = ecritures.filter((e) => e.nature === "report" || e.nature === "autre").length;

  const societe = societes.find((s) => s.id === societeId) ?? null;
  const periodeOk = periode.trim().length > 0;
  const manque = !societeId
    ? "Sélectionnez une société cliente."
    : !periodeOk
      ? "Indiquez la période concernée."
      : onglets.length === 0
        ? "Sélectionnez au moins un tableau pour créer la collecte."
        : null;
  const resumeParametres = [codeDevise(devise), echeance ? `Éch. ${dateFr(echeance)}` : null, envoiParLignes ? "Par lignes" : null].filter(Boolean).join(" · ");

  async function choisirLivres(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fichiers.length === 0) return;
    setLectureLivre(true);
    setErreurLivre("");
    const lus: { nom: string; ecritures: EcritureLivre[] }[] = [];
    for (const f of fichiers) {
      try {
        lus.push({ nom: f.name, ecritures: (await lireGrandLivrePdf(f)).ecritures });
      } catch (err) {
        setErreurLivre(`${f.name} : ${err instanceof Error ? err.message : "fichier illisible."}`);
      }
    }
    setLectureLivre(false);
    if (lus.length === 0) return;
    setLivres((courants) => [...courants, ...lus]);
    // Les tableaux que le grand-livre va remplir sont demandés d'office ; la sélection reste modifiable.
    const trouves = Object.keys(lignesParTableau(lus.flatMap((l) => l.ecritures)));
    setOnglets((courants) => [...new Set([...courants, ...trouves])]);
    setError(null);
  }

  async function submit() {
    if (submitting) return;
    if (!societeId) { setEtape(1); return setError(ERREUR_SOCIETE); }
    if (!periodeOk) { setEtape(1); return setError("La période est obligatoire : elle identifie la collecte."); }
    if (onglets.length === 0) { setEtape(2); return setError(ERREUR_TABLEAUX); }

    setError(null);
    setSubmitting(true);
    try {
      const data = { societeId, periode: periode.trim(), onglets, devise, echeance: echeance || null, relanceCadenceJours, envoiParLignes };
      // Seuls les tableaux finalement demandés sont pré-remplis.
      const prerempli = lignesParTableau(ecritures, onglets);
      if (Object.keys(prerempli).length > 0) await onCreate(data, prerempli);
      else await onCreate(data);
      onOpenChange(false);
    } catch {
      setError("Enregistrement impossible. Vérifiez votre connexion puis réessayez.");
    } finally {
      setSubmitting(false);
    }
  }

  const etapes: { n: Etape; titre: string; detail: string; fait: boolean }[] = [
    { n: 1, titre: "Société & Période", detail: societe ? [societe.raisonSociale, periode.trim()].filter(Boolean).join(" · ") : "Choisir le client", fait: Boolean(societeId) && periodeOk },
    { n: 2, titre: "Tableaux demandés", detail: `${onglets.length} tableau${onglets.length > 1 ? "x" : ""}`, fait: onglets.length > 0 },
    { n: 3, titre: "Paramètres & Envoi", detail: resumeParametres, fait: true },
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (submitting && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        className="ca-dialog flex h-[min(860px,92dvh)] w-[calc(100vw-2rem)] max-w-[1280px] flex-col gap-0 overflow-hidden rounded-2xl border-0 p-0"
        onOpenAutoFocus={() => {
          const activeElement = document.activeElement;
          returnFocusRef.current =
            activeElement instanceof HTMLElement ? activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          const returnFocus = returnFocusRef.current;
          returnFocusRef.current = null;
          if (returnFocus?.isConnected) {
            event.preventDefault();
            returnFocus.focus();
          }
        }}
      >
        <header className="ca-tete">
          <p className="ca-tete__eyebrow">{cabinetNom ?? "Cabinet"} · {isEdit ? "Modification" : "Création guidée"}</p>
          <DialogTitle className="ca-tete__titre">{isEdit ? "Modifier la collecte" : "Nouvelle collecte de pièces"}</DialogTitle>
          <DialogDescription className="ca-tete__desc">
            {isEdit
              ? "Modifiez la période, les tableaux demandés et les paramètres de cette collecte."
              : "Sélectionnez la société, la période et les tableaux demandés en quelques clics."}
          </DialogDescription>
          <nav aria-label="Étapes" className="ca-etapes">
            {etapes.map((e) => (
              <button key={e.n} type="button" aria-current={etape === e.n ? "step" : undefined} className={cn("ca-etape", etape === e.n && "is-actif")} onClick={() => setEtape(e.n)}>
                <span className="min-w-0">
                  <b>{e.n}. {e.titre}</b>
                  <small>{e.detail}</small>
                </span>
                {e.fait && etape !== e.n && <Check className="ca-etape__ok" aria-label="Étape complète" />}
              </button>
            ))}
          </nav>
        </header>

        <div className="ca-corps">
          <div ref={corpsRef} className="ca-principal">
            {etape === 1 && (
              <div className="ca-section-liste">
                <section>
                  <h3 className="ca-h">Société cliente <span className="text-destructive" aria-hidden="true">*</span></h3>
                  <p className="ca-sous">{isEdit ? "La société d'une collecte existante ne change pas." : "Tapez pour voir les suggestions ou cliquez sur la flèche pour afficher toutes les sociétés."}</p>
                  <ChoixSociete
                    societes={societes}
                    valeur={societeId}
                    verrouille={isEdit || submitting}
                    invalide={error === ERREUR_SOCIETE}
                    onChange={(id) => { setSocieteId(id); if (error === ERREUR_SOCIETE) setError(null); }}
                  />
                  {error === ERREUR_SOCIETE && (
                    <p id="collecte-societe-error" role="alert" className="mt-2 text-xs text-destructive">{error}</p>
                  )}
                </section>

                <section>
                  <h3 className="ca-h"><label htmlFor="collecte-periode">Période concernée <span className="text-destructive" aria-hidden="true">*</span></label></h3>
                  <div className="ca-periodes" role="group" aria-label="Périodes proposées">
                    {periodesSuggerees(new Date()).map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        disabled={submitting}
                        aria-pressed={periode.trim() === suggestion}
                        onClick={() => { setPeriode(suggestion); setError(null); }}
                        className="ca-pastille"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                  <Input
                    id="collecte-periode"
                    className="ca-champ mt-3"
                    value={periode}
                    onChange={(e) => { setPeriode(e.target.value); if (error?.startsWith("La période")) setError(null); }}
                    disabled={submitting}
                    required
                    aria-invalid={error?.startsWith("La période") ? true : undefined}
                    aria-describedby={error?.startsWith("La période") ? "collecte-periode-error" : undefined}
                    placeholder="Ex. Octobre 2026, T3 2026, Exercice 2025"
                  />
                  {error?.startsWith("La période") && <p id="collecte-periode-error" role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
                </section>

                <div className="ca-nav">
                  <span className="ca-nav__info">Étape 1 sur 3 · Société &amp; période</span>
                  <button type="button" className="ca-btn-marine" onClick={() => setEtape(2)}>
                    Choisir les tableaux <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {etape === 2 && (
              <div className="ca-section-liste">
                {!isEdit && (
                  <section className="ca-livre" aria-label="Grand-livre des comptes">
                    <div className="min-w-0 flex-1">
                      <h3 className="ca-h ca-h--icone"><FileText aria-hidden="true" /> Grand-livre des comptes (facultatif)</h3>
                      <p className="ca-sous">
                        Importez le grand-livre (PDF Sage 100) : d'après les libellés, les tableaux à remplir (chèques, virements, effets) sont détectés, ajoutés à la sélection
                        ci-dessous et pré-remplis dès la création. Le document est lu dans votre navigateur, jamais envoyé au serveur.
                      </p>
                      {erreurLivre && <p role="alert" className="mt-2 text-xs text-destructive">{erreurLivre}</p>}
                      {livres.length > 0 && (
                        <div className="mt-2 space-y-2">
                          <ul className="flex flex-wrap gap-2">
                            {livres.map((l, i) => (
                              <li key={`${l.nom}-${i}`} className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2 py-1 text-xs">
                                {l.nom} · {l.ecritures.length} écritures
                                <button type="button" aria-label={`Retirer ${l.nom}`} disabled={submitting} className="rounded-sm text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setLivres((courants) => courants.filter((_, j) => j !== i))}>
                                  <X className="size-3.5" aria-hidden="true" />
                                </button>
                              </li>
                            ))}
                          </ul>
                          {detectes.length > 0 ? (
                            <p className="text-xs text-foreground" role="status">
                              Tableaux détectés : {detectes.map((d) => `${TAB_BY_KEY[d.onglet].label} (${d.n})`).join(" · ")}.
                              {nonImportables > 0 && ` ${nonImportables} écriture${nonImportables > 1 ? "s" : ""} (solde antérieur ou à classer) ne ${nonImportables > 1 ? "seront" : "sera"} pas importée${nonImportables > 1 ? "s" : ""}.`}
                            </p>
                          ) : (
                            <p className="text-xs text-warning" role="status">Aucune écriture de ce grand-livre ne correspond à un tableau de la collecte.</p>
                          )}
                        </div>
                      )}
                    </div>
                    <label className="ca-btn-contour ca-livre__btn">
                      {lectureLivre ? <LoaderCircle className="animate-spin" aria-hidden="true" /> : <FileUp aria-hidden="true" />}
                      {lectureLivre ? "Lecture en cours…" : livres.length > 0 ? "Ajouter un autre grand-livre" : "Choisir un grand-livre (.pdf)"}
                      <input type="file" accept=".pdf,application/pdf" multiple disabled={submitting || lectureLivre} className="sr-only" onChange={choisirLivres} />
                    </label>
                  </section>
                )}

                <CollecteTableSelection
                  presentation="assistant"
                  selected={onglets}
                  disabled={submitting}
                  error={error === ERREUR_TABLEAUX ? error : undefined}
                  onChange={(keys) => {
                    setOnglets(keys);
                    if (error === ERREUR_TABLEAUX) setError(null);
                  }}
                />

                <div className="ca-nav">
                  <button type="button" className="ca-btn-contour" onClick={() => setEtape(1)}>
                    <ArrowLeft aria-hidden="true" /> Étape précédente
                  </button>
                  <button type="button" className="ca-btn-marine" onClick={() => setEtape(3)}>
                    Paramètres facultatifs <ArrowRight aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {etape === 3 && (
              <div className="ca-section-liste">
                <section>
                  <h3 className="ca-h">Paramètres facultatifs</h3>
                  <p className="ca-sous">Les valeurs par défaut conviennent à la plupart des collectes.</p>

                  <p className="ca-label">Devise</p>
                  <div className="ca-devises" role="radiogroup" aria-label="Devise">
                    {DEVISES.map((d) => (
                      <button key={d.valeur} type="button" role="radio" aria-checked={devise === d.valeur} disabled={submitting} className="ca-devise" onClick={() => setDevise(d.valeur)}>
                        <b>{d.code}</b>
                        <small>{d.libelle}</small>
                      </button>
                    ))}
                  </div>

                  <label htmlFor="collecte-echeance" className="ca-label">Échéance (optionnel)</label>
                  <div className="ca-echeance">
                    <Input id="collecte-echeance" type="date" className="ca-champ w-44" value={echeance} onChange={(e) => setEcheance(e.target.value)} disabled={submitting} />
                    <button type="button" className="ca-btn-contour" disabled={submitting} onClick={() => setEcheance(dansJours(7))}>+ 7 jours</button>
                    <button type="button" className="ca-btn-contour" disabled={submitting} onClick={() => setEcheance(dansJours(15))}>+ 15 jours</button>
                    <button type="button" className="ca-btn-contour" disabled={submitting} onClick={() => setEcheance(finDuMois())}>Fin du mois</button>
                    {echeance && <button type="button" className="ca-lien-gris" disabled={submitting} onClick={() => setEcheance("")}>Aucune</button>}
                  </div>

                  {echeance && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label htmlFor="collecte-relance" className="text-[13px] font-semibold text-primary">Relances automatiques tous les</label>
                      <Input
                        type="number"
                        id="collecte-relance"
                        min={1}
                        max={30}
                        className="ca-champ w-20"
                        value={relanceCadenceJours}
                        disabled={submitting}
                        onChange={(e) => setRelanceCadenceJours(Math.min(30, Math.max(1, Number(e.target.value) || 3)))}
                      />
                      <span className="text-[13px] text-muted-foreground">jour(s), une fois l'échéance dépassée</span>
                    </div>
                  )}

                  <p className="ca-label">Mode de saisie client</p>
                  <div className={cn("ca-option", envoiParLignes && "is-actif")}>
                    <Checkbox
                      id="collecte-envoi-lignes"
                      className="ca-option__case"
                      checked={envoiParLignes}
                      disabled={submitting}
                      onCheckedChange={(v) => setEnvoiParLignes(v === true)}
                    />
                    <div className="min-w-0">
                      <label htmlFor="collecte-envoi-lignes" className="cursor-pointer text-sm font-semibold text-primary">Envoi par lignes</label>
                      <p className="mt-1 text-[13px] leading-relaxed text-foreground-soft">
                        Chaque ligne complétée par la société part au cabinet dès l'enregistrement (en vert pour vous) et disparaît de son tableau ;
                        elle peut la reprendre en cas d'erreur.
                      </p>
                    </div>
                  </div>
                </section>

                <div className="ca-nav">
                  <button type="button" className="ca-btn-contour" onClick={() => setEtape(2)}>
                    <ArrowLeft aria-hidden="true" /> Étape précédente
                  </button>
                  <span className={cn("ca-nav__fin", manque && "is-attente")}>{manque ? "Configuration incomplète" : "Configuration complète"}</span>
                </div>
              </div>
            )}
          </div>

          <aside className="ca-recap" aria-label="Récapitulatif">
            <div className="ca-recap__defile">
              <div className="ca-recap__tete">
                <h3>Récapitulatif en direct</h3>
                <span>{onglets.length} / {COLLECTE_TABS.length}</span>
              </div>
              <div className="ca-recap__carte">
                <div className="flex items-center gap-3">
                  <span className="ca-mono ca-mono--grand" aria-hidden="true">{societe ? initiales(societe.raisonSociale) : "—"}</span>
                  <span className="min-w-0">
                    <b className="block truncate text-[15px] text-primary">{societe?.raisonSociale ?? "Aucune société"}</b>
                    <small className="block truncate text-[13px] text-muted-foreground">{societe ? detailSociete(societe) || "—" : "Sélectionnez une société"}</small>
                  </span>
                </div>
                <dl className="ca-recap__grille">
                  <div><dt>Période</dt><dd>{periode.trim() || "—"}</dd></div>
                  <div><dt>Devise</dt><dd>{codeDevise(devise)}</dd></div>
                  <div><dt><CalendarDays aria-hidden="true" /> Échéance</dt><dd>{echeance ? dateFr(echeance) : "Aucune"}</dd></div>
                  <div><dt><Layers aria-hidden="true" /> Envoi</dt><dd>{envoiParLignes ? "Par lignes" : "Global"}</dd></div>
                </dl>
              </div>

              <div className="ca-recap__tableaux-tete">
                <h4>Tableaux demandés ({onglets.length})</h4>
                {etape !== 2 && <button type="button" onClick={() => setEtape(2)} aria-label="Modifier les tableaux demandés">Modifier</button>}
              </div>
              {onglets.length === 0 ? (
                <div className="ca-recap__vide">
                  Sélectionnez au moins un tableau pour créer la collecte.
                  {etape !== 2 && <button type="button" className="ca-btn-contour mt-3" onClick={() => setEtape(2)}>Choisir les tableaux</button>}
                </div>
              ) : (
                <ul className="ca-recap__liste">
                  {onglets.map((k) => (
                    <li key={k}>
                      <span className="truncate">{TAB_BY_KEY[k]?.label ?? k}</span>
                      <button type="button" disabled={submitting} aria-label={`Retirer ${TAB_BY_KEY[k]?.label ?? k}`} onClick={() => setOnglets((c) => c.filter((x) => x !== k))}>
                        <X aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="ca-recap__pied">
              {submissionError ? (
                <p role="alert" className="ca-recap__alerte">{submissionError}</p>
              ) : manque ? (
                <p className="ca-recap__alerte"><Building2 aria-hidden="true" /> {manque}</p>
              ) : null}
              <div className="ca-recap__boutons">
                <button type="button" className="ca-btn-contour ca-btn-annuler" disabled={submitting} onClick={() => onOpenChange(false)}>
                  Annuler
                </button>
                <button
                  type="button"
                  className={cn("ca-btn-or", manque && "is-incomplet")}
                  disabled={submitting}
                  aria-busy={submitting}
                  onClick={() => void submit()}
                >
                  {submitting && <LoaderCircle className="animate-spin" aria-hidden="true" />}
                  {submitting ? "Enregistrement…" : isEdit ? "Enregistrer" : "Créer la collecte"}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}
