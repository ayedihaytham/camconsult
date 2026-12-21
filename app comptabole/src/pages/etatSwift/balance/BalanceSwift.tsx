import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Globe, Plus, Search } from "lucide-react";
import { comptesSwift, chercheSwift, dansFiltre, etatSwift, tnd, type FiltreSwift } from "@/lib/etatSwiftBalance";
import { doublonsSupprimables, doublonsSwift } from "@/lib/swiftDoublons";
import { cn } from "@/lib/utils";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useEtatSwift } from "@/store/etatSwift";
import type { SwiftVirement } from "@/types";
import { EnteteModule, type TotalEntete } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { LigneVirement, SaisieVirement } from "./Virement";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/banque/releve/releve.css";
import "./swift.css";
import { parCodeClient } from "@/lib/societes/ordre";

/**
 * L'État SWIFT d'une société, « la balance » (docs/etat-swift-balance.md) : le cabinet pose les virements en dinars, la société les justifie
 * par ses factures d'achat en devise. Chaque virement est une jauge que ses factures remplissent ; il s'ouvre à sa place dans la liste.
 */
export function BalanceSwift() {
  const { societeId = "" } = useParams();
  const navigate = useNavigate();
  const societe = useSocieteById(societeId);
  const toutes = useSocietes();
  const { isResponsableSociete: vueSociete, lectureSeule, canSeeSociete } = usePermissions();
  const autres = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)).sort((a, b) => parCodeClient(a, b)), [toutes, canSeeSociete]);
  const nom = societe?.raisonSociale ?? "Société";
  const gerer = !vueSociete && !lectureSeule;
  // Un compte de société est en lecture seule partout, sauf ici : il saisit ses factures et l'équivalent (le serveur le lui permet).
  const lecture = lectureSeule && !vueSociete;

  const charges = useEtatSwift((s) => s.virements);
  const fetch = useEtatSwift((s) => s.fetch);
  const clear = useEtatSwift((s) => s.clear);
  const create = useEtatSwift((s) => s.create);
  const update = useEtatSwift((s) => s.update);
  const remove = useEtatSwift((s) => s.remove);
  const saveFactures = useEtatSwift((s) => s.saveFactures);

  const [charge, setCharge] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [tour, setTour] = useState(0);
  const [filtre, setFiltre] = useState<FiltreSwift | null>(null);
  const [q, setQ] = useState("");
  const [nouveau, setNouveau] = useState(false);
  /** undefined : rien choisi encore ; la société ouvre d'office le premier virement qui attend ses factures. */
  const [ouvertId, setOuvertId] = useState<string | null | undefined>(undefined);
  const [nettoyer, setNettoyer] = useState(false);
  const [aSupprimer, setASupprimer] = useState<SwiftVirement | null>(null);

  useEffect(() => {
    let vivant = true;
    setCharge(false);
    setErreur(false);
    setOuvertId(undefined);
    fetch(societeId).then(
      () => vivant && setCharge(true),
      () => vivant && (setErreur(true), setCharge(true)),
    );
    return () => {
      vivant = false;
      clear();
    };
  }, [societeId, fetch, clear, tour]);

  // La société ne voit que les virements envoyés (le serveur les filtre déjà ; un brouillon resté en mémoire ne s'affiche pas).
  const virements = useMemo(() => (vueSociete ? charges.filter((v) => v.envoye) : charges), [charges, vueSociete]);
  const c = useMemo(() => comptesSwift(virements), [virements]);
  const doublons = useMemo(() => doublonsSwift(virements).reduce((n, g) => n + g.doublons.length, 0), [virements]);
  const supprimables = useMemo(() => doublonsSupprimables(virements), [virements]);
  const visibles = useMemo(() => virements.filter((v) => dansFiltre(v, filtre) && chercheSwift(v, q)), [virements, filtre, q]);
  const premierAJustifier = vueSociete ? (virements.find((v) => etatSwift(v) !== "justifie")?.id ?? null) : null;
  const ouvert = ouvertId === undefined ? premierAJustifier : ouvertId;

  const basculer = (f: FiltreSwift) => setFiltre((x) => (x === f ? null : f));
  const vide = charge && !erreur && virements.length === 0;

  const totaux: TotalEntete[] = vide
    ? []
    : [
        { cle: "montant", valeur: tnd(c.montant), libelle: "TND virés à justifier" },
        { cle: "attente", valeur: c.attente, libelle: vueSociete ? "attendent vos factures" : c.attente > 1 ? "attendent un geste" : "attend un geste", alerte: c.attente > 0, actif: filtre === "attente", onChoisir: () => basculer("attente") },
        { cle: "en_cours", valeur: c.en_cours, libelle: "en cours", actif: filtre === "en_cours", onChoisir: () => basculer("en_cours") },
        { cle: "justifie", valeur: c.justifie, libelle: c.justifie > 1 ? "justifiés" : "justifié", actif: filtre === "justifie", onChoisir: () => basculer("justifie") },
      ];

  const outils = virements.length > 0 && (
    <>
      <label className="tt-recherche">
        <Search aria-hidden="true" />
        <span className="sr-only">Chercher un virement ou une facture</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Libellé, banque, n° de facture" />
      </label>
      {(filtre || q.trim()) && (
        <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre(null), setQ(""))}>
          Tout afficher
        </button>
      )}
    </>
  );
  const actions = gerer && (
    <button type="button" data-tour="page-primary-action" className="em-b is-plein" aria-expanded={nouveau} onClick={() => setNouveau((n) => !n)}>
      <Plus aria-hidden="true" />
      Nouveau virement
    </button>
  );

  return (
    <div className="tt ef bq sw">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "État SWIFT", to: "/etat-swift" }} />
        <EnteteModule
          dataTour="page-identity"
          surtitre={vueSociete ? "Demandé par le cabinet, virements en devises" : `${societe?.code ? `${societe.code}, ` : ""}virements en devises`}
          titre={
            !vueSociete && autres.length > 1 ? (
              <MenuEtats
                libelle="Changer de société"
                texte={nom}
                icone={ChevronDown}
                inverse
                choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/etat-swift/${s.id}`) }))}
              />
            ) : (
              nom
            )
          }
          titreReplie={`${nom}, État SWIFT`}
          phrase="Chaque virement est une jauge en devise que ses factures d'achat remplissent : justifié quand elle est pleine, en écart si elle déborde."
          libelleTotaux="Les virements SWIFT"
          chargement={!charge}
          totaux={totaux}
          tours={{ outils: "page-recherche", actions: "swift-actions" }}
          outils={outils || undefined}
          actions={actions || undefined}
        />

        {nouveau && gerer && (
          <div className="sw-nouveau">
            <SaisieVirement
              onFermer={() => setNouveau(false)}
              onEnregistrer={async (data) => {
                await create(societeId, data);
                toast.success(data.envoyer ? "Virement envoyé à la société" : "Virement enregistré en brouillon");
                setNouveau(false);
              }}
            />
          </div>
        )}

        {gerer && doublons > 0 && (
          <p className="sw-doublons" role="alert">
            <AlertTriangle aria-hidden="true" />
            <span>
              <b>
                {doublons} virement{doublons > 1 ? "s" : ""} en double
              </b>{" "}
              (même date, montant et libellé), sans doute un import fait deux fois.
              {supprimables.length === 0 && " Aucun ne peut être retiré : ils sont envoyés ou ont des factures."}
            </span>
            {supprimables.length > 0 && (
              <button type="button" className="efq-b is-petit" onClick={() => setNettoyer(true)}>
                Retirer {supprimables.length} doublon{supprimables.length > 1 ? "s" : ""} vide{supprimables.length > 1 ? "s" : ""}
              </button>
            )}
          </p>
        )}

        {vueSociete && virements.length > 0 && (
          <p className="sw-bandeau">La date, le montant, le libellé et la banque viennent du cabinet. Indiquez l'équivalent en devise de chaque virement, puis vos factures d'achat jusqu'à l'atteindre.</p>
        )}

        {!charge ? (
          <p className="bq-attente is-sombre">Les virements arrivent sur la table…</p>
        ) : erreur ? (
          <div className="ef5-rien">
            <p role="alert">Les virements SWIFT de {nom} n'ont pas pu être lus.</p>
            <button type="button" className="efq-b is-petit" onClick={() => setTour((n) => n + 1)}>
              Réessayer
            </button>
          </div>
        ) : vide && !nouveau ? (
          <div className="bq-vide">
            <Globe aria-hidden="true" />
            <h2>{vueSociete ? "Aucun virement à justifier" : "Aucun virement SWIFT"}</h2>
            <p>
              {vueSociete
                ? "Le cabinet vous enverra ici les virements SWIFT dont il attend les factures d'achat."
                : "Posez un virement : une fois envoyé, la société reçoit une notification et le justifie par ses factures d'achat en devise."}
            </p>
            {gerer && (
              <button type="button" className="efq-b is-plein" onClick={() => setNouveau(true)}>
                <Plus aria-hidden="true" />
                Poser le premier virement
              </button>
            )}
          </div>
        ) : (
          <>
            {visibles.length === 0 && virements.length > 0 && (
              <p className="sw-filtre">
                Aucun virement ne répond au filtre.{" "}
                <button type="button" className="efq-lien-sombre" onClick={() => (setFiltre(null), setQ(""))}>
                  Tout afficher
                </button>
              </p>
            )}
            <ul className={cn("sw-jauges")} data-tour="swift-register">
              {visibles.map((v) => (
                <LigneVirement
                  key={v.id}
                  v={v}
                  ouvert={ouvert === v.id}
                  onBasculer={() => setOuvertId(ouvert === v.id ? null : v.id)}
                  vueSociete={vueSociete}
                  gerer={gerer}
                  lecture={lecture}
                  onEnvoyer={async () => {
                    await update(v.id, { envoyer: true });
                    toast.success("Virement envoyé : la société est prévenue");
                  }}
                  onModifier={async (data) => {
                    await update(v.id, data);
                    toast.success(data.envoyer && !v.envoye ? "Virement enregistré et envoyé" : "Virement modifié");
                  }}
                  onSupprimer={() => setASupprimer(v)}
                  onEnregistrerFactures={(factures, reference) => saveFactures(v.id, factures, reference)}
                />
              ))}
            </ul>
          </>
        )}
      </div>

      {nettoyer && (
        <Confirmer
          titre={`Retirer ${supprimables.length} virement${supprimables.length > 1 ? "s" : ""} en double ?`}
          texte="Seuls les doublons pas encore envoyés à la société et sans aucune facture sont retirés : le virement le plus avancé de chaque groupe est gardé."
          action="Retirer les doublons"
          onFermer={() => setNettoyer(false)}
          onOui={async () => {
            const liste = [...supprimables];
            for (const v of liste) await remove(v.id);
            toast.success(`${liste.length} doublon${liste.length > 1 ? "s" : ""} retiré${liste.length > 1 ? "s" : ""}`);
          }}
        />
      )}
      {aSupprimer && (
        <Confirmer
          titre="Supprimer ce virement SWIFT ?"
          texte={`« ${aSupprimer.libelle} » (${tnd(aSupprimer.montant)} TND) et ${aSupprimer.factures.length ? `ses ${aSupprimer.factures.length} facture${aSupprimer.factures.length > 1 ? "s" : ""}` : "ses factures éventuelles"} seront supprimés.`}
          action="Supprimer le virement"
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id);
            toast.success("Virement supprimé");
          }}
        />
      )}
    </div>
  );
}
