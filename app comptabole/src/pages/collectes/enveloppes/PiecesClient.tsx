import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Check, Upload } from "lucide-react";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import { dateCourte, pluriel, point } from "@/lib/collecte/enveloppes";
import { sectionStatut, tableauxVisiblesClient } from "@/lib/collecte/sections";
import { TAB_BY_KEY, ordonnerTableaux } from "@/lib/collecte/tabs";
import { fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { useCollectes } from "@/store/collectes";
import { useEmployes } from "@/store/data";
import type { CollecteFull, DemandePiece } from "@/types";
import { BoutonLogo } from "../BoutonLogo";
import { Documents } from "./EnveloppeOuverte";
import "./enveloppes.css";
import "../collectes-v2.css";

const MAX_OCTETS = 8 * 1024 * 1024;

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
  const [params] = useSearchParams();
  const [choisie, setChoisie] = useState<string | null>(params.get("collecte"));
  const [anciens, setAnciens] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    void fetchList();
  }, [fetchList]);
  const triees = useMemo(() => [...list].filter((c) => c.statut !== "archive").sort((a, b) => b.creeLe.localeCompare(a.creeLe)), [list]);
  const ouvertes = triees.filter((c) => c.statut !== "valide");
  const id = triees.some((c) => c.id === choisie) ? choisie : (ouvertes[0]?.id ?? triees[0]?.id ?? null);
  useEffect(() => {
    if (id) void fetchOne(id);
  }, [id, fetchOne]);
  const c = courante?.id === id ? courante : null;
  const autres = triees.filter((x) => x.id !== id);

  if (!chargement && triees.length === 0)
    return (
      <Table>
        <div className="cv-carte cv-avancement">
          <header className="cv-tete" data-tour="page-identity"><h1>Vos pièces pour le cabinet</h1></header>
          <p className="cv-vide">Le cabinet ne vous a encore rien demandé. Ses demandes arriveront ici.</p>
        </div>
      </Table>
    );

  // Le titre vit dans la première carte, avec l'avancement : il ne flotte pas seul au-dessus de la page.
  const entete = (
      <header className="cv-tete" data-tour="page-identity">
        <h1>{c ? `Vos pièces, ${c.periode.toLowerCase()}` : "Vos pièces pour le cabinet"}</h1>
        {ouvertes.length > 1 && (
          <span className="ev-periodes" role="radiogroup" aria-label="Collecte affichée">
            {ouvertes.map((x) => (
              <button key={x.id} type="button" role="radio" aria-checked={x.id === id} onClick={() => setChoisie(x.id)}>
                {x.periode}
              </button>
            ))}
          </span>
        )}
      </header>
  );

  return (
    <Table>
      {c ? (
        <Contenu
          c={c}
          entete={entete}
          onOuvrir={(o) => navigate(`/collectes/${c.id}?tab=${o}`)}
          pied={
            <>
              {autres.length > 0 && <button type="button" className="cv-b" aria-expanded={anciens} onClick={() => setAnciens((v) => !v)}>Mois précédents ({autres.length})</button>}
              <BoutonLogo societeId={c.societeId} ajouter="Ajouter votre logo" className="cv-b" />
              {anciens && (
                <ul className="cv-anciens">
                  {autres.map((x) => (
                    <li key={x.id}>
                      <button type="button" className="cv-b" onClick={() => (setChoisie(x.id), setAnciens(false), window.scrollTo({ top: 0 }))}>
                        {x.periode} : {x.statut === "valide" ? "validée" : "encore ouverte"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          }
        />
      ) : (
        <div className="cv-carte cv-avancement">
          {entete}
          <p className="cv-vide" role="status">Ouverture de votre collecte…</p>
        </div>
      )}
    </Table>
  );
}

function Table({ children }: { children: ReactNode }) {
  return (
    <div className="tt ev cv">
      <div className="tt__large">
        <CoinTable />
        {children}
      </div>
    </div>
  );
}

function Contenu({ c, entete, onOuvrir, pied }: { c: CollecteFull; entete: ReactNode; onOuvrir: (o: string) => void; pied: ReactNode }) {
  const employes = useEmployes();
  const vus = ordonnerTableaux(tableauxVisiblesClient(c));
  const st = (o: string) => sectionStatut(c, o);
  const aFaire = vus.filter((o) => st(o) === "a_corriger").concat(vus.filter((o) => st(o) === "brouillon"));
  const chezCabinet = vus.filter((o) => st(o) === "transmis");
  const valides = vus.filter((o) => st(o) === "valide" || st(o) === "archive");
  const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente");
  const suivi = employes.find((e) => e.role !== "societe_employe" && e.societesAssignees.includes(c.societeId));
  const reste = aFaire.length + pieces.length;
  const jours = c.echeance ? Math.round((Date.parse(c.echeance) - Date.parse(new Date().toISOString().slice(0, 10))) / 86400000) : null;
  const compte = [
    valides.length > 0 && pluriel(valides.length, "validé", "validés"),
    chezCabinet.length > 0 && `${chezCabinet.length} chez le cabinet`,
    reste > 0 && `${reste} à faire`,
  ].filter(Boolean).join(", ");

  const fiche = (o: string, numero: number | null) => {
    const s = st(o);
    const section = c.sections.find((x) => x.onglet === o);
    const lignes = c.lignes.filter((l) => l.onglet === o).length;
    const ton = s === "a_corriger" ? "rouge" : s === "transmis" ? "bleu" : s === "brouillon" ? "ambre" : "vert";
    return (
      <li key={o} className="cv-tache">
        <span className="cv-num" aria-hidden="true">{numero ?? <Check />}</span>
        <span className="cv-tache__texte">
          <b>{TAB_BY_KEY[o]?.label ?? o}</b>
          <small>
            {s === "a_corriger"
              ? section?.motifRenvoi || "Le cabinet demande une correction."
              : s === "brouillon"
                ? lignes ? `${pluriel(lignes, "ligne saisie", "lignes saisies")}, pas encore envoyé.` : "Rien de saisi pour l'instant."
                : s === "transmis"
                  ? point(`Envoyé${section?.transmisLe ? ` le ${dateCourte(section.transmisLe)}` : ""} ; le cabinet l'examine`)
                  : "Validé par le cabinet."}
          </small>
        </span>
        <span className={`cv-etat is-${ton}`}>{s === "a_corriger" ? "À corriger" : s === "transmis" ? "Chez le cabinet" : s === "brouillon" ? "À remplir" : "Validé"}</span>
        <button type="button" className={`cv-b${numero === null ? "" : " is-bleu"}`} onClick={() => onOuvrir(o)} aria-label={`${numero === null ? "Voir" : s === "a_corriger" ? "Corriger" : lignes ? "Continuer" : "Remplir"} « ${TAB_BY_KEY[o]?.label ?? o} »`}>
          {numero === null ? "Voir" : s === "a_corriger" ? "Corriger" : lignes ? "Continuer" : "Remplir"}
        </button>
      </li>
    );
  };

  return (
    <>
      <div className="cv-carte cv-avancement">
        {entete}
        <p>
          <b>{reste ? `Encore ${pluriel(reste, "chose")} à envoyer au cabinet` : "Tout est chez le cabinet. Vous serez prévenu s'il faut corriger."}</b>
          {jours !== null && reste > 0 && (
            <span className={`cv-etat is-${jours < 0 ? "rouge" : "ambre"}`}>
              {jours < 0 ? `En retard de ${pluriel(-jours, "jour")}, à rendre le ${dateCourte(c.echeance!)}` : jours === 0 ? "À rendre aujourd'hui" : `Avant le ${dateCourte(c.echeance!)}, dans ${pluriel(jours, "jour")}`}
            </span>
          )}
        </p>
        {vus.length > 0 && (
          <span className="cv-barre" role="img" aria-label={compte}>
            {valides.length > 0 && <i className="is-valide" style={{ flexGrow: valides.length }} />}
            {chezCabinet.length > 0 && <i className="is-transmis" style={{ flexGrow: chezCabinet.length }} />}
            {aFaire.length > 0 && <i className="is-client" style={{ flexGrow: aFaire.length }} />}
          </span>
        )}
        <small>{compte}</small>
        {c.consigne && <p className="cv-mot"><b>Le mot du cabinet{suivi ? `, ${suivi.prenom} ${suivi.nom}` : ""} :</b> {c.consigne}</p>}
      </div>
      <div className="cv-deux">
        <section className="cv-carte" aria-labelledby="cv-afaire">
          <h2 id="cv-afaire">À faire</h2>
          {reste === 0 && <p className="cv-vide">Rien à faire pour ce mois.</p>}
          <ul>
            {aFaire.map((o, k) => fiche(o, k + 1))}
            {pieces.map((p, k) => <PieceADeposer key={p.id} c={c} p={p} k={aFaire.length + k} />)}
          </ul>
        </section>
        <section className="cv-carte" aria-labelledby="cv-envoye">
          <h2 id="cv-envoye">Déjà envoyé</h2>
          {chezCabinet.length + valides.length === 0 && <p className="cv-vide">Rien n'est encore parti.</p>}
          <ul>{[...chezCabinet, ...valides].map((o) => fiche(o, null))}</ul>
          <div className="cv-bas">{pied}</div>
        </section>
      </div>
      {c.fichiers.length > 0 && (
        <div className="cv-carte">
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
    <li className="cv-tache">
      <span className="cv-num" aria-hidden="true">{k + 1}</span>
      <span className="cv-tache__texte">
        <b>{p.texte}</b>
        <small>
          {p.categorie === "client" ? "Pièce client" : "Pièce fournisseur"}
          {p.tiers ? ` (${p.tiers})` : ""}, {point(`demandée le ${dateCourte(p.creeLe)}`)}
        </small>
      </span>
      <span className="cv-etat is-ambre">À déposer</span>
      <input ref={champ} type="file" hidden onChange={(e) => (e.target.files?.[0] && void deposer(e.target.files[0]), (e.target.value = ""))} />
      <button type="button" className="cv-b is-bleu" disabled={occupe} onClick={() => champ.current?.click()}>
        <Upload aria-hidden="true" />
        {occupe ? "Envoi…" : "Déposer le document"}
      </button>
    </li>
  );
}
