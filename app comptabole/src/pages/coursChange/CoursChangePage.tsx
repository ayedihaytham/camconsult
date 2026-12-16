import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, CalendarDays, Check, ClipboardPaste, Coins, FileSpreadsheet, FileText, Info, Plus, Trash2, TrendingDown, TrendingUp } from "lucide-react";
import { PageHeaderBar } from "@/components/ledger/PageHeaderBar";
import { exportRows, type ExportFormat } from "@/lib/export";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MOIS, anneesAvecCours, lireCoursCollés, moyenneAnnee } from "@/lib/coursChange";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import { AUTRE_CODE, DEVISES_CONNUES } from "@/lib/devisesConnues";
import "../stock/stock-page.css";
import "./cours-change.css";
import { useCoursChange } from "@/store/coursChange";

const cle = (devise: string, mois: number) => `${devise}:${mois}`;

/** « Mardi 1 Décembre 2026 » : la date du jour, en tête du bandeau. */
function dateDuJour(): string {
  return new Date()
    .toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
    .replace(/(^|\s)(\p{L})/gu, (_, espace: string, lettre: string) => espace + lettre.toUpperCase());
}
const texte = (n: number | undefined) => (n === undefined ? "" : String(n).replace(".", ","));
const lire = (t: string): number | null | "invalide" => {
  const v = t.trim();
  if (!v) return null;
  const n = Number(v.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : "invalide";
};

/** Cours de change : moyenne mensuelle du marché interbancaire par devise, année par année. Ils alimentent les factures d'achat et de
 * vente du stock (et les règlements fournisseurs), qui proposent le cours du mois de leur date. */
export function CoursChangePage() {
  const { devises, cours: coursTnd, coursUsd = [], charge, fetch, saveAnnee, addDevise, removeDevise } = useCoursChange();
  // Toute l'équipe consulte les cours ; l'admin et le responsable des collaborateurs les modifient.
  const { canManageCollaborateurs: peutModifier } = usePermissions();
  const anneeCourante = new Date().getFullYear();
  const [annee, setAnnee] = useState(anneeCourante);
  // Deux tableaux : les cours par rapport au dinar (TND pour 1 unité) et par rapport au dollar (USD pour 1 unité, sans le dollar lui-même).
  const [base, setBase] = useState<"TND" | "USD">("TND");
  const cours = base === "TND" ? coursTnd : coursUsd;
  const colonnes = useMemo(() => (base === "TND" ? devises : devises.filter((d) => d.code !== "USD")), [base, devises]);
  const [saisie, setSaisie] = useState<Record<string, string>>({});
  const [enregistrement, setEnregistrement] = useState(false);
  const [nouvelle, setNouvelle] = useState(false);
  const [coller, setColler] = useState(false);
  const [aSupprimer, setASupprimer] = useState<string | null>(null);

  useEffect(() => {
    void fetch(true);
  }, [fetch]);

  // Les cours de l'année affichée : on repart des valeurs enregistrées quand l'année ou les données changent.
  useEffect(() => {
    const init: Record<string, string> = {};
    for (const c of cours) if (c.annee === annee) init[cle(c.devise, c.mois)] = texte(c.cours);
    setSaisie(init);
  }, [cours, annee, base]);

  const enregistres = useMemo(() => new Map(cours.filter((c) => c.annee === annee).map((c) => [cle(c.devise, c.mois), c.cours])), [cours, annee]);
  const annees = useMemo(() => [...new Set([...anneesAvecCours(cours), anneeCourante])].sort((a, b) => b - a), [cours, anneeCourante]);
  // Choix de l'année : celles qui ont des cours, l'année affichée et la suivante (pour saisir à l'avance), de la plus récente à la plus ancienne.
  const anneesRenseignees = useMemo(() => new Set(anneesAvecCours(cours)), [cours]);
  const choixAnnees = useMemo(() => [...new Set([...annees, annee, anneeCourante + 1])].sort((a, b) => b - a), [annees, annee, anneeCourante]);

  const modifies = useMemo(() => {
    const l: { devise: string; mois: number; cours: number | null }[] = [];
    let invalide = false;
    for (const d of colonnes)
      for (let m = 1; m <= 12; m++) {
        const v = lire(saisie[cle(d.code, m)] ?? "");
        if (v === "invalide") {
          invalide = true;
          continue;
        }
        const avant = enregistres.get(cle(d.code, m)) ?? null;
        if (v !== avant) l.push({ devise: d.code, mois: m, cours: v });
      }
    return { l, invalide };
  }, [saisie, colonnes, enregistres]);

  async function enregistrer() {
    if (modifies.invalide) {
      toast.error("Un cours est un nombre positif (ex. 3,3167).");
      return;
    }
    setEnregistrement(true);
    try {
      await saveAnnee(annee, modifies.l, base);
      toast.success(`Cours ${annee} enregistrés`);
    } catch {
      // déjà signalé
    } finally {
      setEnregistrement(false);
    }
  }

  const nbSaisis = cours.filter((c) => c.annee === annee && colonnes.some((d) => d.code === c.devise)).length;
  const devisePhare = colonnes.find((d) => d.code === "EUR") ?? colonnes.find((d) => d.code !== "USD") ?? colonnes[0];
  const moyPhare = devisePhare ? moyenneAnnee(cours, devisePhare.code, annee) : undefined;
  const moisCourant = annee === anneeCourante ? new Date().getMonth() + 1 : 0;

  /** Le tableau de l'année affichée (cours enregistrés et moyenne) en CSV ou Excel. */
  function exporter(format: ExportFormat) {
    exportRows(
      `cours-change-${base}-${annee}`,
      colonnes,
      [
        { header: "Devise", value: (d) => d.code },
        { header: "Libellé", value: (d) => d.libelle },
        ...MOIS.map((nom, i) => ({ header: nom, value: (d: (typeof colonnes)[number]) => texte(enregistres.get(cle(d.code, i + 1))) })),
        { header: `Moyenne ${annee}`, value: (d) => texte(moyenneAnnee(cours, d.code, annee)) },
      ],
      format,
    );
  }

  return (
    <div className="stock-page entete-module">
      <PageHeaderBar
        presentation="cartes"
        className="cours-entete"
        title="Cours de change"
        eyebrow={dateDuJour()}
        eyebrowSuite="Banque & devises · marché interbancaire"
        description="Moyennes mensuelles du marché interbancaire, par devise et par année : proposées dans les factures d'achat et de vente."
        metrics={[
          { label: "Devises", value: devises.length, icon: Coins },
          { label: `Saisie ${annee}`, value: <>{nbSaisis}<small className="cours-entete__sur">/{colonnes.length * 12}</small></>, icon: ArrowLeftRight },
          ...(devisePhare ? [{ label: `Moy. ${devisePhare.code}`, value: texte(moyPhare) || "—", icon: TrendingUp, tone: "success" as const }] : []),
        ]}
        actions={
          peutModifier ? (
            <div className="cours-entete__actions">
              <button type="button" className="cours-entete__coller" onClick={() => setColler(true)}>
                <ClipboardPaste aria-hidden="true" />
                Coller un tableau
              </button>
              <button type="button" className="cours-entete__ajouter" onClick={() => setNouvelle(true)}>
                <Plus aria-hidden="true" />
                Ajouter une devise
              </button>
            </div>
          ) : undefined
        }
        exerciceSocieteId={null}
      />

      <section className="cours-carte">
        <div className="cours-barre">
          <div className="cours-filtres">
            <Select value={String(annee)} onValueChange={(v) => setAnnee(Number(v))}>
              <SelectTrigger className="cours-choix-annee" aria-label="Choisir l'année">
                <CalendarDays aria-hidden="true" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-[0.1em] text-muted-foreground">Toutes les années</p>
                {choixAnnees.map((a) => (
                  <SelectItem key={a} value={String(a)}>{a}{anneesRenseignees.has(a) ? "" : " · aucun cours"}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          <div role="group" aria-label="Tableau de cours" className="cours-seg cours-seg--base">
            {([["TND", "Par rapport au dinar (TND)"], ["USD", "Par rapport au dollar (USD)"]] as const).map(([code, nom]) => (
              <button key={code} type="button" aria-pressed={base === code} onClick={() => setBase(code)}>{nom}</button>
            ))}
          </div>
          </div>
          <div className="cours-exports">
            <button type="button" onClick={() => exporter("csv")} disabled={colonnes.length === 0}><FileText aria-hidden="true" />CSV</button>
            <button type="button" onClick={() => exporter("xlsx")} disabled={colonnes.length === 0}><FileSpreadsheet aria-hidden="true" />Excel</button>
          </div>
        </div>

        {colonnes.length === 0 && charge ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">{base === "USD" && devises.length > 0 ? "Aucune devise autre que le dollar : ajoutez-en une pour saisir ses cours par rapport au dollar." : "Aucune devise. Ajoutez-en une pour saisir ses cours."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="cours-table">
              <thead>
                <tr>
                  <th scope="col" className="cours-table__devise">Devise</th>
                  {MOIS.map((nom, i) => (
                    <th key={nom} scope="col" className={cn(i + 1 === moisCourant && "is-courant")}>
                      {nom.slice(0, 3)}
                    </th>
                  ))}
                  <th scope="col" className="cours-table__moy">Moy. {annee}</th>
                </tr>
              </thead>
              <tbody>
                {colonnes.map((d) => {
                  const nbMois = cours.filter((c) => c.devise === d.code && c.annee === annee).length;
                  const moy = moyenneAnnee(cours, d.code, annee);
                  const moyAvant = moyenneAnnee(cours, d.code, annee - 1);
                  const evolution = moy !== undefined && moyAvant ? Math.round(((moy - moyAvant) / moyAvant) * 1000) / 10 : null;
                  return (
                  <tr key={d.code} className={cn(nbMois === 0 && "is-vide")}>
                    <th scope="row" className="cours-table__devise">
                      <span className="cours-devise">
                        <span className="cours-devise__code" aria-hidden="true">{d.code}</span>
                        <span className="min-w-0 flex-1">
                          <b title={d.libelle}>{d.code}{d.unite > 1 && <small> (pour {d.unite})</small>}</b>
                          {d.libelle && <span className="cours-devise__libelle">{d.libelle}</span>}
                          <span className="cours-devise__progres">
                            <i aria-hidden="true"><i style={{ width: `${(nbMois / 12) * 100}%` }} /></i>
                            {nbMois}/12 mois
                          </span>
                        </span>
                        {peutModifier && (
                          <button type="button" aria-label={`Supprimer la devise ${d.code}`} onClick={() => setASupprimer(d.code)} className="cours-devise__suppr">
                            <Trash2 aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    </th>
                    {MOIS.map((nom, i) => {
                      const k = cle(d.code, i + 1);
                      const v = saisie[k] ?? "";
                      const invalide = lire(v) === "invalide";
                      return (
                        <td key={nom} className={cn(i + 1 === moisCourant && "is-courant")}>
                          <Input
                            inputMode="decimal"
                            aria-label={`${d.code} ${nom} ${annee}`}
                            aria-invalid={invalide || undefined}
                            title={peutModifier ? `Cliquer pour modifier ${d.code} (${nom} ${annee})` : undefined}
                            className={cn("cours-cellule", invalide && "is-invalide", v !== texte(enregistres.get(k)) && !invalide && "is-modifie")}
                            value={v}
                            readOnly={!peutModifier}
                            placeholder="—"
                            onChange={(e) => setSaisie((s) => ({ ...s, [k]: e.target.value }))}
                          />
                        </td>
                      );
                    })}
                    <td className="cours-table__moy">
                      <b>{texte(moy) || "—"}</b>
                      {evolution !== null && (
                        <span className={cn("cours-evolution", evolution < 0 && "is-baisse")} title={`Par rapport à la moyenne ${annee - 1}`}>
                          {evolution < 0 ? <TrendingDown aria-hidden="true" /> : <TrendingUp aria-hidden="true" />}
                          {evolution > 0 ? "+" : ""}{String(evolution).replace(".", ",")} %
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="cours-pied">
          <p>
            <Info aria-hidden="true" />
            {base === "TND"
              ? "Cours en dinars (TND) pour 1 unité de devise (pour 1000 yens, indiquez « 1000 » comme unité de la devise). Un mois laissé vide n'a pas de cours proposé."
              : "Cours en dollars (USD) pour 1 unité de devise : proposé dans les factures du stock avant le cours calculé d'après les cours en dinars. Un mois laissé vide n'a pas de cours saisi."}
            {peutModifier && " Cliquez directement sur une cellule pour la modifier."}
          </p>
          <div className="flex items-center gap-3">
            {peutModifier && modifies.l.length > 0 && (
              <span role="status" className="text-xs font-medium text-warning">
                {modifies.l.length} modification{modifies.l.length > 1 ? "s" : ""} non enregistrée{modifies.l.length > 1 ? "s" : ""}
              </span>
            )}
            {peutModifier && <Button variant="outline" className="cours-enregistrer" disabled={modifies.l.length === 0 || modifies.invalide || enregistrement} onClick={() => void enregistrer()}>
              <Check className="size-4" />
              {enregistrement ? "Enregistrement…" : `Enregistrer ${annee}`}
            </Button>}
          </div>
        </div>
      </section>

      <DialogDevise open={nouvelle} onOpenChange={setNouvelle} existantes={devises.map((d) => d.code)} onAjouter={addDevise} />
      <DialogColler
        open={coller}
        onOpenChange={setColler}
        devises={colonnes.map((d) => d.code)}
        onImporter={async (liste) => {
          const parAnnee = new Map<number, { devise: string; mois: number; cours: number | null }[]>();
          for (const c of liste) parAnnee.set(c.annee, [...(parAnnee.get(c.annee) ?? []), { devise: c.devise, mois: c.mois, cours: c.cours }]);
          for (const [a, valeurs] of parAnnee) await saveAnnee(a, valeurs, base);
          const premiere = [...parAnnee.keys()].sort()[0];
          if (premiere) setAnnee(premiere);
          toast.success(`${liste.length} cours importés`);
        }}
      />
      <ConfirmDialog
        open={aSupprimer !== null}
        onOpenChange={(o) => !o && setASupprimer(null)}
        title={`Supprimer la devise ${aSupprimer ?? ""} ?`}
        description="Tous ses cours (toutes les années) seront supprimés. Les factures déjà enregistrées gardent leur cours."
        confirmLabel="Supprimer"
        onConfirm={async () => {
          if (aSupprimer) await removeDevise(aSupprimer);
          setASupprimer(null);
        }}
      />
    </div>
  );
}

function DialogDevise({
  open,
  onOpenChange,
  existantes,
  onAjouter,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  existantes: string[];
  onAjouter: (d: { code: string; libelle: string; unite: number }) => Promise<void>;
}) {
  const [choix, setChoix] = useState("");
  const [code, setCode] = useState("");
  const [libelle, setLibelle] = useState("");
  const [unite, setUnite] = useState("1");
  const [occupe, setOccupe] = useState(false);
  const proposees = DEVISES_CONNUES.filter((d) => !existantes.includes(d.code));
  /** Une devise choisie dans la liste remplit son code, son libellé et son unité (modifiables ensuite). */
  const choisir = (v: string) => {
    setChoix(v);
    const d = DEVISES_CONNUES.find((x) => x.code === v);
    setCode(d?.code ?? "");
    setLibelle(d?.libelle ?? "");
    setUnite(String(d?.unite ?? 1));
  };
  useEffect(() => {
    if (open) {
      setChoix("");
      setCode("");
      setLibelle("");
      setUnite("1");
    }
  }, [open]);
  const c = code.trim().toUpperCase();
  const erreur = c && !/^[A-Z]{3}$/.test(c) ? "Code sur 3 lettres (ex. CHF)." : existantes.includes(c) ? `${c} existe déjà.` : c === "TND" ? "Le dinar est la monnaie de référence." : "";
  const u = Number(unite);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
        <DialogHeader>
          <DialogTitle>Ajouter une devise</DialogTitle>
          <DialogDescription>Elle apparaît comme une colonne de plus pour toutes les années.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <label className="block space-y-1 text-sm font-medium">
            Code
            <select
              value={choix}
              onChange={(e) => choisir(e.target.value)}
              autoFocus
              className="flex h-10 w-full rounded-lg border border-input bg-card px-3 py-1 text-sm focus-visible:outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20"
            >
              <option value="" disabled>
                Choisir une devise
              </option>
              {proposees.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.code}, {d.libelle}
                </option>
              ))}
              <option value={AUTRE_CODE}>Autre code…</option>
            </select>
          </label>
          {choix === AUTRE_CODE && (
            <label className="block space-y-1 text-sm font-medium">
              Autre code (3 lettres)
              <Input value={code} onChange={(e) => setCode(e.target.value)} maxLength={3} placeholder="XOF" autoFocus />
            </label>
          )}
          <label className="block space-y-1 text-sm font-medium">
            Libellé
            <Input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Franc suisse" />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            Unité de cotation
            <Input value={unite} onChange={(e) => setUnite(e.target.value)} inputMode="numeric" />
            <span className="block text-xs font-normal text-muted-foreground">1 pour la plupart des devises, 1000 pour le yen japonais.</span>
          </label>
          {erreur && (
            <p role="alert" className="text-xs text-destructive">
              {erreur}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            variant="ledger"
            disabled={!c || Boolean(erreur) || !Number.isInteger(u) || u < 1 || occupe}
            onClick={async () => {
              setOccupe(true);
              try {
                await onAjouter({ code: c, libelle: libelle.trim(), unite: u });
                toast.success(`Devise ${c} ajoutée`);
                onOpenChange(false);
              } catch {
                // déjà signalé
              } finally {
                setOccupe(false);
              }
            }}
          >
            Ajouter
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogColler({
  open,
  onOpenChange,
  devises,
  onImporter,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  devises: string[];
  onImporter: (liste: { devise: string; annee: number; mois: number; cours: number }[]) => Promise<void>;
}) {
  const [texteColle, setTexteColle] = useState("");
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    if (open) setTexteColle("");
  }, [open]);
  const lu = useMemo(() => lireCoursCollés(texteColle, devises), [texteColle, devises]);
  const inconnues = lu.devises.filter((d) => !devises.includes(d));
  const importables = lu.cours.filter((c) => devises.includes(c.devise));
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl">
        <DialogHeader>
          <DialogTitle>Coller un tableau de cours</DialogTitle>
          <DialogDescription>
            Copiez le tableau mensuel (en-têtes des devises, puis une ligne par date « 31/01/2025 », valeurs dans l'ordre des colonnes) et collez-le ici.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          rows={9}
          value={texteColle}
          onChange={(e) => setTexteColle(e.target.value)}
          aria-label="Tableau de cours à coller"
          placeholder={"Dollar des USA (USD) Unité:1\tLivre Sterling (GBP) Unité:1\tEURO (EUR) Unité:1\n31/01/2025\t3,2000\t3,9556\t3,3167"}
          className="font-mono text-xs"
        />
        {texteColle.trim() && (
          <div className="space-y-1 text-sm" role="status">
            <p>
              <strong>{importables.length}</strong> cours lus pour {lu.devises.filter((d) => devises.includes(d)).join(", ") || "aucune devise reconnue"}.
              {lu.ignorees > 0 && <span className="text-muted-foreground"> {lu.ignorees} ligne(s) ignorée(s).</span>}
            </p>
            {inconnues.length > 0 && <p className="text-warning">Devise(s) à ajouter d'abord : {inconnues.join(", ")}.</p>}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button
            variant="ledger"
            disabled={importables.length === 0 || occupe}
            onClick={async () => {
              setOccupe(true);
              try {
                await onImporter(importables);
                onOpenChange(false);
              } catch {
                // déjà signalé
              } finally {
                setOccupe(false);
              }
            }}
          >
            {occupe ? "Import…" : `Importer ${importables.length} cours`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
