import { useEffect, useMemo, useState } from "react";
import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { toast } from "sonner";
import { Check, ChevronDown, Pencil, Search, Trash2 } from "lucide-react";
import { pluriel } from "@/lib/etatsFinanciers/cloture";
import { POSTE_OPTIONS } from "@/lib/etatsFinanciers/postes";
import { cn } from "@/lib/utils";
import { useBalances } from "@/store/balances";
import type { GrilleAffectatCode } from "@/types";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CarteSaisie, Champ, CoinEtats, Confirmer, MenuEtats } from "./pieces";

/*
 * Grille AFFECTAT (administration) : chaque code de balance renvoie à un poste des états financiers, pour tout le cabinet. Le libellé
 * s'enregistre en sortant du champ ; changer le poste d'un code déjà utilisé, renommer, fusionner ou retirer passent par une carte.
 */

const sansAccents = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr-FR");
const LIBELLE_POSTE = new Map(POSTE_OPTIONS.map((p) => [p.value, p.label]));
const GROUPES = [...new Set(POSTE_OPTIONS.map((p) => p.groupe))];
type Filtre = "tous" | "oui" | "non";
type Carte = { t: "poste"; code: GrilleAffectatCode; poste: string } | { t: "renommer"; code: GrilleAffectatCode } | { t: "retirer"; code: GrilleAffectatCode };

