import { cn } from "@/lib/utils";
import { fmtMontant, fmtQuantite } from "@/lib/stockRecap";
import { dateJourMoisAnnee, ecartsUnites, sansCoursTnd, type CoteRecap, type LigneRecapSociete, type RecapSociete } from "@/lib/stockRecapSociete";
import { COLONNES_RECAP, FILTRES_RECAP_VIDES, nombreFiltresRecap, valeursDeColonne, type ColonneRecap, type FiltresRecap } from "@/lib/filtresRecapSociete";
import { FiltreColonneRecap } from "./FiltreColonneRecap";

/**
 * Récapitulatif des mouvements de la société : le tableau que le cabinet tient dans son tableur, affiché avant l'export.
 * Ventes à gauche, écart au milieu, achats à droite, douane en option ; ce qui s'affiche ici est exactement ce que contiennent l'Excel et le PDF.
 * Les colonnes de chiffres ont une largeur fixe (juste ce que demande leur contenu) ; les textes (nature, client, fournisseur) se partagent le reste et passent à la ligne.
 */

/** Largeur en pixels des colonnes de valeurs courtes ; les colonnes de texte n'en ont pas (elles se partagent le reste et passent à la
 * ligne). Titres au-dessus de leur filtre : chaque colonne ne prend que ce que demande sa valeur. Sans la douane, Vente, Écart et Achat
 * tiennent sans défilement dès 1 280 px ; avec la douane, le tableau défile de côté (choix du cabinet). */
const LARGEUR: Record<string, number | undefined> = {
  "vente.date": 70, "vente.facture": 84, "vente.nature": undefined, "vente.tiers": undefined, "vente.quantite": 68, "vente.devise-montant": 80, "vente.devise": 40, "vente.mt-tnd": 84,
  ecart: 72,
  "achat.date": 70, "achat.facture": 84, "achat.nature": undefined, "achat.tiers": undefined, "achat.quantite": 68, "achat.devise-montant": 80, "achat.devise": 40, "achat.cours": 58, "achat.mt-tnd": 84,
  "douane.declaration": 92, "douane.date": 72, "douane.type": 56, "douane.taux": 64, "douane.valeur": 90,
};
const LARGEUR_RANG = 30;
/** Place minimale d'une colonne de texte avant que le tableau ne défile. */
const TEXTE_MINIMUM = 44;
/** Avec la douane, les textes gardent plus de place : le tableau défile plutôt que de les écraser. */
const TEXTE_MINIMUM_DOUANE = 108;

const TITRE_COURT: Record<string, string> = { Quantité: "Qté", "Taux de change": "Taux", "N° déclaration": "N° décl.", Fournisseur: "Fourn.", "Valeur (TND)": "Valeur TND" };

const th = "border-b border-primary-foreground/20 px-1 py-2 text-[0.6875rem] font-semibold leading-tight align-bottom";
const num = "text-right tabular-nums";
/** Filet vertical qui sépare les blocs. */
const bloc = "border-l-2 border-l-primary/30";
const vide = <span className="text-muted-foreground/60">—</span>;

function Texte({ valeur, className }: { valeur: string; className?: string }) {
  // Texte entier, renvoyé à la ligne : jamais coupé.
  return valeur ? <span className={cn("break-words", className)}>{valeur}</span> : vide;
}

