import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Check,
  FileText,
  FolderOpen,
  MessageSquare,
  PenLine,
  RotateCcw,
  Send,
} from "lucide-react";
import type { TonCollecte } from "@/lib/dashboard/tableauClient";
import { usePermissions } from "@/hooks/usePermissions";
import { useSocieteActive } from "@/hooks/useSocieteActive";
import {
  LIBELLE_TON,
  construireTableauClient,
} from "@/lib/dashboard/tableauClient";
import { cn, toTitleCase } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { useConversations } from "@/store/data";
import { useCollectes } from "@/store/collectes";
import { CoinTable, JourTable } from "@/components/layout/tapis/CoinTable";
import { usePortefeuille } from "@/hooks/usePortefeuille";
import { salutation } from "./TableauDeBord";
import "@/components/layout/casier/casier.css";
import "@/components/layout/tapis/tapis.css";
import "./tableau-de-bord.css";

const ICONES: Record<TonCollecte, typeof Check> = {
  retard: AlertCircle,
  reprendre: RotateCcw,
  completer: PenLine,
  transmise: Send,
  validee: Check,
};
function IconeTon({ ton }: { ton: TonCollecte }) {
  const Icone = ICONES[ton];
  return <Icone aria-hidden="true" />;
}

const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) =>
  `${n} ${n > 1 ? motPluriel : mot}`;

/**
 * Accueil d'un compte de société (« / » pour un employé de société), sur la table de l'accueil (docs/tableau-de-bord.md) : la collecte
 * qui l'attend, les pièces demandées, la messagerie, puis ses collectes. La liste des collectes est déjà limitée à sa société par le
 * serveur ; les messages non lus viennent de la messagerie partagée (src/store/data.ts).
 */
