import { useId, useRef, useState } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { COLLECTE_TABS, TAB_BY_KEY } from "@/lib/collecte/tabs";
import { cn } from "@/lib/utils";
import { CollecteTableSelection } from "./CollecteTableSelection";

interface Props {
  demandes: string[];
  /** Ajout atomique de tous les tableaux sélectionnés. */
  onAjouter: (keys: string[]) => Promise<void>;
}

export function TableauxNonDemandes({ demandes, onAjouter }: Props) {
  const [saving, setSaving] = useState(false);
  const busyRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [error, setError] = useState(false);
  const available = COLLECTE_TABS.filter((table) => !demandes.includes(table.key)).map((table) => table.key);
  const selection = selected.filter((key) => available.includes(key));

  function changeOpen(next: boolean) {
    if (busyRef.current) return;
    setOpen(next);
    setSelected([]);
    setError(false);
  }

  async function ajouter() {
    if (busyRef.current || selection.length === 0) return;
    busyRef.current = true;
    setSaving(true);
    setError(false);
    try {
      await onAjouter(selection);
      setOpen(false);
      setSelected([]);
    } catch {
      setError(true);
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  if (available.length === 0) return null;

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="icon" aria-label="Ajouter des tableaux" title={`Ajouter des tableaux (${available.length} disponibles)`} className="size-11 shrink-0 sm:size-9 lg:w-auto lg:px-2 lg:text-xs">
          <Plus className="size-4" aria-hidden="true" /><span className="hidden lg:inline">Ajouter des tableaux</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="flex max-h-[90dvh] w-[calc(100vw-2rem)] max-w-3xl flex-col gap-0 overflow-hidden rounded-xl p-0">
        <DialogHeader className="shrink-0 border-b border-border px-5 py-4 pr-12 sm:px-6">
          <DialogTitle>Ajouter des tableaux</DialogTitle>
          <DialogDescription>Sélectionnez les tableaux à ajouter à cette collecte.</DialogDescription>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          <CollecteTableSelection label="Tableaux à ajouter" selected={selection} available={available} disabled={saving} onChange={setSelected} />
        </div>
        <div className="shrink-0 space-y-2 border-t border-border px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] sm:px-6">
          {error && <p role="alert" className="text-xs text-destructive">Ajout impossible. Votre sélection est conservée ; réessayez.</p>}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="ghost" className="min-h-11 px-4" disabled={saving} onClick={() => changeOpen(false)}>Annuler</Button>
            <Button type="button" variant="ledger" className="min-h-11 px-5" disabled={saving || selection.length === 0} aria-busy={saving} onClick={() => void ajouter()}>
              {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
              {saving ? "Ajout…" : `Ajouter (${selection.length})`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Ajout rapide d'un seul tableau (maquette) : on tape son nom, on le choisit dans la liste, puis « Ajouter au dossier ». */
export function AjoutTableauRapide({ demandes, onAjouter }: Props) {
  const listeId = useId();
  const [texte, setTexte] = useState("");
  const [choisi, setChoisi] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  const disponibles = COLLECTE_TABS.filter((table) => !demandes.includes(table.key));
  const recherche = texte.trim().toLocaleLowerCase("fr");
  const proposes = disponibles.filter((table) => !recherche || table.label.toLocaleLowerCase("fr").includes(recherche)).slice(0, 8);

  if (disponibles.length === 0) return null;

  function choisir(key: string) {
    setChoisi(key);
    setTexte(TAB_BY_KEY[key]?.label ?? key);
    setOuvert(false);
    setError(false);
  }

  async function ajouter() {
    if (!choisi || saving) return;
    setSaving(true);
    setError(false);
    try {
      await onAjouter([choisi]);
      setChoisi(null);
      setTexte("");
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="px-4 py-4 lg:px-6">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-1 basis-64">
          <input
            role="combobox"
            aria-expanded={ouvert && proposes.length > 0}
            aria-controls={listeId}
            aria-autocomplete="list"
            aria-label="Ajouter un tableau complémentaire"
            placeholder="Ajouter un tableau complémentaire (ex. État des chèques émis)…"
            value={texte}
            disabled={saving}
            onChange={(e) => {
              setTexte(e.target.value);
              setChoisi(null);
              setOuvert(true);
              setActif(0);
            }}
            onFocus={() => setOuvert(true)}
            onBlur={() => setOuvert(false)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setOuvert(true);
                setActif((i) => Math.min(i + 1, proposes.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActif((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                if (ouvert && proposes[actif]) choisir(proposes[actif].key);
                else void ajouter();
              } else if (e.key === "Escape") setOuvert(false);
            }}
            className="h-11 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 text-[14px] text-[#0D2142] placeholder:text-[#94A3B8] focus-visible:border-[#CBD5E1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
          />
          {ouvert && proposes.length > 0 && (
            <ul id={listeId} role="listbox" aria-label="Tableaux disponibles" className="absolute inset-x-0 bottom-full z-40 mb-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-1 shadow-[0_12px_30px_-12px_rgba(13,33,66,0.35)]">
              {proposes.map((table, i) => (
                <li
                  key={table.key}
                  role="option"
                  aria-selected={i === actif}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choisir(table.key);
                  }}
                  onMouseEnter={() => setActif(i)}
                  className={cn("cursor-pointer rounded-lg px-3 py-2 text-[13.5px] text-[#0D2142]", i === actif && "bg-[#F1F5F9]")}
                >
                  {table.label}
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          disabled={!choisi || saving}
          aria-busy={saving}
          onClick={() => void ajouter()}
          className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[#0D2142] px-5 text-[14px] font-bold text-white transition-colors hover:bg-[#0D2142]/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:bg-[#F1F5F9] disabled:text-[#94A3B8]"
        >
          {saving ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : <Plus className="size-4" aria-hidden="true" />}
          {saving ? "Ajout…" : "Ajouter au dossier"}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">Ajout impossible. Réessayez.</p>}
    </div>
  );
}
