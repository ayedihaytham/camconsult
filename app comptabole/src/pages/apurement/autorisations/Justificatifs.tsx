import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Check, Download, FileText, FolderOpen, Link2, Paperclip, RefreshCw, Search, Upload } from "lucide-react";
import { api } from "@/lib/api";
import { usePermissions } from "@/hooks/usePermissions";
import { cn } from "@/lib/utils";
import { CarteSaisie } from "@/pages/etatsFinanciers/cloture/pieces";
import { lireFichier, messageErreur, telecharger } from "./donnees";

export type Piece = { id: string; nom: string; preuveHash?: string; source: string; sourceDisponible: boolean };
type Manque = { id: string; libelle: string; statut: string; version: number; collecteDemandeId?: string | null };
type Source = { id: string; source: string; nom: string; chemin: string };
export type Parent = "facture" | "bc" | "autorisation" | "declaration";

const SOURCES: Record<string, string> = { apurement_upload: "joint ici", structuration: "Structuration", collecte: "Collecte", stock: "Stock" };
const MAX = 8 * 1024 * 1024;

/** Joindre un fichier à un parent (facture, BC, autorisation, déclaration) : copie de preuve conservée, classée dans Structuration. */
export async function joindre(societeId: string, parentType: Parent, parentId: string, fichier: File) {
  if (fichier.size > MAX) throw new Error("Pièce limitée à 8 Mo.");
  if (!/^(application\/pdf|image\/png|image\/jpeg)$/.test(fichier.type)) throw new Error("PDF, PNG ou JPEG seulement.");
  await api.post("/apurement/pieces", { societeId, parentType, parentId, source: "apurement_upload", nom: fichier.name, dataUrl: await lireFichier(fichier) });
}

/** Le bouton « Joindre » : un fichier choisi part tout de suite ; « Pièce existante » ouvre le choix. */
export function BoutonsJoindre({
  societeId,
  parentType,
  parentId,
  libelle = "Joindre",
  onJoint,
}: {
  societeId: string;
  parentType: Parent;
  parentId: string;
  libelle?: string;
  onJoint: () => void;
}) {
  const [occupe, setOccupe] = useState(false);
  const [choisir, setChoisir] = useState(false);
  return (
    <>
      <label className={cn("efq-b is-petit ap-fichier", occupe && "is-occupe")}>
        <Upload aria-hidden="true" />
        {occupe ? "Envoi…" : libelle}
        <input
          type="file"
          className="sr-only"
          accept="application/pdf,image/png,image/jpeg"
          disabled={occupe}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setOccupe(true);
            try {
              await joindre(societeId, parentType, parentId, f);
              toast.success(`${f.name} joint`);
              onJoint();
            } catch (err) {
              toast.error(messageErreur(err, "Le fichier n'a pas pu être joint."));
            } finally {
              setOccupe(false);
            }
          }}
        />
      </label>
      <button type="button" className="efq-b is-petit" onClick={() => setChoisir(true)}>
        <Link2 aria-hidden="true" />
        Pièce existante
      </button>
      {choisir && <PieceExistante societeId={societeId} parentType={parentType} parentId={parentId} onFermer={() => setChoisir(false)} onAssocie={onJoint} />}
    </>
  );
}

/**
 * Les justificatifs d'un parent : les pièces (téléchargeables), joindre un fichier ou une pièce existante, et « une pièce manque » :
 * suivie en interne, ou demandée au client par une collecte (demande neutre, sans montant).
 */
