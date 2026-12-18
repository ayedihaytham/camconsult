import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import { ArrowRight, Upload } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { GrandeCarte, RangTable, ReposerCarte } from "@/components/layout/tapis/Cartes";
import { dateCourte, pluriel, point } from "@/lib/collecte/enveloppes";
import { sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { TAB_BY_KEY, ordonnerTableaux } from "@/lib/collecte/tabs";
import { fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { useCollectes } from "@/store/collectes";
import { useEmployes } from "@/store/data";
import type { CollecteFull, DemandePiece, SectionStatut } from "@/types";
import { Documents } from "./EnveloppeOuverte";
import { Feuille } from "./Feuille";

const MAX_OCTETS = 8 * 1024 * 1024;
const TEINTE: Record<SectionStatut, string> = {
  brouillon: "var(--cs-kraft)",
  a_corriger: "var(--tt-rouge)",
  transmis: "var(--tt-vif)",
  valide: "hsl(var(--success))",
  archive: "var(--tt-trait)",
};

/**
 * Le côté client des collectes : « Vos pièces pour le cabinet ». Ce qui est à faire d'abord (les tableaux renvoyés en tête, puis à
 * remplir, puis les pièces à déposer), ce qui est chez le cabinet, ce qui est validé ; les autres mois en pile.
 */
export function PiecesClient() {
  const list = useCollectes((s) => s.list);
  const chargement = useCollectes((s) => s.loadingList);
  const fetchList = useCollectes((s) => s.fetchList);
  const fetchOne = useCollectes((s) => s.fetchOne);
  const courante = useCollectes((s) => s.current);
  const [choisie, setChoisie] = useState<string | null>(null);
  const [pile, setPile] = useState(false);
  const [tableau, setTableau] = useState<string | null>(null);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);
  const triees = useMemo(() => [...list].filter((c) => c.statut !== "archive").sort((a, b) => b.creeLe.localeCompare(a.creeLe)), [list]);
  const ouvertes = triees.filter((c) => c.statut !== "valide");
  const id = choisie ?? ouvertes[0]?.id ?? triees[0]?.id ?? null;
  useEffect(() => {
    if (id) void fetchOne(id);
  }, [id, fetchOne]);
  const c = courante?.id === id ? courante : null;
  const autres = triees.filter((x) => x.id !== id);

  if (!chargement && triees.length === 0)
    return (
      <Table>
        <EnteteModule titre="Vos pièces pour le cabinet" phrase="Le cabinet ne vous a encore rien demandé. Ses demandes arriveront ici." />
      </Table>
    );

  return (
    <Table>
      <EnteteModule
        dataTour="page-identity"
        titre="Vos pièces pour le cabinet"
        phrase={c ? phrase(c) : "Ouverture de votre collecte…"}
        fixe
        outils={
          ouvertes.length > 1 && (
            <span className="ev-periodes" role="radiogroup" aria-label="Collecte affichée">
              {ouvertes.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={x.id === id} onClick={() => setChoisie(x.id)}>
                  {x.periode}
                </button>
              ))}
            </span>
          )
        }
      />
      {c && <Contenu c={c} onOuvrir={setTableau} />}
      {autres.length > 0 && (
        <RangTable id="ev-mois" titre="Les autres mois" aide={pluriel(autres.length, "collecte")}>
          {pile ? (
            <ul className="ev-taches">
              {autres.map((x, k) => (
                <li key={x.id} style={{ "--k": k, "--ev-teinte": x.statut === "valide" ? "hsl(var(--success))" : "var(--cs-kraft)" } as CSSProperties}>
                  <button type="button" className="ev-tache" onClick={() => (setChoisie(x.id), window.scrollTo({ top: 0 }))}>
                    <span className="ev-tache__haut"><b>{x.periode}</b></span>
                    <span className="ev-tache__texte">{x.statut === "valide" ? "Validée par le cabinet." : "Encore ouverte."}</span>
                    <span className="ev-tache__pied">Voir<ArrowRight aria-hidden="true" /></span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <button type="button" className="ev-pile" onClick={() => setPile(true)}>
              {[0, 1, 2].map((i) => <span key={i} style={{ "--i": i } as CSSProperties} aria-hidden="true" />)}
              <b>{pluriel(autres.length, "mois classé", "mois classés")}</b>
              <small>Étaler la pile</small>
            </button>
          )}
        </RangTable>
      )}
      <GrandeCarte
        ouverte={Boolean(c && tableau)}
        onFermer={() => setTableau(null)}
        titre={tableau ? (TAB_BY_KEY[tableau]?.label ?? "Tableau") : "Tableau"}
        teinte={c && tableau ? TEINTE[sectionStatut(c, tableau)] : undefined}
        className="ev-grande is-large"
      >
        {c && tableau && (
          <>
            <header className="ev-grande__tete">
              <div>
                <span className="ev-grande__code">{c.periode}</span>
                <h2>{TAB_BY_KEY[tableau]?.label ?? tableau}</h2>
                <p>
                  {["brouillon", "a_corriger"].includes(sectionStatut(c, tableau))
                    ? "Saisissez une ligne par opération, enregistrez, puis transmettez quand le tableau est complet."
                    : sectionStatut(c, tableau) === "transmis"
                      ? "Transmis : le cabinet l'examine, il ne se modifie plus."
                      : "Validé par le cabinet."}
                </p>
              </div>
              <ReposerCarte libelle="Fermer" />
            </header>
            <div className="ev-grande__corps">
              <Feuille c={c} onglet={tableau} client onDecide={() => setTableau(null)} />
            </div>
          </>
        )}
      </GrandeCarte>
    </Table>
  );
}

function Table({ children }: { children: ReactNode }) {
  return (
    <div className="tt ev">
      <div className="tt__large">
        <CoinTable />
        {children}
      </div>
    </div>
  );
}

function phrase(c: CollecteFull): string {
  const vus = tableauxVisiblesClient(c);
  const aFaire = vus.filter((o) => ["brouillon", "a_corriger"].includes(sectionStatut(c, o))).length;
  const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente").length;
  const morceaux = [aFaire && pluriel(aFaire, "tableau à remplir", "tableaux à remplir"), pieces && pluriel(pieces, "pièce à déposer", "pièces à déposer")].filter(
    (x): x is string => Boolean(x),
  );
  if (!morceaux.length) return `${c.periode} : tout est chez le cabinet. Vous serez prévenu s'il faut corriger.`;
  const retard = c.echeance && c.echeance < new Date().toISOString().slice(0, 10);
  return point(`${c.periode} : ${morceaux.join(" et ")}${c.echeance ? `, à rendre avant le ${dateCourte(c.echeance)}` : ""}`) + (retard ? " La date est passée." : "");
}

function Contenu({ c, onOuvrir }: { c: CollecteFull; onOuvrir: (o: string) => void }) {
  const employes = useEmployes();
  const vus = ordonnerTableaux(tableauxVisiblesClient(c));
  const st = (o: string) => sectionStatut(c, o);
  const aFaire = vus.filter((o) => st(o) === "a_corriger").concat(vus.filter((o) => st(o) === "brouillon"));
  const chezCabinet = vus.filter((o) => st(o) === "transmis");
  const valides = vus.filter((o) => st(o) === "valide");
  const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente");
  const suivi = employes.find((e) => e.role !== "societe_employe" && e.societesAssignees.includes(c.societeId));
  const fiche = (o: string, k: number) => {
    const s = st(o);
    const section = c.sections.find((x) => x.onglet === o);
    const lignes = c.lignes.filter((l) => l.onglet === o).length;
    return (
      <li key={o} style={{ "--k": k, "--ev-teinte": TEINTE[s] } as CSSProperties}>
        <button type="button" className="ev-tache" onClick={() => onOuvrir(o)}>
          <span className="ev-tache__haut">
            <b>{TAB_BY_KEY[o]?.label ?? o}</b>
            <span className={`ev-ton is-${s === "a_corriger" ? "rouge" : s === "transmis" ? "bleu" : s === "valide" ? "vert" : "ambre"}`}>
              {s === "a_corriger" ? "À corriger" : s === "transmis" ? "Chez le cabinet" : s === "valide" ? "Validé" : "À remplir"}
            </span>
          </span>
          <span className="ev-tache__texte">
            {s === "a_corriger"
              ? section?.motifRenvoi || "Le cabinet demande une correction."
              : s === "brouillon"
                ? lignes ? `${pluriel(lignes, "ligne saisie", "lignes saisies")}, pas encore transmis.` : "Rien de saisi pour l'instant."
                : s === "transmis"
                  ? point(`Transmis${section?.transmisLe ? ` le ${dateCourte(section.transmisLe)}` : ""} ; le cabinet l'examine`)
                  : "Validé par le cabinet."}
          </span>
          <span className="ev-tache__pied">
            {s === "a_corriger" ? "Corriger" : s === "brouillon" ? "Remplir" : "Voir"}
            <ArrowRight aria-hidden="true" />
          </span>
        </button>
      </li>
    );
  };
  const faits = chezCabinet.length + valides.length;
  const jours = c.echeance ? Math.round((Date.parse(c.echeance) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000) : null;
  return (
    <>
      {vus.length > 0 && (
        <div className="ev-progres">
          <p className="ev-progres__titre">
            <b>{faits} sur {vus.length}</b> {faits > 1 ? "tableaux faits" : "tableau fait"}
            {jours !== null && (
              <span className={jours < 0 ? "is-rouge" : undefined}>
                {jours < 0 ? `En retard de ${pluriel(-jours, "jour")}` : jours === 0 ? "À rendre aujourd'hui" : `Plus que ${pluriel(jours, "jour")}`}
              </span>
            )}
          </p>
          <span className="ev-barre" role="img" aria-label={`${valides.length} validés, ${chezCabinet.length} chez le cabinet, ${aFaire.length} à faire`}>
            {valides.length > 0 && <i className="is-valide" style={{ flexGrow: valides.length }} />}
            {chezCabinet.length > 0 && <i className="is-transmis" style={{ flexGrow: chezCabinet.length }} />}
            {aFaire.length > 0 && <i style={{ flexGrow: aFaire.length }} />}
          </span>
          <p className="ev-legende">
            <span><i className="is-validees" aria-hidden="true" />validés</span>
            <span><i className="is-transmis" aria-hidden="true" />chez le cabinet</span>
            <span><i className="is-en_cours" aria-hidden="true" />à faire</span>
          </p>
        </div>
      )}
      {c.consigne && (
        <p className="ev-mot">
          <b>Le mot du cabinet</b>
          {c.consigne}
          {suivi && <small>{suivi.prenom} {suivi.nom}</small>}
        </p>
      )}
      {(aFaire.length > 0 || pieces.length > 0) && (
        <RangTable id="ev-afaire" titre="À faire" aide="Ce qui est renvoyé d'abord.">
          <ul className="ev-taches">
            {aFaire.map(fiche)}
            {pieces.map((p, k) => <PieceADeposer key={p.id} c={c} p={p} k={aFaire.length + k} />)}
          </ul>
        </RangTable>
      )}
      {chezCabinet.length > 0 && (
        <RangTable id="ev-cabinet" titre="Chez le cabinet" aide="Verrouillés pendant l'examen.">
          <ul className="ev-taches">{chezCabinet.map(fiche)}</ul>
        </RangTable>
      )}
      {valides.length > 0 && (
        <RangTable id="ev-valides" titre="Validés">
          <ul className="ev-taches">{valides.map(fiche)}</ul>
        </RangTable>
      )}
      {c.fichiers.length > 0 && (
        <div className="ev-feuille-claire">
          <Documents c={c} />
        </div>
      )}
    </>
  );
}

/** Une pièce demandée : on dépose le document, le cabinet est prévenu. */
export function PieceADeposer({ c, p, k }: { c: CollecteFull; p: DemandePiece; k: number }) {
  const fournir = useCollectes((s) => s.fournirPiece);
  const champ = useRef<HTMLInputElement>(null);
  const [occupe, setOccupe] = useState(false);
  async function deposer(f: File) {
    if (f.size > MAX_OCTETS) return toast.error(`Fichier trop volumineux (${formatFileSize(f.size)}) : 8 Mo au plus.`);
    setOccupe(true);
    try {
      await fournir(c.id, p.id, { nom: f.name, format: fileExtension(f.name), taille: formatFileSize(f.size), dataUrl: await readFileAsDataUrl(f) });
      toast.success("Document déposé : le cabinet est prévenu");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  return (
    <li style={{ "--k": k, "--ev-teinte": "var(--cs-kraft)" } as CSSProperties}>
      <div className="ev-tache">
        <span className="ev-tache__haut">
          <b>{p.texte}</b>
          <span className="ev-ton is-ambre">Pièce demandée</span>
        </span>
        <span className="ev-tache__texte">
          {p.categorie === "client" ? "Pièce client" : "Pièce fournisseur"}
          {p.tiers ? ` (${p.tiers})` : ""}, {point(`demandée le ${dateCourte(p.creeLe)}`)}
        </span>
        <span className="ev-tache__pied">
          <input ref={champ} type="file" hidden onChange={(e) => (e.target.files?.[0] && void deposer(e.target.files[0]), (e.target.value = ""))} />
          <button type="button" className="tt-b is-petit is-plein" disabled={occupe} onClick={() => champ.current?.click()}>
            <Upload aria-hidden="true" />
            {occupe ? "Envoi…" : "Déposer le document"}
          </button>
        </span>
      </div>
    </li>
  );
}
