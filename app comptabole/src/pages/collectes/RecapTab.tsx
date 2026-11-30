import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowRight, ArrowUpRight, Check, Plus, ChevronRight, Loader2, MessageSquareText, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusDot, type StatusTone } from "@/components/ledger/StatusDot";
import { Textarea } from "@/components/ui/textarea";
import { cn, formatRelative } from "@/lib/utils";
import { TAB_BY_KEY, sigleTableau } from "@/lib/collecte/tabs";
import { checklistRows } from "@/lib/collecte/checklist";
import { computeManques, ecartsDeRepartition, type Manque } from "@/lib/collecte/manques";
import { sectionRecapStatut } from "@/lib/collecte/recap";
import { SECTION_STATUT_LABELS, sectionStatut } from "@/lib/collecte/sections";
import { useCollectes } from "@/store/collectes";
import type { CollecteFull } from "@/types";

interface Props {
  collecte: CollecteFull;
  /** L'administrateur gère les demandes au client. */
  canManageRecap: boolean;
  isClient?: boolean;
  onNavigate: (onglet: string, target?: { ordre: number | null; col: string | null }) => void;
  /** Action posée à droite du titre (ex. « Relancer le client »). */
  actionEntete?: ReactNode;
  /** Contact de la société, rappelé sous la consigne. */
  societe?: { raisonSociale: string; email: string; telephone: string } | null;
  /** Enregistre la consigne affichée au client sur la collecte. */
  onSaveConsigne?: (consigne: string) => Promise<void>;
}

