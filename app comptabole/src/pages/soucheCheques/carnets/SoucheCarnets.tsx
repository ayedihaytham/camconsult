import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ArrowRight, Check, ChevronDown, Download, FileSpreadsheet, FileText, Pencil, Plus, Printer, Receipt, Search, Trash2, Upload } from "lucide-react";
import { usePermissions } from "@/hooks/usePermissions";
import { banquesDe, carnets, compteurs, garde, SANS_BANQUE, tampon, type FiltreSouche } from "@/lib/soucheCarnets";
import { fmtDate, fmtMontant, SEUIL_ATTENTE_JOURS } from "@/lib/soucheCheques/model";
import { cn } from "@/lib/utils";
import { useSocieteById, useSocietes } from "@/store/data";
import { useSoucheCheques, type SoucheChequeInput } from "@/store/soucheCheques";
import type { SoucheCheque } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { ImportCheques } from "./ImportCheques";
import { SaisieCheque } from "./SaisieCheque";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./carnets.css";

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

/**
 * La souche de chèques d'une société, « les carnets » (docs/souche-carnets.md) : un carnet par banque, chaque chèque est un talon dans
 * l'ordre des n°, avec son tampon (débité, à débiter, en attente). Le tampon débite d'un geste ; un talon s'ouvre sur place pour être modifié.
 * `integre` : dans le dossier du client.
 */
