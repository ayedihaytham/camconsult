import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { AlertTriangle, ArrowRight, Check, ChevronDown, Globe, Plus, Search } from "lucide-react";
import { comptesSwift, chercheSwift, dansFiltre, tnd, type FiltreSwift } from "@/lib/etatSwiftBalance";
import { doublonsSupprimables, doublonsSwift } from "@/lib/swiftDoublons";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteById, useSocietes } from "@/store/data";
import { useEtatSwift } from "@/store/etatSwift";
import type { SwiftVirement } from "@/types";
import { CoinEtats, Confirmer, MenuEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { useEcran } from "@/pages/suiviDevise/releve/ecran";
import { EcranVirement, LigneVirement, SaisieVirement } from "./Virement";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "@/pages/suiviDevise/releve/devise.css";
import "./swift.css";
import { parCodeClient } from "@/lib/societes/ordre";

/**
 * L'État SWIFT d'une société, « la balance » (docs/etat-swift-balance.md) : le cabinet pose les virements en dinars, la société les justifie
 * par ses factures d'achat en devise. Chaque virement est une jauge que ses factures remplissent ; il s'ouvre sur son écran (?virement=, ?saisie=).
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
  const { params, aller, fermer } = useEcran();
  const virementId = params.get("virement");
  const saisie = params.get("saisie");
  const [nettoyer, setNettoyer] = useState(false);
  const [aSupprimer, setASupprimer] = useState<SwiftVirement | null>(null);

  useEffect(() => {
    let vivant = true;
    setCharge(false);
    setErreur(false);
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
  const vide = charge && !erreur && virements.length === 0;
  const ouvert = virementId ? (virements.find((v) => v.id === virementId) ?? null) : null;
  const enSaisie = gerer && (saisie === "nouveau" || (saisie === "modifier" && ouvert !== null));
  const modifie = saisie === "modifier" ? ouvert : null;
  const sousEcran = enSaisie || ouvert !== null;

  const FILTRES: { cle: FiltreSwift | null; libelle: string }[] = [
    { cle: null, libelle: "Tous" },
    { cle: "attente", libelle: vueSociete ? "Attendent vos factures" : "À traiter" },
    { cle: "en_cours", libelle: "En cours" },
    { cle: "justifie", libelle: "Justifiés" },
  ];

  return (
    <div className="tt ef bq sw sd sd-sombre">
      <div className="tt__large">
        <CoinEtats retour={sousEcran ? { libelle: nom, to: `/etat-swift/${societeId}` } : { libelle: "État SWIFT", to: "/etat-swift" }} />

        {enSaisie ? (
          <>
            <header className="sd-haut">
              <div className="sd-haut__titre">
                <h1>{modifie ? "Modifier le virement" : "Nouveau virement SWIFT"}</h1>
                <p>{nom}</p>
              </div>
            </header>
            <SaisieVirement
              key={modifie?.id ?? "nouveau"}
              virement={modifie ?? undefined}
              onFermer={() => fermer({ saisie: null })}
              onEnregistrer={async (data) => {
                if (modifie) {
                  await update(modifie.id, data);
                  toast.success(data.envoyer && !modifie.envoye ? "Virement enregistré et envoyé" : "Virement modifié");
                } else {
                  await create(societeId, data);
                  toast.success(data.envoyer ? "Virement envoyé à la société" : "Virement enregistré en brouillon");
                }
                fermer({ saisie: null });
              }}
            />
          </>
        ) : ouvert ? (
          <EcranVirement
            v={ouvert}
            vueSociete={vueSociete}
            gerer={gerer}
            lecture={lecture}
            onEnvoyer={async () => {
              await update(ouvert.id, { envoyer: true });
              toast.success("Virement envoyé : la société est prévenue");
            }}
            onModifier={() => aller({ saisie: "modifier" })}
            onSupprimer={() => setASupprimer(ouvert)}
            onEnregistrerFactures={(factures, reference) => saveFactures(ouvert.id, factures, reference)}
          />
        ) : (
          <>
            <header className="sd-haut" data-tour="page-identity">
              <div className="sd-haut__titre">
                <h1>
                  {!vueSociete && autres.length > 1 ? (
                    <MenuEtats
                      libelle="Changer de société"
                      texte={nom}
                      icone={ChevronDown}
                      inverse
                      classe="sd-titre-choix"
                      choix={autres.map((s) => ({ libelle: s.raisonSociale, icone: s.id === societeId ? Check : ArrowRight, onChoisir: () => navigate(`/etat-swift/${s.id}`) }))}
                    />
                  ) : (
                    nom
                  )}
                </h1>
                <p>{vueSociete ? "État SWIFT · demandé par le cabinet" : `État SWIFT${societe?.code ? ` · ${societe.code}` : ""}`}</p>
              </div>
              {gerer && (
                <div className="sd-haut__gestes" data-tour="swift-actions">
                  <button type="button" data-tour="page-primary-action" className="efq-b is-plein" onClick={() => aller({ saisie: "nouveau" })}>
                    <Plus aria-hidden="true" />
                    Nouveau virement
                  </button>
                </div>
              )}
            </header>

            {gerer && doublons > 0 && (
              <div className="sd-carte sw-doublons" role="alert">
                <AlertTriangle aria-hidden="true" />
                <span>
                  <b>
                    {doublons} virement{doublons > 1 ? "s" : ""} en double
                  </b>{" "}
                  (même date, montant et libellé), sans doute un import fait deux fois.
                  {supprimables.length === 0 && " Aucun ne peut être retiré : ils sont envoyés ou ont des factures."}
                </span>
                {supprimables.length > 0 && (
                  <button type="button" className="efq-b" onClick={() => setNettoyer(true)}>
                    Retirer {supprimables.length} doublon{supprimables.length > 1 ? "s" : ""} vide{supprimables.length > 1 ? "s" : ""}
                  </button>
                )}
              </div>
            )}

            <div className="sd-carte">
              {virements.length > 0 && (
                <div className="sd-barre">
                  <div className="ef2-choix" role="group" aria-label="Virements affichés">
                    {FILTRES.map((f) => (
                      <button key={f.libelle} type="button" aria-pressed={filtre === f.cle} onClick={() => setFiltre(f.cle)}>
                        {f.libelle}
                      </button>
                    ))}
                  </div>
                  <p className="sd-dus">
                    Viré <b>{tnd(c.montant)}</b> <small>TND</small>
                  </p>
                  <label className="sd-chercher" data-tour="page-recherche">
                    <Search aria-hidden="true" />
                    <span className="sr-only">Chercher un virement ou une facture</span>
                    <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Libellé, banque, n° de facture" />
                  </label>
                </div>
              )}
              {!charge ? (
                <p className="sd-vide">Les virements arrivent…</p>
              ) : erreur ? (
                <div className="sd-vide">
                  <p role="alert">Les virements SWIFT de {nom} n'ont pas pu être lus.</p>
                  <button type="button" className="efq-b" onClick={() => setTour((n) => n + 1)}>
                    Réessayer
                  </button>
                </div>
              ) : vide ? (
                <div className="sd-vide">
                  <Globe aria-hidden="true" />
                  <p>{vueSociete ? "Aucun virement à justifier" : "Aucun virement SWIFT"}</p>
                </div>
              ) : visibles.length === 0 ? (
                <div className="sd-vide">
                  <p>Aucun virement ne répond au filtre.</p>
                  <button type="button" className="efq-b" onClick={() => (setFiltre(null), setQ(""))}>
                    Tout afficher
                  </button>
                </div>
              ) : (
                <ol className="sd-liste" aria-label="Virements" data-tour="swift-register">
                  {visibles.map((v) => (
                    <LigneVirement key={v.id} v={v} />
                  ))}
                </ol>
              )}
            </div>
          </>
        )}
      </div>

      {nettoyer && (
        <Confirmer
          className="sd-sombre sd-fen"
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
          className="sd-sombre sd-fen"
          titre="Supprimer ce virement SWIFT ?"
          texte={`« ${aSupprimer.libelle} » (${tnd(aSupprimer.montant)} TND) et ${aSupprimer.factures.length ? `ses ${aSupprimer.factures.length} facture${aSupprimer.factures.length > 1 ? "s" : ""}` : "ses factures éventuelles"} seront supprimés.`}
          action="Supprimer le virement"
          onFermer={() => setASupprimer(null)}
          onOui={async () => {
            await remove(aSupprimer.id);
            toast.success("Virement supprimé");
            if (virementId) fermer({ virement: null });
          }}
        />
      )}
    </div>
  );
}