function DetailManques({ manques, titre, onOuvrir }: {
  manques: Manque[];
  titre: string;
  onOuvrir: (target?: { ordre: number | null; col: string | null }) => void;
}) {
  const vide = manques.some((manque) => manque.ordre === null);
  const parLigne = new Map<number, Manque[]>();
  for (const manque of manques) {
    if (manque.ordre === null) continue;
    parLigne.set(manque.ordre, [...(parLigne.get(manque.ordre) ?? []), manque]);
  }
  return (
    <div role="region" aria-label={`Détail de « ${titre} »`} className="space-y-3 border-t border-border bg-muted/20 px-4 py-3">
      <p className="text-xs font-semibold text-foreground">Ce que le client devra compléter</p>
      {vide ? (
        <p className="text-sm text-muted-foreground">Aucune ligne saisie : le client devra remplir ce tableau.</p>
      ) : (
        <ul className="max-h-60 divide-y divide-border/70 overflow-auto text-sm">
          {[...parLigne.entries()].map(([ordre, cases]) => (
            <li key={ordre} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1.5">
              <span className="w-16 shrink-0 text-xs font-semibold tabular-nums text-foreground">Ligne {ordre + 1}</span>
              <span className="flex min-w-0 flex-wrap gap-x-3 gap-y-1">
                {cases.map((manque) => (
                  <Button
                    key={manque.col}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-11 sm:min-h-9"
                    aria-label={`Ouvrir la ligne ${ordre + 1}, ${manque.ref.split(" · ")[1] ?? manque.col}, dans ${titre}`}
                    onClick={() => onOuvrir({ ordre, col: manque.col })}
                  >
                    {manque.ref.split(" · ")[1] ?? manque.col}
                  </Button>
                ))}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Button type="button" size="sm" variant="outline" className="min-h-11 sm:min-h-9" onClick={() => onOuvrir()}>
        Ouvrir le tableau<ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}

function EcartsRepartition({ ecarts }: { ecarts: string[] }) {
  if (ecarts.length === 0) return null;
  return (
    <ul className="mt-1 space-y-0.5">
      {ecarts.map((ecart) => (
        <li key={ecart} className="flex items-baseline gap-1.5 text-xs font-normal text-foreground">
          <span className="size-1.5 shrink-0 rounded-sm bg-warning" aria-hidden="true" />{ecart}
        </li>
      ))}
    </ul>
  );
}

export function RecapTab({ collecte, canManageRecap, isClient = false, onNavigate, actionEntete, societe, onSaveConsigne }: Props) {
  const [consigne, setConsigne] = useState(collecte.consigne ?? "");
  const [consigneEnvoi, setConsigneEnvoi] = useState(false);
  const sendRecapSection = useCollectes((s) => s.sendRecapSection);
  const closeRecapSection = useCollectes((s) => s.closeRecapSection);
  const addNote = useCollectes((s) => s.addNote);
  const [newNote, setNewNote] = useState("");
  const [busy, setBusy] = useState<{ onglet: string; action: "send" | "close" | "note" } | null>(null);
  const busyRef = useRef(false);
  const [ouvert, setOuvert] = useState<string | null>(null);
  const canMutate = canManageRecap && !isClient && collecte.statut !== "archive";
  const live = useMemo(() => computeManques(collecte), [collecte]);
  const label = (key: string) => TAB_BY_KEY[key]?.label ?? key;
  const notesLibres = collecte.notes.filter((note) => note.kind === "note" && note.onglet === "");
  const parTableau = useMemo(() => new Map(checklistRows(collecte).map((row) => [row.onglet, row])), [collecte]);

  // Chaque tableau garde sa demande indépendante ; aucun envoi global implicite.
  const rows = useMemo(() => collecte.onglets
    .filter((onglet) => !TAB_BY_KEY[onglet]?.cabinetSeul)
    .map((onglet) => ({
      onglet,
      count: live.filter((manque) => manque.onglet === onglet).length,
      statut: sectionRecapStatut(collecte, onglet),
      archive: collecte.statut === "archive" || sectionStatut(collecte, onglet) === "archive",
      vide: !collecte.lignes.some((ligne) => ligne.onglet === onglet),
      ecarts: ecartsDeRepartition(collecte, onglet, collecte.devise),
    }))
    // Un tableau sans aucune ligne n'est pas listé : il apparaît dès qu'il a au moins une ligne (ou s'il a déjà fait l'objet d'une demande).
    .filter((row) => !row.vide || row.statut !== "none"), [collecte, live]);
  type RecapRow = (typeof rows)[number];
  const aCompleter = (row: RecapRow) => row.count > 0 || row.ecarts.length > 0;
  const aTransmettre = rows.filter((row) => !row.archive && row.statut === "none" && aCompleter(row)).length;
  const enAttente = rows.filter((row) => !row.archive && row.statut === "envoye").length;
  const reponses = rows.filter((row) => !row.archive && row.statut === "repondu").length;

  async function agir(action: "send" | "close" | "note", row?: RecapRow) {
    if (!canMutate || busyRef.current || row?.archive) return;
    if (action === "send" && (!row || row.statut !== "none" || !aCompleter(row))) return;
    if (action === "close" && (!row || row.statut === "none")) return;
    if (action === "note" && !newNote.trim()) return;
    busyRef.current = true;
    setBusy({ onglet: row?.onglet ?? "", action });
    try {
      if (action === "send" && row) {
        await sendRecapSection(collecte.id, row.onglet, row.count);
        toast.success(`« ${label(row.onglet)} » transmis au client`);
      } else if (action === "close" && row) {
        await closeRecapSection(collecte.id, row.onglet);
        toast.success(`Demande « ${label(row.onglet)} » clôturée`);
      } else if (action === "note") {
        await addNote(collecte.id, "", newNote.trim());
        setNewNote("");
      }
    } catch {
      // Le store affiche l'erreur ; conserver le détail et la saisie permet de réessayer.
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const status = (row: RecapRow): { tone: StatusTone; label: string } => {
    if (row.archive) return { tone: "muted", label: "Archivé" };
    if (row.statut === "envoye") return { tone: "warning", label: "En attente du client" };
    if (row.statut === "repondu") return { tone: "success", label: "Réponse reçue" };
    return { tone: aCompleter(row) ? "primary" : "muted", label: aCompleter(row) ? "À transmettre" : "Aucune demande" };
  };
  const contenu = (row: RecapRow) => row.vide
    ? "Tableau à remplir"
    : row.count > 0 ? `${row.count} case${row.count === 1 ? "" : "s"}` : row.ecarts.length > 0 ? "Montant à vérifier" : "Aucune case manquante";
  const detail = (row: RecapRow) => (
    <DetailManques manques={live.filter((manque) => manque.onglet === row.onglet)} titre={label(row.onglet)} onOuvrir={(target) => onNavigate(row.onglet, target)} />
  );
  const actions = (row: RecapRow, mobile = false) => (
    <div className={cn("flex items-center gap-1.5", mobile ? "flex-wrap" : "flex-nowrap justify-end")}>
      {canMutate && !row.archive && row.statut === "none" && aCompleter(row) && (
        <Button type="button" size="sm" variant="ledger" className={cn("h-8 shrink-0 gap-1.5 px-2.5 text-[12.5px]", mobile && "min-h-11")} disabled={busy !== null}
          aria-label={`Transmettre au client : ${label(row.onglet)}`} onClick={() => void agir("send", row)}>
          {busy?.onglet === row.onglet && busy.action === "send" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Send aria-hidden="true" />}
          {busy?.onglet === row.onglet && busy.action === "send" ? "Transmission…" : "Transmettre"}
        </Button>
      )}
      {canMutate && !row.archive && row.statut !== "none" && (
        <Button type="button" size="sm" variant="outline" className={cn("h-8 shrink-0 gap-1.5 px-2.5 text-[12.5px]", mobile && "min-h-11")} disabled={busy !== null}
          aria-label={`Clôturer la demande : ${label(row.onglet)}`} onClick={() => void agir("close", row)}>
          {busy?.onglet === row.onglet && busy.action === "close" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
          {busy?.onglet === row.onglet && busy.action === "close" ? "Clôture…" : "Clôturer"}
        </Button>
      )}
      {row.count > 0 && (
        <Button type="button" size="sm" variant="outline" className={cn("h-8 shrink-0 gap-1.5 px-2.5 text-[12.5px]", mobile && "min-h-11")}
          aria-expanded={ouvert === row.onglet} aria-label={`${ouvert === row.onglet ? "Masquer" : "Voir"} le détail de ${label(row.onglet)}`}
          onClick={() => setOuvert(ouvert === row.onglet ? null : row.onglet)}>
          Détail<ChevronRight className={cn("transition-transform motion-reduce:transition-none", ouvert === row.onglet && "rotate-90")} aria-hidden="true" />
        </Button>
      )}
    </div>
  );
  const titre = (row: RecapRow) => (
    <button type="button" className="group inline-flex min-h-11 max-w-full min-w-0 items-center gap-2 text-left text-[13.5px] font-semibold leading-snug text-[#0D2142] hover:underline focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-9"
      aria-label={`Ouvrir le tableau ${label(row.onglet)}`} onClick={() => onNavigate(row.onglet)}>
      <span className="shrink-0 rounded-md bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[#475569]">{sigleTableau(row.onglet)}</span>
      <span className="min-w-0 break-words">{label(row.onglet)}</span><ArrowUpRight className="size-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#0D2142]" aria-hidden="true" />
    </button>
  );
  /** Contenu du tableau (lignes et total), puis ce qui reste à compléter. */
  const resume = (row: RecapRow) => {
    const ligne = parTableau.get(row.onglet);
    const nb = collecte.lignes.filter((l) => l.onglet === row.onglet).length;
    const total = ligne?.total;
    return (
      <span className="text-[13px] tabular-nums text-[#0D2142]">
        {nb === 0 ? "Aucune ligne" : `${nb} ligne${nb > 1 ? "s" : ""}`}
        {total != null && ` · ${total.toLocaleString("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} ${collecte.devise}`}
        {aCompleter(row) ? (
          <span className="ml-1.5 rounded-md bg-[#FFF8E6] px-1.5 py-0.5 text-[11.5px] font-semibold text-[#8A5A12]">{contenu(row)}</span>
        ) : (
          <span className="sr-only">{contenu(row)}</span>
        )}
      </span>
    );
  };
  /** État : la demande en cours au client, sinon l'état du tableau lui-même (validé, transmis…). */
  const etat = (row: RecapRow) => {
    const s = status(row);
    if (row.statut !== "none" || aCompleter(row) || row.archive) return s;
    const statut = sectionStatut(collecte, row.onglet);
    const ton: Record<string, StatusTone> = { valide: "success", transmis: "primary", a_corriger: "warning", brouillon: "muted", archive: "muted" };
    return { tone: ton[statut] ?? "muted", label: SECTION_STATUT_LABELS[statut] };
  };
  const ouvrir = (row: RecapRow) => (
    <button type="button" onClick={() => onNavigate(row.onglet)} aria-label={`Ouvrir « ${label(row.onglet)} »`}
      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 text-[12.5px] font-semibold text-[#0D2142] transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      Ouvrir <ArrowRight className="size-3.5 text-[#64748B]" aria-hidden="true" />
    </button>
  );

  if (isClient || !canManageRecap) return null;

  return (
    <div className="min-w-0 space-y-5 px-4 pb-6 pt-6 lg:px-6" data-tour="collecte-recap">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[22px] font-bold leading-tight tracking-[-0.02em] text-[#0D2142]">Récap</h2>
          <p className="mt-1 text-[14px] text-[#64748B]">{canMutate ? "Transmettez les tableaux à compléter en un clic, suivez les réponses et ajoutez vos consignes." : "Consultez les tableaux et les demandes de cette collecte archivée."}</p>
        </div>
        {actionEntete}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border border-[#E6EBF1] bg-white px-4 py-2.5 text-[13px] tabular-nums text-[#334155]" aria-label="Résumé des demandes">
        <span className="flex items-center gap-2"><Send className="size-4 text-[#64748B]" aria-hidden="true" /><strong className="font-bold text-[#0D2142]">{aTransmettre}</strong> à transmettre</span>
        <span className="flex items-center gap-2"><span className="size-2 rounded-full bg-[#F59E0B]" aria-hidden="true" /><strong className="font-bold text-[#0D2142]">{enAttente}</strong> en attente / à corriger</span>
        <span className="flex items-center gap-2"><Check className="size-4 text-[#10B981]" aria-hidden="true" /><strong className="font-bold text-[#0D2142]">{reponses}</strong> réponse{reponses === 1 ? "" : "s"} reçue{reponses === 1 ? "" : "s"}</span>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun tableau à transmettre : un tableau apparaît ici dès qu'il contient au moins une ligne.</p>
      ) : (
        <div className="overflow-hidden rounded-xl border border-[#E6EBF1] bg-white">
          <div className="hidden lg:block">
            <table className="w-full table-fixed text-sm">
              <thead className="border-b border-[#E6EBF1] bg-[#F8FAFC] text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#64748B]">
                <tr>
                  <th className="w-[30%] px-4 py-2.5 text-left font-bold">Tableau</th>
                  <th className="w-[25%] px-3 py-2.5 text-left font-bold">Contenu</th>
                  <th className="w-[17%] px-3 py-2.5 text-left font-bold">État de la demande</th>
                  <th className="w-[28%] px-4 py-2.5 text-right font-bold">Action rapide</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6]">
                {rows.map((row) => (
                  <Fragment key={row.onglet}>
                    <tr className="hover:bg-[#FBFCFD]">
                      <td className="px-4 py-1.5">{titre(row)}<EcartsRepartition ecarts={row.ecarts} /></td>
                      <td className="px-3 py-1.5">{resume(row)}</td>
                      <td className="px-3 py-1.5"><StatusDot className="text-[13px]" {...etat(row)} /></td>
                      <td className="px-4 py-1.5"><div className="flex flex-nowrap items-center justify-end gap-1.5">{actions(row)}{ouvrir(row)}</div></td>
                    </tr>
                    {ouvert === row.onglet && row.count > 0 && <tr><td colSpan={4} className="p-0">{detail(row)}</td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="divide-y divide-[#EEF2F6] lg:hidden">
            {rows.map((row) => (
              <div key={row.onglet}>
                <article className="min-w-0 space-y-3 px-4 py-3">
                  <div className="min-w-0">
                    <h3 className="text-sm">{titre(row)}</h3>
                    <EcartsRepartition ecarts={row.ecarts} />
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      {resume(row)}
                      <StatusDot className="text-xs" {...etat(row)} />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">{actions(row, true)}{ouvrir(row)}</div>
                </article>
                {ouvert === row.onglet && row.count > 0 && detail(row)}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-[#E6EBF1] bg-white p-5" aria-labelledby="recap-notes-title">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 id="recap-notes-title" className="flex items-center gap-2 text-[17px] font-bold text-[#0D2142]"><MessageSquareText className="size-[18px] text-[#B8862F]" aria-hidden="true" />Notes générales ({notesLibres.length})</h3>
          </div>
          <div className="space-y-3">
            {notesLibres.length === 0 && <p className="py-1 text-[14px] text-[#64748B]">Aucune note.</p>}
            {notesLibres.map((note) => (
              <div key={note.id} className="space-y-1.5 border-b border-[#EEF2F6] pb-3 last:border-b-0">
                <p className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="font-semibold text-primary">{note.auteurNom ? `${note.auteurNom} (${note.auteur === "admin" ? "Cabinet" : "Client"})` : note.auteur === "admin" ? "Cabinet" : "Client"}</span><span>{formatRelative(note.creeLe)}</span></p>
                <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{note.texte}</p>
              </div>
            ))}
            {canMutate && (
              <form className="min-w-0 space-y-3" aria-label="Ajouter une note générale" onSubmit={(event) => { event.preventDefault(); void agir("note"); }}>
                <Textarea value={newNote} disabled={busy !== null} className="min-h-24 resize-y rounded-xl border-[#E2E8F0] bg-white px-4 py-3 text-[13.5px] shadow-none" onChange={(event) => setNewNote(event.target.value)} placeholder="Ajouter une note générale interne…" aria-label="Nouvelle note générale" />
                <div className="flex justify-end">
                  <button type="submit" disabled={busy !== null || !newNote.trim()} aria-busy={busy?.action === "note"}
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#F2B95A] to-accent px-5 text-[13.5px] font-bold text-[#0D2142] transition-[filter] hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4">
                    {busy?.action === "note" ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Plus aria-hidden="true" />}Ajouter
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>

        <section className="space-y-3 rounded-xl border border-[#E6EBF1] bg-white p-5" aria-labelledby="recap-consigne-title">
          <h3 id="recap-consigne-title" className="text-[17px] font-bold text-[#0D2142]">Instruction visible par le client</h3>
          {canMutate && onSaveConsigne ? (
            <form className="space-y-3" onSubmit={(event) => {
              event.preventDefault();
              setConsigneEnvoi(true);
              void onSaveConsigne(consigne.trim()).catch(() => {}).finally(() => setConsigneEnvoi(false));
            }}>
              <Textarea value={consigne} disabled={consigneEnvoi} onChange={(event) => setConsigne(event.target.value)} aria-label="Consigne visible par le client"
                placeholder="Consigne affichée côté client (ex. Merci de joindre le relevé Attijari complet)…"
                className="min-h-24 resize-y rounded-xl border-[#E2E8F0] bg-white px-4 py-3 text-[13.5px] shadow-none" />
              <div className="flex justify-end">
                <button type="submit" disabled={consigneEnvoi || consigne.trim() === (collecte.consigne ?? "")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#0D2142] px-5 text-[13.5px] font-bold text-white transition-colors hover:bg-[#0D2142]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50">
                  {consigneEnvoi && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}Enregistrer la consigne
                </button>
              </div>
            </form>
          ) : (
            <p className="whitespace-pre-wrap text-[13.5px] text-[#334155]">{collecte.consigne || "Aucune consigne."}</p>
          )}
          {societe && (
            <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-x-4 gap-y-2 border-t border-[#EEF2F6] pt-3 text-[13px]">
              <dt className="text-[#64748B]">Société</dt><dd className="truncate font-semibold text-[#0D2142]">{societe.raisonSociale}</dd>
              <dt className="text-[#64748B]">Email</dt><dd className="truncate font-semibold text-[#0D2142]">{societe.email || "—"}</dd>
              <dt className="text-[#64748B]">Téléphone</dt><dd className="truncate font-semibold text-[#0D2142]">{societe.telephone || "—"}</dd>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