export function SoucheCarnets({ integre = false }: { integre?: boolean }) {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { lectureSeule, canSeeSociete } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => a.raisonSociale.localeCompare(b.raisonSociale, "fr")), [toutes, canSeeSociete]);
  const nom = societe?.raisonSociale ?? "Société";

  const list = useSoucheCheques((s) => s.list);
  const fetchList = useSoucheCheques((s) => s.fetchList);
  const clear = useSoucheCheques((s) => s.clear);
  const create = useSoucheCheques((s) => s.create);
  const update = useSoucheCheques((s) => s.update);
  const remove = useSoucheCheques((s) => s.remove);

  const [aCharge, setACharge] = useState(false);
  const [q, setQ] = useState("");
  const [banque, setBanque] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<FiltreSouche>(null);
  const [edition, setEdition] = useState<string | null>(null);
  const [nouveau, setNouveau] = useState<Nouveau>(null);
  const [aSupprimer, setASupprimer] = useState<SoucheCheque | null>(null);
  const [importer, setImporter] = useState(false);
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    let courant = true;
    setACharge(false);
    void fetchList(societeId)
      .catch(() => undefined)
      .finally(() => courant && setACharge(true));
    return () => {
      courant = false;
      clear();
    };
  }, [societeId, fetchList, clear]);


  const visibles = useMemo(() => list.filter((c) => garde(c, { q, banque, filtre })), [list, q, banque, filtre]);
  const tousCarnets = useMemo(() => carnets(list), [list]);
  const nomsBanques = tousCarnets.map((c) => c.banque);
  const banques = useMemo(() => banquesDe(list), [list]);
  const cpt = useMemo(() => compteurs(list), [list]);
  const filtrant = Boolean(q.trim() || banque || filtre);
  const idsVisibles = new Set(visibles.map((c) => c.id));
  const affiches = tousCarnets
    .map((c) => ({ ...c, montres: c.cheques.filter((x) => idsVisibles.has(x.id) || x.id === edition) }))
    .filter((c) => c.montres.length > 0 || (nouveau && (nouveau.banque.trim() || SANS_BANQUE) === c.banque));
  const nouveauEnTete = nouveau && !nomsBanques.includes(nouveau.banque.trim() || SANS_BANQUE);

  const choisirFiltre = (k: Exclude<FiltreSouche, null>) => setFiltre((v) => (v === k ? null : k));
  const toutAfficher = () => (setQ(""), setBanque(null), setFiltre(null));

  function ouvrirNouveau(b: string) {
    setEdition(null);
    setNouveau({ banque: b });
  }

  async function ajouter(data: SoucheChequeInput) {
    await create(societeId, data);
    toast.success(`Chèque ${data.numCheque} ajouté à la souche`);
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

  const phrase = "Un carnet par banque, les chèques dans l'ordre de la souche. Le tampon d'un talon le marque débité d'un geste.";
  const totaux: TotalEntete[] =
    aCharge && list.length === 0
      ? []
      : [
          { cle: "adebiter", valeur: cpt.aDebiter, libelle: cpt.aDebiter > 1 ? "chèques à débiter" : "chèque à débiter", actif: filtre === "adebiter", onChoisir: () => choisirFiltre("adebiter") },
          ...cpt.restes.map((t) => ({ cle: `reste-${t.devise}`, valeur: fmtMontant(t.restant), libelle: `${t.devise} pas encore débités` })),
          { cle: "attente", valeur: cpt.attente, libelle: `émis il y a plus de ${SEUIL_ATTENTE_JOURS} jours`, alerte: cpt.attente > 0, actif: filtre === "attente", onChoisir: () => choisirFiltre("attente") },
        ];

  const outils = list.length > 0 && (
    <>
      <label className={integre ? "ef5-cherche-sombre" : "tt-recherche"}>
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher un chèque</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="N°, bénéficiaire, motif, banque" />
      </label>
      {nomsBanques.length > 1 && (
        <div className={cn("ef2-choix", !integre && "is-sombre")} role="group" aria-label="Banque">
          <button type="button" aria-pressed={!banque} onClick={() => setBanque(null)}>
            Toutes les banques
          </button>
          {nomsBanques.map((b) => (
            <button key={b} type="button" aria-pressed={banque === b} onClick={() => setBanque(banque === b ? null : b)}>
              {b}
            </button>
          ))}
        </div>
      )}
      {filtrant && (
        <button type="button" className={integre ? "efq-lien" : "efq-lien-sombre"} onClick={toutAfficher}>
          Tout afficher
        </button>
      )}
    </>
  );

  const bouton = integre ? "efq-b is-petit" : "em-b";
  const actions = (
    <>
      {!lectureSeule && (
        <button type="button" className={bouton} onClick={() => setImporter(true)}>
          <Upload aria-hidden="true" />
          Importer
        </button>
      )}
      {list.length > 0 && (
        <MenuEtats
          libelle="Exporter la souche, ce qui est affiché"
          texte={occupe ? "Export…" : "Exporter"}
          icone={Download}
          classe={bouton}
          choix={[
            { libelle: "Excel, avec le gabarit du cabinet", icone: FileSpreadsheet, onChoisir: () => void exporter("xlsx"), desactive: occupe || visibles.length === 0 },
            { libelle: "PDF", icone: FileText, onChoisir: () => void exporter("pdf"), desactive: occupe || visibles.length === 0 },
            { libelle: "Imprimer", icone: Printer, onChoisir: () => void exporter("imprimer"), desactive: occupe || visibles.length === 0 },
          ]}
        />
      )}
      {!lectureSeule && (
        <button type="button" data-tour="page-primary-action" className={cn(bouton, "is-plein")} onClick={() => ouvrirNouveau(banque && banque !== SANS_BANQUE ? banque : "")}>
          <Plus aria-hidden="true" />
          Nouveau chèque
        </button>
      )}
    </>
  );

  const saisieNouveau = (b: string) => (
    <SaisieCheque source={null} banqueParDefaut={b} banques={banques} liste={list} onEnregistrer={ajouter} onFermer={() => setNouveau(null)} />
  );

  const talon = (c: SoucheCheque) => {
    if (edition === c.id)
      return (
        <li key={c.id} className="sc-talon is-edition">
          <SaisieCheque source={c} banques={banques} liste={list} onEnregistrer={(data) => modifier(c, data)} onFermer={() => setEdition(null)} />
        </li>
      );
    const t = tampon(c);
    return (
      <li key={c.id} className={cn("sc-talon", c.debite && "is-debite")}>
        <span className="sc-talon__num">{c.numCheque || "–"}</span>
        <span className="sc-talon__date">{fmtDate(c.dateEmission) || "–"}</span>
        <span className="sc-talon__qui">
          <b>{c.beneficiaire || "Bénéficiaire non renseigné"}</b>
          {c.motif && <small>{c.motif}</small>}
        </span>
        <b className="sc-talon__mt">
          {fmtMontant(c.montant)} <small>{c.devise}</small>
        </b>
        {lectureSeule ? (
          <span className={cn("sc-tampon is-lu", `is-${t.ton}`)}>
            {c.debite && <Check aria-hidden="true" />}
            {t.texte}
          </span>
        ) : (
          <button
            type="button"
            className={cn("sc-tampon", `is-${t.ton}`)}
            aria-pressed={c.debite}
            aria-label={`Chèque ${c.numCheque} : ${t.texte}. ${c.debite ? "Remettre à débiter" : "Marquer débité aujourd'hui"}`}
            onClick={() => void basculer(c)}
          >
            {c.debite && <Check aria-hidden="true" />}
            {t.texte}
          </button>
        )}
        {!lectureSeule && (
          <span className="sc-talon__gestes">
            <MenuEtats
              libelle={`Gestes pour le chèque ${c.numCheque}`}
              choix={[
                { libelle: "Modifier le chèque", icone: Pencil, onChoisir: () => (setNouveau(null), setEdition(c.id)) },
                { libelle: "Supprimer le chèque", icone: Trash2, rouge: true, onChoisir: () => setASupprimer(c) },
              ]}
            />
          </span>
        )}
      </li>
    );
  };

  return (
    <div className={cn(!integre && "tt", "ef bq sc", integre && "is-integre")}>
      <div className={cn(!integre && "tt__large")}>
        {!integre && <CoinEtats retour={{ libelle: "Souches", to: "/souche-cheques" }} />}
        {integre ? (
          <>
            <header className="efu-tete is-integre" data-tour="page-identity">
              <div>
                <h3 className="ef-titre-integre">Souche de chèques</h3>
                <p>{phrase}</p>
              </div>
              <span className="efu-tete__actions">{actions}</span>
            </header>
            {list.length > 0 && (
              <div className="ef5-filtres" data-tour="cheques-filters">
                {totaux
                  .filter((t) => t.onChoisir && t.valeur)
                  .map((t) => (
                    <button key={t.cle} type="button" className="efq-b is-petit" aria-pressed={t.actif ?? undefined} onClick={t.onChoisir}>
                      {t.valeur} {t.libelle}
                    </button>
                  ))}
                {outils}
              </div>
            )}
          </>
        ) : (
          <EnteteModule
            dataTour="page-identity"
            surtitre={`${societe?.code ? `${societe.code}, ` : ""}chèques émis`}
            titre={
              autres.length > 1 ? (
                <MenuEtats
                  libelle="Changer de société"
                  texte={nom}
                  icone={ChevronDown}
                  inverse
                  choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/souche-cheques/${s.id}`) }))}
                />
              ) : (
                nom
              )
            }
            titreReplie={nom}
            phrase={phrase}
            libelleTotaux="Ce que la banque n'a pas encore débité"
            chargement={!aCharge}
            totaux={totaux}
            tours={{ outils: "cheques-filters", actions: "cheques-actions" }}
            outils={outils || undefined}
            actions={actions}
          />
        )}

        {!aCharge ? (
          <p className={cn("bq-attente", !integre && "is-sombre")}>La souche arrive sur la table…</p>
        ) : list.length === 0 && !nouveau ? (
          <div className="bq-vide">
            <Receipt aria-hidden="true" />
            <h2>Aucun chèque dans la souche</h2>
            <p>Saisissez les chèques émis par {nom}, ou importez le fichier du cabinet : chaque banque devient un carnet, et chaque chèque un talon à pointer quand la banque le débite.</p>
            {!lectureSeule && (
              <span className="sc-vide__gestes">
                <button type="button" className="efq-b" onClick={() => setImporter(true)}>
                  <Upload aria-hidden="true" />
                  Importer
                </button>
                <button type="button" className="efq-b is-plein" onClick={() => ouvrirNouveau("")}>
                  <Plus aria-hidden="true" />
                  Nouveau chèque
                </button>
              </span>
            )}
          </div>
        ) : (
          <div className="sc-carnets" data-tour="cheques-register">
            {nouveauEnTete && (
              <section className="sc-carnet is-nouveau" aria-label="Nouveau chèque">
                <header className="sc-carnet__couv">
                  <div>
                    <h2>Nouveau chèque</h2>
                    <small>{nouveau.banque.trim() ? `Premier chèque sur ${nouveau.banque.trim()}` : "La banque choisie range le chèque dans son carnet."}</small>
                  </div>
                </header>
                <div className="sc-talon is-edition">{saisieNouveau(nouveau.banque)}</div>
              </section>
            )}
            {affiches.length === 0 && !nouveauEnTete && (
              <div className="ef5-rien sc-rien">
                <p>Aucun chèque ne répond à ces filtres.</p>
                <button type="button" className="efq-b is-petit" onClick={toutAfficher}>
                  Tout afficher
                </button>
              </div>
            )}
            {affiches.map((c, i) => (
              <section key={c.banque} className="sc-carnet" aria-labelledby={`sc-c-${i}`}>
                <header className="sc-carnet__couv">
                  <div>
                    <h2 id={`sc-c-${i}`}>{c.banque}</h2>
                    <small>
                      {c.premier && c.premier !== c.dernier ? `n° ${c.premier} à ${c.dernier}, ` : c.premier ? `n° ${c.premier}, ` : ""}
                      {c.cheques.length} chèque{c.cheques.length > 1 ? "s" : ""}
                      {filtrant && c.montres.length < c.cheques.length ? `, ${c.montres.length} affiché${c.montres.length > 1 ? "s" : ""}` : ""}
                    </small>
                  </div>
                  <p>
                    {c.restes.length ? (
                      c.restes.map((t) => (
                        <span key={t.devise}>
                          <b>{fmtMontant(t.restant)}</b> {t.devise} à débiter
                        </span>
                      ))
                    ) : (
                      <span>
                        <Check aria-hidden="true" /> Tout est débité
                      </span>
                    )}
                  </p>
                </header>
                <ol className="sc-talons">
                  {c.montres.map(talon)}
                  {nouveau && (nouveau.banque.trim() || SANS_BANQUE) === c.banque && <li className="sc-talon is-edition">{saisieNouveau(nouveau.banque)}</li>}
                </ol>
                {!lectureSeule && !(nouveau && (nouveau.banque.trim() || SANS_BANQUE) === c.banque) && (
                  <button type="button" className="sc-ajout" onClick={() => ouvrirNouveau(c.banque === SANS_BANQUE ? "" : c.banque)}>
                    <Plus aria-hidden="true" />
                    {c.banque === SANS_BANQUE ? "Chèque suivant sans banque" : `Chèque suivant sur ${c.banque}`}
                  </button>
                )}
              </section>
            ))}
          </div>
        )}
      </div>

      {importer && <ImportCheques societeId={societeId} liste={list} onFermer={() => setImporter(false)} />}
      {aSupprimer && (
        <Confirmer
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
