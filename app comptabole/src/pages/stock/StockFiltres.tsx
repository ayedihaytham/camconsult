import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Filter, MoreHorizontal, Search, X } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { norme, type CriteresStock, type FiltreSituation, type ValeurFiltre } from "@/lib/stockFiltres";
import { COLONNES_MASQUABLES, type ColonneStock, type DensiteStock, type PrefsTableauStock } from "@/lib/stockPrefs";

const SITUATIONS: { valeur: FiltreSituation; nom: string }[] = [
  { valeur: "tous", nom: "Tous" },
  { valeur: "solde", nom: "Soldés" },
  { valeur: "ecart", nom: "Écarts" },
  { valeur: "sans-achat", nom: "Sans achat" },
  { valeur: "sans-vente", nom: "Sans vente" },
];

/** Initiales d'un tiers pour sa pastille (« ATELIER CONFECTA » → « AC »). */
const initialesTiers = (nom: string) => {
  const mots = nom.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? mots[0]?.[1] ?? "")).toUpperCase() || "—";
};

/** Section « Clients » ou « Fournisseurs » : chaque tiers se coche, avec son nombre de lots. */
function ListeTiers({ titre, valeurs, recherche, choix, onChange }: { titre: string; valeurs: ValeurFiltre[]; recherche: string; choix: ReadonlySet<string>; onChange: (choix: Set<string>) => void }) {
  const visibles = valeurs.filter((v) => norme(v.nom).includes(norme(recherche)));
  const basculer = (cle: string) => {
    const suite = new Set(choix);
    if (suite.has(cle)) suite.delete(cle);
    else suite.add(cle);
    onChange(suite);
  };
  return (
    <section aria-label={titre} className="stock-tiers__section">
      <h3>
        {titre === "Client" ? "Clients" : "Fournisseurs"}
        <span>{choix.size > 0 ? <button type="button" onClick={() => onChange(new Set())}>Effacer ({choix.size})</button> : valeurs.length}</span>
      </h3>
      {visibles.length === 0 && <p className="stock-tiers__vide">{valeurs.length === 0 ? "Aucun pour l'instant." : "Aucun résultat."}</p>}
      <ul aria-label={titre}>
        {visibles.map((v) => (
          <li key={v.cle}>
            <button type="button" aria-pressed={choix.has(v.cle)} onClick={() => basculer(v.cle)} className="stock-tiers__item">
              <span className={cn("stock-tiers__case", choix.has(v.cle) && "is-coche")} aria-hidden="true">{choix.has(v.cle) && <Check />}</span>
              <span className="stock-tiers__mono" aria-hidden="true">{initialesTiers(v.nom)}</span>
              <span className="stock-tiers__nom">{v.nom}</span>
              <span className="stock-tiers__nb">{v.nombre} lot{v.nombre > 1 ? "s" : ""}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Panneau « Filtrer par tiers » : Tous / Clients / Fournisseurs, recherche, cases à cocher, puis « Appliquer ». */
function FiltreTiers({ criteres, onCriteres, clients, fournisseurs, affiches }: { criteres: CriteresStock; onCriteres: (c: CriteresStock) => void; clients: ValeurFiltre[]; fournisseurs: ValeurFiltre[]; affiches: number }) {
  const [ouvert, setOuvert] = useState(false);
  const [onglet, setOnglet] = useState<"tous" | "clients" | "fournisseurs">("tous");
  const [recherche, setRecherche] = useState("");
  const actifs = criteres.clients.size + criteres.fournisseurs.size;
  return (
    <Popover open={ouvert} onOpenChange={setOuvert}>
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Filtres${actifs > 0 ? ` (${actifs} actif${actifs > 1 ? "s" : ""})` : ""}`} className={cn("stock-recherche__filtres", (actifs > 0 || ouvert) && "is-actif")}>
          <Filter aria-hidden="true" />
          Filtres
          {actifs > 0 && <span>{actifs}</span>}
          <ChevronDown className={cn("stock-recherche__chevron", ouvert && "rotate-180")} aria-hidden="true" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} className="stock-tiers w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <header className="stock-tiers__tete">
          <h2>Filtrer par tiers</h2>
          <span>{affiches} lot{affiches > 1 ? "s" : ""}</span>
        </header>
        <div className="stock-tiers__outils">
          <div role="group" aria-label="Type de tiers" className="stock-tiers__onglets">
            {([["tous", "Tous"], ["clients", `Clients (${clients.length})`], ["fournisseurs", `Fournisseurs (${fournisseurs.length})`]] as const).map(([valeur, nom]) => (
              <button key={valeur} type="button" aria-pressed={onglet === valeur} onClick={() => setOnglet(valeur)}>{nom}</button>
            ))}
          </div>
          <label className="stock-tiers__recherche">
            <Search aria-hidden="true" />
            <input value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un client ou fournisseur…" aria-label="Rechercher un client ou un fournisseur" />
          </label>
        </div>
        <div className="stock-tiers__listes">
          {onglet !== "fournisseurs" && <ListeTiers titre="Client" valeurs={clients} recherche={recherche} choix={criteres.clients} onChange={(c) => onCriteres({ ...criteres, clients: c })} />}
          {onglet !== "clients" && <ListeTiers titre="Fournisseur" valeurs={fournisseurs} recherche={recherche} choix={criteres.fournisseurs} onChange={(c) => onCriteres({ ...criteres, fournisseurs: c })} />}
        </div>
        <footer className="stock-tiers__pied">
          <span><b>{affiches}</b> lot{affiches > 1 ? "s" : ""} affiché{affiches > 1 ? "s" : ""}</span>
          <button type="button" onClick={() => setOuvert(false)}>Appliquer</button>
        </footer>
      </PopoverContent>
    </Popover>
  );
}

interface Props {
  criteres: CriteresStock;
  onCriteres: (c: CriteresStock) => void;
  clients: ValeurFiltre[];
  fournisseurs: ValeurFiltre[];
  /** Nombre de mouvements par situation, les autres filtres appliqués. */
  comptes: Record<FiltreSituation, number>;
  prefs: PrefsTableauStock;
  onPrefs: (p: PrefsTableauStock) => void;
  /** Contrôles propres à la page (présentation, monnaie des cours), placés à droite de la barre. */
  droite?: ReactNode;
  /** Chiffres complémentaires et réglages de la rangée des situations, placés à droite (quantités, douane). */
  chiffres?: ReactNode;
  /** Mouvements affichés et total. */
  affiches: number;
  total: number;
  /** Actions supplémentaires du menu « … » (ex. importer un lot). */
  menu?: ReactNode;
  /** Bouton placé après le menu « … » (ex. exporter). */
  apres?: ReactNode;
}


/**
 * Barre de filtres du stock, dans le style de Sociétés : une recherche large qui porte le bouton « Filtres » (client, fournisseur), le nombre
 * de mouvements, les contrôles de la page et le menu d'affichage ; dessous, les chiffres par situation qui font office de filtres.
 */
export function StockFiltres({ criteres, onCriteres, clients, fournisseurs, comptes, prefs, onPrefs, droite, chiffres, affiches, total, menu, apres }: Props) {
  const filtresTiers = criteres.clients.size + criteres.fournisseurs.size;
  const filtresActifs = filtresTiers + (criteres.situation !== "tous" ? 1 : 0) + (criteres.recherche.trim() ? 1 : 0);
  const changerColonne = (cle: ColonneStock, visible: boolean) => onPrefs({ ...prefs, colonnes: { ...prefs.colonnes, [cle]: visible } });
  const changerDensite = (densite: DensiteStock) => onPrefs({ ...prefs, densite });
  return (
    <div role="search" aria-label="Filtres du stock" className="stock-filtres">
      <div className="stock-filtres__ligne">
        <div className="stock-recherche">
          <span className="stock-recherche__icone" aria-hidden="true"><Search /></span>
          <input
            value={criteres.recherche}
            onChange={(e) => onCriteres({ ...criteres, recherche: e.target.value })}
            placeholder="Rechercher facture, article, tiers…"
            aria-label="Rechercher un n° de facture, un client, un fournisseur"
          />
          <FiltreTiers criteres={criteres} onCriteres={onCriteres} clients={clients} fournisseurs={fournisseurs} affiches={affiches} />
        </div>
        <div className="stock-filtres__groupe">
          <span className="stock-recherche__nb">{affiches !== total ? `${affiches} sur ${total}` : `${total} lot${total > 1 ? "s" : ""}`}</span>
        </div>
        {filtresActifs > 0 && (
          <button type="button" onClick={() => onCriteres({ situation: "tous", clients: new Set(), fournisseurs: new Set(), recherche: "" })} className="stock-filtres__effacer">
            <X aria-hidden="true" />
            Effacer les filtres
          </button>
        )}
        <span className="stock-filtres__droite">
          {droite}
          <Popover>
            <PopoverTrigger asChild>
              <button type="button" aria-label="Affichage" title="Affichage : colonnes et densité" className="stock-plus">
                <MoreHorizontal aria-hidden="true" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[19rem] rounded-2xl border-[#E6EBF1] p-3 shadow-[0_18px_40px_-18px_rgba(13,33,66,0.32)]">
              <p className="px-2 pb-1.5 pt-1 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Colonnes</p>
              <ul aria-label="Colonnes affichées">
                {COLONNES_MASQUABLES.map((c) => (
                  <li key={c.cle}>
                    <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-[15px] text-[#0D2142] hover:bg-[#F5F7FA]">
                      <Checkbox checked={prefs.colonnes[c.cle]} onCheckedChange={(v) => changerColonne(c.cle, v === true)} aria-label={c.nom} className="size-5 rounded-[5px] border-[#CBD5E1] data-[state=checked]:border-[#0D2142] data-[state=checked]:bg-[#0D2142]" />
                      {c.nom}
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mx-2 my-2.5 border-t border-[#EEF2F6]" />
              <p className="px-2 pb-1.5 text-[11.5px] font-bold uppercase tracking-[0.1em] text-[#94A3B8]">Densité</p>
              <span role="group" aria-label="Densité du tableau" className="mx-2 mb-1 grid grid-cols-2 gap-1 rounded-xl border border-[#E6EBF1] bg-[#F5F7FA] p-1">
                {([["compact", "Compact"], ["aere", "Aéré"]] as const).map(([valeur, nom]) => (
                  <button
                    key={valeur}
                    type="button"
                    aria-pressed={prefs.densite === valeur}
                    onClick={() => changerDensite(valeur)}
                    className={cn("h-10 rounded-[10px] text-[14.5px] font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", prefs.densite === valeur ? "bg-[#0D2142] text-white" : "text-[#475569] hover:text-[#0D2142]")}
                  >
                    {nom}
                  </button>
                ))}
              </span>
              {menu && <div className="mx-2 mt-2 border-t border-[#EEF2F6] pt-2">{menu}</div>}
            </PopoverContent>
          </Popover>
          {apres}
        </span>
      </div>
      <div data-tour="stock-summary" className="stock-filtres__ligne stock-filtres__ligne--situations">
        <div role="group" aria-label="Situation des mouvements" className="stock-situations">
          {SITUATIONS.map((s) => {
            const actif = criteres.situation === s.valeur;
            const alerte = (s.valeur === "ecart" || s.valeur === "sans-achat") && comptes[s.valeur] > 0;
            return (
              <button key={s.valeur} type="button" aria-pressed={actif} onClick={() => onCriteres({ ...criteres, situation: s.valeur })} className={cn(alerte && "is-alerte")}>
                {s.nom}
                <b>{comptes[s.valeur]}</b>
              </button>
            );
          })}
        </div>
        {chiffres && <div className="stock-filtres__chiffres">{chiffres}</div>}
      </div>
    </div>
  );
}
