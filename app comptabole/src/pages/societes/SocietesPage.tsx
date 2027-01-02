import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Building2, Copy, FolderOpen, Mail, Phone, Plus, Power, PowerOff, Search, Send, Trash2, UserPlus } from "lucide-react";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { ChoixTable } from "@/components/layout/tapis/ChoixTable";
import { CoinTable } from "@/components/layout/tapis/CoinTable";
import {
  ConfirmationCarte,
  FaceCarte,
  FacesCarte,
  GrandeCarte,
  GestesVisibles,
  ReposerCarte,
  type ActionCarte,
} from "@/components/layout/tapis/Cartes";
import { LienPret } from "@/components/layout/tapis/LienPret";
import { usePermissions } from "@/hooks/usePermissions";
import { api } from "@/lib/api";
import { provisionnerArborescenceSociete } from "@/lib/classement";
import { periodeMois } from "@/lib/collecte/periodes";
import { THEME_OPTIONS } from "@/lib/societeTheme";
import {
  enPhrase,
  rangerCartes,
  TEINTE_TYPE,
  type CarteVisite,
} from "@/lib/societes/cartesVisite";
import { cn, formatRelative, initials } from "@/lib/utils";
import { useCollectes } from "@/store/collectes";
import { nextSocieteCode, useData, useSocietes } from "@/store/data";
import { logJournal } from "@/store/journal";
import type { Employe, Societe, SocieteTheme } from "@/types";
import { useComptesSociete } from "./useComptesSociete";
import { FicheFormulaire, FicheLecture } from "./FicheSociete";
import "./cartes-de-visite.css";
import { lienSociete } from "@/lib/societeContext";

/** Monogramme d'une société, comme le visage d'un badge : initiales des deux premiers mots (lettres seulement, sans « (démo) »). */
function monogramme(nom: string): string {
  const mots = nom.replace(/\(.*?\)/g, " ").split(/\s+/).filter((m) => /^\p{L}/u.test(m));
  return ((mots[0]?.[0] ?? "") + (mots[1]?.[0] ?? "")).toUpperCase() || initials(nom);
}

/**
 * Sociétés : « les cartes de visite » (docs/cartes-table.md). Une carte par client sur la table, les fiches incomplètes devant avec ce
 * qui leur manque ; la carte s'ouvre en grand et se retourne (la carte, le fiscal, les accès) ; on consulte la fiche, puis « Modifier » ouvre ses champs.
 */