export function TableauClient() {
  const nom = toTitleCase(useAuth((s) => s.session?.nom ?? ""));
  const cabinet = useAuth((s) => s.session?.cabinetNom) || "Votre cabinet";
  const prenom = nom.split(" ")[0] ?? "";
  const { employeId, isAdmin, can } = usePermissions();
  const societe = useSocieteActive();
  const { chargement, erreur, recharger } = usePortefeuille();
  const collectes = useCollectes((s) => s.list);
  const conversations = useConversations(employeId ?? "me");
  const messagerie = isAdmin || can("messagerie");
  const nonLus = messagerie
    ? conversations.reduce((n, c) => n + c.nonLus, 0)
    : 0;
  // Les fils du compte avec le cabinet, comme l'onglet Messages d'app comptobole : le dernier donne le contact, puis les non lus.
  const fils = useMemo(
    () =>
      messagerie
        ? [...conversations]
            .sort((a, b) => b.dernierMessageLe.localeCompare(a.dernierMessageLe))
            .map((c) => {
              const libelle = c.type === "groupe" ? (c.titre ?? "Conversation de groupe") : cabinet;
              const initiales = libelle.split(" ").filter(Boolean).slice(0, 2).map((m) => m[0]?.toUpperCase() ?? "").join("");
              return { id: c.id, libelle, initiales, apercu: c.dernierMessage, nonLus: c.nonLus, enLigne: c.enLigne };
            })
        : [],
    [conversations, messagerie, cabinet],
  );
  const contact = fils[0] ?? null;
  const filsNonLus = fils.filter((f) => f.nonLus > 0).slice(0, 3);
  const lienFil = (id: string | null) => (id ? `/messagerie?conversation=${encodeURIComponent(id)}` : "/messagerie");
  const now = useMemo(() => new Date(), []);
  const vue = useMemo(
    () => construireTableauClient({ collectes, nonLus, now }),
    [collectes, nonLus, now],
  );
  const p = vue.principale;

  return (
    <div className="tt tdb tdb-client">
      <div className="tt__large tdb__cadre">
        <CoinTable />
        <header className="tt-tete" data-tour="client-tete">
          <JourTable date={now} />
          <div className="tt-tete__texte">
            <h1>
              {salutation(now)}
              {prenom && ` ${prenom}`}
            </h1>
            <p>{chargement ? "Lecture de vos collectes…" : vue.phrase}</p>
          </div>
          {societe && (
            <span className="tt-etiquette">{societe.raisonSociale}</span>
          )}
        </header>

        {erreur && (
          <p role="alert" className="tdb-alerte">
            Vos collectes n'ont pas pu être chargées.
            <button type="button" className="tt-b is-petit" onClick={recharger}>
              Réessayer
            </button>
          </p>
        )}

        <div className="tdb-plan">
          <section aria-labelledby="tdb-afaire">
            <h2 id="tdb-afaire" className="tt-titre tdb-titre-afaire">
              À faire maintenant
            </h2>
            <div className="tdb-cartes">
              <article
                className={cn(
                  "tt-carte tdb-carte is-large",
                  p &&
                    (p.ton === "retard" || p.ton === "reprendre") &&
                    "is-retard",
                )}
                aria-labelledby="tdb-c-collecte"
                data-tour="client-collecte"
              >
                <header>
                  <FolderOpen aria-hidden="true" />
                  <h3 id="tdb-c-collecte">
                    {p ? `Collecte ${p.libelle}` : "Vos collectes"}
                  </h3>
                  {p && (
                    <span className={cn("tdb-ton", `is-${p.ton}`)}>
                      <IconeTon ton={p.ton} />
                      {p.ton === "retard"
                        ? `${pluriel(p.jours ?? 0, "jour")} de retard`
                        : LIBELLE_TON[p.ton]}
                    </span>
                  )}
                </header>
                {p ? (
                  <>
                    <p className="tdb-carte__grand">
                      {p.ton === "reprendre" ? "À reprendre" : "À compléter"}
                    </p>
                    <p className="tdb-carte__texte">{p.detail}</p>
                    {vue.autres.length > 0 && (
                      <ul className="tdb-liste is-compacte">
                        {vue.autres.map((c) => (
                          <li key={c.id}>
                            <Link to={c.chemin}>
                              <b>Collecte {c.libelle}</b>
                              <small>{c.detail}</small>
                            </Link>
                            <span className="tdb-liste__depuis">
                              {LIBELLE_TON[c.ton]}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="tdb-carte__vide">
                    {chargement
                      ? "Lecture de vos collectes…"
                      : vue.enExamen > 0
                        ? `${pluriel(vue.enExamen, "collecte transmise", "collectes transmises")}, en cours d'examen au cabinet.`
                        : "Aucune collecte ne vous attend."}
                  </p>
                )}
                <footer>
                  {p ? (
                    <Link className="tt-b is-plein" to={p.chemin}>
                      {p.ton === "reprendre"
                        ? "Reprendre la collecte"
                        : "Compléter la collecte"}
                    </Link>
                  ) : (
                    <Link className="tt-lien" to="/collectes">
                      Voir mes collectes
                    </Link>
                  )}
                </footer>
              </article>

              <article
                className="tt-carte tdb-carte"
                aria-labelledby="tdb-c-pieces"
                data-tour="client-pieces"
              >
                <header>
                  <FileText aria-hidden="true" />
                  <h3 id="tdb-c-pieces">Pièces demandées</h3>
                  <span className="tt-compteur">{vue.pieces.total}</span>
                </header>
                <p className="tdb-carte__chiffre">
                  {vue.pieces.total === 0
                    ? "Aucune pièce"
                    : pluriel(
                        vue.pieces.total,
                        "pièce demandée",
                        "pièces demandées",
                      )}
                </p>
                <p className="tdb-carte__texte">
                  {vue.pieces.total === 0
                    ? "Le cabinet ne vous demande aucune pièce pour l'instant."
                    : "Déposez-les dans la collecte concernée."}
                </p>
                <footer>
                  {vue.pieces.chemin && (
                    <Link className="tt-b" to={vue.pieces.chemin}>
                      Déposer les pièces
                    </Link>
                  )}
                </footer>
              </article>

              {messagerie && (
                <article
                  className="tt-carte tdb-carte"
                  aria-labelledby="tdb-c-messages"
                >
                  <header>
                    <MessageSquare aria-hidden="true" />
                    <h3 id="tdb-c-messages">Messagerie</h3>
                    <span className="tt-compteur">{vue.nonLus}</span>
                  </header>
                  <p className="tdb-carte__chiffre">
                    {vue.nonLus === 0
                      ? "Aucun message non lu"
                      : pluriel(
                          vue.nonLus,
                          "message non lu",
                          "messages non lus",
                        )}
                  </p>
                  <p className="tdb-contact">
                    <span className="tdb-ini" aria-hidden="true">
                      {contact?.initiales || "CA"}
                      {contact?.enLigne && <i className="tdb-presence" />}
                    </span>
                    <span>
                      <b>{contact?.libelle ?? cabinet}</b>
                      <small>
                        Votre contact au cabinet
                        {contact?.enLigne && <span className="sr-only"> (en ligne)</span>}
                      </small>
                    </span>
                  </p>
                  {filsNonLus.length > 0 ? (
                    <ul className="tdb-liste is-compacte" aria-label="Messages non lus">
                      {filsNonLus.map((f) => (
                        <li key={f.id}>
                          <Link to={lienFil(f.id)} aria-label={`Ouvrir la conversation avec ${f.libelle}, ${pluriel(f.nonLus, "non lu", "non lus")}`}>
                            <b>{f.libelle}</b>
                            <small>{f.apercu || "Nouveau message"}</small>
                          </Link>
                          <span className="tt-compteur is-rouge">{f.nonLus}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="tdb-carte__texte">Vous êtes à jour avec le cabinet.</p>
                  )}
                  <footer>
                    <Link className="tt-b" to={lienFil(contact?.id ?? null)}>
                      Écrire au cabinet
                    </Link>
                  </footer>
                </article>
              )}
            </div>
          </section>

          <section
            className="tdb-zone"
            aria-labelledby="tdb-historique"
            data-tour="client-historique"
          >
            <header className="tdb-zone__tete">
              <h2 id="tdb-historique" className="tt-titre">
                Vos collectes
                <small>
                  {vue.historique.filter((c) => c.ton === "validee").length}{" "}
                  validées sur {vue.historique.length}
                </small>
              </h2>
              <Link className="tt-retour tdb-zone__recherche" to="/collectes">
                Toutes les collectes
              </Link>
            </header>
            {vue.historique.length === 0 ? (
              <p className="tdb-carte__vide tdb-historique__vide">
                {chargement
                  ? "Lecture de vos collectes…"
                  : "Le cabinet n'a encore ouvert aucune collecte pour votre société."}
              </p>
            ) : (
              <ol className="tdb-historique">
                {vue.historique.map((c) => (
                  <li key={c.id}>
                    <Link
                      to={c.chemin}
                      className={cn("tt-carte", `is-${c.ton}`)}
                    >
                      <span className={cn("tdb-ton", `is-${c.ton}`)}>
                        <IconeTon ton={c.ton} />
                        {LIBELLE_TON[c.ton]}
                      </span>
                      <b>{c.libelle}</b>
                      <small>{c.quand}</small>
                    </Link>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
