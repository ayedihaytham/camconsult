import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Separator } from "@/components/ui/separator";
import {
  useSocietes,
  defaultPermissions,
  PERMISSION_LABELS,
} from "@/store/data";
import { employeNomComplet } from "@/data/employes";
import type { Employe, EmployePermissions, PermissionKey } from "@/types";

const PERMISSION_HINTS: Record<PermissionKey, string> = {
  consulterDossiers: "Lecture de l'arborescence documentaire",
  deposerFichiers: "Ajout de documents dans les dossiers",
  modifierSocietes: "Édition des informations clients",
  supprimer: "Suppression de dossiers et de fichiers",
  messagerie: "Échanges avec le responsable",
};

const PERMISSION_ORDER: PermissionKey[] = [
  "consulterDossiers",
  "deposerFichiers",
  "modifierSocietes",
  "supprimer",
  "messagerie",
];

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employe: Employe | null;
  /** Enregistre ; le volet ne se ferme qu'une fois l'enregistrement réussi (en cas d'échec, les choix sont conservés). */
  onSave: (
    employeId: string,
    societesAssignees: string[],
    permissions: EmployePermissions,
  ) => void | Promise<void>;
}

export function EmployeAccesSheet({ open, onOpenChange, employe, onSave }: Props) {
  const societes = useSocietes();
  const [assigned, setAssigned] = useState<string[]>([]);
  const [perms, setPerms] = useState<EmployePermissions>(
    defaultPermissions("Assistant"),
  );
  const [enregistrement, setEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    if (open && employe) {
      setAssigned(employe.societesAssignees);
      setPerms(employe.permissions ?? defaultPermissions(employe.type));
      setErreur(null);
    }
  }, [open, employe]);

  async function enregistrer() {
    if (!employe || enregistrement) return;
    setEnregistrement(true);
    setErreur(null);
    try {
      await onSave(employe.id, assigned, perms);
      toast.success("Accès mis à jour");
      onOpenChange(false);
    } catch (err) {
      setErreur(err instanceof Error && err.message ? err.message : "Les accès n'ont pas pu être enregistrés. Réessayez.");
    } finally {
      setEnregistrement(false);
    }
  }

  function toggle(id: string) {
    setAssigned((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));
  }

  const grantedCount = PERMISSION_ORDER.filter((k) => perms[k]).length;

  return (
    <Sheet open={open} onOpenChange={(o) => !enregistrement && onOpenChange(o)}>
      <SheetContent side="right" className="sm:max-w-md" aria-busy={enregistrement}>
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-muted-foreground" aria-hidden="true" />
            Gestion des accès
          </SheetTitle>
          <SheetDescription>
            {employe
              ? `Droits et périmètre de ${employeNomComplet(employe)}. Ces règles s'appliquent à la session du collaborateur.`
              : ""}
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-6">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Permissions
              </h3>
              <span className="text-xs font-medium tabular-nums text-foreground-soft">
                {grantedCount} / {PERMISSION_ORDER.length} accordées
              </span>
            </div>
            <div className="space-y-1">
              {PERMISSION_ORDER.map((key) => (
                <label
                  key={key}
                  className="flex cursor-pointer items-start gap-3 rounded-md p-2 transition-colors duration-rapide hover:bg-muted has-[:disabled]:cursor-not-allowed"
                >
                  <Checkbox
                    className="mt-0.5"
                    disabled={enregistrement}
                    checked={perms[key]}
                    onCheckedChange={(c) =>
                      setPerms((prev) => ({ ...prev, [key]: Boolean(c) }))
                    }
                  />
                  <span>
                    <span className="block text-sm font-medium text-foreground">
                      {PERMISSION_LABELS[key]}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {PERMISSION_HINTS[key]}
                    </span>
                  </span>
                </label>
              ))}
            </div>
            {employe && (
              <button
                type="button"
                disabled={enregistrement}
                onClick={() => setPerms(defaultPermissions(employe.type))}
                className="mt-2 rounded px-2 text-[12.5px] font-medium text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                Réinitialiser selon le rôle « {employe.type} »
              </button>
            )}
          </section>

          <Separator />

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Sociétés accessibles
              </h3>
              <span className="text-xs font-medium tabular-nums text-foreground-soft">
                {assigned.length} / {societes.length}
              </span>
            </div>
            <div className="max-h-[22rem] space-y-0.5 overflow-y-auto rounded-lg border border-border p-1.5">
              {societes.length === 0 && (
                <p className="px-2 py-1.5 text-sm text-muted-foreground">
                  Aucune société enregistrée.
                </p>
              )}
              {societes.map((s) => (
                <label
                  key={s.id}
                  className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 transition-colors duration-rapide hover:bg-muted"
                >
                  <Checkbox
                    disabled={enregistrement}
                    checked={assigned.includes(s.id)}
                    onCheckedChange={() => toggle(s.id)}
                  />
                  <span className="text-sm text-foreground">
                    {s.raisonSociale}
                  </span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">
                    {s.code}
                  </span>
                </label>
              ))}
            </div>
          </section>
        </SheetBody>

        <SheetFooter className="flex-wrap">
          {erreur && (
            <p role="alert" className="w-full rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive sm:order-first">
              {erreur}
            </p>
          )}
          <Button variant="outline" disabled={enregistrement} onClick={() => onOpenChange(false)}>
            Annuler
          </Button>
          <Button variant="ledger" className="gap-2" disabled={enregistrement || !employe} onClick={enregistrer}>
            {enregistrement && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {enregistrement ? "Enregistrement…" : "Enregistrer les accès"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