export default function GrillePage() {
  const codes = useBalances((s) => s.grilleCodes);
  const comptes = useBalances((s) => s.grilleComptes);
  const fetchGrille = useBalances((s) => s.fetchGrille);
  const updateCode = useBalances((s) => s.updateCode);
  const removeCode = useBalances((s) => s.removeCode);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState(false);
  const [q, setQ] = useState("");
  const [fPoste, setFPoste] = useState<Filtre>("tous");
  const [fComptes, setFComptes] = useState<Filtre>("tous");
  const [carte, setCarte] = useState<Carte | null>(null);

  const charger = () => {
    setChargement(true);
    setErreur(false);
    fetchGrille()
      .catch(() => setErreur(true))
      .finally(() => setChargement(false));
  };
  useEffect(charger, []); // eslint-disable-line react-hooks/exhaustive-deps

  const nb = useMemo(() => {
    const m = new Map<string, number>();
    for (const c of comptes) m.set(c.affectatCode, (m.get(c.affectatCode) ?? 0) + 1);
    return m;
  }, [comptes]);
  const n = (code: string) => nb.get(code) ?? 0;
  const ls = codes.filter(
    (c) =>
      (fPoste === "tous" || (fPoste === "oui") === Boolean(c.poste)) &&
      (fComptes === "tous" || (fComptes === "oui") === n(c.code) > 0) &&
      sansAccents(`${c.code} ${c.libelle} ${LIBELLE_POSTE.get(c.poste) ?? ""}`).includes(sansAccents(q.trim())),
  );
  const sansPoste = codes.filter((c) => !c.poste).length;

  const choisirPoste = (code: GrilleAffectatCode, poste: string) => {
    if (poste === code.poste) return;
    if (n(code.code) > 0) setCarte({ t: "poste", code, poste });
    else void updateCode(code.code, { poste }).then(() => toast.success(`${code.code} rattaché à ${LIBELLE_POSTE.get(poste)}`));
  };

  return (
    <div className="tt ef">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "États financiers", to: "/etats-financiers" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre="Administration"
          titre="Grille AFFECTAT"
          phrase={chargement && !codes.length ? "La grille arrive…" : "Chaque code de balance renvoie à un poste des états financiers, pour toutes les sociétés du cabinet."}
          libelleTotaux="La grille"
          chargement={chargement && !codes.length}
          totaux={[
                  { cle: "codes", valeur: codes.length, libelle: codes.length > 1 ? "codes" : "code" },
                  { cle: "sansposte", valeur: sansPoste, libelle: "sans poste", alerte: sansPoste > 0, actif: fPoste === "non", onChoisir: () => setFPoste(fPoste === "non" ? "tous" : "non") },
                ]
          }
          outils={
            <>
              <label className="tt-recherche" data-tour="page-recherche">
                <Search aria-hidden="true" />
                <span className="sr-only">Chercher un code</span>
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Code, libellé ou poste" />
              </label>
              <Choix
                libelle="Poste"
                valeur={fPoste}
                onChoisir={setFPoste}
                choix={[
                  ["tous", "Tous"],
                  ["oui", "Poste assigné"],
                  ["non", "Sans poste"],
                ]}
              />
              <Choix
                libelle="Comptes rattachés"
                valeur={fComptes}
                onChoisir={setFComptes}
                choix={[
                  ["tous", "Tous"],
                  ["oui", "Avec comptes"],
                  ["non", "Sans compte"],
                ]}
              />
            </>
          }
        />

        <div className="ef5-grille-page">
          <div>
            {erreur ? (
              <div className="ef5-rien" role="alert">
                <p>La grille n'a pas pu être chargée.</p>
                <button type="button" className="efq-b is-petit" onClick={charger}>
                  Réessayer
                </button>
              </div>
            ) : chargement && !codes.length ? (
              <div className="ef-chargement" aria-busy="true" aria-label="Chargement de la grille" />
            ) : (
              <ul className="ef5-codes" data-tour="page-primary-action">
                {ls.map((c) => (
                  <li key={c.code} className={cn(!c.poste && "is-libre")}>
                    <b className="ef5-codes__code">{c.code}</b>
                    <input
                      className="ef5-libelle"
                      aria-label={`Libellé du code ${c.code}`}
                      placeholder="Libellé (facultatif)"
                      defaultValue={c.libelle}
                      key={`${c.code}-${c.majLe}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        if (v !== c.libelle) void updateCode(c.code, { libelle: v }).then(() => toast.success(`Libellé de ${c.code} enregistré`));
                      }}
                      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    />
                    <MenuPoste code={c} onChoisir={(p) => choisirPoste(c, p)} />
                    <small>{n(c.code) ? pluriel(n(c.code), "compte") : "Aucun compte"}</small>
                    <MenuEtats
                      libelle={`Actions pour le code ${c.code}`}
                      choix={[
                        { libelle: "Renommer ou fusionner", icone: Pencil, onChoisir: () => setCarte({ t: "renommer", code: c }) },
                        { libelle: "Retirer du référentiel", icone: Trash2, rouge: true, onChoisir: () => setCarte({ t: "retirer", code: c }) },
                      ]}
                    />
                  </li>
                ))}
                {!ls.length && (
                  <li className="ef5-rien">
                    <p>{codes.length ? "Aucun code ne correspond à cette recherche ou à ces filtres." : "La grille est vide : les codes apparaissent quand une balance est affectée."}</p>
                    {codes.length > 0 && (
                      <button type="button" className="efq-b is-petit" onClick={() => (setQ(""), setFPoste("tous"), setFComptes("tous"))}>
                        Effacer la recherche et les filtres
                      </button>
                    )}
                  </li>
                )}
              </ul>
            )}
          </div>
          <aside className="ef5-comprendre" aria-labelledby="ef5-comp">
            <h2 id="ef5-comp">Comprendre la grille</h2>
            <dl>
              <dt>Code brut</dt>
              <dd>Le code conservé sur la ligne de balance importée ou saisie.</dd>
              <dt>Poste global</dt>
              <dd>Le poste utilisé pour présenter les états financiers de toutes les sociétés du cabinet.</dd>
              <dt>Dérogation société</dt>
              <dd>Une association compte → code peut être limitée à un dossier ; elle passe alors avant l'association globale.</dd>
            </dl>
          </aside>
        </div>
      </div>

      {carte?.t === "poste" && (
        <Confirmer
          titre={`Modifier le poste global du code ${carte.code.code} ?`}
          action="Modifier le poste"
          texte={`${pluriel(n(carte.code.code), "compte")} de toutes les sociétés passeront de « ${LIBELLE_POSTE.get(carte.code.poste) ?? "sans poste"} » à « ${LIBELLE_POSTE.get(carte.poste)} ». Les états déjà exportés ne changent pas.`}
          onOui={() => updateCode(carte.code.code, { poste: carte.poste }).then(() => toast.success(`${carte.code.code} rattaché à ${LIBELLE_POSTE.get(carte.poste)}`))}
          onFermer={() => setCarte(null)}
        />
      )}
      {carte?.t === "retirer" && (
        <Confirmer
          titre={`Retirer le code ${carte.code.code} du référentiel ?`}
          action="Retirer le code"
          texte={
            n(carte.code.code)
              ? `Les lignes de balance gardent leur code brut, mais ${pluriel(n(carte.code.code), "compte")} perdront leur poste et apparaîtront « sans poste » jusqu'à une nouvelle affectation.`
              : "Aucun compte n'utilise ce code. Il pourra réapparaître lors d'une prochaine affectation."
          }
          onOui={() => removeCode(carte.code.code).then(() => toast.success(`Code ${carte.code.code} retiré du référentiel`))}
          onFermer={() => setCarte(null)}
        />
      )}
      {carte?.t === "renommer" && <FormCode code={carte.code} codes={codes} onFermer={() => setCarte(null)} />}
    </div>
  );
}

function Choix<T extends string>({ libelle, valeur, onChoisir, choix }: { libelle: string; valeur: T; onChoisir: (v: T) => void; choix: [T, string][] }) {
  return (
    <div className="ef2-choix is-sombre" role="group" aria-label={libelle}>
      {choix.map(([k, t]) => (
        <button key={k} type="button" aria-pressed={valeur === k} onClick={() => onChoisir(k)}>
          {t}
        </button>
      ))}
    </div>
  );
}

/** Le poste d'un code, choisi dans un menu groupé (Bilan actif, Bilan passif, État de résultat). */
function MenuPoste({ code, onChoisir }: { code: GrilleAffectatCode; onChoisir: (poste: string) => void }) {
  const actuel = LIBELLE_POSTE.get(code.poste);
  return (
    <MenuPrimitive.Root modal={false}>
      <MenuPrimitive.Trigger className="efq-b is-petit is-inverse ef5-poste" aria-label={`Poste du code ${code.code} : ${actuel ?? "aucun"}`}>
        <ChevronDown aria-hidden="true" />
        <span>{actuel ?? "Choisir un poste"}</span>
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content align="start" sideOffset={6} collisionPadding={12} className="ct-menu__liste tt-jetons ef-menu">
          {GROUPES.map((g) => (
            <MenuPrimitive.Group key={g}>
              <MenuPrimitive.Label className="ef-menu__groupe">{g}</MenuPrimitive.Label>
              {POSTE_OPTIONS.filter((p) => p.groupe === g).map((p) => (
                <MenuPrimitive.Item key={p.value} className="ct-menu__choix" onSelect={() => onChoisir(p.value)}>
                  {p.value === code.poste ? <Check aria-hidden="true" /> : <span className="ef-menu__vide" aria-hidden="true" />}
                  {p.label}
                </MenuPrimitive.Item>
              ))}
            </MenuPrimitive.Group>
          ))}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

/** Renommer un code ; un code qui existe déjà reçoit les comptes de celui-ci (fusion). */
function FormCode({ code, codes, onFermer }: { code: GrilleAffectatCode; codes: GrilleAffectatCode[]; onFermer: () => void }) {
  const renameCode = useBalances((s) => s.renameCode);
  const [v, setV] = useState(code.code);
  const [essai, setEssai] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const nouveau = v.trim().toUpperCase();
  const existe = codes.some((c) => c.code === nouveau && c.code !== code.code);
  const err = !/^[A-Z0-9]{1,12}$/.test(nouveau) ? "Lettres et chiffres seulement." : nouveau === code.code ? "Saisissez un autre code." : "";
  const valider = async () => {
    setEssai(true);
    if (err || occupe) return;
    setOccupe(true);
    try {
      await renameCode(code.code, nouveau);
      toast.success(existe ? `${code.code} fusionné dans ${nouveau}` : `${code.code} renommé ${nouveau}`);
      onFermer();
    } catch {
      // Le store affiche l'erreur ; la carte reste ouverte pour corriger.
    } finally {
      setOccupe(false);
    }
  };
  return (
    <CarteSaisie
      titre={`Renommer ${code.code}`}
      sous="Le changement vaut pour tout le cabinet : lignes de balance, associations de comptes et dérogations société. Le libellé et le poste sont conservés."
      onFermer={onFermer}
      pied={
        <>
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={occupe} onClick={() => void valider()}>
            {existe ? `Fusionner dans ${nouveau}` : "Renommer"}
          </button>
        </>
      }
    >
      <div className="ef5-grille">
        <Champ
          libelle="Nouveau code"
          erreur={essai ? err : null}
          aide={existe ? `${nouveau} existe : les comptes de ${code.code} y seront rattachés, avec le libellé et le poste de ${nouveau}.` : undefined}
        >
          <input
            className="ef5-code"
            value={v}
            autoFocus
            onChange={(e) => setV(e.target.value.toUpperCase())}
            onKeyDown={(e) => e.key === "Enter" && void valider()}
          />
        </Champ>
      </div>
    </CarteSaisie>
  );
}
