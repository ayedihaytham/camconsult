import { useState } from "react";
import { Plus } from "lucide-react";
import { formatRelative } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import type { CollecteNote } from "@/types";

interface Props {
  collecteId: string;
  onglet: string;
  notes: CollecteNote[];
  canWrite: boolean; // admin ou client de société (pas le collaborateur)
}

/** Fil de notes d'un onglet (admin <-> client). */
export function OngletNotes({ collecteId, onglet, notes, canWrite }: Props) {
  const addNote = useCollectes((s) => s.addNote);
  const [text, setText] = useState("");
  const thread = notes.filter((n) => n.kind === "note" && n.onglet === onglet);

  return (
    <div className="mt-4 rounded-xl border border-border bg-muted px-4 py-4">
      <p className="mb-2 text-[12px] font-bold uppercase tracking-[0.04em] text-foreground-soft">
        Notes sur ce tableau ({thread.length})
      </p>
      <div className="space-y-1.5">
        {thread.length === 0 && (
          <p className="text-[13px] text-muted-foreground">
            Aucune note. {canWrite ? "" : "Seuls le cabinet et le client peuvent en ajouter."}
          </p>
        )}
        {thread.map((n) => (
          <div key={n.id} className="rounded-lg border border-border bg-white px-3 py-2">
            <p className="text-sm text-foreground">{n.texte}</p>
            <p className="text-[11px] text-muted-foreground">
              {n.auteurNom ? `${n.auteurNom} (${n.auteur === "admin" ? "Cabinet" : "Client"})` : n.auteur === "admin" ? "Cabinet" : "Client"} ·{" "}
              {formatRelative(n.creeLe)}
            </p>
          </div>
        ))}
      </div>
      {canWrite && (
        <div className="mt-3 flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center">
          <input
            className="h-9 w-full min-w-0 flex-1 rounded-lg border border-border bg-white px-3 text-[13px] text-primary placeholder:text-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Préciser ce qui manque ou ajouter une remarque…"
            aria-label="Préciser ce qui manque ou ajouter une remarque"
          />
          <button
            type="button"
            disabled={!text.trim()}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 self-end rounded-lg border border-border bg-white px-3 text-[13px] font-semibold text-primary transition-colors hover:border-accent hover:bg-accent/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-muted disabled:text-faint lg:self-auto"
            onClick={async () => {
              if (!text.trim()) return;
              await addNote(collecteId, onglet, text.trim());
              setText("");
            }}
          >
            <Plus className="size-3.5 text-accent-ink" aria-hidden="true" />
            Ajouter
          </button>
        </div>
      )}
    </div>
  );
}