export function SocietesPage() {
  const toutes = useSocietes();
  const employes = useData((s) => s.employes);
  const chargement = useData((s) => !s.hydrated);
  const { isAdmin, isCollaborateur, can, canSeeSociete, canManageCollaborateurs } = usePermissions();
  const visibles = useMemo(() => toutes.filter((s) => canSeeSociete(s.id)), [toutes, canSeeSociete]);
  const droits = {
    modifier: isAdmin || can("modifierSocietes"),
    creer: isAdmin,
    supprimer: isAdmin,
    comptes: isAdmin || canManageCollaborateurs,
  };
  const voitCollectes = isAdmin || isCollaborateur;
  const collectes = useCollectes((s) => s.list);
  const chargerCollectes = useCollectes((s) => s.fetchList);
  useEffect(() => {
    if (voitCollectes) void chargerCollectes().catch(() => undefined);
  }, [voitCollectes, chargerCollectes]);

  const [recherche, setRecherche] = useState("");
  // Filtre « Type de structure » d'app comptabole (le statut se lit déjà par rangée : actives, en sommeil).
  const [typeFiltre, setTypeFiltre] = useState("tous");
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [nouvelle, setNouvelle] = useState(false);
  // Une rangée à la fois (onglets) : la page tient dans l'écran, seules les cartes défilent.
  const [rangeeChoisie, setRangeeChoisie] = useState<Rangee | null>(null);

  const aujourdhui = useMemo(() => new Date(), []);
  const { aCompleter, completes, sommeil } = useMemo(
    () =>
      rangerCartes({
        societes: typeFiltre === "tous" ? visibles : visibles.filter((s) => s.theme === typeFiltre),
        employes,
        collectes: voitCollectes ? collectes : [],
        mois: periodeMois(aujourdhui),
        aujourdhui,
        recherche,
      }),
    [visibles, typeFiltre, employes, collectes, voitCollectes, aujourdhui, recherche],
  );
  const choisie = [...aCompleter, ...completes, ...sommeil].find((c) => c.societe.id === ouverte) ?? null;
  const titre = isAdmin || canManageCollaborateurs ? "Les clients du cabinet" : "Mes clients";
  const actives = aCompleter.length + completes.length;
  const rangee: Rangee = rangeeChoisie ?? (aCompleter.length > 0 ? "completer" : "completes");
  const onglets: { cle: Rangee; libelle: string; court?: string; nombre: number }[] = [
    { cle: "completer", libelle: "À compléter", nombre: aCompleter.length },
    { cle: "completes", libelle: "Fiches complètes", court: "Complètes", nombre: completes.length },
    { cle: "sommeil", libelle: "Désactivées", nombre: sommeil.length },
  ];
  const carte = (c: CarteVisite, k: number) => (
    <li key={c.societe.id} style={{ "--k": k, "--ct-teinte": TEINTE_TYPE[c.societe.theme] } as CSSProperties}>
      <button
        type="button"
        className={cn("cdv-carte", c.societe.statut === "inactif" && "is-sommeil")}
        onClick={() => setOuverte(c.societe.id)}
      >
        <span className="cdv-carte__fente" aria-hidden="true" />
        <span className="cdv-carte__visage" aria-hidden="true">
          {monogramme(c.societe.raisonSociale)}
        </span>
        <span className="cdv-carte__nom">{c.societe.raisonSociale}</span>
        <span className="cdv-carte__ou">
          {c.societe.theme}, {c.ville || "ville à préciser"}
        </span>
        <span className="cdv-carte__pied">
          <b className="cdv-carte__code">{c.societe.code || "···"}</b>
          {c.suivie.length > 0 ? (
            <span className="ct-ini" title={`Suivie par ${c.suivie.map((e) => `${e.prenom} ${e.nom}`).join(", ")}`}>
              {initials(`${c.suivie[0].prenom} ${c.suivie[0].nom}`)}
            </span>
          ) : (
            <span className="cdv-carte__libre">À confier</span>
          )}
        </span>
        {c.manques.length > 0 ? (
          <span className="cdv-carte__manque">Il manque {enPhrase(c.manques)}</span>
        ) : (
          <span className="cdv-carte__contact">
            <span>
              <Phone aria-hidden="true" />
              {c.societe.telephone}
            </span>
            <span>
              <Mail aria-hidden="true" />
              {c.societe.email}
            </span>
          </span>
        )}
        {c.collecte && <span className={cn("cdv-ton", `is-${c.collecte.ton}`)}>Collecte : {c.collecte.libelle}</span>}
      </button>
    </li>
  );

  // La carte vierge « Nouvelle société » (admin, hors recherche) : en tête des fiches à compléter, où arrive toute nouvelle société, et des fiches complètes.
  const nouvelleCarte = (onglet: string) =>
    droits.creer && !recherche ? (
      <li key={`nouvelle-${onglet}`}>
        <button type="button" data-tour={onglet === "completer" ? "page-nouveau" : undefined} className="cdv-carte is-vierge" onClick={() => setNouvelle(true)}>
          <span className="cdv-carte__fente" aria-hidden="true" />
          <Plus aria-hidden="true" />
          <b>Nouvelle société</b>
          <small>Une carte vierge, à remplir sur place</small>
        </button>
      </li>
    ) : null;

  return (
    <div className="tt cdv">
      <div className="tt__large">
        <CoinTable />
        <EnteteModule
          dataTour="page-identity"
          titre={titre}
          phrase={chargement ? "Les cartes arrivent sur la table…" : "Un clic sur la carte ouvre la fiche."}
          outils={
            <>
            <label className="tt-recherche cdv-recherche" data-tour="page-recherche">
              <Search aria-hidden="true" />
              <span className="sr-only">Trouver un client</span>
              <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Trouver un client" />
            </label>
            <ChoixTable
              ton="sombre"
              aria-label="Filtrer par type de structure"
              icone={<Building2 aria-hidden="true" />}
              className={cn("cdv-filtre", typeFiltre !== "tous" && "is-filtre")}
              value={typeFiltre}
              onChange={setTypeFiltre}
              options={[{ value: "tous", label: "Tous les types" }, ...THEME_OPTIONS.filter((t) => visibles.some((s) => s.theme === t)).map((t) => ({ value: t, label: t }))]}
            />
            </>
          }
          rangee={
            <div className="ct-onglets" role="tablist" aria-label="Les clients, par rangée">
              {onglets.map((o) => (
                <button
                  key={o.cle}
                  type="button"
                  role="tab"
                  id={`cdv-onglet-${o.cle}`}
                  aria-selected={rangee === o.cle}
                  aria-controls="cdv-rangee"
                  className={cn("ct-onglet", rangee === o.cle && "is-actif")}
                  aria-label={`${o.libelle} ${o.nombre}`}
                  onClick={() => setRangeeChoisie(o.cle)}
                >
                  {o.court ? (
                    <>
                      <span className="ct-long">{o.libelle}</span>
                      <span className="ct-court">{o.court}</span>
                    </>
                  ) : (
                    o.libelle
                  )}
                  <b>{chargement ? "–" : o.nombre}</b>
                </button>
              ))}
            </div>
          }
        />

        <div className="cdv-zone" id="cdv-rangee" role="tabpanel" aria-labelledby={`cdv-onglet-${rangee}`} tabIndex={0}>
          {rangee === "completer" && (
            <>
              {(aCompleter.length > 0 || nouvelleCarte("completer")) && (
                <ul className="cdv-cartes" data-tour="page-primary-action">
                  {nouvelleCarte("completer")}
                  {aCompleter.map(carte)}
                </ul>
              )}
              {aCompleter.length === 0 && !chargement && <p className="cdv-vide">{recherche ? `Aucune fiche à compléter ne répond à « ${recherche} ».` : "Toutes les fiches sont complètes."}</p>}
            </>
          )}
          {rangee === "completes" && (
            <>
              <ul className="cdv-cartes">
                {nouvelleCarte("completes")}
                {completes.map(carte)}
              </ul>
              {!chargement && actives === 0 && recherche && <p className="cdv-vide">Aucun client ne répond à « {recherche} ».</p>}
            </>
          )}
          {rangee === "sommeil" && (
            sommeil.length > 0 ? <ul className="cdv-cartes">{sommeil.map(carte)}</ul> : !chargement && <p className="cdv-vide">{recherche ? `Aucune société désactivée ne répond à « ${recherche} ».` : "Aucune société désactivée."}</p>
          )}
        </div>
      </div>

      <GrandeCarte
        ouverte={Boolean(choisie)}
        onFermer={() => setOuverte(null)}
        titre={choisie?.societe.raisonSociale ?? "Société"}
        teinte={choisie ? TEINTE_TYPE[choisie.societe.theme] : undefined}
        className="cdv-fiche"
      >
        {choisie && <CarteOuverte carte={choisie} droits={droits} toutes={toutes} onFermer={() => setOuverte(null)} />}
      </GrandeCarte>
      <GrandeCarte ouverte={nouvelle} onFermer={() => setNouvelle(false)} titre="Nouvelle société" className="cdv-fiche">
        {nouvelle && (
          <NouvelleCarte
            toutes={toutes}
            onCreee={(id) => {
              setNouvelle(false);
              setOuverte(id);
            }}
          />
        )}
      </GrandeCarte>
    </div>
  );
}

