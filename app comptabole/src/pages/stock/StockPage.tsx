import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { ArrowRight, Boxes, Building2, CircleAlert, CircleCheck, Coins, Eye, Package, Plus, Search } from "lucide-react";
import { Switch } from "@/components/common/Switch";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { EmptyState } from "@/components/common/EmptyState";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import { useData, useSocietes } from "@/store/data";
import { useStock, type SyntheseStock } from "@/store/stock";
import { cn, formatDate, initials } from "@/lib/utils";
import "./stock-page.css";
import type { Societe } from "@/types";


/** État des cours de change d'une société : « Saisi », « n à saisir », ou rien quand elle n'a aucun mouvement en devise. */
export function etatCours(ligne: Pick<SyntheseStock, "enDevise" | "coursManquants"> | undefined): { label: string; tone: "ok" | "warn" | "none" } {
  if (!ligne || ligne.enDevise === 0) return { label: "—", tone: "none" };
  if (ligne.coursManquants > 0) return { label: `${ligne.coursManquants} à saisir`, tone: "warn" };
  return { label: "Saisi", tone: "ok" };
}

export type FiltreStock = "toutes" | "avec" | "sans";
export type ColonneStock = "societe" | "mouvements" | "valeur" | "alertes" | "dernier" | "cours";

const ordreCours = (l: SyntheseStock | undefined) => {
  const t = etatCours(l).tone;
  return t === "warn" ? 2 : t === "ok" ? 1 : 0;
};

/** Sociétés affichées : recherche (nom, thème, RNE), filtre sur l'activité, puis tri par colonne. */
export function listerSocietes<T extends Pick<Societe, "id" | "raisonSociale" | "theme" | "rne">>(
  societes: T[],
  synthese: Record<string, SyntheseStock | undefined>,
  options: { recherche: string; filtre: FiltreStock; tri: ColonneStock; sens: 1 | -1 },
): T[] {
  const q = options.recherche.trim().toLowerCase();
  const liste = societes.filter((s) => {
    const n = synthese[s.id]?.mouvements ?? 0;
    if (options.filtre === "avec" && n === 0) return false;
    if (options.filtre === "sans" && n > 0) return false;
    return !q || `${s.raisonSociale} ${s.theme} ${s.rne} ${(s as { code?: string }).code ?? ""}`.toLowerCase().includes(q);
  });
  const valeur = (s: T): number | string => {
    const l = synthese[s.id];
    switch (options.tri) {
      case "mouvements": return l?.mouvements ?? 0;
      case "valeur": return l?.valeur ?? 0;
      case "alertes": return l?.alertes ?? 0;
      case "dernier": return l?.dernierLe ?? "";
      case "cours": return ordreCours(l);
      default: return s.raisonSociale;
    }
  };
  return [...liste].sort((a, b) => {
    const x = valeur(a);
    const y = valeur(b);
    const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "fr", { numeric: true });
    return c * options.sens || a.raisonSociale.localeCompare(b.raisonSociale, "fr", { numeric: true });
  });
}

/** « aujourd'hui », « hier », « il y a 5 jours »… sous la date du dernier mouvement. */
export function ilYA(iso: string, maintenant = new Date()): string {
  const jours = Math.floor((Date.UTC(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate()) - Date.UTC(new Date(iso).getFullYear(), new Date(iso).getMonth(), new Date(iso).getDate())) / 86_400_000);
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "hier";
  if (jours < 31) return `il y a ${jours} jours`;
  const mois = Math.floor(jours / 30);
  return mois < 12 ? `il y a ${mois} mois` : `il y a ${Math.floor(mois / 12)} an${mois >= 24 ? "s" : ""}`;
}

/** « +200 u. », « +12,5 t » : quantité restante d'une société, signée. */
function resteTexte(ligne: SyntheseStock | undefined): string {
  if (!ligne || ligne.reste === undefined) return "—";
  const unite = ligne.resteUnite === "T" ? "t" : ligne.resteUnite === "KG" ? "kg" : ligne.resteUnite === "mixte" ? "(unités mixtes)" : "u.";
  const n = ligne.reste.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
  return `${ligne.reste > 0 ? "+" : ""}${n} ${unite}`;
}

/** Ce qu'il faut vérifier pour une société : cours à saisir d'abord, puis lots non soldés ; sinon tout est complet. */
function aVerifier(ligne: SyntheseStock | undefined): { texte: string; ton: "warn" | "info" | "ok" | "vide" } {
  if (!ligne || ligne.mouvements === 0) return { texte: "Aucun mouvement", ton: "vide" };
  if (ligne.coursManquants > 0) return { texte: `${ligne.coursManquants} cours de change manquant${ligne.coursManquants > 1 ? "s" : ""}`, ton: "warn" };
  if (ligne.alertes > 0) return { texte: `${ligne.alertes} lot${ligne.alertes > 1 ? "s" : ""} non soldé${ligne.alertes > 1 ? "s" : ""}`, ton: "info" };
  return { texte: "Tout est complet", ton: "ok" };
}

