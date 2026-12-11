import { useMemo, useState } from "react";
import { ArrowRight, Check, ChevronDown, X } from "lucide-react";
import { apercuColonnes, ROLES_COLONNES, type ColonnesChoisies, type PdfTextItem, type RoleColonne } from "@/lib/pdfToTables";
import { MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";

const CLE = (n: number) => `conversion:colonnes:${n}`;

/** Rôle probable d'une colonne d'après son intitulé. */
export function devinerRole(entete: string): RoleColonne {
  const t = entete.toLowerCase();
  if (/^date|jour/.test(t)) return "date";
  if (/libell|op[ée]ration|d[ée]sign|d[ée]tail|description|intitul/.test(t)) return "libelle";
  if (/d[ée]bit|sortie|retrait|withdraw/.test(t)) return "debit";
  if (/cr[ée]dit|entr[ée]e|versement|deposit/.test(t)) return "credit";
  if (/solde|total|balance/.test(t)) return "solde";
  if (/r[ée]f/.test(t)) return "reference";
  return "";
}

function dernierChoix(n: number): RoleColonne[] | null {
  try {
    const brut = window.localStorage.getItem(CLE(n));
    const roles = brut ? (JSON.parse(brut) as RoleColonne[]) : null;
    return Array.isArray(roles) && roles.length === n ? roles : null;
  } catch {
    return null;
  }
}

const nomRole = (r: RoleColonne) => ROLES_COLONNES.find((x) => x.valeur === r)?.nom ?? "Ignorer";

/**
 * Les colonnes d'un relevé dont l'en-tête n'est pas reconnu, indiquées dans la fiche même : on dit ce que contient chaque colonne,
 * le choix vaut pour toutes les pages et il est retenu pour le prochain relevé de même forme.
 */
export function Colonnes({ pages, onValider, onFermer }: { pages: PdfTextItem[][]; onValider: (choix: ColonnesChoisies) => void; onFermer: () => void }) {
  const apercu = useMemo(() => apercuColonnes(pages), [pages]);
  const [roles, setRoles] = useState<RoleColonne[]>(() => (apercu ? dernierChoix(apercu.bandes.length) ?? apercu.bandes.map((_, i) => devinerRole(apercu.exemple[0]?.[i] ?? "")) : []));
  const aDate = roles.includes("date");
  const aMontant = roles.includes("debit") || roles.includes("credit");

  function valider() {
    if (!apercu) return;
    try {
      window.localStorage.setItem(CLE(apercu.bandes.length), JSON.stringify(roles));
    } catch {
      // mémoire du navigateur indisponible : le choix vaut pour ce fichier seulement
    }
    onValider({ bandes: apercu.bandes, roles });
  }

  return (
    <section className="cv-colonnes" aria-label="Colonnes du relevé" onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onFermer())}>
      <header>
        <h4>Ce que contient chaque colonne</h4>
        <button type="button" className="efq-menu__bouton" aria-label="Fermer sans changer les colonnes" onClick={onFermer}>
          <X aria-hidden="true" />
        </button>
      </header>
      {!apercu ? (
        <p className="ef5-vide">Aucune ligne datée dans ce document : ce n'est pas un relevé qui se lit par colonnes.</p>
      ) : (
        <>
          <p className="efq-doux">Le choix vaut pour toutes les pages et sera repris pour le prochain relevé de même forme. Le contrôle des soldes dira ensuite si les montants tombent juste.</p>
          <div className="cv-defile">
            <table className="cv-table">
              <thead>
                <tr>
                  {apercu.bandes.map((_, i) => (
                    <th key={i} scope="col">
                      <MenuEtats
                        libelle={`Contenu de la colonne ${i + 1}`}
                        texte={nomRole(roles[i] ?? "")}
                        icone={ChevronDown}
                        inverse
                        choix={ROLES_COLONNES.map((r) => ({ libelle: r.nom, icone: roles[i] === r.valeur ? Check : ArrowRight, onChoisir: () => setRoles((x) => x.map((v, k) => (k === i ? r.valeur : v))) }))}
                      />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {apercu.exemple.map((ligne, n) => (
                  <tr key={n}>
                    {ligne.map((c, i) => (
                      <td key={i} title={c}>{c}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!aDate && <p className="cv-alerte is-rouge" role="alert">Indiquez la colonne des dates : elle repère les opérations.</p>}
          {aDate && !aMontant && <p className="cv-alerte is-rouge" role="alert">Indiquez au moins une colonne de débit ou de crédit.</p>}
        </>
      )}
      <footer>
        <button type="button" className="efq-b is-petit" onClick={onFermer}>Annuler</button>
        <button type="button" className="efq-b is-petit is-plein" disabled={!apercu || !aDate || !aMontant} onClick={valider}>
          <Check aria-hidden="true" />
          Lire avec ces colonnes
        </button>
      </footer>
    </section>
  );
}
