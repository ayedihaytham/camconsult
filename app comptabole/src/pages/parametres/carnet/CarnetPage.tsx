import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { listerAdministrateurs, type Administrateur } from "@/lib/administrateurs";
import { statut2fa, type Statut2fa } from "@/lib/doubleAuth";
import { useAuth } from "@/store/auth";
import { cheminActif } from "@/store/config";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Administrateurs, Sauvegarde } from "./cabinet";
import { DoubleAuth, Identifiant, MotDePasse, Profil } from "./compte";
import { Ligne } from "./Ligne";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./carnet.css";

type Sujet = "compte" | "administrateurs" | "sauvegarde";
type Ouvert = "nom" | "identifiant" | "motdepasse" | "code" | null;

/** Les anciennes adresses (un sujet par page) mènent à l'onglet et à la ligne correspondants. */
const ANCIENS: Record<string, { sujet: Sujet; ouvert?: Ouvert; effacer?: boolean }> = {
  compte: { sujet: "compte" },
  profil: { sujet: "compte", ouvert: "nom" },
  connexion: { sujet: "compte", ouvert: "motdepasse" },
  "double-authentification": { sujet: "compte", ouvert: "code" },
  administrateurs: { sujet: "administrateurs" },
  sauvegarde: { sujet: "sauvegarde" },
  donnees: { sujet: "sauvegarde" },
  "zone-sensible": { sujet: "sauvegarde", effacer: true },
};

/** Paramètres (docs/parametres-carnet.md) : des onglets nommés ; chaque ligne dit la valeur actuelle et ouvre son formulaire à la demande. */
export function CarnetPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  // Responsable des collaborateurs (20/12/2026) : seulement sa connexion et les barèmes de la Paie ; le reste est à l'administrateur.
  const admin = session?.role === "admin";
  const demande = ANCIENS[params.get("sujet") ?? ""] ?? { sujet: "compte" as Sujet };
  const sujet: Sujet = admin ? demande.sujet : "compte";
  const [ouvert, setOuvert] = useState<Ouvert>(demande.ouvert ?? null);
  const [verrou, setVerrou] = useState<string | null>(null);

  const [statut, setStatut] = useState<Statut2fa | null>(null);
  const [erreurStatut, setErreurStatut] = useState(false);
  const chargerStatut = useCallback(() => void statut2fa().then((s) => (setStatut(s), setErreurStatut(false))).catch(() => setErreurStatut(true)), []);
  const [admins, setAdmins] = useState<Administrateur[] | null>(null);
  const [erreurAdmins, setErreurAdmins] = useState(false);
  const chargerAdmins = useCallback(() => void listerAdministrateurs().then((l) => (setAdmins(l), setErreurAdmins(false))).catch(() => setErreurAdmins(true)), []);
  useEffect(() => {
    if (!admin) return;
    chargerStatut();
    chargerAdmins();
  }, [admin, chargerStatut, chargerAdmins]);

  // Le retour du navigateur peut changer d'onglet malgré le verrou : le formulaire qui l'avait posé n'est plus là.
  useEffect(() => setVerrou(null), [sujet]);

  const onglets: { k: Sujet; libelle: string }[] = [
    { k: "compte", libelle: "Mon compte" },
    ...(admin ? ([{ k: "administrateurs", libelle: "Administrateurs" }, { k: "sauvegarde", libelle: "Sauvegarde" }] as const) : []),
  ];
  const choisir = (k: Sujet) => {
    if (verrou) return;
    setOuvert(null);
    setParams(k === "compte" ? {} : { sujet: k });
  };
  const basculer = (k: Ouvert) => setOuvert((o) => (o === k ? null : k));
  const fermer = () => setOuvert(null);
  const ligne = (k: Exclude<Ouvert, null>) => ({ ouvert: ouvert === k, onBasculer: () => basculer(k), bloque: verrou !== null });
  const aFaire = statut ? !statut.actif || statut.codesSecoursRestants <= 3 : false;

  return (
    <div className="tt ef pm">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule
          dataTour="page-identity"
          titre="Paramètres"
          phrase="Votre compte et le cabinet."
          rangee={
            <nav className="pm-onglets" aria-label="Sujets des paramètres" data-tour="parametres-account">
              {onglets.map((o) => (
                <button key={o.k} type="button" aria-current={sujet === o.k ? "page" : undefined} disabled={verrou !== null && sujet !== o.k} onClick={() => choisir(o.k)}>
                  {o.libelle}
                </button>
              ))}
              {/* Les règles légales de la paie ont leur propre page (Paramètres › Paie, docs/paie/README.md). */}
              {cheminActif("/paie") && (
                <button type="button" disabled={verrou !== null} onClick={() => navigate("/paie/parametres")}>
                  Paie
                </button>
              )}
            </nav>
          }
        />

        {verrou && <p className="pm-verrou" role="status">{verrou}</p>}

        <section className="pm-page" aria-label={onglets.find((o) => o.k === sujet)?.libelle} data-tour="parametres-content">
          {sujet === "compte" && (
            <>
              {admin && (
                <Ligne titre="Nom et fonction" valeur={session?.nom} aide={<>{session?.fonction && <>{session.fonction}. </>}L'équipe voit ce nom sur les messages et les fiches.</>} geste="Modifier" {...ligne("nom")}>
                  <Profil onFait={fermer} />
                </Ligne>
              )}
              {admin ? (
                <Ligne titre="Identifiant" valeur={session?.identifiant} aide="Ce que vous tapez pour vous connecter." geste="Changer" {...ligne("identifiant")}>
                  <Identifiant onFait={fermer} />
                </Ligne>
              ) : (
                <Ligne titre="Identifiant" valeur={session?.identifiant} aide="Il est géré par l'administrateur." />
              )}
              <Ligne titre="Mot de passe" valeur="••••••••" aide="Demandé à chaque connexion." geste="Changer" {...ligne("motdepasse")}>
                <MotDePasse onFait={fermer} />
              </Ligne>
              {admin && (
                <Ligne
                  titre="Code sur téléphone"
                  aFaire={aFaire}
                  valeur={erreurStatut ? "État non chargé." : !statut ? "Chargement…" : statut.actif ? "Activé : un code est demandé à chaque connexion." : "Désactivé : seul le mot de passe protège ce compte."}
                  aide={statut?.actif ? `${statut.codesSecoursRestants} code${statut.codesSecoursRestants > 1 ? "s" : ""} de secours restant${statut.codesSecoursRestants > 1 ? "s" : ""}.` : "Double authentification : un code à 6 chiffres est demandé à chaque connexion."}
                  geste={statut?.actif ? "Gérer" : "Activer"}
                  principal={statut ? !statut.actif : false}
                  {...ligne("code")}
                >
                  <DoubleAuth statut={statut} erreurStatut={erreurStatut} recharger={chargerStatut} verrouiller={setVerrou} onFermer={fermer} />
                </Ligne>
              )}
            </>
          )}
          {sujet === "administrateurs" && <Administrateurs liste={admins} erreur={erreurAdmins} recharger={chargerAdmins} verrouiller={setVerrou} />}
          {sujet === "sauvegarde" && <Sauvegarde effacerOuvert={demande.effacer} />}
        </section>
      </div>
    </div>
  );
}
