import { useEffect, useState } from "react";
import { Navigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ChevronDown, CircleAlert, FileText, Paperclip, Pencil, Receipt, Search, Send, Trash2, Upload, Users, Wrench } from "lucide-react";
import { SignatureLedgerBanner } from "@/components/ledger/SignatureLedgerBanner";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePermissions } from "@/hooks/usePermissions";
import { useChoisirSociete } from "@/hooks/useSocieteActive";
import { downloadDataUrl } from "@/lib/file";
import { buildEtatClientPdf } from "@/lib/honoraires/etatClientPdf";
import { cn } from "@/lib/utils";
import { useSocieteById } from "@/store/data";
import { useHonoraires, type HonoraireLigneInput } from "@/store/honoraires";
import { HONORAIRE_TYPE_LABELS, type HonoraireLigne } from "@/types";
import { HonoraireImportDialog } from "./HonoraireImportDialog";
import { HonoraireLigneFormSheet } from "./HonoraireLigneFormSheet";
import { HonoraireMessageDialog } from "./HonoraireMessageDialog";
import { HonoraireRecapCard } from "./HonoraireRecapCard";

/** Registre des déclarations : en-têtes sur fond crème, cellules aérées. */
const thReg = "whitespace-nowrap px-4 py-3 align-middle text-[11px] font-bold uppercase leading-none tracking-[0.1em] text-muted-foreground";
const tdReg = "px-4 py-3 align-middle tabular-nums";
/** Boutons « Importer » et « Outils » de la barre du registre. */
const outil = "inline-flex h-11 items-center gap-2 rounded-xl border border-accent/45 bg-card px-4 text-[14px] font-semibold text-primary transition-colors hover:bg-accent/[0.06]";

const PERIODICITE: Partial<Record<HonoraireLigne["type"], string>> = { mensuelle: "Mensuel", trimestrielle: "Trimestriel", annuelle: "Annuel" };

