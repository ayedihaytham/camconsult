import { useId, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Check, X } from "lucide-react";
import { api } from "@/lib/api";
import { decimalTnd, displayRate, inputRate, inputTnd } from "@/lib/apurement";
import { MOIS_TRIMESTRE, montant, trimestreDe } from "@/lib/apurementAutorisations";
import { useApurement } from "@/store/apurement";
import type { ApurementRecord, Quarter } from "@/types/apurement";
import { corpsFacture, messageErreur, type Ctx } from "./donnees";

/** Un achat Stock d'où part la saisie (lien « Déclarer en apurement » de Stock). */
export type AchatStock = { id: string; hash: string; numero: string; fournisseur: string; date: string | null; htMillimes: string };

type Precision = "day" | "month" | "unknown";
const meme = (a?: string, b?: string) => (a ?? "").trim().toLowerCase() === (b ?? "").trim().toLowerCase();

/**
 * Saisir ou modifier une facture sur place. Le BC décide de tout : un BC connu donne son fournisseur ; un numéro inconnu crée le BC
 * (date, autorisation) ; vide, la facture va dans « À affecter ». Une nouvelle facture passe par la saisie d'achat (idempotente).
 */
export function SaisieFacture({
  ctx,
  f,
  bcInitial,
  annee,
  trimestre,
  stock,
  onFermer,
  onEnregistre,
}: {
  ctx: Ctx;
  f?: ApurementRecord;
  bcInitial?: ApurementRecord;
  annee: number;
  trimestre: Quarter;
  stock?: AchatStock | null;
  onFermer: () => void;
  onEnregistre: (f: ApurementRecord) => void;
}) {
  const { refs } = ctx;
  const enterPurchase = useApurement((s) => s.enterPurchase);
  const [requestId] = useState(() => crypto.randomUUID());
  const ids = { bcs: useId(), fs: useId(), auts: useId() };
  const bcDe = (id?: string | null) => (id ? refs.bcs.find((b) => b.id === id) : undefined);
  const fDe = (id?: string) => (id ? refs.fournisseurs.find((x) => x.id === id) : undefined);

  const [bcTexte, setBcTexte] = useState(bcDe(f?.bcId)?.numero ?? bcInitial?.numero ?? "");
  const [bcDate, setBcDate] = useState("");
  const [autTexte, setAutTexte] = useState(() => refs.autorisations.find((a) => a.statutInterne === "active")?.numero ?? "");
  const [fTexte, setFTexte] = useState(fDe(f?.fournisseurId)?.raisonSociale ?? stock?.fournisseur ?? "");
  const [mf, setMf] = useState("");
  const [numero, setNumero] = useState(f?.numeroFacture ?? stock?.numero ?? "");
  const [precision, setPrecision] = useState<Precision>(f?.datePrecision ?? (stock?.date ? "day" : "day"));
  const [dateJ, setDateJ] = useState(f?.dateFacture ?? stock?.date ?? "");
  const [mois, setMois] = useState(() => {
    const m = /^(\d{2})\/(\d{4})$/.exec(f?.dateBrute ?? "");
    return m ? `${m[2]}-${m[1]}` : "";
  });
  const [ht, setHt] = useState(f?.montantHtMillimes ? decimalTnd(f.montantHtMillimes) : stock ? decimalTnd(stock.htMillimes) : "");
  const [taux, setTaux] = useState(f?.tauxTvaBps != null ? displayRate(f.tauxTvaBps) : "19");
  const [tvaMode, setTvaMode] = useState<"auto" | "manuel">(f?.tvaMode ?? "auto");
  const [tva, setTva] = useState(f?.tvaMode === "manuel" && f.tvaSuspendueMillimes ? decimalTnd(f.tvaSuspendueMillimes) : "");
  const [motifTva, setMotifTva] = useState(f?.motifCorrection ?? "");
  const [motifPeriode, setMotifPeriode] = useState(f?.motifPeriode ?? "");
  const [objet, setObjet] = useState(f?.objet ?? "");
  const [confirmerStock, setConfirmerStock] = useState(false);
  const [lierStock, setLierStock] = useState(Boolean(stock));
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  const bc = refs.bcs.find((b) => meme(b.numero, bcTexte));
  const nouveauBc = Boolean(bcTexte.trim()) && !bc;
  const fournisseurBc = bc ? fDe(bc.fournisseurId) : undefined;
  const fournisseur = fournisseurBc ?? refs.fournisseurs.find((x) => meme(x.raisonSociale, fTexte));
  const nouveauF = !fournisseurBc && Boolean(fTexte.trim()) && !fournisseur;
  const autorisation = refs.autorisations.find((a) => meme(a.numero, autTexte));
  const cible = f ? { annee: f.annee ?? annee, trimestre: f.trimestre ?? trimestre } : { annee, trimestre };
  const horsPeriode = precision === "day" && dateJ && (trimestreDe(dateJ).annee !== cible.annee || trimestreDe(dateJ).trimestre !== cible.trimestre);

  const apercuTva = useMemo(() => {
    try {
      const h = BigInt(inputTnd(ht));
      const t = BigInt(inputRate(taux));
      return montant(((h * t + 5000n) / 10000n).toString());
    } catch {
      return "–";
    }
  }, [ht, taux]);

  async function envoyer(e: FormEvent) {
    e.preventDefault();
    setErreur("");
    setOccupe(true);
    try {
      if (!numero.trim()) throw new Error("Le numéro de facture est obligatoire.");
      if (!fournisseurBc && !fTexte.trim()) throw new Error("Choisissez le BC ou le fournisseur.");
      if (nouveauBc && !autTexte.trim()) throw new Error("Indiquez l'autorisation du nouveau BC.");
      if (precision === "day" && !dateJ) throw new Error("Indiquez le jour, ou choisissez « Mois seulement ».");
      if (precision === "month" && !mois) throw new Error("Indiquez le mois de la facture.");
      if (tvaMode === "manuel" && !motifTva.trim()) throw new Error("Une TVA corrigée demande son motif.");
      const facture = {
        numeroFacture: numero.trim(),
        dateFacture: precision === "day" ? dateJ : null,
        datePrecision: precision,
        dateBrute: precision === "month" ? `${mois.slice(5, 7)}/${mois.slice(0, 4)}` : "",
        objet,
        montantHtMillimes: inputTnd(ht),
        tauxTvaBps: inputRate(taux),
        tvaMode,
        ...(tvaMode === "manuel" ? { tvaSuspendueMillimes: inputTnd(tva) } : {}),
        motifCorrection: tvaMode === "manuel" ? motifTva.trim() : "",
        annee: cible.annee,
        trimestre: cible.trimestre,
        motifPeriode: horsPeriode ? motifPeriode.trim() : "",
      };
      let enregistree: ApurementRecord;
      if (!f) {
        enregistree = await enterPurchase({
          societeId: ctx.societeId,
          requestId,
          fournisseur: fournisseur?.id ?? { raisonSociale: fTexte.trim(), matriculeFiscalRaw: mf.trim(), aliases: [] },
          bc: bc ? bc.id : nouveauBc ? { numero: bcTexte.trim(), dateBc: bcDate || null, autorisation: autorisation?.id ?? { numero: autTexte.trim() } } : null,
          facture,
        });
        if (stock && lierStock)
          await api
            .post(`/apurement/factures/${enregistree.id}/lier-stock`, { expectedVersion: enregistree.version, stockId: stock.id, stockHash: stock.hash, resolution: "stock", confirmer: true })
            .catch((err) => toast.error(messageErreur(err, "Facture enregistrée, mais la liaison Stock a échoué : liez-la depuis sa fiche.")));
        toast.success(`Facture ${facture.numeroFacture} enregistrée`);
      } else {
        // Modifier : un fournisseur, une autorisation ou un BC nouveaux sont créés d'abord, puis la facture.
        let fournisseurId = fournisseur?.id;
        if (!fournisseurId) fournisseurId = (await api.post<ApurementRecord>("/apurement/fournisseurs", { societeId: ctx.societeId, raisonSociale: fTexte.trim(), matriculeFiscalRaw: mf.trim() })).id;
        let bcId = bc?.id ?? null;
        if (nouveauBc) {
          const autorisationId = autorisation?.id ?? (await api.post<ApurementRecord>("/apurement/autorisations", { societeId: ctx.societeId, numero: autTexte.trim() })).id;
          bcId = (await api.post<ApurementRecord>("/apurement/bcs", { societeId: ctx.societeId, autorisationId, fournisseurId, numero: bcTexte.trim(), dateBc: bcDate || null })).id;
        }
        enregistree = await api.patch<ApurementRecord>(`/apurement/factures/${f.id}`, {
          ...corpsFacture(f, { ...facture, bcId, fournisseurId }),
          ...(f.stockMouvementId ? { confirmerMontantStock: confirmerStock } : {}),
        });
        toast.success(`Facture ${facture.numeroFacture} modifiée`);
      }
      onEnregistre(enregistree);
    } catch (err) {
      setErreur(messageErreur(err, "Enregistrement impossible."));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <form className="ap-saisie" onSubmit={envoyer} aria-label={f ? `Modifier la facture ${f.numeroFacture}` : "Nouvelle facture"}>
      <header className="ap-saisie__tete">
        <h4>{f ? `Modifier ${f.numeroFacture}` : stock ? `Facture de l'achat Stock ${stock.numero}` : "Nouvelle facture"}</h4>
        <p>
          Déclarée en {cible.trimestre} {cible.annee} ({MOIS_TRIMESTRE[cible.trimestre]}).
        </p>
        <button type="button" className="efq-lien" onClick={onFermer} aria-label="Fermer la saisie">
          <X aria-hidden="true" />
        </button>
      </header>

      <div className="ap-saisie__grille">
        <label className="ef5-champ">
          <span>Bon de commande</span>
          <input value={bcTexte} onChange={(e) => setBcTexte(e.target.value)} list={ids.bcs} placeholder="vide : à affecter" autoFocus={!f} />
          <small>{bc ? `${fournisseurBc?.raisonSociale ?? "fournisseur inconnu"}` : nouveauBc ? "Nouveau BC" : "La facture ira dans « À affecter »"}</small>
        </label>
        <datalist id={ids.bcs}>
          {refs.bcs.map((b) => (
            <option key={b.id} value={b.numero}>
              {fDe(b.fournisseurId)?.raisonSociale}
            </option>
          ))}
        </datalist>
        {nouveauBc && (
          <>
            <label className="ef5-champ">
              <span>Date du BC</span>
              <input type="date" value={bcDate} onChange={(e) => setBcDate(e.target.value)} />
            </label>
            <label className="ef5-champ">
              <span>Autorisation du BC</span>
              <input value={autTexte} onChange={(e) => setAutTexte(e.target.value)} list={ids.auts} required />
              <small>{autTexte.trim() && !autorisation ? "Nouvelle autorisation" : " "}</small>
            </label>
            <datalist id={ids.auts}>
              {refs.autorisations.map((a) => (
                <option key={a.id} value={a.numero} />
              ))}
            </datalist>
          </>
        )}
        {!fournisseurBc && (
          <>
            <label className="ef5-champ">
              <span>Fournisseur</span>
              <input value={fTexte} onChange={(e) => setFTexte(e.target.value)} list={ids.fs} required />
              <small>{nouveauF ? "Nouveau fournisseur" : " "}</small>
            </label>
            <datalist id={ids.fs}>
              {refs.fournisseurs.map((x) => (
                <option key={x.id} value={x.raisonSociale} />
              ))}
            </datalist>
            {nouveauF && (
              <label className="ef5-champ">
                <span>Matricule fiscal lu</span>
                <input value={mf} onChange={(e) => setMf(e.target.value)} placeholder="tel qu'écrit sur la facture" />
              </label>
            )}
          </>
        )}
        <label className="ef5-champ">
          <span>N° de facture</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} required />
        </label>
      </div>

      <div className="ap-saisie__grille">
        <fieldset className="ap-saisie__date">
          <legend>Date de la facture</legend>
          <div className="ef2-choix" role="group" aria-label="Précision de la date">
            {(
              [
                ["day", "Jour connu"],
                ["month", "Mois seulement"],
                ["unknown", "Inconnue"],
              ] as [Precision, string][]
            ).map(([v, l]) => (
              <button key={v} type="button" aria-pressed={precision === v} onClick={() => setPrecision(v)}>
                {l}
              </button>
            ))}
          </div>
          {precision === "day" && (
            <label className="ef5-champ">
              <span className="sr-only">Jour de la facture</span>
              <input type="date" value={dateJ} onChange={(e) => setDateJ(e.target.value)} />
            </label>
          )}
          {precision === "month" && (
            <label className="ef5-champ">
              <span className="sr-only">Mois de la facture</span>
              <input type="month" value={mois} onChange={(e) => setMois(e.target.value)} />
            </label>
          )}
        </fieldset>
        <label className="ef5-champ">
          <span>Hors taxes (TND)</span>
          <input className="ap-chiffre" inputMode="decimal" value={ht} onChange={(e) => setHt(e.target.value)} required placeholder="0,000" />
        </label>
        <label className="ef5-champ is-court">
          <span>Taux TVA (%)</span>
          <input className="ap-chiffre" inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} required />
        </label>
        <fieldset className="ap-saisie__tva">
          <legend>TVA suspendue</legend>
          <div className="ef2-choix" role="group" aria-label="TVA suspendue">
            <button type="button" aria-pressed={tvaMode === "auto"} onClick={() => setTvaMode("auto")}>
              Calculée : {apercuTva}
            </button>
            <button type="button" aria-pressed={tvaMode === "manuel"} onClick={() => setTvaMode("manuel")}>
              Corrigée
            </button>
          </div>
          {tvaMode === "manuel" && (
            <div className="ap-saisie__corr">
              <label className="ef5-champ">
                <span>TVA retenue (TND)</span>
                <input className="ap-chiffre" inputMode="decimal" value={tva} onChange={(e) => setTva(e.target.value)} required />
              </label>
              <label className="ef5-champ is-large">
                <span>Motif de la correction</span>
                <input value={motifTva} onChange={(e) => setMotifTva(e.target.value)} required />
              </label>
            </div>
          )}
        </fieldset>
      </div>

      {horsPeriode && (
        <label className="ef5-champ is-large ap-saisie__alerte">
          <span>
            Datée en {trimestreDe(dateJ).trimestre} {trimestreDe(dateJ).annee} : pourquoi la déclarer en {cible.trimestre} {cible.annee} ?
          </span>
          <input value={motifPeriode} onChange={(e) => setMotifPeriode(e.target.value)} placeholder="sans motif, la facture bloque la déclaration" />
        </label>
      )}
      <label className="ef5-champ is-large">
        <span>Objet (facultatif)</span>
        <input value={objet} onChange={(e) => setObjet(e.target.value)} />
      </label>
      {f?.stockMouvementId && (
        <button type="button" className="ap-bascule" aria-pressed={confirmerStock} onClick={() => setConfirmerStock((v) => !v)}>
          <Check aria-hidden="true" />
          Confirmer un montant différent de Stock (ligne unique en TND)
        </button>
      )}
      {stock && (
        <button type="button" className="ap-bascule" aria-pressed={lierStock} onClick={() => setLierStock((v) => !v)}>
          <Check aria-hidden="true" />
          Lier la facture à l'achat Stock {stock.numero}
        </button>
      )}

      {erreur && (
        <p role="alert" className="ap-erreur">
          {erreur}
        </p>
      )}
      <div className="ap-saisie__pied">
        <button type="button" className="efq-b" onClick={onFermer}>
          Annuler
        </button>
        <button type="submit" className="efq-b is-plein" disabled={occupe}>
          {occupe ? "Enregistrement…" : f ? "Enregistrer les modifications" : "Enregistrer la facture"}
        </button>
      </div>
    </form>
  );
}