/** « Vendredi 27 Novembre 2026 » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}

export function StockPage() {
  const navigate = useNavigate();
  const { canSeeSociete } = usePermissions();
  const societeActive = useSocieteActive();
  const allSocietes = useSocietes();
  const societes = useMemo(
    () => allSocietes
      .filter((s) => canSeeSociete(s.id))
      .sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr", { numeric: true })),
    [allSocietes, canSeeSociete],
  );
  const [recherche, setRecherche] = useState("");
  // Par défaut, seules les sociétés qui ont des lots ; la case affiche aussi les autres.
  const [avecSansMouvement, setAvecSansMouvement] = useState(false);
  const hydrated = useData((s) => s.hydrated);
  const synthese = useStock((s) => s.synthese);
  const fetchSynthese = useStock((s) => s.fetchSynthese);

  useEffect(() => {
    void fetchSynthese();
  }, [fetchSynthese]);

  const affichees = useMemo(
    () => listerSocietes(societes, synthese, { recherche, filtre: avecSansMouvement ? "toutes" : "avec", tri: "societe", sens: 1 }),
    [societes, synthese, recherche, avecSansMouvement],
  );

  // Une société est déjà choisie en haut : son stock s'ouvre directement, sans lui redemander laquelle.
  if (societeActive) return <Navigate to={`/stock/${societeActive.id}`} replace />;

  const lignes = societes.map((s) => synthese[s.id]);
  const nbAvec = lignes.filter((l) => (l?.mouvements ?? 0) > 0).length;
  const total = lignes.reduce((n, l) => n + (l?.mouvements ?? 0), 0);
  const coursManquants = lignes.reduce((n, l) => n + (l?.coursManquants ?? 0), 0);
  const nonSoldes = lignes.reduce((n, l) => n + (l?.alertes ?? 0), 0);
  const premiereACompleter = societes.find((s) => (synthese[s.id]?.coursManquants ?? 0) > 0);
  const ouvrir = (id: string, nouveau = false) => navigate(`/stock/${id}`, nouveau ? { state: { nouveauMouvement: true } } : undefined);

  return (
    <div className="stock-page entete-module flex flex-1 flex-col">
      <PageHeaderBar
        presentation="cartes"
        className="stock-entete"
        title="Stock"
        eyebrow={dateDuJour()}
        eyebrowSuite={`Toutes les sociétés · Exercice ${new Date().getFullYear()}`}
        description="Mouvements d'achat, de vente et de douane de toutes vos sociétés — sélectionnez une société pour ouvrir ses lots."
        metrics={[
          { label: "Lots suivis", value: total, icon: Boxes },
          { label: coursManquants > 1 ? "Cours manquants" : "Cours manquant", value: coursManquants, icon: Coins, tone: coursManquants > 0 ? "warning" : "default" },
        ]}
        actions={
          <div data-tour="stock-actions" className="stock-entete__actions">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button data-tour="page-primary-action" type="button" className="stock-entete__nouveau" disabled={societes.length === 0}>
                  <Plus aria-hidden="true" />
                  Nouveau mouvement
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 w-64 overflow-y-auto">
                <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Pour quelle société ?</p>
                {societes.map((s) => (
                  <DropdownMenuItem key={s.id} onClick={() => ouvrir(s.id, true)}>{s.raisonSociale}</DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <Link to="/cours-change" className="stock-entete__cours">
              <Coins aria-hidden="true" />
              Cours de change
              {coursManquants > 0 && <b aria-label={`${coursManquants} à saisir`}>{coursManquants}</b>}
            </Link>
          </div>
        }
        exerciceSocieteId={null}
      />

      {societes.length === 0 ? (
        <div className="stock-registre-carte">
          <EmptyState
            icon={Boxes}
            title={hydrated ? "Aucune société accessible" : "Chargement…"}
            description="Créez une société ou faites-vous assigner un périmètre pour voir son stock."
          />
        </div>
      ) : (
        <>
          <section data-tour="stock-summary" className="stock-cartes" aria-label="Chiffres du stock">
            <div className="stock-carte-kpi">
              <span className="stock-carte-kpi__icone" aria-hidden="true"><Building2 /></span>
              <p>Sociétés avec stock actif</p>
              <b className="text-[#0D2142]">{nbAvec}<small>sur {societes.length}</small></b>
              <span className="stock-carte-kpi__pied">{total} lot{total > 1 ? "s" : ""} suivi{total > 1 ? "s" : ""}</span>
            </div>
            <div className="stock-carte-kpi">
              <span className="stock-carte-kpi__icone is-or" aria-hidden="true"><Package /></span>
              <p>Lots encore à solder</p>
              <b className="text-[#B8862F]">{nonSoldes}<small>lot{nonSoldes > 1 ? "s" : ""}</small></b>
              <span className="stock-carte-kpi__pied">lot{nonSoldes > 1 ? "s" : ""} non soldé{nonSoldes > 1 ? "s" : ""}</span>
            </div>
            <div className={cn("stock-carte-kpi", coursManquants > 0 && "is-alerte")}>
              <span className={cn("stock-carte-kpi__icone", coursManquants > 0 ? "is-alerte" : "is-ok")} aria-hidden="true">{coursManquants > 0 ? <CircleAlert /> : <CircleCheck />}</span>
              <p>Cours de change à saisir</p>
              <b className={coursManquants > 0 ? "text-[#C2410C]" : "text-[#047857]"}>{coursManquants > 0 ? `${coursManquants} manquant${coursManquants > 1 ? "s" : ""}` : "Tout est saisi"}</b>
              {premiereACompleter && (
                <button type="button" className="stock-carte-kpi__bouton" onClick={() => ouvrir(premiereACompleter.id)} title={`Ouvrir le stock de ${premiereACompleter.raisonSociale}`}>
                  Compléter →
                </button>
              )}
            </div>
          </section>

          <section className="stock-registre-carte" data-tour="stock-societes" aria-label="Stock par société">
            <div className="stock-societes__barre">
              <label className="stock-societes__recherche">
                <span className="sr-only">Rechercher une société</span>
                <span className="stock-societes__recherche-icone" aria-hidden="true"><Search /></span>
                <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher une société, un code ou un secteur…" />
              </label>
              <div className="stock-societes__bascule">
                <Eye aria-hidden="true" />
                <span id="stock-sans-mouvement">Sociétés sans mouvement</span>
                <span className="stock-societes__bascule-nb" aria-hidden="true">· {societes.length - nbAvec}</span>
                <Switch checked={avecSansMouvement} onCheckedChange={setAvecSansMouvement} label="Afficher aussi les sociétés sans mouvement" />
              </div>
            </div>
            <div className="stock-societes__tete" aria-hidden="true">
              <span>Société</span>
              <span className="text-right">Lots</span>
              <span className="text-right">Reste en stock</span>
              <span>Ce qu'il faut vérifier</span>
              <span className="text-right">Action</span>
            </div>
            <ul aria-label="Sociétés">
              {affichees.map((s) => {
                const ligne = synthese[s.id];
                const verif = aVerifier(ligne);
                const actif = (ligne?.mouvements ?? 0) > 0;
                return (
                  <li key={s.id} className="stock-societe" onClick={() => ouvrir(s.id)}>
                    <div className="stock-societe__nom">
                      <span aria-hidden="true" className={cn("stock-societe__mono", !actif && "is-vide")}>{initials(s.raisonSociale)}</span>
                      <span className="min-w-0">
                        <b>{s.raisonSociale}</b>
                        <small>
                          {[s.code, s.theme].filter(Boolean).join(" · ")}
                          {ligne?.dernierLe ? ` · Dernier mouvement le ${formatDate(ligne.dernierLe)}` : ""}
                        </small>
                      </span>
                    </div>
                    <span className="stock-societe__lots"><span className="stock-societe__libelle">Lots</span>{ligne?.mouvements ?? 0}</span>
                    <span className="stock-societe__reste"><span className="stock-societe__libelle">Reste</span>{actif ? resteTexte(ligne) : "—"}</span>
                    <span className={cn("stock-societe__verif", `is-${verif.ton}`)}>
                      {verif.ton === "ok" && <CircleCheck aria-hidden="true" />}
                      {verif.texte}
                    </span>
                    <span className="stock-societe__action">
                      <button type="button" onClick={(e) => { e.stopPropagation(); ouvrir(s.id); }} aria-label={`Ouvrir le stock de ${s.raisonSociale}`}>
                        Ouvrir le stock
                        <ArrowRight aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
              {affichees.length === 0 && (
                <li className="px-6 py-10 text-center text-sm text-muted-foreground">
                  {recherche.trim() ? "Aucune société ne correspond." : "Aucune société n'a encore de mouvement de stock."}
                </li>
              )}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