/** Périodicité du client, déduite de ses déclarations : le type (mensuelle, trimestrielle, annuelle) le plus fréquent. */
function periodiciteDeclarations(list: HonoraireLigne[]): string | null {
  const compte = new Map<string, number>();
  for (const l of list) if (PERIODICITE[l.type]) compte.set(l.type, (compte.get(l.type) ?? 0) + 1);
  const top = [...compte.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? PERIODICITE[top[0] as HonoraireLigne["type"]] ?? null : null;
}

const fmt = (n: number) =>
  n.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export function HonorairesSocietePage() {
  const { societeId = "" } = useParams();
  const societe = useSocieteById(societeId);
  // Le responsable de société consulte sa propre société en lecture seule
  // (télécharger les pièces jointes, rien d'autre) ; l'admin gère tout.
  const { isAdmin, isResponsableSociete, societeIds } = usePermissions();
  const readOnly = !isAdmin;
  const choisirSociete = useChoisirSociete();

  const list = useHonoraires((s) => s.list);
  const loading = useHonoraires((s) => s.loading);
  const fetchList = useHonoraires((s) => s.fetchList);
  const clear = useHonoraires((s) => s.clear);
  const create = useHonoraires((s) => s.create);
  const update = useHonoraires((s) => s.update);
  const remove = useHonoraires((s) => s.remove);
  const fetchPiece = useHonoraires((s) => s.fetchPiece);

  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [messageOpen, setMessageOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [editing, setEditing] = useState<HonoraireLigne | null>(null);
  const [toDelete, setToDelete] = useState<HonoraireLigne | null>(null);
  const [recherche, setRecherche] = useState("");
  const [soldeSeul, setSoldeSeul] = useState(false);

  useEffect(() => {
    fetchList(societeId);
    return () => clear();
  }, [societeId, fetchList, clear]);

  const avecSolde = list.filter((l) => l.solde > 0.01).length;

  const q = recherche.trim().toLowerCase();
  const visibles = (!q
    ? list
    : list.filter((l) =>
        [HONORAIRE_TYPE_LABELS[l.type], l.libelle, l.cnss, l.numQuittance].some((v) => (v || "").toLowerCase().includes(q)),
      )
  ).filter((l) => !soldeSeul || l.solde > 0.01);

  async function downloadPdf() {
    setPdfBusy(true);
    try {
      const { doc, fileName } = await buildEtatClientPdf(list, societe?.raisonSociale ?? "Société");
      doc.save(fileName);
    } catch {
      toast.error("PDF impossible");
    } finally {
      setPdfBusy(false);
    }
  }

  async function openPiece(l: HonoraireLigne) {
    const { nom, dataUrl } = await fetchPiece(l.id);
    downloadDataUrl(dataUrl, nom || "piece");
  }

  // Attend la réponse du serveur : le message de succès n'apparaît (et le
  // formulaire ne se ferme) que si la ligne — pièce jointe comprise — est bien
  // enregistrée ; sinon l'erreur du store s'affiche et la saisie est conservée.
  async function handleSubmit(data: HonoraireLigneInput) {
    if (editing) {
      await update(editing.id, data);
      toast.success("Ligne modifiée");
    } else {
      await create(data);
      toast.success("Ligne ajoutée");
    }
  }

  // Un responsable ne consulte que SA société (le serveur refuse aussi le reste).
  if (isResponsableSociete && !(societeIds ?? []).includes(societeId)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="honoraires-page entete-module">
      <SignatureLedgerBanner
        presentation="cartes"
        icon={Receipt}
        className="mb-0 sm:mb-2"
        eyebrow="Comptabilité · Financial Ledger"
        title={societe?.raisonSociale ?? "Société"}
        eyebrowSuite={[societe?.code, societe?.tva ? `MF ${societe.tva}` : "", periodiciteDeclarations(list)].filter(Boolean).join(" · ") || undefined}
        description="Déclarations traitées, honoraires et règlements — le solde cumule les honoraires et montants déclarés, réduit par chaque règlement."
        metrics={[
          { label: "Déclarations", value: list.length, icon: FileText },
          { label: "Avec solde dû", value: avecSolde, icon: CircleAlert, tone: "warning" },
        ]}
        action={readOnly ? undefined : { label: "Nouvelle ligne", onClick: () => { setEditing(null); setFormOpen(true); } }}
      />

      <HonoraireRecapCard list={list} />

      <section className="mt-3 overflow-hidden rounded-2xl border border-primary/10 bg-card shadow-[0_1px_2px_hsl(var(--primary)/0.04)]">
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-4">
          <div className="relative min-w-[14rem] flex-1 sm:max-w-[25rem]">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              data-tour="honoraires-search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher (type, libellé, CNSS, quittance)…"
              aria-label="Rechercher dans l'état client"
              className="h-11 w-full rounded-xl border border-accent/40 bg-card pl-10 pr-3.5 text-[14.5px] outline-none placeholder:text-muted-foreground/70 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_hsl(var(--accent)/0.2)]"
            />
          </div>
          <label className={cn("flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-accent/40 px-4 text-[14.5px] text-primary transition-colors hover:bg-accent/[0.05]", soldeSeul && "border-accent bg-accent/[0.06]")}>
            <Checkbox checked={soldeSeul} onCheckedChange={(c) => setSoldeSeul(Boolean(c))} className="size-5 rounded-md border-accent/60" />
            Avec solde dû seulement
          </label>
          {!readOnly && (
            <div className="ml-auto flex items-center gap-2.5">
              <button type="button" onClick={() => setImportOpen(true)} className={outil}>
                <Upload className="size-4 text-accent" aria-hidden="true" />
                Importer
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className={cn(outil, "border-primary/15")}>
                    <Wrench className="size-4 text-primary/70" aria-hidden="true" />
                    Outils
                    <ChevronDown className="size-4 opacity-60" aria-hidden="true" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => choisirSociete(null)}>
                    <Users className="h-4 w-4" /> Récapitulatif de tous les clients
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={downloadPdf} disabled={pdfBusy || list.length === 0}>
                    <FileText className="h-4 w-4" /> {pdfBusy ? "PDF…" : "Enregistrer PDF"}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setMessageOpen(true)} disabled={list.length === 0}>
                    <Send className="h-4 w-4" /> Envoyer au responsable
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-4 border-y border-primary/[0.08] bg-[#FBF8F1] px-5 py-3">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="h-4 w-1 shrink-0 rounded-full bg-accent" aria-hidden="true" />
            <h2 className="shrink-0 text-[11.5px] font-extrabold uppercase tracking-[0.1em] text-primary">Registre des déclarations</h2>
            <p className="hidden truncate text-[13px] text-muted-foreground md:block">Honoraires et règlements</p>
          </div>
          <span className="shrink-0 whitespace-nowrap text-[13px] tabular-nums text-muted-foreground">
            {visibles.length} ligne{visibles.length === 1 ? "" : "s"} visible{visibles.length === 1 ? "" : "s"}
          </span>
        </div>

        {visibles.length === 0 ? (
          <div className="px-5 py-5">
            <div className="flex items-start gap-3 text-sm">
              <Receipt className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="font-medium text-foreground">{loading ? "Chargement…" : list.length === 0 ? "Aucune ligne" : "Aucun résultat"}</p>
                <p className="text-muted-foreground">
                  {list.length > 0
                    ? "Aucune ligne ne correspond à ce filtre."
                    : readOnly
                      ? "Aucune déclaration enregistrée pour votre société pour le moment."
                      : "Ajoutez une déclaration traitée pour cette société (CNSS, acompte, IS, mensuelle…)."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div data-tour="honoraires-register" className="overflow-x-auto">
            <table className="w-full min-w-[64rem] border-collapse text-[13.5px]">
              <thead>
                <tr className="border-b border-primary/[0.08] bg-[#FAF6EC]">
                  <th className={cn(thReg, "pl-5 text-left")}>Type</th>
                  <th className={cn(thReg, "text-left")}>Libellé</th>
                  <th className={cn(thReg, "text-left")}>CNSS</th>
                  <th className={cn(thReg, "text-left")}>N° quittance</th>
                  <th className={cn(thReg, "text-right")}>Mt déclaration</th>
                  <th className={cn(thReg, "text-right")}>Honoraire</th>
                  <th className={cn(thReg, "text-right")}>Total</th>
                  <th className={cn(thReg, "text-right")}>Règlt</th>
                  <th className={cn(thReg, "text-right")}>Solde cumulé</th>
                  <th className={cn(thReg, "text-left")}>Pièce jointe</th>
                  {!readOnly && <th className={cn(thReg, "pr-5 text-right")}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visibles.map((l) => (
                  <tr key={l.id} className="border-b border-primary/[0.07] transition-colors last:border-b-0 hover:bg-[#FAFBFD]">
                    <td className={cn(tdReg, "pl-5 text-muted-foreground")}>{HONORAIRE_TYPE_LABELS[l.type]}</td>
                    <td className={cn(tdReg, "max-w-[20rem] font-semibold text-primary")}>
                      <span className="line-clamp-2">{l.libelle || "—"}</span>
                    </td>
                    <td className={cn(tdReg, "whitespace-nowrap text-muted-foreground")}>{l.cnss || "—"}</td>
                    <td className={cn(tdReg, "whitespace-nowrap text-muted-foreground")}>{l.numQuittance || "—"}</td>
                    <td className={cn(tdReg, "text-right")}>{fmt(l.montantDeclaration)}</td>
                    <td className={cn(tdReg, "text-right")}>{fmt(l.honoraire)}</td>
                    <td className={cn(tdReg, "text-right")}>{fmt(l.total)}</td>
                    <td className={cn(tdReg, "text-right")}>{l.reglement ? fmt(l.reglement) : "—"}</td>
                    <td className={cn(tdReg, "text-right font-bold", l.solde > 0.0005 ? "text-[#DC2626]" : "text-[#15803D]")}>{fmt(l.solde)}</td>
                    <td className={tdReg}>
                      {l.aPiece ? (
                        <button
                          type="button"
                          title={`Télécharger : ${l.pieceNom}`}
                          onClick={() => openPiece(l)}
                          className="inline-flex max-w-[180px] items-center gap-1.5 text-[13px] text-primary underline-offset-2 hover:underline"
                        >
                          <Paperclip className="size-4 shrink-0 text-accent" aria-hidden="true" />
                          <span className="truncate">{l.pieceNom || "Pièce jointe"}</span>
                        </button>
                      ) : readOnly ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(l);
                            setFormOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground/80 hover:text-primary"
                          aria-label={`Joindre une pièce à ${l.libelle || "cette ligne"}`}
                        >
                          <Paperclip className="size-4 shrink-0" aria-hidden="true" />
                          Joindre
                        </button>
                      )}
                    </td>
                    {!readOnly && (
                      <td className={cn(tdReg, "pr-5")}>
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(l);
                              setFormOpen(true);
                            }}
                            aria-label="Modifier la ligne"
                            className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setToDelete(l)}
                            aria-label="Supprimer la ligne"
                            className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!readOnly && (
        <>
          <HonoraireImportDialog
            open={importOpen}
            onOpenChange={setImportOpen}
            societeId={societeId}
          />

          <HonoraireMessageDialog
            open={messageOpen}
            onOpenChange={setMessageOpen}
            societeId={societeId}
            societeNom={societe?.raisonSociale ?? "Société"}
            list={list}
          />

          <HonoraireLigneFormSheet
            open={formOpen}
            onOpenChange={(o) => {
              setFormOpen(o);
              if (!o) setEditing(null);
            }}
            societeId={societeId}
            ligne={editing}
            onSubmit={handleSubmit}
            societeNom={societe?.raisonSociale}
            societeCode={societe?.code}
          />

          <ConfirmDialog
            open={Boolean(toDelete)}
            onOpenChange={(o) => !o && setToDelete(null)}
            title="Supprimer cette ligne ?"
            description="Cette ligne du compte honoraires sera définitivement supprimée."
            confirmLabel="Supprimer"
            onConfirm={() => {
              if (toDelete) remove(toDelete.id);
              setToDelete(null);
            }}
          />
        </>
      )}
    </div>
  );
}
