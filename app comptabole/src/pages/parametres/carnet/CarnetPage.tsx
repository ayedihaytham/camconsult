import { useCallback, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AlertTriangle, Archive, KeyRound, ShieldCheck, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";
import { listerAdministrateurs, type Administrateur } from "@/lib/administrateurs";
import { statut2fa, type Statut2fa } from "@/lib/doubleAuth";
import { cn, formatNumber } from "@/lib/utils";
import { useAuth } from "@/store/auth";
import { cheminActif } from "@/store/config";
import { useData } from "@/store/data";
import { EnteteModule } from "@/components/layout/tapis/EnteteModule";
import { CoinEtats } from "@/pages/etatsFinanciers/cloture/pieces";
import { Administrateurs, Donnees, Sensible } from "./cabinet";
import { Connexion, DoubleAuth, Profil } from "./compte";
import "@/components/layout/tapis/tapis.css";
import "@/pages/etatsFinanciers/cloture/cloture.css";
import "./carnet.css";

type Sujet = "profil" | "connexion" | "double-authentification" | "administrateurs" | "donnees" | "zone-sensible";
interface Entree {
  k: Sujet;
  libelle: string;
  icone: LucideIcon;
  resume: string;
  aFaire?: boolean;
}

/** Paramètres, « le carnet » (docs/parametres-carnet.md) : l'index des sujets à gauche, la page du sujet à droite. */
export function CarnetPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const session = useAuth((s) => s.session);
  // Responsable des collaborateurs (20/12/2026) : seulement sa connexion et les barèmes de la Paie ; le reste est à l'administrateur.
  const admin = session?.role === "admin";
  const fichiers = useData((s) => s.noeuds.filter((n) => n.type === "fichier").length);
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

  const compteAdmin: Entree[] = [
    { k: "profil", libelle: "Profil", icone: UserCog, resume: [session?.nom, session?.fonction].filter(Boolean).join(", ") || "Nom et fonction affichés" },
    { k: "connexion", libelle: "Connexion", icone: KeyRound, resume: session?.identifiant ? `Identifiant ${session.identifiant}` : "Identifiant et mot de passe" },
    {
      k: "double-authentification",
      libelle: "Double authentification",
      icone: ShieldCheck,
      resume: !statut ? "…" : statut.actif ? `Active, ${statut.codesSecoursRestants} code${statut.codesSecoursRestants > 1 ? "s" : ""} de secours` : "Inactive",
      aFaire: statut ? !statut.actif || statut.codesSecoursRestants <= 3 : false,
    },
  ];
  const compte = admin ? compteAdmin : compteAdmin.filter((e) => e.k === "connexion");
  const actifs = admins?.filter((a) => a.statut === "actif").length ?? 0;
  const cabinet: Entree[] = !admin ? [] : [
    { k: "administrateurs", libelle: "Administrateurs", icone: Users, resume: admins ? `${actifs} actif${actifs > 1 ? "s" : ""} sur ${admins.length}` : "…" },
    { k: "donnees", libelle: "Données du cabinet", icone: Archive, resume: `${formatNumber(fichiers)} fichier${fichiers > 1 ? "s" : ""}, sauvegarde et restauration` },
  ];
  const sensible: Entree = { k: "zone-sensible", libelle: "Zone sensible", icone: AlertTriangle, resume: "Effacer toutes les données métier" };
  const toutes = admin ? [...compte, ...cabinet, sensible] : compte;
  const demande = params.get("sujet") as Sujet | null;
  const sujet = toutes.find((e) => e.k === demande) ?? compte[0];
  const choisir = (k: Sujet) => !verrou && setParams(k === "profil" ? {} : { sujet: k });
  // Le retour du navigateur peut changer de sujet malgré le verrou : la page qui l'avait posé n'est plus là.
  useEffect(() => setVerrou(null), [sujet.k]);

  const lien = (e: Entree) => (
    <li key={e.k}>
      <button
        type="button"
        aria-current={sujet.k === e.k ? "page" : undefined}
        disabled={verrou !== null && sujet.k !== e.k}
        className={cn(e.k === "zone-sensible" && "is-sensible")}
        onClick={() => choisir(e.k)}
      >
        <e.icone aria-hidden="true" />
        <span>
          <b>{e.libelle}</b>
          <small>{e.resume}</small>
        </span>
        {e.aFaire && <span className="efq-ton is-ambre">À faire</span>}
      </button>
    </li>
  );

  return (
    <div className="tt ef pm">
      <div className="tt__large">
        <CoinEtats retour={{ libelle: "Accueil", to: "/" }} />
        <EnteteModule dataTour="page-identity" titre="Paramètres" phrase="Votre compte et le cabinet, un sujet par page." />

        <div className="pm-carnet">
          <nav className="pm-index" aria-label="Sujets des paramètres" data-tour="parametres-account">
            <h2>Votre compte</h2>
            <ul>{compte.map(lien)}</ul>
            <h2>Le cabinet</h2>
            <ul>
              {cabinet.map(lien)}
              {/* Les règles légales de la paie ont leur propre page (Paramètres › Paie, docs/paie/README.md). */}
              {cheminActif("/paie") && (
                <li>
                  <button type="button" disabled={verrou !== null} onClick={() => navigate("/paie/parametres")}>
                    <Wallet aria-hidden="true" />
                    <span>
                      <b>Paie</b>
                      <small>Barèmes CNSS, IRPP et CSS, corrections datées</small>
                    </span>
                  </button>
                </li>
              )}
            </ul>
            {admin && <ul className="pm-index__sensible">{lien(sensible)}</ul>}
            {verrou && <p className="pm-verrou" role="status">{verrou}</p>}
          </nav>

          <section className={cn("pm-page", sujet.k === "zone-sensible" && "is-sensible")} aria-labelledby="pm-titre" data-tour="parametres-content">
            <h2 id="pm-titre">
              <sujet.icone aria-hidden="true" />
              {sujet.libelle}
            </h2>
            {sujet.k === "profil" && <Profil />}
            {sujet.k === "connexion" && <Connexion />}
            {sujet.k === "double-authentification" && <DoubleAuth statut={statut} erreurStatut={erreurStatut} recharger={chargerStatut} verrouiller={setVerrou} />}
            {sujet.k === "administrateurs" && <Administrateurs liste={admins} erreur={erreurAdmins} recharger={chargerAdmins} verrouiller={setVerrou} />}
            {sujet.k === "donnees" && <Donnees />}
            {sujet.k === "zone-sensible" && <Sensible />}
          </section>
        </div>
      </div>
    </div>
  );
}
