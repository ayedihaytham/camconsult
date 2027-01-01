import { useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Check, FileCheck2, Lock, LockOpen, Upload } from "lucide-react";
import { normaliserMatriculeFiscal, validerMatriculeFiscal } from "../../../../shared/mf.js";
import { composerAdresse } from "@/lib/facturationCarnet";
import { preparerCachet } from "@/lib/cachet";
import { cn, formatDate } from "@/lib/utils";
import { useFacturation } from "@/store/facturation";
import type { FactureCabinet, TtnEnvironnement } from "@/types";
import { Champ, Confirmer } from "@/pages/etatsFinanciers/cloture/pieces";
import { JOURS_AVANT_EXPIRATION, joursRestants } from "../miseEnRoute";

/* Les trois réglages de la facture électronique, ouverts dans la mise en route : identité du cabinet, certificat de signature, accès TTN. */

function Volet({ titre, sous, children, pied }: { titre: string; sous: ReactNode; children: ReactNode; pied?: ReactNode }) {
  return (
    <section className="fa-volet" aria-label={titre}>
      <header>
        <h3>{titre}</h3>
        <p>{sous}</p>
      </header>
      {children}
      {pied && <footer>{pied}</footer>}
    </section>
  );
}

type ChampsCabinet = Omit<FactureCabinet, "nom">;
const VIDE: ChampsCabinet = { adresse: "", matriculeFiscal: "", telephone: "", email: "", rib: "", mentions: "", raisonSociale: "", rue: "", ville: "", codePostal: "", pays: "TN", rc: "" };