type Rangee = "completer" | "completes" | "sommeil";

type Droits = { modifier: boolean; creer: boolean; supprimer: boolean; comptes: boolean };

function CarteOuverte({
  carte,
  droits,
  toutes,
  onFermer,
}: {
  carte: CarteVisite;
  droits: Droits;
  toutes: Societe[];
  onFermer: () => void;
}) {
  const { societe: s, comptes, suivie, collecte } = carte;
  const updateSociete = useData((st) => st.updateSociete);
  const duplicateSociete = useData((st) => st.duplicateSociete);
  const deleteSocietes = useData((st) => st.deleteSocietes);
  const [face, setFace] = useState("carte");
  const [supprimer, setSupprimer] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const [impact, setImpact] = useState<string | null>(null);
  const m = droits.modifier;
  const [edition, setEdition] = useState(false);

  useEffect(() => {
    if (!supprimer) return;
    let actuel = true;
    api.post<{ id: string; elements: string }[]>("/societes/impact", { ids: [s.id] }).then(
      (r) => actuel && setImpact(r[0]?.elements ?? null),
      () => actuel && setImpact(null),
    );
    return () => {
      actuel = false;
    };
  }, [supprimer, s.id]);

  const enregistrer = (patch: Partial<Societe>) => updateSociete(s.id, patch).then(() => toast.success("Enregistré"));
  const actions: ActionCarte[] = [
    ...(droits.creer
      ? [
          {
            libelle: "Dupliquer",
            icone: Copy,
            onChoisir: () =>
              void duplicateSociete(s.id, nextSocieteCode(toutes)).then(() => {
                logJournal("duplication", "societe", s.raisonSociale);
                toast.success("Société dupliquée", { description: s.raisonSociale });
              }),
          },
        ]
      : []),
    ...(m
      ? [
          s.statut === "inactif"
            ? { libelle: "Réactiver", icone: Power, onChoisir: () => void enregistrer({ statut: "actif" }) }
            : { libelle: "Désactiver", icone: PowerOff, onChoisir: () => void enregistrer({ statut: "inactif" }) },
        ]
      : []),
    ...(droits.supprimer ? [{ libelle: "Supprimer", icone: Trash2, rouge: true, onChoisir: () => setSupprimer(true) }] : []),
  ];

  async function confirmerSuppression() {
    setOccupe(true);
    try {
      await deleteSocietes([s.id], true);
      logJournal("suppression", "societe", s.raisonSociale);
      toast.success("Société supprimée", { description: s.raisonSociale });
      onFermer();
    } finally {
      setOccupe(false);
    }
  }

  const suiviePar = suivie.map((e) => `${e.prenom} ${e.nom}`).join(", ");
  return (
    <>
      <header className="ct-grande__tete is-barre">
        <FacesCarte
          libelle="Faces de la carte"
          face={face}
          onFace={(f) => {
            setEdition(false);
            setFace(f);
          }}
          faces={[
            { id: "carte", libelle: "La carte", court: "Carte" },
            { id: "fiscal", libelle: "Le fiscal", court: "Fiscal" },
            { id: "acces", libelle: `Les accès (${comptes.length})`, court: `Accès (${comptes.length})` },
          ]}
        />
        <GestesVisibles libelle={`Autres actions : ${s.raisonSociale}`} gestes={actions} />
        <ReposerCarte libelle="Reposer la carte" />
      </header>
      {supprimer && (
        <ConfirmationCarte
          titre={`Supprimer ${s.raisonSociale} pour de bon ?`}
          confirmer="Supprimer définitivement"
          onConfirmer={() => void confirmerSuppression()}
          onAnnuler={() => setSupprimer(false)}
          occupe={occupe}
        >
          <p>Son dossier, ses documents et ses collectes disparaissent, sans retour possible.</p>
          {impact && <p>Seront aussi supprimés : {impact}. Les factures supprimées laissent un trou dans la numérotation.</p>}
          {m && s.statut !== "inactif" && <p>Pour la garder sans la suivre, désactivez-la plutôt.</p>}
        </ConfirmationCarte>
      )}
      <div className="cdv-f">
        <FaceCarte face={face}>
          {face === "acces" ? (
            <ComptesClient societeId={s.id} comptes={comptes} gere={droits.comptes} />
          ) : edition && m ? (
            <FicheFormulaire key={face} societe={s} volet={face === "fiscal" ? "fiscal" : "carte"} onEnregistrer={enregistrer} onAnnuler={() => setEdition(false)} />
          ) : (
            <FicheLecture
              societe={s}
              volet={face === "fiscal" ? "fiscal" : "carte"}
              suiviePar={suiviePar}
              collecte={collecte ? <span className={cn("cdv-ton", `is-${collecte.ton}`)}>{collecte.libelle}</span> : undefined}
              onModifier={m ? () => setEdition(true) : undefined}
            />
          )}
          {!(edition && m && face !== "acces") && (
            <Link className="cdv-f__b cdv-f__ouvrir" to={lienSociete(s.id)}>
              <FolderOpen aria-hidden="true" />
              Ouvrir la société
            </Link>
          )}
        </FaceCarte>
      </div>
    </>
  );
}

