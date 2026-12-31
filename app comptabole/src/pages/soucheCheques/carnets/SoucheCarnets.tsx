import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Check, ChevronDown, FileSpreadsheet, FileText, Plus, Printer, Receipt, Search, Send, Upload } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { banquesDe, carnets, compteurs, garde, SANS_BANQUE, tampon, vierge, type Carnet, type FiltreSouche } from "@/lib/soucheCarnets";
import { fmtDate, fmtMontant, SEUIL_ATTENTE_JOURS } from "@/lib/soucheCheques/model";
import { cn } from "@/lib/utils";
import { useSocieteById, useSocietes } from "@/store/data";
import { useSoucheCheques, type SoucheChequeInput } from "@/store/soucheCheques";
import type { SoucheCheque } from "@/types";
import { CarteSaisie, CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { AjoutPlage } from "./AjoutPlage";
import { ImportCheques } from "./ImportCheques";
import { SaisieCheque } from "./SaisieCheque";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./carnets.css";
import { parCodeClient } from "@/lib/societes/ordre";

const aujourdhui = () => {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const versInput = (c: SoucheCheque): SoucheChequeInput => ({
  banque: c.banque,
  numCheque: c.numCheque,
  dateEmission: c.dateEmission,
  beneficiaire: c.beneficiaire,
  motif: c.motif,
  montant: c.montant,
  devise: c.devise,
  debite: c.debite,
  dateDebit: c.dateDebit,
});

/** Où s'ouvre la saisie d'un nouveau chèque : au bout du carnet de sa banque, ou en tête de la souche. */
type Nouveau = { banque: string } | null;
type Filtre = FiltreSouche | "aenvoyer";

/** Rempli (bénéficiaire ou montant) et jamais parti : la société peut l'envoyer au cabinet. */
const aEnvoyer = (c: SoucheCheque) => !c.envoi && (c.montant !== 0 || c.beneficiaire !== "");

const jourMois = (iso?: string | null) => {
  const m = iso ? /^\d{4}-(\d{2})-(\d{2})/.exec(iso) : null;
  return m ? `${m[2]}/${m[1]}` : "";
};

/**
 * La souche de chèques d'une société, « les carnets » (docs/souche-carnets.md) : un carnet par banque, chaque chèque est un talon dans
 * l'ordre des n°, avec son tampon (débité, à débiter, en attente). Le tampon débite d'un geste ; un talon s'ouvre sur place pour être modifié.
 *
 * Côté admin, la société vient de l'adresse (/souche-cheques/:societeId). Côté société (« Ma souche », responsable ou délégué), la même
 * page est figée sur la société du compte : `societeFixe`, sans changement de société, et le compte y crée ses chèques lui-même.
 */
export function SoucheCarnets({ societeFixe }: { societeFixe?: string } = {}) {
  const params = useParams();
  const espaceSociete = societeFixe !== undefined;
  const societeId = espaceSociete ? societeFixe : (params.societeId ?? "");
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const perms = usePermissions();
  const { canSeeSociete } = perms;
  // Le compte société est en lecture seule ailleurs ; sa souche, il la tient lui-même.
  const lectureSeule = espaceSociete ? false : perms.lectureSeule;
  const autres = useMemo(
    () => (espaceSociete ? [] : toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b))),
    [toutes, canSeeSociete, espaceSociete],
  );
  const nom = societe?.raisonSociale ?? "Société";

  const list = useSoucheCheques((s) => s.list);
  const fetchList = useSoucheCheques((s) => s.fetchList);
  const clear = useSoucheCheques((s) => s.clear);
  const create = useSoucheCheques((s) => s.create);
  const update = useSoucheCheques((s) => s.update);
  const remove = useSoucheCheques((s) => s.remove);
  const importLignes = useSoucheCheques((s) => s.importLignes);
  const envoyer = useSoucheCheques((s) => s.envoyer);
  const [aConfirmer, setAConfirmer] = useState(false);

  const [aCharge, setACharge] = useState(false);
  const [q, setQ] = useState("");
  const [banque, setBanque] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState<Nouveau>(null);
  const [aSupprimer, setASupprimer] = useState<SoucheCheque | null>(null);
  const [importer, setImporter] = useState(false);
  const [plage, setPlage] = useState(false);
  const [ajoutEnCours, setAjoutEnCours] = useState(false);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    let courant = true;
    setACharge(false);
    if (!societeId) {
      setACharge(true);
      return;
    }
    void fetchList(societeId)
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
      clear();
    };
  }, [societeId, fetchList, clear]);


  const visibles = useMemo(
    () => list.filter((c) => (filtre === "aenvoyer" ? aEnvoyer(c) && garde(c, { q, banque: null, filtre: null }) : garde(c, { q, banque: null, filtre }))),
    [list, q, filtre],
  );
  const tousCarnets = useMemo(() => carnets(list), [list]);
  const banques = useMemo(() => banquesDe(list), [list]);
  const filtrant = Boolean(q.trim() || filtre);
  const idsVisibles = new Set(visibles.map((c) => c.id));
  // Une banque à la fois : celle choisie, à défaut la première ; si la recherche ne trouve rien chez elle, la première banque qui répond.
  const choisie = tousCarnets.find((c) => c.banque === banque) ?? tousCarnets[0];
  const active =
    choisie && filtrant && !choisie.cheques.some((x) => idsVisibles.has(x.id))
      ? (tousCarnets.find((c) => c.cheques.some((x) => idsVisibles.has(x.id))) ?? choisie)
      : choisie;
  const montres = active?.cheques.filter((x) => idsVisibles.has(x.id)) ?? [];
  const cpt = compteurs(active?.cheques ?? []);
  const retournes = list.filter((c) => c.envoi === "a_corriger");
  // Ce que « Envoyer au cabinet » fait partir : les chèques de la banque jamais envoyés, et tous ceux que le cabinet a renvoyés.
  const aPartir = espaceSociete ? (active?.cheques.filter(aEnvoyer).length ?? 0) + retournes.length : 0;
  const enEdition = edition ? (list.find((c) => c.id === edition) ?? null) : null;

  const toutAfficher = () => (setQ(""), setFiltre(null));

  async function partir(c: Carnet) {
    setAConfirmer(false);
    try {
      const n = await envoyer(societeId, c.banque === SANS_BANQUE ? "" : c.banque);
      setFiltre(null);
      toast.success(`${n} chèque${n > 1 ? "s" : ""} envoyé${n > 1 ? "s" : ""} au cabinet`);
    } catch {
      // Message déjà affiché par le store.
    }
  }

  function ouvrirNouveau(b: string) {
    setEdition(null);
    setNouveau({ banque: b });
  }

  async function ajouter(data: SoucheChequeInput) {
    await create(societeId, data);
    toast.success(`Chèque ${data.numCheque} ajouté à la souche`);
  }

  /** « Ajouter des n° de chèque » : un talon vierge par n°, sur la banque choisie ; un n° déjà dans la souche est ignoré. */
  async function ajouterPlage(numeros: string[], b: string) {
    setAjoutEnCours(true);
    try {
      const lignes = numeros.map((numCheque) => ({ banque: b, numCheque, dateEmission: null, beneficiaire: "", motif: "", montant: 0, devise: "TND" as const, debite: false, dateDebit: null }));
      const { importes, ignores } = await importLignes(societeId, lignes);
      setPlage(false);
      setBanque(b);
      setFiltre(null);
      toast.success(
        `${importes} chèque${importes > 1 ? "s" : ""} ajouté${importes > 1 ? "s" : ""} au carnet ${b}` +
          (ignores ? `, ${ignores} déjà dans la souche` : ""),
      );
    } catch {
      // Message déjà affiché par le store.
    } finally {
      setAjoutEnCours(false);
    }
  }

  async function modifier(c: SoucheCheque, data: SoucheChequeInput) {
    await update(c.id, data);
    toast.success(`Chèque ${data.numCheque} modifié`);
  }

  /** Le tampon : débité aujourd'hui, ou remis à débiter ; « Annuler » rend l'état d'avant. */
  async function basculer(c: SoucheCheque) {
    const avant = versInput(c);
    const apres = { ...avant, debite: !c.debite, dateDebit: c.debite ? null : aujourdhui() };
    try {
      await update(c.id, apres);
      toast.success(apres.debite ? `Chèque ${c.numCheque} débité aujourd'hui` : `Chèque ${c.numCheque} remis à débiter`, {
        action: { label: "Annuler", onClick: () => void update(c.id, avant).catch(() => undefined) },
      });
    } catch {
      // Message déjà affiché par le store.
    }
  }

  async function exporter(type: "xlsx" | "pdf" | "imprimer") {
    // La fenêtre d'impression s'ouvre tout de suite, avant la génération (asynchrone), pour ne pas être bloquée.
    const w = type === "imprimer" ? window.open("", "_blank") : null;
    setOccupe(true);
    try {
      if (type === "xlsx") {
        const { exportSoucheChequesStyled } = await import("@/lib/soucheCheques/exportStyled");
        await exportSoucheChequesStyled(visibles, nom);
        return;
      }
      const { buildSouchePdf } = await import("@/lib/soucheCheques/pdf");
      const { doc, fileName } = await buildSouchePdf(visibles, nom);
      if (type === "pdf" || !w) {
        doc.save(fileName);
        if (type === "imprimer") toast.info("Fenêtre d'impression bloquée : le PDF a été téléchargé.");
        return;
      }
      doc.autoPrint();
      w.location.href = doc.output("bloburl") as unknown as string;
    } catch {
      w?.close();
      toast.error(type === "xlsx" ? "Export Excel impossible" : type === "pdf" ? "PDF impossible" : "Impression impossible");
    } finally {
      setOccupe(false);
    }
  }

  const rienAExporter = occupe || visibles.length === 0;
  const nomBanque = active?.banque ?? "";
  const reste = (c: Carnet) =>
    c.restes.length ? (
      c.restes.map((t) => (
        <span key={t.devise}>
          {fmtMontant(t.restant)} <i>{t.devise}</i>
        </span>
      ))
    ) : (
      <span className="sc-onglet__ok">{c.cheques.every((x) => x.debite) ? "Tout débité" : `${c.cheques.filter(vierge).length} à remplir`}</span>
    );
  const filtres: [Filtre, string, number][] = [
    ["aenvoyer", "À envoyer", espaceSociete ? (active?.cheques.filter(aEnvoyer).length ?? 0) : 0],
    ["adebiter", "À débiter", cpt.aDebiter],
    ["attente", `Plus de ${SEUIL_ATTENTE_JOURS} jours`, cpt.attente],
    ["aremplir", "À remplir", cpt.aRemplir],
    ["debites", "Débités", cpt.debites],
  ];

  const talon = (c: SoucheCheque) => {
    const t = tampon(c);
    const vide = vierge(c);
    const modifier_ = () => (setNouveau(null), setEdition(c.id));
    // Parti au cabinet : la société ne peut plus que le pointer débité.
    const fige = espaceSociete && (c.envoi === "envoye" || c.envoi === "valide");
    return (
      <li key={c.id} className={cn("sc-talon", c.debite && "is-debite", vide && "is-vide")}>
        <span className="sc-talon__num">{c.numCheque || "–"}</span>
        <span className="sc-talon__date">{fmtDate(c.dateEmission) || "–"}</span>
        <span className="sc-talon__qui">
          <b>{c.beneficiaire || (vide ? "Talon à remplir" : "Bénéficiaire non renseigné")}</b>
          {c.motif && <small>{c.motif}</small>}
        </span>
        {vide ? (
          <b className="sc-talon__mt is-vide"><span aria-hidden="true">–</span><span className="sr-only">Montant à remplir</span></b>
        ) : (
          <b className="sc-talon__mt">
            {fmtMontant(c.montant)} <small>{c.devise}</small>
          </b>
        )}
        <span className="sc-talon__etat">
          {c.envoi === "a_corriger" ? (
            <span className="sc-etat is-ambre">À corriger</span>
          ) : c.envoi === "valide" ? (
            <span className="sc-etat is-vert">Validé par le cabinet</span>
          ) : c.envoi === "envoye" ? (
            <span className="sc-etat is-vert">Envoyé le {jourMois(c.envoyeeLe)}</span>
          ) : espaceSociete && aEnvoyer(c) ? (
            <span className="sc-etat is-bleu">À envoyer</span>
          ) : null}
          <span className={cn("sc-etat", vide ? "is-gris" : t.ton === "ambre" ? "is-gris" : `is-${t.ton}`)}>{vide ? "À remplir" : t.texte.replace(", ", " · ")}</span>
        </span>
        {!lectureSeule && (
          <span className="sc-talon__gestes">
            {vide ? (
              <button type="button" className="sc-b is-action" aria-label={`Remplir le chèque ${c.numCheque}`} onClick={modifier_}>
                Remplir
              </button>
            ) : (
              <button
                type="button"
                className={cn("sc-b is-debit", !c.debite && "is-action")}
                aria-label={`${c.debite ? "Remettre à débiter" : "Marquer débité"} : chèque ${c.numCheque}`}
                onClick={() => void basculer(c)}
              >
                {c.debite ? "Remettre à débiter" : "Marquer débité"}
              </button>
            )}
            {!vide && !fige && (
              <button type="button" className="sc-b" aria-label={`Modifier le chèque ${c.numCheque}`} onClick={modifier_}>
                Modifier
              </button>
            )}
            {!fige && (
              <button type="button" className="sc-b is-rouge" aria-label={`Supprimer le chèque ${c.numCheque}`} onClick={() => setASupprimer(c)}>
                Supprimer
              </button>
            )}
          </span>
        )}
      </li>
    );
  };

  return (
    <div className="tt ef bq sc">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Souches", to: "/souche-cheques" }} />
        <header className="sc-haut" data-tour="page-identity">
          <div className="sc-haut__titre">
            <h1>{espaceSociete ? "Ma souche de chèques" : "Souche de chèques"}</h1>
            {!espaceSociete && autres.length > 1 ? (
              <MenuEtats
                libelle="Changer de société"
                texte={nom}
                icone={ChevronDown}
                inverse
                choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/souche-cheques/${s.id}`) }))}
              />
            ) : (
              <p>{nom}</p>
            )}
          </div>
          {list.length > 0 && (
            <label className="tt-recherche sc-haut__recherche" data-tour="cheques-filters">
              <Search aria-hidden="true" />
              <span className="sr-only">Chercher un chèque</span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, bénéficiaire, motif" />
            </label>
          )}
          <div className="sc-haut__gestes" data-tour="cheques-actions">
            {!lectureSeule && (
              <button type="button" className="sc-b sc-a2" onClick={() => setImporter(true)}>
                <Upload aria-hidden="true" />
                Importer
              </button>
            )}
            {list.length > 0 && (
              <>
                <button type="button" className="sc-b sc-a2" disabled={rienAExporter} onClick={() => void exporter("imprimer")}>
                  <Printer aria-hidden="true" />
                  Imprimer
                </button>
                <button type="button" className="sc-b sc-a2" disabled={rienAExporter} onClick={() => void exporter("xlsx")}>
                  <FileSpreadsheet aria-hidden="true" />
                  Excel
                </button>
                <button type="button" className="sc-b sc-a2" disabled={rienAExporter} onClick={() => void exporter("pdf")}>
                  <FileText aria-hidden="true" />
                  PDF
                </button>
              </>
            )}
            {!lectureSeule && (
              <button type="button" data-tour="page-primary-action" className="sc-b is-plein sc-a1" onClick={() => ouvrirNouveau(nomBanque === SANS_BANQUE ? "" : nomBanque)}>
                <Plus aria-hidden="true" />
                Nouveau chèque
              </button>
            )}
          </div>
        </header>

        {espaceSociete && retournes.length > 0 && (
          <p className="sc-motif">
            <b>Le cabinet demande :</b> {[...new Set(retournes.map((c) => c.motifRenvoi).filter(Boolean))].join(" · ")}
          </p>
        )}

        {!aCharge ? (
          <p className="bq-attente is-sombre">La souche arrive sur la table…</p>
        ) : !active ? (
          <div className="bq-vide">
            <Receipt aria-hidden="true" />
            <h2>Aucun chèque dans la souche</h2>
            {!lectureSeule && (
              <span className="sc-vide__gestes">
                <button type="button" className="efq-b is-plein" onClick={() => setPlage(true)}>
                  <Plus aria-hidden="true" />
                  Ajouter une souche
                </button>
              </span>
            )}
          </div>
        ) : (
          <div className="sc-carnets" data-tour="cheques-register">
            <section className="sc-carnet" aria-labelledby="sc-banque">
              <div className="sc-onglets">
                <div role="group" aria-label="Banque">
                  {tousCarnets.map((c) => (
                    <button key={c.banque} type="button" className="sc-onglet" aria-pressed={c.banque === active.banque} onClick={() => setBanque(c.banque)}>
                      <b>{c.banque}</b>
                      <em>{reste(c)}</em>
                      <small>
                        {c.cheques.length} chèque{c.cheques.length > 1 ? "s" : ""}
                      </small>
                    </button>
                  ))}
                </div>
                {!lectureSeule && (
                  <button type="button" className="sc-b is-action sc-ajout" onClick={() => setPlage(true)}>
                    <Plus aria-hidden="true" />
                    Ajouter une souche
                  </button>
                )}
              </div>
              <h2 id="sc-banque" className="sr-only">
                {active.banque}
              </h2>
              <div className="sc-outils">
                <div className="sc-filtres" role="group" aria-label="Chèques affichés">
                  <button type="button" aria-pressed={!filtre} onClick={() => setFiltre(null)}>
                    Tous
                  </button>
                  {filtres
                    .filter(([k, , n]) => n > 0 || filtre === k)
                    .map(([k, libelle, n]) => (
                      <button key={k} type="button" aria-pressed={filtre === k} onClick={() => setFiltre(filtre === k ? null : k)}>
                        {libelle} ({n})
                      </button>
                    ))}
                </div>
                {active.premier && (
                  <small className="sc-outils__num">{active.premier !== active.dernier ? `n° ${active.premier} à ${active.dernier}` : `n° ${active.premier}`}</small>
                )}
                {aPartir > 0 && (
                  <button type="button" className="sc-b is-plein sc-envoyer" onClick={() => setAConfirmer(true)}>
                    <Send aria-hidden="true" />
                    Envoyer au cabinet ({aPartir})
                  </button>
                )}
              </div>
              {montres.length === 0 ? (
                <div className="ef5-rien sc-rien">
                  <p>Aucun chèque ne répond à ces filtres.</p>
                  <button type="button" className="sc-b" onClick={toutAfficher}>
                    Tout afficher
                  </button>
                </div>
              ) : (
                <ol className="sc-talons">{montres.map(talon)}</ol>
              )}
              {!lectureSeule && (
                <div className="sc-pied">
                  <button type="button" className="sc-b" onClick={() => ouvrirNouveau(active.banque === SANS_BANQUE ? "" : active.banque)}>
                    {active.banque === SANS_BANQUE ? "Chèque suivant sans banque" : `Chèque suivant sur ${active.banque}`}
                  </button>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {aConfirmer && active && (
        <Confirmer
          className="sc-fen"
          principal
          titre={`Envoyer ${aPartir} chèque${aPartir > 1 ? "s" : ""} au cabinet ?`}
          texte="Une fois envoyés, ils ne peuvent plus être modifiés ni supprimés. Vous pourrez toujours les marquer débités."
          action="Envoyer"
          onFermer={() => setAConfirmer(false)}
          onOui={() => void partir(active)}
        />
      )}
      {(nouveau || enEdition) && (
        <CarteSaisie
          className="sc-fen"
          large
          titre={enEdition ? `Modifier le chèque ${enEdition.numCheque}` : "Nouveau chèque"}
          onFermer={() => (setNouveau(null), setEdition(null))}
        >
          <SaisieCheque
            key={enEdition?.id ?? nouveau?.banque}
            source={enEdition}
            banqueParDefaut={nouveau?.banque}
            banques={banques}
            liste={list}
            onEnregistrer={(data) => (enEdition ? modifier(enEdition, data) : ajouter(data))}
            onFermer={() => (setNouveau(null), setEdition(null))}
          />
        </CarteSaisie>
      )}
      {plage && (
        <AjoutPlage occupe={ajoutEnCours} onAjouter={(n, b) => void ajouterPlage(n, b)} onFermer={() => setPlage(false)} />
      )}
      {importer && <ImportCheques societeId={societeId} liste={list} onFermer={() => setImporter(false)} />}
      {aSupprimer && (
        <Confirmer
          className="sc-fen"
          titre={`Supprimer le chèque ${aSupprimer.numCheque} ?`}
          texte={`Le chèque de ${fmtMontant(aSupprimer.montant)} ${aSupprimer.devise} à ${aSupprimer.beneficiaire || "un bénéficiaire non renseigné"} disparaît de la souche de ${nom}.`}
          action="Supprimer"
          onFermer={() => setASupprimer(null)}
          onOui={() => {
            const c = aSupprimer;
            setASupprimer(null);
            void remove(c.id).then(
              () => toast.success(`Chèque ${c.numCheque} supprimé`),
              () => undefined,
            );
          }}
        />
      )}
    </div>
  );
}