/** Coordonnées du cabinet imprimées sur chaque facture ; les quatre points exigés par la facture électronique sont cochés en tête. */
export function ReglageCabinet({ onFermer }: { onFermer: () => void }) {
  const cabinet = useFacturation((s) => s.cabinet);
  const saveCabinet = useFacturation((s) => s.saveCabinet);
  const [v, setV] = useState<ChampsCabinet>(() => {
    // Le nom d'usage (`nom`) vient du compte administrateur : il n'est ni saisi ni renvoyé.
    const { nom: _nom, cachet: _cachet, ...reste } = cabinet ?? ({} as FactureCabinet);
    const base: ChampsCabinet = { ...VIDE, ...reste };
    // Ancienne adresse en une ligne : reprise comme rue quand elle tient dans le champ, pour ne pas la perdre.
    if (!base.rue?.trim() && base.adresse?.trim() && base.adresse.trim().length <= 35) base.rue = base.adresse.trim();
    return base;
  });
  const [envoi, setEnvoi] = useState(false);
  const set = (patch: Partial<ChampsCabinet>) => setV((s) => ({ ...s, ...patch }));
  const mf = validerMatriculeFiscal(v.matriculeFiscal);
  const points = [
    { libelle: "Raison sociale", ok: Boolean(v.raisonSociale?.trim()) },
    { libelle: "Matricule fiscal valide", ok: mf.ok },
    { libelle: "Rue, ville et code postal", ok: Boolean(v.rue?.trim() && v.ville?.trim() && v.codePostal?.trim()) },
    { libelle: "RIB pour le règlement", ok: Boolean(v.rib.trim()) },
  ];

  async function enregistrer() {
    setEnvoi(true);
    try {
      await saveCabinet({ ...v, adresse: composerAdresse(v) });
      toast.success("Informations du cabinet enregistrées");
      onFermer();
    } catch {
      // Message déjà affiché par le magasin.
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <Volet
      titre="Identité du cabinet"
      sous="Imprimée en tête de chaque facture, avec le RIB et les mentions de pied de page."
      pied={
        <>
          <button type="button" className="efq-b is-petit" onClick={onFermer}>
            Fermer
          </button>
          <button type="button" className="efq-b is-petit is-plein" disabled={envoi} onClick={() => void enregistrer()}>
            {envoi ? "Enregistrement…" : "Enregistrer"}
          </button>
        </>
      }
    >
      <ul className="fa-points" aria-label="Prêt pour la facture électronique">
        {points.map((p) => (
          <li key={p.libelle} className={p.ok ? "is-ok" : ""}>
            {p.ok ? <Check aria-hidden="true" /> : <span aria-hidden="true" />}
            {p.libelle}
            <span className="sr-only">{p.ok ? " : renseigné" : " : à compléter"}</span>
          </li>
        ))}
      </ul>
      <Cachet />
      <div className="fa-volet__champs">
        <Champ libelle="Raison sociale" aide="Telle qu'elle figure sur la déclaration fiscale." large>
          <input value={v.raisonSociale ?? ""} onChange={(e) => set({ raisonSociale: e.target.value })} />
        </Champ>
        <Champ libelle="Matricule fiscal" erreur={v.matriculeFiscal.trim() && !mf.ok ? mf.erreur : null} aide={mf.ok ? "Matricule fiscal valide." : "13 caractères, par exemple 1234567ABM000."}>
          <input value={v.matriculeFiscal} aria-invalid={Boolean(v.matriculeFiscal.trim()) && !mf.ok} onChange={(e) => set({ matriculeFiscal: e.target.value })} />
        </Champ>
        <Champ libelle="Registre de commerce" aide="Facultatif.">
          <input value={v.rc ?? ""} onChange={(e) => set({ rc: e.target.value })} />
        </Champ>
        <Champ libelle="Rue" aide="35 caractères au plus." large>
          <input value={v.rue ?? ""} maxLength={35} onChange={(e) => set({ rue: e.target.value })} />
        </Champ>
        <Champ libelle="Ville">
          <input value={v.ville ?? ""} onChange={(e) => set({ ville: e.target.value })} />
        </Champ>
        <Champ libelle="Code postal">
          <input value={v.codePostal ?? ""} onChange={(e) => set({ codePostal: e.target.value })} />
        </Champ>
        <Champ libelle="Pays" aide="Deux lettres, par exemple TN.">
          <input value={v.pays ?? ""} maxLength={2} onChange={(e) => set({ pays: e.target.value.toUpperCase() })} />
        </Champ>
        <Champ libelle="Téléphone">
          <input value={v.telephone} onChange={(e) => set({ telephone: e.target.value })} />
        </Champ>
        <Champ libelle="E-mail">
          <input type="email" value={v.email} onChange={(e) => set({ email: e.target.value })} />
        </Champ>
        <Champ libelle="RIB ou IBAN" large>
          <input value={v.rib} onChange={(e) => set({ rib: e.target.value })} />
        </Champ>
        <Champ libelle="Mentions de pied de page" aide="Forme juridique, capital, registre de commerce…" large>
          <textarea rows={2} value={v.mentions} onChange={(e) => set({ mentions: e.target.value })} />
        </Champ>
      </div>
    </Volet>
  );
}

/** Cachet et signature apposés sur chaque facture : une photo suffit, le papier est effacé. Enregistré dès qu'il est choisi. */
function Cachet() {
  const cachet = useFacturation((s) => s.cabinet?.cachet ?? "");
  const saveCachet = useFacturation((s) => s.saveCachet);
  const champ = useRef<HTMLInputElement>(null);
  const [envoi, setEnvoi] = useState(false);

  async function choisir(fichier: File | undefined) {
    if (!fichier) return;
    setEnvoi(true);
    try {
      await saveCachet(await preparerCachet(fichier));
      toast.success("Cachet et signature enregistrés : ils figurent sur les factures");
    } catch (e) {
      // Une erreur du serveur est déjà affichée par le magasin ; on ne dit que celles de l'image.
      if (e instanceof Error && /image|cachet/i.test(e.message)) toast.error(e.message);
    } finally {
      setEnvoi(false);
      if (champ.current) champ.current.value = "";
    }
  }

  return (
    <div className="fa-cachet" role="group" aria-label="Cachet et signature">
      <div className="fa-cachet__apercu">{cachet ? <img src={cachet} alt="Cachet et signature enregistrés" /> : <span>Aucun cachet</span>}</div>
      <div className="fa-cachet__texte">
        <b>Cachet et signature</b>
        <small>Apposés automatiquement sur le PDF et l'impression des factures.</small>
        <span>
          <input ref={champ} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" tabIndex={-1} aria-label="Image du cachet et de la signature" onChange={(e) => void choisir(e.target.files?.[0])} />
          <button type="button" className="efq-b is-petit" disabled={envoi} onClick={() => champ.current?.click()}>
            <Upload aria-hidden="true" />
            {envoi ? "Préparation…" : cachet ? "Remplacer l'image" : "Choisir l'image"}
          </button>
          {cachet && (
            <button type="button" className="efq-b is-petit is-retrait" disabled={envoi} onClick={() => void saveCachet("")}>
              Retirer
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * Déverrouillage de la signature : le mot de passe du certificat part une fois au serveur, qui garde la clé 15 minutes ; il n'est jamais
 * conservé ici (champ vidé dès l'envoi).
 */
export function Deverrouillage() {
  const signature = useFacturation((s) => s.signature);
  const deverrouiller = useFacturation((s) => s.deverrouiller);
  const verrouiller = useFacturation((s) => s.verrouiller);
  const [mdp, setMdp] = useState("");
  const [occupe, setOccupe] = useState(false);
  if (!signature?.certificat) return null;

  if (signature.deverrouille) {
    const jusqua = signature.expireLe ? new Date(signature.expireLe).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) : "";
    return (
      <p className="fa-verrou is-ouvert">
        <LockOpen aria-hidden="true" />
        <span>Signature déverrouillée{jusqua ? ` jusqu'à ${jusqua}` : ""}.</span>
        <button type="button" className="efq-lien" onClick={() => void verrouiller().catch(() => undefined)}>
          Verrouiller
        </button>
      </p>
    );
  }
  async function ouvrir() {
    const saisi = mdp;
    setMdp("");
    setOccupe(true);
    try {
      await deverrouiller(saisi);
    } catch {
      // Message déjà affiché ; le champ reste vide pour une nouvelle saisie.
    } finally {
      setOccupe(false);
    }
  }
  return (
    <form
      className="fa-verrou"
      onSubmit={(e) => {
        e.preventDefault();
        if (mdp && !occupe) void ouvrir();
      }}
    >
      <Lock aria-hidden="true" />
      <label>
        <span>Signature verrouillée : mot de passe du certificat (jamais enregistré)</span>
        <input type="password" autoComplete="off" value={mdp} onChange={(e) => setMdp(e.target.value)} />
      </label>
      <button type="submit" className="efq-b is-petit" disabled={!mdp || occupe}>
        {occupe ? "Vérification…" : "Déverrouiller"}
      </button>
    </form>
  );
}

const JOUR_MS = 24 * 3600 * 1000;
const octets = (n: number) => (n < 1024 ? `${n} o` : `${(n / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Ko`);

/** Le certificat .p12 / .pfx du cabinet : envoyé chiffré au serveur ; le mot de passe sert une fois à le vérifier. */
export function ReglageSignature({ onFermer }: { onFermer: () => void }) {
  const signature = useFacturation((s) => s.signature);
  const fetchSignature = useFacturation((s) => s.fetchSignature);
  const chargerCertificat = useFacturation((s) => s.chargerCertificat);
  const supprimerCertificat = useFacturation((s) => s.supprimerCertificat);
  const [remplacer, setRemplacer] = useState(false);
  const [fichier, setFichier] = useState<File | null>(null);
  const [mdp, setMdp] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [survol, setSurvol] = useState(false);
  const [supprimer, setSupprimer] = useState(false);
  const [avertissements, setAvertissements] = useState<string[]>([]);
  const champ = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchSignature().catch(() => undefined);
  }, [fetchSignature]);

  function choisir(f: File | null | undefined) {
    if (!f) return;
    if (!/\.(p12|pfx)$/i.test(f.name)) {
      toast.error("Choisissez un fichier .p12 ou .pfx.");
      return;
    }
    setFichier(f);
  }

  async function charger() {
    if (!fichier || !mdp) return;
    const saisi = mdp;
    setMdp("");
    setOccupe(true);
    try {
      const etat = await chargerCertificat(fichier, saisi);
      setAvertissements(etat.avertissements ?? []);
      setFichier(null);
      setRemplacer(false);
      toast.success("Certificat enregistré (chiffré), signature déverrouillée");
    } catch {
      // Mot de passe incorrect, certificat expiré… : message déjà affiché.
    } finally {
      setOccupe(false);
    }
  }

  const certificat = signature?.certificat ?? null;
  const formulaire = Boolean(signature?.configuree) && (!certificat || remplacer);
  const restant = certificat && !certificat.expire ? joursRestants(certificat.validAu) : 0;
  const total = certificat ? Math.max(1, Math.round((new Date(certificat.validAu).getTime() - new Date(certificat.validDu).getTime()) / JOUR_MS)) : 1;
  const pct = Math.max(0, Math.min(100, (restant / total) * 100));
  const bientot = certificat !== null && !certificat.expire && restant <= JOURS_AVANT_EXPIRATION;

  return (
    <Volet
      titre="Certificat de signature"
      sous="Le fichier .p12 ou .pfx du cabinet signe les factures électroniques. Il est chiffré avant d'être enregistré ; son mot de passe n'est jamais conservé, la clé reste en mémoire 15 minutes."
      pied={
        <>
          {certificat && !remplacer && (
            <button type="button" className="efq-lien fa-rouge" onClick={() => setSupprimer(true)}>
              Supprimer le certificat
            </button>
          )}
          <button type="button" className="efq-b is-petit" onClick={() => (remplacer ? setRemplacer(false) : onFermer())}>
            {remplacer ? "Annuler" : "Fermer"}
          </button>
          {formulaire && (
            <button type="button" className="efq-b is-petit is-plein" disabled={!fichier || !mdp || occupe} onClick={() => void charger()}>
              {occupe ? "Vérification…" : "Enregistrer le certificat"}
            </button>
          )}
        </>
      }
    >
      {!signature ? (
        <p className="efq-doux">Lecture de l'état de la signature…</p>
      ) : !signature.configuree ? (
        <p className="fa-alerte">La signature n'est pas activée sur ce serveur : la clé qui chiffre le certificat n'est pas définie. Demandez-la à l'administrateur technique.</p>
      ) : (
        <>
          {avertissements.map((a) => (
            <p key={a} className="fa-alerte">
              {a}
            </p>
          ))}
          {certificat && (
            <div className="fa-certificat">
              <dl>
                <div>
                  <dt>Titulaire</dt>
                  <dd>{certificat.sujet}</dd>
                </div>
                <div>
                  <dt>Émetteur</dt>
                  <dd>{certificat.emetteur}</dd>
                </div>
                <div>
                  <dt>Valide</dt>
                  <dd>
                    du {formatDate(certificat.validDu)} au {formatDate(certificat.validAu)}
                  </dd>
                </div>
                <div>
                  <dt>Chargé</dt>
                  <dd>
                    le {formatDate(certificat.chargeLe)}
                    {certificat.chargePar ? ` par ${certificat.chargePar}` : ""}
                  </dd>
                </div>
              </dl>
              <span className="fa-jauge" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-label="Validité restante">
                <span className={cn(certificat.expire ? "is-rouge" : bientot && "is-ambre")} style={{ width: `${pct}%` }} />
              </span>
              <p className={cn("efq-ton", certificat.expire ? "is-rouge" : bientot ? "is-ambre" : "is-vert")}>
                {certificat.expire ? `Expiré depuis le ${formatDate(certificat.validAu)}` : bientot ? `Expire dans ${restant} jour${restant > 1 ? "s" : ""} : à renouveler` : `Valide encore ${restant} jours`}
              </p>
              {!certificat.expire && !remplacer && <Deverrouillage />}
              {!remplacer && (
                <button type="button" className="efq-lien" onClick={() => setRemplacer(true)}>
                  Remplacer par un autre fichier
                </button>
              )}
            </div>
          )}
          {formulaire && (
            <div className="fa-volet__champs">
              <input ref={champ} type="file" accept=".p12,.pfx,application/x-pkcs12" aria-label="Fichier du certificat (.p12 ou .pfx)" className="sr-only" onChange={(e) => choisir(e.target.files?.[0])} />
              {fichier ? (
                <p className="fa-fichier is-large">
                  <FileCheck2 aria-hidden="true" />
                  {fichier.name}, {octets(fichier.size)}
                  <button type="button" className="efq-lien" onClick={() => (setFichier(null), champ.current && (champ.current.value = ""))}>
                    Retirer
                  </button>
                </p>
              ) : (
                <button
                  type="button"
                  className={cn("fa-depot is-large", survol && "is-survol")}
                  onClick={() => champ.current?.click()}
                  onDragOver={(e) => (e.preventDefault(), setSurvol(true))}
                  onDragLeave={() => setSurvol(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setSurvol(false);
                    choisir(e.dataTransfer.files?.[0]);
                  }}
                >
                  <Upload aria-hidden="true" />
                  <b>Déposez le certificat ici, ou cliquez pour le choisir</b>
                  <small>Fichier .p12 ou .pfx ; il reste sur votre poste jusqu'à l'enregistrement.</small>
                </button>
              )}
              <Champ libelle="Mot de passe du certificat" aide="Utilisé une fois pour vérifier le fichier, jamais enregistré." large>
                <input type="password" autoComplete="off" value={mdp} onChange={(e) => setMdp(e.target.value)} />
              </Champ>
            </div>
          )}
        </>
      )}
      {supprimer && (
        <Confirmer
          titre="Supprimer le certificat ?"
          texte="Le certificat chiffré est effacé du serveur. Les factures déjà signées restent valables ; pour en signer d'autres, il faudra recharger le fichier et son mot de passe."
          action="Supprimer le certificat"
          onFermer={() => setSupprimer(false)}
          onOui={async () => {
            await supprimerCertificat();
            toast.success("Certificat supprimé");
          }}
        />
      )}
    </Volet>
  );
}

const dateHeure = (iso: string) => new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** Accès au service El Fatoora de TTN : adresse, environnement, identifiants ; l'essai porte sur les accès enregistrés et ne dépose rien. */
export function ReglageTtn({ onFermer }: { onFermer: () => void }) {
  const ttn = useFacturation((s) => s.ttn);
  const cabinet = useFacturation((s) => s.cabinet);
  const fetchTtn = useFacturation((s) => s.fetchTtn);
  const enregistrerTtn = useFacturation((s) => s.enregistrerTtn);
  const supprimerTtn = useFacturation((s) => s.supprimerTtn);
  const testerTtn = useFacturation((s) => s.testerTtn);
  const [url, setUrl] = useState(ttn?.connexion?.url ?? "");
  const [login, setLogin] = useState(ttn?.connexion?.login ?? "");
  const [mdp, setMdp] = useState("");
  const [changerMdp, setChangerMdp] = useState(false);
  const [matricule, setMatricule] = useState(ttn?.connexion?.matricule ?? "");
  const [environnement, setEnvironnement] = useState<TtnEnvironnement>(ttn?.connexion?.environnement ?? "test");
  const [occupe, setOccupe] = useState(false);
  const [essai, setEssai] = useState<{ ok: boolean; message: string } | null>(null);
  const [supprimer, setSupprimer] = useState(false);

  useEffect(() => {
    fetchTtn()
      .then((e) => {
        setUrl(e.connexion?.url ?? "");
        setLogin(e.connexion?.login ?? "");
        setMatricule(e.connexion?.matricule ?? "");
        setEnvironnement(e.connexion?.environnement ?? "test");
      })
      .catch(() => undefined);
  }, [fetchTtn]);

  const connexion = ttn?.connexion ?? null;
  const demandeMdp = !connexion || changerMdp;
  const peutEnregistrer = Boolean(url.trim() && login.trim() && (!demandeMdp || mdp)) && !occupe && ttn?.configuree !== false;
  const modifie = Boolean(connexion) && (url.trim() !== connexion!.url || login.trim() !== connexion!.login || matricule.trim() !== connexion!.matricule || environnement !== connexion!.environnement || mdp !== "");
  const matriculeEnvoye = matricule.trim() || normaliserMatriculeFiscal(cabinet?.matriculeFiscal ?? "");
  const dernier = connexion?.dernierEssai ?? null;

  async function enregistrer() {
    if (!peutEnregistrer) return;
    const saisi = mdp;
    setMdp("");
    setChangerMdp(false);
    setOccupe(true);
    setEssai(null);
    try {
      await enregistrerTtn({ url: url.trim(), login: login.trim(), motDePasse: saisi || undefined, matricule: matricule.trim(), environnement });
      toast.success("Accès TTN enregistrés (mot de passe chiffré)");
    } catch {
      // Message déjà affiché.
    } finally {
      setOccupe(false);
    }
  }

  async function tester() {
    setOccupe(true);
    setEssai(null);
    try {
      setEssai({ ok: true, message: await testerTtn() });
    } catch (e) {
      setEssai({ ok: false, message: e instanceof Error ? e.message : "Essai impossible" });
    } finally {
      await fetchTtn().catch(() => undefined);
      setOccupe(false);
    }
  }

  return (
    <Volet
      titre="Accès TTN (El Fatoora)"
      sous="Adresse du service web et identifiants El Fatoora, pour déposer les factures signées et suivre leur validation. Le mot de passe est chiffré et n'est jamais réaffiché."
      pied={
        <>
          {connexion && (
            <button type="button" className="efq-lien fa-rouge" disabled={occupe} onClick={() => setSupprimer(true)}>
              Supprimer les accès
            </button>
          )}
          {connexion && (
            <button type="button" className="efq-b is-petit" disabled={modifie || occupe} onClick={() => void tester()}>
              {occupe ? "En cours…" : "Tester la connexion"}
            </button>
          )}
          <button type="button" className="efq-b is-petit" onClick={onFermer}>
            Fermer
          </button>
          <button type="button" className="efq-b is-petit is-plein" disabled={!peutEnregistrer} onClick={() => void enregistrer()}>
            Enregistrer
          </button>
        </>
      }
    >
      {!ttn ? (
        <p className="efq-doux">Lecture des accès TTN…</p>
      ) : !ttn.configuree ? (
        <p className="fa-alerte">L'accès à TTN n'est pas activé sur ce serveur : la clé de chiffrement n'est pas définie. Demandez-la à l'administrateur technique.</p>
      ) : (
        <>
          <p className="fa-ttn-etat">
            {connexion ? (
              <>
                Enregistrés le {formatDate(connexion.majLe)}
                {connexion.majPar ? ` par ${connexion.majPar}` : ""}.{" "}
                {dernier ? (
                  <span className={cn("efq-ton", dernier.ok ? "is-vert" : "is-rouge")}>
                    Dernier essai {dernier.ok ? "réussi" : "échoué"} le {dateHeure(dernier.le)}
                  </span>
                ) : (
                  <span className="efq-ton is-gris">Jamais essayé</span>
                )}
              </>
            ) : (
              "Pas encore enregistrés. Déclarez d'abord l'adresse IP du serveur chez TTN, puis faites un dépôt de test validé avant de passer en réel."
            )}
          </p>
          {modifie && <p className="efq-doux">Enregistrez d'abord vos modifications : l'essai porte sur les accès enregistrés.</p>}
          {essai && (
            <p role="status" className={cn("efq-ton", essai.ok ? "is-vert" : "is-rouge")}>
              {essai.message}
            </p>
          )}
          <form
            className="fa-volet__champs"
            onSubmit={(e) => {
              e.preventDefault();
              void enregistrer();
            }}
          >
            <Champ libelle="Adresse du service TTN" aide="Commence par https:// ; adresse fournie par TTN." large>
              <input value={url} autoComplete="off" placeholder="https://…/ElfatouraServices/EfactService" onChange={(e) => setUrl(e.target.value)} />
            </Champ>
            <div className="ef5-champ">
              <span id="fa-env">Environnement</span>
              <div className="fa-choix" role="group" aria-labelledby="fa-env">
                {(["test", "reel"] as const).map((e) => (
                  <button key={e} type="button" aria-pressed={environnement === e} onClick={() => setEnvironnement(e)}>
                    {e === "test" ? "Test" : "Réel"}
                  </button>
                ))}
              </div>
              {environnement === "reel" && <small className="is-erreur">Réel : les factures déposées seront définitives.</small>}
            </div>
            <Champ libelle="Identifiant El Fatoora">
              <input value={login} autoComplete="off" onChange={(e) => setLogin(e.target.value)} />
            </Champ>
            {demandeMdp ? (
              <Champ libelle="Mot de passe">
                <input type="password" autoComplete="new-password" value={mdp} placeholder={connexion ? "Nouveau mot de passe" : ""} onChange={(e) => setMdp(e.target.value)} />
              </Champ>
            ) : (
              <div className="ef5-champ">
                <span>Mot de passe</span>
                <p className="fa-mdp">
                  <span className="efq-ton is-vert">Enregistré (chiffré)</span>
                  <button type="button" className="efq-lien" onClick={() => setChangerMdp(true)}>
                    Changer
                  </button>
                </p>
              </div>
            )}
            <Champ
              libelle="Matricule fiscal déclaré chez TTN"
              aide={matriculeEnvoye ? `Envoyé à TTN : ${matriculeEnvoye}${matricule.trim() ? "" : " (celui du cabinet)"}.` : "Aucun : renseignez-le ici ou dans l'identité du cabinet."}
            >
              <input value={matricule} autoComplete="off" placeholder="Vide : celui du cabinet" onChange={(e) => setMatricule(e.target.value)} />
            </Champ>
            <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
          </form>
        </>
      )}
      {supprimer && (
        <Confirmer
          titre="Supprimer les accès TTN ?"
          texte="L'adresse et les identifiants sont effacés du serveur. Les factures déjà déposées le restent ; pour en déposer d'autres, il faudra les saisir de nouveau."
          action="Supprimer les accès"
          onFermer={() => setSupprimer(false)}
          onOui={async () => {
            await supprimerTtn();
            setUrl("");
            setLogin("");
            setMatricule("");
            toast.success("Accès TTN supprimés");
          }}
        />
      )}
    </Volet>
  );
}