function etatAcces(e: Employe): { libelle: string; ton: "actif" | "lien" | "inactif" } {
  if (e.statut === "inactif") return { libelle: "Désactivé", ton: "inactif" };
  if (e.accesActive) return { libelle: "Accès actif", ton: "actif" };
  return { libelle: "Lien envoyé, pas encore activé", ton: "lien" };
}

/** Les personnes de la société cliente qui se connectent pour déposer leurs pièces : responsable et délégués. */
function ComptesClient({ societeId, comptes, gere }: { societeId: string; comptes: Employe[]; gere: boolean }) {
  const c = useComptesSociete(societeId);
  const tries = [...comptes].sort((a, b) => Number(Boolean(a.delegue)) - Number(Boolean(b.delegue)));
  const envoyer = (e: FormEvent) => {
    e.preventDefault();
    void c.submit();
  };
  return (
    <div className="cdv-comptes">
      {c.lienAcces && <LienPret acces={c.lienAcces} onFermer={() => c.setLienAcces(null)} />}
      {tries.length ? (
        <ul>
          {tries.map((e) => {
            const etat = etatAcces(e);
            return (
              <li key={e.id}>
                <span className="ct-ini">{initials(`${e.prenom} ${e.nom}`)}</span>
                <span className="cdv-comptes__qui">
                  <b>
                    {e.prenom} {e.nom}
                  </b>
                  <small>
                    {e.delegue ? "Délégué" : "Responsable"}, {e.derniereConnexion ? `vu ${formatRelative(e.derniereConnexion)}` : "jamais connecté"}
                  </small>
                </span>
                <span className={cn("ct-acces", `is-${etat.ton}`)}>{etat.libelle}</span>
                {gere && e.statut !== "inactif" && (
                  <button type="button" className="tt-lien cdv-comptes__lien" disabled={c.envoiEnCours} onClick={() => void c.envoyerAcces(e)}>
                    <Send aria-hidden="true" />
                    {e.accesActive ? "Nouveau mot de passe" : "Renvoyer le lien"}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="cdv-doux">Personne chez le client ne peut encore se connecter pour déposer ses pièces.</p>
      )}
      {gere &&
        (c.mode?.kind === "add" ? (
          <form className="cdv-ajout" onSubmit={envoyer} aria-label="Ajouter quelqu'un de la société">
            <label className="ct-champ">
              Prénom
              <input autoFocus value={c.draft.prenom} onChange={(e) => c.setDraft((d) => ({ ...d, prenom: e.target.value }))} />
            </label>
            <label className="ct-champ">
              Nom
              <input value={c.draft.nom} onChange={(e) => c.setDraft((d) => ({ ...d, nom: e.target.value }))} />
            </label>
            <label className="ct-champ">
              E-mail
              <input type="email" value={c.draft.email} onChange={(e) => c.setDraft((d) => ({ ...d, email: e.target.value }))} />
            </label>
            <label className="ct-champ">
              Identifiant de connexion
              <input
                value={c.draft.identifiant}
                onChange={(e) => {
                  c.setIdentifiantTouched(true);
                  c.setDraft((d) => ({ ...d, identifiant: e.target.value }));
                }}
              />
            </label>
            <div className="ct-pastilles cdv-ajout__role" role="radiogroup" aria-label="Rôle dans la société">
              <button type="button" role="radio" aria-checked={!c.draft.delegue} onClick={() => c.setDraft((d) => ({ ...d, delegue: false }))}>
                Responsable
              </button>
              <button type="button" role="radio" aria-checked={c.draft.delegue} onClick={() => c.setDraft((d) => ({ ...d, delegue: true }))}>
                Délégué
              </button>
            </div>
            {c.error && <p className="ct-erreur" role="alert">{c.error}</p>}
            <div className="cdv-ajout__boutons">
              <button type="button" className="tt-b is-petit" onClick={c.fermerFormulaire}>
                Annuler
              </button>
              <button type="submit" className="tt-b is-petit is-plein" disabled={c.busy}>
                Créer et envoyer le lien
              </button>
            </div>
          </form>
        ) : (
          <button type="button" className="tt-lien cdv-comptes__lien" onClick={c.openAdd}>
            <UserPlus aria-hidden="true" />
            Ajouter quelqu'un de la société
          </button>
        ))}
    </div>
  );
}

/** La carte vierge : l'essentiel pour la poser sur la table ; le reste se complète ensuite sur la carte même. */
function NouvelleCarte({ toutes, onCreee }: { toutes: Societe[]; onCreee: (id: string) => void }) {
  const addSociete = useData((s) => s.addSociete);
  const addNoeud = useData((s) => s.addNoeud);
  const updateNoeud = useData((s) => s.updateNoeud);
  const [nom, setNom] = useState("");
  const [code, setCode] = useState(() => nextSocieteCode(toutes));
  const [theme, setTheme] = useState<SocieteTheme>("PME");
  const [erreur, setErreur] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  async function poser(e: FormEvent) {
    e.preventDefault();
    if (nom.trim().length < 2) return setErreur("Donnez la raison sociale (2 caractères au moins).");
    if (code.trim().length < 2) return setErreur("Donnez un code (2 caractères au moins).");
    setErreur(null);
    setOccupe(true);
    try {
      const creee = await addSociete({
        raisonSociale: nom.trim(),
        code: code.trim().toUpperCase(),
        theme,
        statut: "actif",
        rne: "",
        tva: "",
        telephone: "",
        email: "",
        adresse: "",
        pays: "TN",
      });
      logJournal("creation", "societe", creee.raisonSociale);
      toast.success("Société créée", { description: creee.raisonSociale });
      // L'arborescence documentaire standard se prépare en arrière-plan.
      void provisionnerArborescenceSociete({
        noeuds: useData.getState().noeuds,
        addNoeud,
        updateNoeud,
        societeId: creee.id,
        societeLibelle: creee.raisonSociale,
      }).catch(() => undefined);
      onCreee(creee.id);
    } catch {
      setErreur("La société n'a pas pu être créée. Vérifiez le code (il doit être unique) puis réessayez.");
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form onSubmit={(e) => void poser(e)} className="cdv-nouvelle" style={{ "--ct-teinte": TEINTE_TYPE[theme] } as CSSProperties}>
      <header className="ct-grande__tete">
        <b className="cdv-nouvelle__titre">Une nouvelle carte</b>
        <ReposerCarte libelle="Reposer la carte vierge" />
      </header>
      <div className="ct-face">
        <label className="ct-champ">
          Raison sociale
          <input autoFocus value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Par exemple : Atlas Conseil SARL" />
        </label>
        <label className="ct-champ cdv-nouvelle__code">
          Code
          <input value={code} onChange={(e) => setCode(e.target.value)} />
        </label>
        <div className="ct-pastilles" role="radiogroup" aria-label="Type de structure">
          {THEME_OPTIONS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={theme === t} onClick={() => setTheme(t)} style={{ "--ct-teinte": TEINTE_TYPE[t] } as CSSProperties}>
              <i aria-hidden="true" />
              {t}
            </button>
          ))}
        </div>
        {erreur && <p className="ct-erreur" role="alert">{erreur}</p>}
      </div>
      <footer className="ct-grande__pied">
        <small>Le téléphone, l'adresse, le fiscal et les accès se complètent ensuite sur la carte.</small>
        <button type="submit" className="tt-b is-plein" disabled={occupe}>
          Poser la carte
        </button>
      </footer>
    </form>
  );
}