/** Plusieurs produits sur une facture : le premier et leur nombre ; la liste entière s'ouvre à la demande (l'Excel et le PDF la gardent). */
function Nature({ valeur }: { valeur: string }) {
  const produits = valeur.split(" ; ");
  if (produits.length <= 2) return <Texte valeur={valeur} />;
  return (
    <details>
      <summary className="cursor-pointer break-words">
        {produits[0]} <span className="whitespace-nowrap font-semibold text-primary">+ {produits.length - 1} produits</span>
      </summary>
      <ul className="mt-1 list-disc pl-3">
        {produits.slice(1).map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </details>
  );
}

/** Des quantités d'unités différentes : chacune avec la sienne. */
const dites = (q: [string, number][]) => q.map(([u, n]) => <span key={u} className="block">{fmtQuantite(n)} {u}</span>);

function Cote({ c, nature, achat, td, voir, monnaie, mixte }: { c: CoteRecap; nature: string; achat: boolean; td: string; voir: (colonne: string) => boolean; monnaie?: "TND" | "USD"; mixte: boolean }) {
  const ou = (l: string) => ({ "data-bloc": achat ? "achat" : "vente", "data-l": l });
  return (
    <>
      <td {...ou(achat ? "Achat du" : "Vente du")} className={cn(td, "tabular-nums", achat && bloc)}>{dateJourMoisAnnee(c.date) || vide}</td>
      <td {...ou("Facture")} className={cn(td, "break-all font-mono text-[0.6875rem]")}>{c.numFacture || vide}</td>
      <td {...ou("Marchandise")} className={td}>{c.present ? <Nature valeur={nature} /> : vide}</td>
      <td {...ou(achat ? "Fournisseur" : "Client")} className={td}><Texte valeur={c.tiers} /></td>
      <td {...ou("Quantité")} className={cn(td, num)}>{!c.present ? vide : mixte && c.unites?.length ? dites(c.unites) : fmtQuantite(c.quantite)}</td>
      {voir("devise-montant") && <td {...ou("En devise")} className={cn(td, num)}>{c.present ? fmtMontant(c.enDevise) : vide}</td>}
      {voir("devise") && <td {...ou("Devise")} className={td}>{(c.present && c.devise) || vide}</td>}
      {achat && voir("cours") && <td {...ou("Cours")} className={cn(td, num)}>{c.cours ? c.cours.toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 6 }) : vide}</td>}
      {voir("mt-tnd") && <td {...ou(`MT ${monnaie ?? "TND"}`)} className={cn(td, num, "font-medium")}>{!c.present ? vide : sansCoursTnd(c) ? <span className="text-muted-foreground/60" title={monnaie === "USD" ? "Pas de cours en dollars : le montant en dollars n'est pas calculé" : "Cours non saisi : le montant en dinars n'est pas calculé"}>—</span> : fmtMontant(c.mtTnd)}</td>}
    </>
  );
}

function Douane({ l, td }: { l: LigneRecapSociete; td: string }) {
  const d = l.douane;
  return (
    <>
      <td data-bloc="douane" data-l="N° déclaration" className={cn(td, bloc, "break-all font-mono text-[0.6875rem]")}>{d.numDeclaration || vide}</td>
      <td data-bloc="douane" data-l="Date de douane" className={cn(td, "tabular-nums")}>{dateJourMoisAnnee(d.date) || vide}</td>
      <td data-bloc="douane" data-l="Type" className={td}>{d.type || vide}</td>
      <td data-bloc="douane" data-l="Taux" className={cn(td, num)}>{d.tauxChange ? d.tauxChange.toLocaleString("fr-FR", { maximumFractionDigits: 5 }) : vide}</td>
      <td data-bloc="douane" data-l="Valeur TND" className={cn(td, num, "font-medium")}>{d.valeurTnd ? fmtMontant(d.valeurTnd) : vide}</td>
    </>
  );
}

