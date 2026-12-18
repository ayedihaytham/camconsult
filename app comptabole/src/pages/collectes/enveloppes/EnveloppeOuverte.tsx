import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Archive, ArchiveRestore, Bell, Check, ChevronDown, Download, ExternalLink, History, Paperclip, RefreshCw, Trash2, Upload } from "lucide-react";
import { ConfirmationCarte, MenuCarte, ReposerCarte, TexteModifiable, type ActionCarte } from "@/components/layout/tapis/Cartes";
import { usePermissions } from "@/hooks/usePermissions";
import { LIBELLE_ETAT_TABLEAU, circuitCollecte, dateCourte, etatTableau, pluriel, point, type EtatTableau } from "@/lib/collecte/enveloppes";
import { computeManques } from "@/lib/collecte/manques";
import { TAB_BY_KEY, cellNumber, ordonnerTableaux } from "@/lib/collecte/tabs";
import { downloadDataUrl, fileExtension, formatFileSize, readFileAsDataUrl } from "@/lib/file";
import { alleger } from "@/lib/image";
import { formatRelative } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import { useEmployes, useSocietes } from "@/store/data";
import type { CollecteFull, CollecteJournalEntry } from "@/types";
import { Feuille } from "./Feuille";

const montant = (n: number) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);
export const TON_ETAT: Record<EtatTableau, string> = {
  pas_demande: "gris", chez_client: "ambre", repondu: "bleu", transmis: "bleu", a_corriger: "rouge", valide: "vert", archive: "gris", cabinet: "gris",
};

/** Ce que dit l'en-tête de l'enveloppe ouverte, d'après l'état de chaque tableau. */
export function resume(c: CollecteFull): string {
  const n = (e: EtatTableau) => c.onglets.filter((o) => etatTableau(c, o) === e).length;
  const pieces = (c.demandesPieces ?? []).filter((p) => p.statut === "en_attente").length;
  const morceaux = [
    n("transmis") && `${pluriel(n("transmis"), "tableau")} à examiner`,
    n("repondu") && `${pluriel(n("repondu"), "réponse")} du client`,
    n("chez_client") + n("a_corriger") && `${pluriel(n("chez_client") + n("a_corriger"), "tableau")} chez le client`,
    n("pas_demande") && `${pluriel(n("pas_demande"), "tableau")} pas encore ${n("pas_demande") > 1 ? "demandés" : "demandé"}`,
    pieces && `${pluriel(pieces, "pièce attendue", "pièces attendues")}`,
    n("valide") && `${pluriel(n("valide"), "validé", "validés")}`,
  ].filter((x): x is string => Boolean(x));
  if (c.statut === "archive") return "Collecte archivée : lecture seule.";
  return morceaux.length ? point(morceaux.join(", ")) : "Aucun tableau dans cette collecte.";
}