export function Justificatifs({
  societeId,
  parentType,
  parentId,
  titre = "Justificatifs",
  onChange,
  onPieces,
}: {
  societeId: string;
  parentType: Parent;
  parentId: string;
  titre?: string;
  onChange?: () => void;
  onPieces?: (p: Piece[]) => void;
}) {
  const { canManageCollaborateurs } = usePermissions();
  const [pieces, setPieces] = useState<Piece[] | null>(null);
  const [manques, setManques] = useState<Manque[]>([]);
  const [erreur, setErreur] = useState("");
  const [signaler, setSignaler] = useState(false);
  const [libelle, setLibelle] = useState("");
  const [collectes, setCollectes] = useState<{ id: string; periode: string }[] | null>(null);
  const [demande, setDemande] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const charger = useCallback(async () => {
    try {
      const [p, m] = await Promise.all([
        api.get<Piece[]>(`/apurement/pieces?societeId=${societeId}&parentType=${parentType}&parentId=${parentId}`),
        api.get<Manque[]>(`/apurement/pieces-manquantes?societeId=${societeId}&parentId=${parentId}`),
      ]);
      setPieces(p);
      setManques(m);
      onPieces?.(p);
    } catch (e) {
      setErreur(messageErreur(e, "Les justificatifs n'ont pas pu être lus."));
    }
    // onPieces est un rappel de lecture : pas une dépendance de chargement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [societeId, parentType, parentId]);

  useEffect(() => {
    void charger();
  }, [charger]);

  const apres = () => {
    void charger();
    onChange?.();
  };

  async function geste(fn: () => Promise<unknown>, ok: string) {
    setOccupe(true);
    setErreur("");
    try {
      await fn();
      toast.success(ok);
      apres();
      return true;
    } catch (e) {
      setErreur(messageErreur(e));
      return false;
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section className="ap-pieces" aria-label={titre}>
      <div className="ap-pieces__tete">
        <span>
          <Paperclip aria-hidden="true" />
          {pieces == null ? "Justificatifs…" : pieces.length ? `${pieces.length} justificatif${pieces.length > 1 ? "s" : ""}` : "Aucun justificatif"}
        </span>
        <BoutonsJoindre societeId={societeId} parentType={parentType} parentId={parentId} onJoint={apres} />
        <button type="button" className="efq-lien" aria-expanded={signaler} onClick={() => setSignaler((v) => !v)}>
          Une pièce manque ?
        </button>
      </div>
      {!!pieces?.length && (
        <ul className="ap-pieces__liste">
          {pieces.map((p) => (
            <li key={p.id}>
              <FileText aria-hidden="true" />
              <span>
                <b>{p.nom}</b>
                <small>
                  {SOURCES[p.source] ?? p.source}
                  {!p.sourceDisponible && ", original supprimé, copie conservée"}
                </small>
              </span>
              <button type="button" className="efq-lien" onClick={() => void telecharger(`/pieces/${p.id}/telecharger`, p.nom).catch((e) => setErreur(messageErreur(e)))}>
                <Download aria-hidden="true" />
                Télécharger
              </button>
            </li>
          ))}
        </ul>
      )}
      {signaler && (
        <form
          className="ap-ligne-saisie"
          onSubmit={(e) => {
            e.preventDefault();
            if (!libelle.trim()) return;
            void geste(() => api.post("/apurement/pieces-manquantes", { societeId, parentType, parentId, libelle: libelle.trim() }), "Pièce manquante signalée").then((ok) => {
              if (ok) {
                setLibelle("");
                setSignaler(false);
              }
            });
          }}
        >
          <label className="ef5-champ is-large">
            <span>Pièce manquante</span>
            <input value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="ex. Bon de livraison signé" autoFocus />
          </label>
          <button type="submit" className="efq-b is-petit is-plein" disabled={!libelle.trim() || occupe}>
            Signaler
          </button>
        </form>
      )}
      {manques.length > 0 && (
        <ul className="ap-manques">
          {manques.map((m) => (
            <li key={m.id}>
              <span>
                <b>{m.libelle}</b>
                <small>{m.statut === "validee" ? "vérifiée" : m.statut === "fournie" ? "fournie, à vérifier" : m.collecteDemandeId ? "demandée au client" : "manquante"}</small>
              </span>
              <span className="ap-manques__gestes">
                {m.statut !== "validee" && (
                  <button
                    type="button"
                    className="efq-b is-petit"
                    disabled={occupe}
                    onClick={() =>
                      void geste(
                        () => api.patch(`/apurement/pieces-manquantes/${m.id}`, { expectedVersion: m.version, statut: canManageCollaborateurs ? "validee" : "fournie" }),
                        canManageCollaborateurs ? "Pièce vérifiée" : "Pièce marquée fournie",
                      )
                    }
                  >
                    <Check aria-hidden="true" />
                    {canManageCollaborateurs ? "Pièce vérifiée" : "Fournie"}
                  </button>
                )}
                {!m.collecteDemandeId && m.statut !== "validee" && (
                  <button
                    type="button"
                    className="efq-lien"
                    aria-expanded={demande === m.id}
                    onClick={() => {
                      setDemande(demande === m.id ? null : m.id);
                      if (!collectes) api.get<{ id: string; periode: string }[]>(`/collectes?societeId=${societeId}`).then(setCollectes, (e) => setErreur(messageErreur(e)));
                    }}
                  >
                    Demander au client
                  </button>
                )}
              </span>
              {demande === m.id && (
                <div className="ap-manques__collecte">
                  <p>Le client reçoit une demande de justificatif neutre dans sa collecte, sans montant ni mention d'Apurement.</p>
                  {collectes == null ? (
                    <p>Collectes…</p>
                  ) : collectes.length === 0 ? (
                    <p>Aucune collecte ouverte pour cette société.</p>
                  ) : (
                    <div className="ef2-choix" role="group" aria-label="Collecte où demander la pièce">
                      {collectes.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          disabled={occupe}
                          onClick={() =>
                            void geste(() => api.post(`/apurement/pieces-manquantes/${m.id}/demander-collecte`, { collecteId: c.id, confirmer: true }), `Pièce demandée dans la collecte ${c.periode}`).then(
                              (ok) => ok && setDemande(null),
                            )
                          }
                        >
                          {c.periode}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
    </section>
  );
}

/** Associer un document déjà présent (dossier Apurement de Structuration, ou toute la société : Collecte, Stock). L'original reste à sa place. */
export function PieceExistante({
  societeId,
  parentType,
  parentId,
  onFermer,
  onAssocie,
}: {
  societeId: string;
  parentType: Parent;
  parentId: string;
  onFermer: () => void;
  onAssocie: () => void;
}) {
  const [dossier, setDossier] = useState<{ id: string; chemin: string } | null>(null);
  const [portee, setPortee] = useState<"dossier" | "societe">("dossier");
  const [q, setQ] = useState("");
  const [sources, setSources] = useState<Source[] | null>(null);
  const [choix, setChoix] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [tour, setTour] = useState(0);

  useEffect(() => {
    let vivant = true;
    api.post<{ id: string; chemin: string }>("/apurement/pieces/dossier", { societeId, parentType, parentId }).then(
      (d) => vivant && setDossier(d),
      (e) => vivant && setErreur(messageErreur(e)),
    );
    return () => {
      vivant = false;
    };
  }, [societeId, parentType, parentId, tour]);

  useEffect(() => {
    if (!dossier) return;
    let vivant = true;
    setSources(null);
    setChoix("");
    const t = setTimeout(() => {
      const p = new URLSearchParams({ societeId, q });
      if (portee === "dossier") p.set("folderId", dossier.id);
      api.get<Source[]>(`/apurement/pieces/sources?${p}`).then(
        (r) => vivant && setSources(r),
        (e) => {
          if (!vivant) return;
          setErreur(messageErreur(e));
          setSources([]);
        },
      );
    }, 200);
    return () => {
      vivant = false;
      clearTimeout(t);
    };
  }, [dossier, societeId, portee, q]);

  const associer = async () => {
    const s = sources?.find((x) => `${x.source}:${x.id}` === choix);
    if (!s) return;
    setOccupe(true);
    setErreur("");
    try {
      await api.post("/apurement/pieces", { societeId, parentType, parentId, source: s.source, sourceId: s.id });
      toast.success(`${s.nom} associé`);
      onAssocie();
      onFermer();
    } catch (e) {
      setErreur(messageErreur(e, "Association impossible : vérifiez que le document est toujours disponible."));
    } finally {
      setOccupe(false);
    }
  };

  return (
    <CarteSaisie className="ap ap-sombre ap-fen"
      titre="Associer une pièce existante"
      sous="Un document de cette société. Son original reste à sa place ; une copie de preuve est conservée ici."
      onFermer={onFermer}
      large
      pied={
        <>
          <button type="button" className="efq-lien" onClick={() => setTour((n) => n + 1)}>
            <RefreshCw aria-hidden="true" />
            Actualiser
          </button>
          <span className="ap-espace" />
          <button type="button" className="efq-b" onClick={onFermer}>
            Annuler
          </button>
          <button type="button" className="efq-b is-plein" disabled={!choix || occupe} onClick={() => void associer()}>
            <Check aria-hidden="true" />
            {occupe ? "Association…" : "Associer le document"}
          </button>
        </>
      }
    >
      {dossier && (
        <p className="ap-dossier">
          <FolderOpen aria-hidden="true" />
          <span>
            Dossier de destination : {dossier.chemin}.{" "}
            <Link to={`/structuration?societe=${societeId}&dossier=${dossier.id}`} target="_blank" rel="noopener noreferrer" className="efq-lien">
              Ouvrir dans Structuration
            </Link>
          </span>
        </p>
      )}
      <div className="ap-existante__outils">
        <div className="ef2-choix" role="group" aria-label="Où chercher">
          <button type="button" aria-pressed={portee === "dossier"} onClick={() => setPortee("dossier")}>
            Ce dossier Apurement
          </button>
          <button type="button" aria-pressed={portee === "societe"} onClick={() => setPortee("societe")}>
            Toute la société
          </button>
        </div>
        <label className="ap-cherche">
          <Search aria-hidden="true" />
          <span className="sr-only">Nom du document</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nom du document" />
        </label>
      </div>
      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
      {sources == null ? (
        <p className="bq-attente">Les documents arrivent…</p>
      ) : sources.length === 0 ? (
        <p className="ap-doux">
          {portee === "dossier"
            ? "Aucun PDF, PNG ou JPEG dans ce dossier. Cherchez dans toute la société, ou déposez le fichier dans Structuration puis actualisez."
            : "Aucun document compatible. Ajoutez un PDF, PNG ou JPEG dans Structuration ou Collecte, ou joignez le fichier directement."}
        </p>
      ) : (
        <ul className="ap-existante" aria-label="Documents disponibles">
          {sources.map((s) => {
            const cle = `${s.source}:${s.id}`;
            return (
              <li key={cle}>
                <button type="button" aria-pressed={choix === cle} onClick={() => setChoix(cle)}>
                  <FileText aria-hidden="true" />
                  <span>
                    <b>{s.nom}</b>
                    <small>{s.chemin}</small>
                  </span>
                  {choix === cle && <Check aria-hidden="true" className="ap-existante__coche" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {sources?.length === 200 && <p className="ap-doux">200 documents affichés : précisez le nom pour affiner.</p>}
    </CarteSaisie>
  );
}