export function StockRecapSocieteTable({
  base,
  recap,
  filtres,
  onFiltres,
  douane = false,
  masquees,
  onOuvrir,
}: {
  /** Toutes les lignes (avant filtres de colonnes) : source des valeurs proposées par chaque filtre. */
  base: RecapSociete;
  /** Lignes visibles (après filtres et tri) : ce qui s'affiche, et ce qui part en Excel et en PDF. */
  recap: RecapSociete;
  filtres: FiltresRecap;
  onFiltres: (f: FiltresRecap) => void;
  /** Affiche les colonnes de la déclaration douanière. */
  douane?: boolean;
  /** Colonnes masquées par le choix « Colonnes » (identifiants de COLONNES_RECAP, ex. « achat.cours ») : affichage seulement. */
  masquees?: ReadonlySet<string>;
  onOuvrir?: (id: string) => void;
}) {
  const q = recap.unite ? ` (${recap.unite})` : "";
  const t = recap.totaux;
  const mixte = Boolean(base.totaux.parUnite);
  const nbFiltres = nombreFiltresRecap(filtres);
  const colonnes = COLONNES_RECAP.filter((c) => (douane || c.bloc !== "douane") && !masquees?.has(c.id));
  const voirVente = (id: string) => !masquees?.has(`vente.${id}`);
  const voirAchat = (id: string) => !masquees?.has(`achat.${id}`);
  const td = "px-1 py-1.5 align-middle text-[0.6875rem]";
  const nbTextes = colonnes.filter((c) => LARGEUR[c.id] === undefined).length;
  const fixe = LARGEUR_RANG + colonnes.reduce((s, c) => s + (LARGEUR[c.id] ?? 0), 0);
  const largeurMin = fixe + nbTextes * (douane ? TEXTE_MINIMUM_DOUANE : TEXTE_MINIMUM);

  const titreDe = (c: ColonneRecap) => {
    const court = c.id.endsWith(".mt-tnd") ? `MT ${base.monnaie ?? "TND"}` : TITRE_COURT[c.titre] ?? c.titre;
    return c.titre === "Quantité" || c.bloc === "ecart" ? `${court}${q}` : court;
  };
  const contenuEntete = (c: ColonneRecap) => (
    <div className="flex flex-col items-start gap-1">
      <span className="break-words">{titreDe(c)}</span>
      <FiltreColonneRecap
        colonneId={c.id}
        titre={c.bloc === "ecart" || c.bloc === "douane" ? c.titre : `${c.titre} (${c.bloc})`}
        type={c.type}
        valeurs={valeursDeColonne(base.lignes, c.id, filtres)}
        filtres={filtres}
        onFiltres={onFiltres}
      />
    </div>
  );
  const entete = (c: ColonneRecap, debutDeBloc = false) => (
    <th key={c.id} scope="col" data-bloc={c.bloc === "vente" ? "Vente" : c.bloc === "achat" ? "Achat" : c.bloc === "douane" ? "Douane" : undefined} className={cn(th, debutDeBloc && bloc)}>{contenuEntete(c)}</th>
  );
  const colVente = colonnes.filter((c) => c.bloc === "vente");
  const colAchat = colonnes.filter((c) => c.bloc === "achat");
  const colDouane = colonnes.filter((c) => c.bloc === "douane");
  const colEcart = colonnes.find((c) => c.bloc === "ecart")!;

  return (
    <div data-testid="stock-recap-societe">
      {(nbFiltres > 0 || filtres.tri) && (
        <div className="flex flex-wrap items-center gap-3 border-b border-border bg-accent/10 px-5 py-2 text-xs" role="status">
          <span className="font-semibold text-foreground">
            {nbFiltres > 0 ? `${nbFiltres} filtre${nbFiltres > 1 ? "s" : ""} de colonne` : "Tri personnalisé"} · {recap.lignes.length} ligne{recap.lignes.length > 1 ? "s" : ""} sur {base.lignes.length}
          </span>
          <button type="button" className="font-medium text-info hover:underline" onClick={() => onFiltres(FILTRES_RECAP_VIDES)}>
            {nbFiltres > 0 ? "Effacer tous les filtres" : "Rétablir l'ordre"}
          </button>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full table-fixed border-collapse text-left" style={{ minWidth: largeurMin }}>
          <colgroup>
            <col style={{ width: LARGEUR_RANG }} />
            {colonnes.map((c) => <col key={c.id} style={LARGEUR[c.id] === undefined ? undefined : { width: LARGEUR[c.id] }} />)}
          </colgroup>
          <caption className="sr-only">Récapitulatif des mouvements : ventes, écart, achats{douane ? " et douane" : ""}</caption>
          <thead className="bg-primary text-primary-foreground">
            <tr>
              <th rowSpan={2} scope="col" className={cn(th, "text-center")}>N°</th>
              <th colSpan={colVente.length} scope="colgroup" className={cn(th, "text-center text-xs tracking-widest")}>VENTE</th>
              <th rowSpan={2} scope="col" className={cn(th, bloc)}>{contenuEntete(colEcart)}</th>
              <th colSpan={colAchat.length} scope="colgroup" className={cn(th, bloc, "bg-primary/80 text-center text-xs tracking-widest")}>ACHAT</th>
              {douane && <th colSpan={colDouane.length} scope="colgroup" className={cn(th, bloc, "text-center text-xs tracking-widest")}>DOUANE</th>}
            </tr>
            <tr>
              {colVente.map((c) => entete(c))}
              {colAchat.map((c, i) => entete(c, i === 0))}
              {colDouane.map((c, i) => entete(c, i === 0))}
            </tr>
          </thead>
          <tbody>
            {recap.lignes.map((l, i) => (
              <tr
                key={l.id}
                className={cn("border-b border-border/70", i % 2 === 1 && "bg-muted/40", onOuvrir && "cursor-pointer hover:bg-accent/10")}
                onClick={onOuvrir ? () => onOuvrir(l.id) : undefined}
              >
                <td data-bloc="tout" data-l="Lot" className={cn(td, "text-center font-mono text-muted-foreground")}>{l.rang}</td>
                <Cote c={l.vente} nature={l.vente.nature || l.nature} achat={false} td={td} voir={voirVente} monnaie={base.monnaie} mixte={mixte} />
                <td data-bloc="tout" data-l="Écart" className={cn(td, num, bloc, "font-semibold", l.ecart !== 0 ? "text-destructive" : "text-success")}>{mixte ? dites(ecartsUnites(l)) : fmtMontant(l.ecart)}</td>
                <Cote c={l.achat} nature={l.achat.nature || l.nature} achat td={td} voir={voirAchat} monnaie={base.monnaie} mixte={mixte} />
                {douane && <Douane l={l} td={td} />}
              </tr>
            ))}
            {recap.lignes.length === 0 && (
              <tr>
                <td colSpan={colonnes.length + 1} className="px-4 py-8 text-center text-sm text-muted-foreground">
                  Aucune ligne ne correspond aux filtres.{" "}
                  <button type="button" className="font-medium text-info hover:underline" onClick={() => onFiltres(FILTRES_RECAP_VIDES)}>Effacer tous les filtres</button>
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-primary/40 bg-primary/10 font-semibold text-primary">
              <td data-l="Total" className={td} colSpan={4}>TOTAL</td>
              <td className={td} />
              <td data-l="Quantité vendue" className={cn(td, num)}>{t.parUnite ? dites(t.parUnite.map((u) => [u.unite, u.vente])) : fmtQuantite(t.vente.quantite)}</td>
              {voirVente("devise-montant") && <td className={cn(td, num)}>{t.vente.enDevise === null ? "" : fmtMontant(t.vente.enDevise)}</td>}
              {voirVente("devise") && <td className={td} />}
              {voirVente("mt-tnd") && <td data-l="Vendu" className={cn(td, num)}>{fmtMontant(t.vente.mtTnd)}</td>}
              <td data-l="Écart" className={cn(td, num, bloc, t.ecart !== 0 && "text-destructive")}>{t.parUnite ? dites(t.parUnite.map((u) => [u.unite, u.ecart])) : fmtMontant(t.ecart)}</td>
              <td className={cn(td, bloc)} colSpan={4} />
              <td data-l="Quantité achetée" className={cn(td, num)}>{t.parUnite ? dites(t.parUnite.map((u) => [u.unite, u.achat])) : fmtQuantite(t.achat.quantite)}</td>
              {voirAchat("devise-montant") && <td className={cn(td, num)}>{t.achat.enDevise === null ? "" : fmtMontant(t.achat.enDevise)}</td>}
              {voirAchat("devise") && <td className={td} />}
              {voirAchat("cours") && <td className={td} />}
              {voirAchat("mt-tnd") && <td data-l="Acheté" className={cn(td, num)}>{fmtMontant(t.achat.mtTnd)}</td>}
              {douane && (
                <>
                  <td className={cn(td, bloc)} colSpan={4} />
                  <td data-l="Valeur en douane TND" className={cn(td, num)}>{t.douaneValeurTnd ? fmtMontant(t.douaneValeurTnd) : ""}</td>
                </>
              )}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