/** L'enveloppe ouverte : ses tableaux en feuilles qu'on déplie une à une, ses pièces, ses documents, son historique. */
export function EnveloppeOuverte({ id, onFermer }: { id: string; onFermer: () => void }) {
  const navigate = useNavigate();
  const { isAdmin, isCollaborateur, canManageCollaborateurs } = usePermissions();
  const gere = isAdmin || canManageCollaborateurs;
  const cabinet = isAdmin || isCollaborateur;
  const c = useCollectes((s) => (s.current?.id === id ? s.current : null));
  const fetchOne = useCollectes((s) => s.fetchOne);
  const update = useCollectes((s) => s.update);
  const relanceNow = useCollectes((s) => s.relanceNow);
  const setStatut = useCollectes((s) => s.setStatut);
  const remove = useCollectes((s) => s.remove);
  const societes = useSocietes();
  const employes = useEmployes();
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [confirmer, setConfirmer] = useState<"archiver" | "supprimer" | null>(null);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    void fetchOne(id);
  }, [id, fetchOne]);
  const onglets = useMemo(() => (c ? ordonnerTableaux(c.onglets) : []), [c]);
  // À l'ouverture, la première feuille à examiner est dépliée.
  useEffect(() => {
    if (c && ouvert === null) setOuvert(onglets.find((o) => etatTableau(c, o) === "transmis") ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);

  if (!c)
    return (
      <div className="ev-chargement" role="status">
        <ReposerCarte libelle="Fermer" />
        Ouverture de l'enveloppe…
      </div>
    );

  const societe = societes.find((s) => s.id === c.societeId);
  const suivi = employes.filter((e) => e.role !== "societe_employe" && e.statut !== "inactif" && e.societesAssignees.includes(c.societeId));
  const contacts = employes.filter((e) => e.role === "societe_employe" && e.societeId === c.societeId && e.statut !== "inactif");
  const manques = computeManques(c);
  const archivee = c.statut === "archive";
  const attendClient = c.onglets.some((o) => ["chez_client", "a_corriger"].includes(etatTableau(c, o))) || (c.demandesPieces ?? []).some((p) => p.statut === "en_attente");
  const suivant = () => setOuvert(onglets.find((o) => o !== ouvert && etatTableau(c, o) === "transmis") ?? null);

  async function relancer() {
    if (occupe) return;
    setOccupe(true);
    try {
      await relanceNow(c!.id);
      toast.success(`Relance envoyée${contacts[0] ? ` à ${contacts[0].prenom} ${contacts[0].nom}` : " au client"}`);
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }

  const { etapes, courante } = circuitCollecte(c);
  const rangCourant = etapes.findIndex((e) => e.cle === courante);
  const actions: ActionCarte[] = [
    ...(gere
      ? [
          archivee
            ? { libelle: "Désarchiver", icone: ArchiveRestore, onChoisir: () => void setStatut(c.id, "valide").then(() => toast.success("Collecte désarchivée")) }
            : { libelle: "Archiver", icone: Archive, onChoisir: () => setConfirmer("archiver") },
        ]
      : []),
    ...(isAdmin ? [{ libelle: "Supprimer la collecte", icone: Trash2, rouge: true, onChoisir: () => setConfirmer("supprimer") }] : []),
  ];

  return (
    <>
      <header className="ev-grande__tete">
        <div>
          <span className="ev-grande__code">{societe?.code || "Collecte"}</span>
          <h2>{societe?.raisonSociale ?? "Société"}, {c.periode.toLowerCase()}</h2>
          <p>{resume(c)}</p>
        </div>
        <span className="ev-grande__actions">
          {gere && !archivee && attendClient && (
            <button type="button" className="tt-b is-petit" onClick={() => void relancer()} disabled={occupe}>
              <Bell aria-hidden="true" />Relancer
            </button>
          )}
          <button type="button" className="tt-b is-petit" onClick={() => navigate(`/collectes/${c.id}`)}>
            <ExternalLink aria-hidden="true" />Éditeur complet
          </button>
          {actions.length > 0 && <MenuCarte libelle="Autres actions sur la collecte" actions={actions} />}
        </span>
        <ReposerCarte libelle="Reposer l'enveloppe" />
      </header>
      {confirmer && (
        <ConfirmationCarte
          titre={confirmer === "archiver" ? "Archiver cette collecte ?" : "Supprimer cette collecte ?"}
          confirmer={confirmer === "archiver" ? "Archiver" : "Supprimer définitivement"}
          occupe={occupe}
          onAnnuler={() => setConfirmer(null)}
          onConfirmer={async () => {
            setOccupe(true);
            try {
              if (confirmer === "archiver") {
                await setStatut(c.id, "archive");
                toast.success("Collecte archivée");
              } else {
                await remove(c.id);
                toast.success("Collecte supprimée");
                onFermer();
              }
            } catch {
              // Le store affiche l'erreur.
            } finally {
              setOccupe(false);
              setConfirmer(null);
            }
          }}
        >
          <p>
            {confirmer === "archiver"
              ? "Elle passe en lecture seule pour tout le monde ; vous pourrez la désarchiver."
              : "Ses tableaux, ses lignes et ses documents disparaissent, sans retour possible."}
          </p>
        </ConfirmationCarte>
      )}
      <p className="ev-grande__meta">
        <span className={c.echeance && !archivee && c.statut !== "valide" && c.echeance < new Date().toISOString().slice(0, 10) ? "is-rouge" : ""}>
          {c.echeance ? `À rendre avant le ${dateCourte(c.echeance)}` : "Sans échéance"}
        </span>
        <span>{c.derniereRelanceLe ? `Relancé ${formatRelative(c.derniereRelanceLe)}` : "Jamais relancé"}</span>
        <span>{suivi.length ? `Suivie par ${suivi.map((e) => `${e.prenom} ${e.nom}`).join(", ")}` : "Aucun collaborateur pour la suivre"}</span>
        {contacts[0] && <span>Interlocuteur : {contacts[0].prenom} {contacts[0].nom}</span>}
      </p>
      {!archivee && (
        <ol className="ev-circuit" aria-label="Circuit de la collecte">
          {etapes.map((e, k) => {
            const fait = k < rangCourant && !e.onglets.length;
            return (
              <li key={e.cle} aria-current={courante === e.cle ? "step" : undefined}>
                <span className={`ev-circuit__n${fait ? " is-fait" : ""}`} aria-hidden="true">{fait ? <Check /> : k + 1}</span>
                <span>
                  <b>{e.titre}</b>
                  <small>{e.aide}</small>
                </span>
              </li>
            );
          })}
        </ol>
      )}
      <div className="ev-grande__corps">
        <section className="ev-bloc" aria-labelledby="ev-tableaux">
          <h3 id="ev-tableaux">Les tableaux <small>{pluriel(c.onglets.filter((o) => etatTableau(c, o) === "valide").length, "validé", "validés")} sur {c.onglets.length}</small></h3>
          <ol className="ev-liasse">
            {onglets.map((o) => {
              const def = TAB_BY_KEY[o];
              const etat = etatTableau(c, o);
              const lignes = c.lignes.filter((l) => l.onglet === o);
              const rows = def?.derive ? def.derive(lignes.map((l) => l.data)) : lignes.map((l) => l.data);
              const total = def?.totalKey ? rows.reduce((s, r) => s + cellNumber(r[def.totalKey!]), 0) : null;
              const trous = manques.filter((m) => m.onglet === o && m.ordre !== null).length;
              const on = ouvert === o;
              return (
                <li key={o} className={`is-${TON_ETAT[etat]}`}>
                  <button type="button" className="ev-liasse__tete" aria-expanded={on} onClick={() => setOuvert(on ? null : o)}>
                    <span className="ev-liasse__nom">
                      <b>{def?.label ?? o}</b>
                      <small>
                        {def?.module ? "Tenu dans son module" : lignes.length ? `${pluriel(lignes.length, "ligne")}${total !== null ? `, ${montant(total)} ${c.devise}` : ""}` : "Aucune ligne"}
                        {trous ? `, ${pluriel(trous, "case vide", "cases vides")}` : ""}
                      </small>
                    </span>
                    <span className={`ev-ton is-${TON_ETAT[etat]}`}>{LIBELLE_ETAT_TABLEAU[etat]}</span>
                    <ChevronDown aria-hidden="true" className="ev-liasse__fleche" />
                  </button>
                  {on && (
                    <Feuille
                      c={c}
                      onglet={o}
                      onDecide={suivant}
                      onSuivant={onglets.some((x) => x !== o && etatTableau(c, x) === "transmis") ? suivant : undefined}
                    />
                  )}
                </li>
              );
            })}
          </ol>
        </section>
        <div className="ev-annexes">
          <section className="ev-bloc" aria-labelledby="ev-consigne">
            <h3 id="ev-consigne">Consigne au client</h3>
            <p className="ev-consigne">
              <TexteModifiable
                valeur={c.consigne ?? ""}
                libelle="Consigne au client"
                vide="Aucune ; cliquez pour en écrire une"
                modifiable={gere && !archivee}
                onEnregistrer={(v) => update(c.id, { consigne: v.trim() }).then(() => toast.success(v.trim() ? "Consigne enregistrée : le client la voit" : "Consigne retirée"))}
              />
            </p>
          </section>
          <PiecesDemandees c={c} cabinet={cabinet} gere={gere} />
          <Documents c={c} modifiable={cabinet} />
        </div>
        <Historique id={c.id} />
      </div>
    </>
  );
}

/** Les pièces que le cabinet demande au client, et la ligne pour en demander une autre. */
export function PiecesDemandees({ c, cabinet, gere }: { c: CollecteFull; cabinet: boolean; gere: boolean }) {
  const demander = useCollectes((s) => s.demanderPiece);
  const supprimer = useCollectes((s) => s.supprimerDemandePiece);
  const [texte, setTexte] = useState("");
  const [cat, setCat] = useState<"client" | "fournisseur">("client");
  const [occupe, setOccupe] = useState(false);
  const pieces = c.demandesPieces ?? [];
  const archivee = c.statut === "archive";
  async function envoyer(e: FormEvent) {
    e.preventDefault();
    if (!texte.trim() || occupe) return;
    setOccupe(true);
    try {
      await demander(c.id, { texte: texte.trim(), categorie: cat, tiers: "" });
      setTexte("");
      toast.success("Pièce demandée : le client la voit dans sa collecte");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }
  return (
    <section className="ev-bloc" aria-labelledby="ev-pieces">
      <h3 id="ev-pieces">Pièces demandées</h3>
      {pieces.length === 0 && <p className="ev-aide">Aucune pièce demandée pour l'instant.</p>}
      <ul className="ev-pieces">
        {pieces.map((p) => (
          <li key={p.id} className={p.statut === "fournie" ? "is-fournie" : ""}>
            <span className="ev-coche" aria-hidden="true" />
            <span>
              <b>{p.texte}</b>
              <small>
                {p.categorie === "client" ? "Pièce client" : "Pièce fournisseur"}
                {p.tiers ? ` (${p.tiers})` : ""}, demandée le {dateCourte(p.creeLe)}
                {p.statut === "fournie" ? `, fournie${p.fournieLe ? ` le ${dateCourte(p.fournieLe)}` : ""}` : ""}
              </small>
            </span>
            {gere && !archivee && p.statut === "en_attente" && (
              <button type="button" className="ev-retirer" aria-label={`Retirer la demande : ${p.texte}`} onClick={() => void supprimer(c.id, p.id)}>
                <Trash2 aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {cabinet && !archivee && (
        <form className="ev-demande" onSubmit={(e) => void envoyer(e)}>
          <label className="sr-only" htmlFor="ev-demande">Pièce à demander</label>
          <input id="ev-demande" value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Demander une pièce : facture, contrat, relevé…" />
          <span className="ev-bascule" role="radiogroup" aria-label="Pièce client ou fournisseur">
            {(["client", "fournisseur"] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={cat === v} onClick={() => setCat(v)}>{v === "client" ? "Client" : "Fournisseur"}</button>
            ))}
          </span>
          <button type="submit" className="tt-b is-petit is-plein" disabled={!texte.trim() || occupe}>Demander</button>
        </form>
      )}
    </section>
  );
}

const MAX_DOCUMENT = 8 * 1024 * 1024;

/** Les documents de la collecte ; le cabinet en ajoute (scans, PDF), en remplace ou en retire tant qu'elle n'est pas archivée. */
export function Documents({ c, modifiable = false }: { c: CollecteFull; modifiable?: boolean }) {
  const uploadFichier = useCollectes((s) => s.uploadFichier);
  const deleteFichier = useCollectes((s) => s.deleteFichier);
  const entree = useRef<HTMLInputElement>(null);
  const remplace = useRef<CollecteFull["fichiers"][number] | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [retrait, setRetrait] = useState<string | null>(null);
  const actif = modifiable && c.statut !== "archive";

  async function deposer(fichiers: File[]) {
    if (occupe || fichiers.length === 0) return;
    const ancien = remplace.current;
    remplace.current = null;
    setOccupe(true);
    let ajoutes = 0;
    try {
      for (const f of fichiers) {
        if (!f.type.startsWith("image/") && f.size > MAX_DOCUMENT) {
          toast.error(`« ${f.name} » est trop volumineux (${formatFileSize(f.size)}) : 8 Mo au plus.`);
          continue;
        }
        let dataUrl = await readFileAsDataUrl(f);
        if (f.type.startsWith("image/")) dataUrl = await alleger(dataUrl);
        await uploadFichier(c.id, { ...(ancien?.onglet ? { onglet: ancien.onglet } : {}), nom: f.name, format: fileExtension(f.name), taille: formatFileSize(f.size), dataUrl });
        ajoutes++;
      }
      if (ancien && ajoutes > 0) await deleteFichier(c.id, ancien.id);
      if (ajoutes > 0) toast.success(ancien ? "Document remplacé" : ajoutes > 1 ? `${ajoutes} documents ajoutés` : "Document ajouté");
    } catch {
      // Le store affiche l'erreur.
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section className="ev-bloc" aria-labelledby="ev-docs">
      <h3 id="ev-docs">Documents</h3>
      {actif && (
        <>
          <input ref={entree} type="file" multiple hidden accept=".pdf,image/*,.xlsx,.xls,.csv,.doc,.docx" onChange={(e) => (void deposer([...(e.target.files ?? [])]), (e.target.value = ""))} />
          <button type="button" className="tt-b is-petit" disabled={occupe} onClick={() => ((remplace.current = null), entree.current?.click())}>
            <Upload aria-hidden="true" />
            {occupe ? "Envoi…" : "Ajouter des pièces"}
          </button>
        </>
      )}
      {c.fichiers.length === 0 ? (
        <p className="ev-aide">Aucun document déposé.</p>
      ) : (
        <ul className="ev-docs">
          {c.fichiers.map((f) => (
            <li key={f.id}>
              <Paperclip aria-hidden="true" />
              <b>{f.nom}</b>
              <small>{[f.taille, f.onglet ? TAB_BY_KEY[f.onglet]?.label : null, `déposé ${formatRelative(f.creeLe)}`].filter(Boolean).join(", ")}</small>
              {f.dataUrl && (
                <button type="button" className="tt-lien" onClick={() => downloadDataUrl(f.dataUrl!, f.nom)}>
                  <Download aria-hidden="true" />Télécharger
                </button>
              )}
              {actif &&
                (retrait === f.id ? (
                  <span className="ev-docs__confirme" role="group" aria-label={`Retirer ${f.nom} ?`}>
                    <button type="button" className="tt-lien is-rouge" onClick={() => void deleteFichier(c.id, f.id).then(() => toast.success("Document retiré"), () => undefined).finally(() => setRetrait(null))}>Retirer</button>
                    <button type="button" className="tt-lien" onClick={() => setRetrait(null)}>Annuler</button>
                  </span>
                ) : (
                  <>
                    <button type="button" className="tt-lien" disabled={occupe} onClick={() => ((remplace.current = f), entree.current?.click())}>
                      <RefreshCw aria-hidden="true" />Remplacer
                    </button>
                    <button type="button" className="ev-retirer" aria-label={`Retirer le document ${f.nom}`} onClick={() => setRetrait(f.id)}>
                      <Trash2 aria-hidden="true" />
                    </button>
                  </>
                ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Historique({ id }: { id: string }) {
  const fetchJournal = useCollectes((s) => s.fetchJournal);
  const [entrees, setEntrees] = useState<CollecteJournalEntry[] | null>(null);
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    if (ouvert && entrees === null) void fetchJournal(id).then(setEntrees, () => setEntrees([]));
  }, [ouvert, entrees, id, fetchJournal]);
  return (
    <div className="ev-histoire">
      <button type="button" className="tt-lien" aria-expanded={ouvert} onClick={() => setOuvert((v) => !v)}>
        <History aria-hidden="true" />
        {ouvert ? "Masquer l'historique" : "Voir l'historique"}
      </button>
      {ouvert &&
        (entrees === null ? (
          <p className="ev-aide" role="status">Chargement…</p>
        ) : entrees.length === 0 ? (
          <p className="ev-aide">Rien n'est encore arrivé à cette collecte.</p>
        ) : (
          <ol className="ev-journal">
            {entrees.map((e) => (
              <li key={e.id}>
                <b>{dateCourte(e.at)}</b> {e.actor} : {e.label || e.action}
              </li>
            ))}
          </ol>
        ))}
    </div>
  );
}
