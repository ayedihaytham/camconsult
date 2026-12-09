// Maquettes (non livrées) : trois directions pour l'éditeur d'une collecte (/dossiers/:id/collectes/:collecteId), dans la case du
// client et le langage du casier (acier, kraft, papier, bristol, cachet rouge ; Big Shoulders Display et Familjen Grotesk).
// Rien de l'ancien écran : ni bandeau à métriques, ni onglets à pastilles, ni menu « Outils ». Données de démonstration ; aucune requête.
// Règles réelles reprises : chaque tableau demandé a un statut (brouillon = chez le client, transmis = à examiner, a_corriger = renvoyé
// avec un motif, valide). Les tableaux « tenus par le cabinet » ne sont pas montrés au client. Une cellule « ? » est une précision
// demandée au client (récap). Relancer : responsable du cabinet, collecte en attente et en retard. Montants en TND, trois décimales.
import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";

/* ---------------------------------------------------------------- Données de démonstration */
const MOIS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
const AUJ = new Date(2026, 11, 9);
const JOUR = 86_400_000;
const ECHEANCE = new Date(2026, 10, 15);
const RETARD = Math.round((AUJ - ECHEANCE) / JOUR);
const dateCourte = (d) => `${d.getDate()} ${MOIS[d.getMonth()]}`;
const montant = (n) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 3, maximumFractionDigits: 3 }).format(n);
const pluriel = (n, mot, pl = `${mot}s`) => `${n} ${n > 1 ? pl : mot}`;
const j = (jour) => new Date(2026, jour < 0 ? 10 : 11, jour < 0 ? -jour : jour);

const COLS = {
  virements: [["date", "Date"], ["tiers", "Émetteur"], ["ref", "Référence"], ["montant", "Montant"], ["compte", "Compte"]],
  emis: [["date", "Date"], ["tiers", "Bénéficiaire"], ["ref", "Motif"], ["montant", "Montant"], ["compte", "Compte"]],
  ca: [["date", "Date"], ["tiers", "Facture"], ["ref", "Client"], ["montant", "Montant HT"], ["compte", "TVA"]],
  cheques: [["date", "Date"], ["tiers", "N° chèque"], ["ref", "Bénéficiaire"], ["montant", "Montant"], ["compte", "Banque"]],
  caisse: [["date", "Date"], ["tiers", "Libellé"], ["ref", "Pièce"], ["montant", "Montant"], ["compte", "Sens"]],
};
const L = (date, tiers, ref, m, compte) => ({ date, tiers, ref, montant: m, compte });
const TABLES0 = [
  { key: "virements_recus", label: "Virements reçus", cols: COLS.virements, statut: "transmis", transmisLe: j(4), lignes: [
    L("02/10", "Société Lumen", "FAC 2026-188", 12450, "BIAT 0412"), L("06/10", "Hôtel Les Pins", "Acompte séminaire", 3800, "BIAT 0412"),
    L("11/10", "Carthage Digital", "FAC 2026-191", 7215.5, "BIAT 0412"), L("17/10", "?", "VIR 554871", 1960, "STB 2201"),
    L("23/10", "Société Lumen", "FAC 2026-196", 4120, "BIAT 0412"), L("29/10", "Medina Textile", "FAC 2026-199", 2385.75, "STB 2201") ] },
  { key: "virements_emis", label: "Virements émis", cols: COLS.emis, statut: "valide", transmisLe: j(-28), lignes: [
    L("05/10", "Tunisie Télécom", "Abonnement oct.", 389.4, "BIAT 0412"), L("10/10", "CNSS", "Cotisations T3", 6420, "BIAT 0412"),
    L("15/10", "Loyer Les Berges", "Loyer oct.", 2800, "STB 2201"), L("28/10", "Recette des finances", "Acompte IS", 3150, "BIAT 0412") ] },
  { key: "chiffre_affaires", label: "Chiffre d'affaires", cols: COLS.ca, statut: "a_corriger", transmisLe: j(-30), renvoyeLe: j(1),
    motif: "Il manque les factures 2026-214 à 2026-219, et la TVA de la 2026-196.", lignes: [
    L("02/10", "2026-188", "Société Lumen", 10462.18, "19 %"), L("11/10", "2026-191", "Carthage Digital", 6063.45, "19 %"),
    L("23/10", "2026-196", "Société Lumen", 3462.18, "?") ] },
  { key: "souche_cheques", label: "Souche de chèques", cols: COLS.cheques, statut: "transmis", transmisLe: j(6), lignes: [
    L("03/10", "4471201", "Imprimerie Nour", 640, "BIAT"), L("12/10", "4471202", "Garage El Amen", 1180.25, "BIAT"),
    L("19/10", "4471203", "?", 455, "BIAT"), L("26/10", "4471204", "Fournitures Hela", 312.8, "BIAT") ] },
  { key: "etat_caisse", label: "État de caisse", cols: COLS.caisse, statut: "brouillon", lignes: [
    L("04/10", "Timbres fiscaux", "Reçu 12", 60, "Sortie") ] },
  { key: "detail_achats", label: "Détail des achats", cols: COLS.ca, statut: "valide", cabinetSeul: true, transmisLe: j(-29), lignes: [
    L("08/10", "F-7781", "Fournitures Hela", 1420, "19 %"), L("21/10", "F-0193", "Imprimerie Nour", 2260, "19 %") ] },
];
const DOCS0 = [
  { id: "d1", nom: "Relevé BIAT octobre.pdf", taille: "412 Ko", par: "Client", le: j(4), table: "virements_recus" },
  { id: "d2", nom: "Factures de ventes octobre.zip", taille: "3,1 Mo", par: "Client", le: j(-30), table: "chiffre_affaires" },
  { id: "d3", nom: "Talon chéquier 4471201-250.jpg", taille: "1,2 Mo", par: "Client", le: j(6), table: "souche_cheques" },
];
const DEMANDES0 = [{ id: "p1", libelle: "Contrat de location des Berges (avenant 2026)", le: j(1), statut: "en_attente" }];
const JOURNAL0 = [
  { le: j(-1), qui: "Sami T.", quoi: "a créé la collecte et demandé 6 tableaux" },
  { le: j(-28), qui: "Client", quoi: "a transmis Virements émis" },
  { le: j(-30), qui: "Client", quoi: "a transmis Chiffre d'affaires" },
  { le: j(-30), qui: "Sami T.", quoi: "a validé Virements émis" },
  { le: j(-20), qui: "Cabinet", quoi: "a relancé le client" },
  { le: j(1), qui: "Sami T.", quoi: "a renvoyé Chiffre d'affaires : factures manquantes" },
  { le: j(4), qui: "Client", quoi: "a transmis Virements reçus" },
  { le: j(6), qui: "Client", quoi: "a transmis Souche de chèques" },
];
const CONSIGNE = "Merci de joindre le relevé de chaque compte et de nommer l'émetteur de chaque virement.";

const ETAPE = {
  brouillon: { cabinet: "Chez le client", client: "À compléter", ton: "kraft" },
  transmis: { cabinet: "À examiner", client: "Transmis", ton: "bleu" },
  a_corriger: { cabinet: "Renvoyé au client", client: "À reprendre", ton: "rouge" },
  valide: { cabinet: "Validé", client: "Validé", ton: "acier" },
};
const manques = (t) => t.lignes.reduce((n, l) => n + Object.values(l).filter((v) => v === "?").length, 0);
const total = (t) => t.lignes.reduce((s, l) => s + (typeof l.montant === "number" ? l.montant : 0), 0);

/* ---------------------------------------------------------------- État partagé par les trois directions */
function useCollecte(role) {
  const [tables, setTables] = useState(TABLES0);
  const [docs] = useState(DOCS0);
  const [demandes, setDemandes] = useState(DEMANDES0);
  const [journal, setJournal] = useState(JOURNAL0);
  const [relanceLe, setRelanceLe] = useState(j(-20));
  const [message, setMessage] = useState("");
  const client = role === "client";
  const visibles = client ? tables.filter((t) => !t.cabinetSeul) : tables;
  const [choisie, setChoisie] = useState(() => (client ? "chiffre_affaires" : "virements_recus"));
  const t = visibles.find((x) => x.key === choisie) ?? visibles[0];
  useEffect(() => {
    if (!message) return undefined;
    const h = setTimeout(() => setMessage(""), 3200);
    return () => clearTimeout(h);
  }, [message]);
  const noter = (qui, quoi) => setJournal((js) => [...js, { le: AUJ, qui, quoi }]);
  const poser = (key, patch) => setTables((ts) => ts.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const demandees = tables.filter((x) => !x.cabinetSeul);
  const compte = (s) => demandees.filter((x) => x.statut === s).length;
  const recus = demandees.filter((x) => x.statut === "transmis" || x.statut === "valide").length;
  const statut = compte("a_corriger") ? "a_corriger" : demandees.every((x) => x.statut === "valide") ? "valide" : compte("brouillon") ? "brouillon" : "transmis";
  const enAttente = statut === "brouillon" || statut === "a_corriger";
  return {
    etat: tables, restaurer: setTables, canManage: !client,
    client, tables: visibles, t, choisie: t.key, choisir: setChoisie, docs, demandes, journal, message, statut, recus,
    demandeesN: demandees.length, compte, relanceLe, peutRelancer: !client && enAttente && RETARD > 0,
    valider(key) { poser(key, { statut: "valide", motif: undefined }); noter("Vous", `avez validé ${tables.find((x) => x.key === key).label}`); setMessage("Tableau validé."); },
    renvoyer(key, motif) { poser(key, { statut: "a_corriger", motif, renvoyeLe: AUJ }); noter("Vous", `avez renvoyé ${tables.find((x) => x.key === key).label} : ${motif}`); setMessage("Tableau renvoyé au client avec votre motif."); },
    transmettre(key) { poser(key, { statut: "transmis", motif: undefined, transmisLe: AUJ }); noter("Client", `a transmis ${tables.find((x) => x.key === key).label}`); setMessage("Tableau transmis au cabinet."); },
    remplir(key, i, col, v) { setTables((ts) => ts.map((x) => (x.key === key ? { ...x, lignes: x.lignes.map((l, k) => (k === i ? { ...l, [col]: v } : l)) } : x))); },
    relancer() { setRelanceLe(AUJ); noter("Vous", "avez relancé le client"); setMessage("Relance envoyée au client."); },
    recevoir(id) { setDemandes((ds) => ds.map((d) => (d.id === id ? { ...d, statut: "recue" } : d))); setMessage("Pièce marquée reçue."); },
  };
}

const libelleEtape = (x, t) => ETAPE[t.statut][x.client ? "client" : "cabinet"];
const modifiable = (x, t) => x.client && (t.statut === "brouillon" || t.statut === "a_corriger");
const LIB_STATUT = { brouillon: "Chez le client", transmis: "À valider", a_corriger: "À corriger", valide: "Validée" };

/* ---------------------------------------------------------------- Pièces communes */
function Barre() {
  return (
    <header className="kb">
      <span className="kb-poignee" aria-hidden="true"><span /></span>
      <nav className="kb-porte" aria-label="Fil d'Ariane">
        <a href="./m-portefeuille.html?d=2">Dossiers</a>
        <a href="./m-portefeuille.html?d=2&c=atl">Atlas Conseil SARL</a>
        <b aria-current="page">Octobre 2026</b>
      </nav>
      <span className="kb-ruban">Piocher un module ou un client  /</span>
      <span className="kb-outils"><i>Courrier <b>3</b></i><em>ST</em></span>
    </header>
  );
}

function CaseClient({ children }) {
  const SECTIONS = ["Vue d'ensemble", "Collectes", "Banque", "Stock", "États financiers", "Messagerie"];
  return (
    <div className="nc">
      <div className="nc-plaque">
        <h1>Atlas Conseil SARL</h1>
        <p>ATL, Tunis</p>
      </div>
      <nav className="nc-boites" aria-label="Sections du dossier">
        {SECTIONS.map((s) => (
          <a key={s} href="#" aria-current={s === "Collectes" ? "page" : undefined} onClick={(e) => e.preventDefault()}>{s}</a>
        ))}
      </nav>
      <div className="nc-ouverte">{children}</div>
    </div>
  );
}

/** La feuille d'un tableau : grille dense, montants alignés à droite, « ? » = précision demandée au client. */
function Feuille({ x, t, k }) {
  const edit = modifiable(x, t);
  return (
    <div className={`${k}-grille`} role="region" aria-label={`Lignes de ${t.label}`} tabIndex={0}>
      <table>
        <thead>
          <tr>{t.cols.map(([c, lib]) => <th key={c} scope="col" className={c === "montant" ? "is-num" : undefined}>{lib}</th>)}</tr>
        </thead>
        <tbody>
          {t.lignes.map((l, i) => (
            <tr key={i}>
              {t.cols.map(([c, lib]) => {
                const v = l[c];
                const q = v === "?";
                return (
                  <td key={c} className={[c === "montant" && "is-num", q && "is-q"].filter(Boolean).join(" ") || undefined}>
                    {edit && q ? (
                      <input aria-label={`${lib}, ligne ${i + 1} : précision demandée`} placeholder="À préciser" onBlur={(e) => e.target.value && x.remplir(t.key, i, c, e.target.value)} />
                    ) : q ? (
                      <span title="Précision demandée au client">? <span className="sr-only">précision demandée</span></span>
                    ) : c === "montant" ? montant(v) : v}
                  </td>
                );
              })}
            </tr>
          ))}
          {t.lignes.length === 0 && <tr><td colSpan={t.cols.length} className="is-vide">Aucune ligne saisie.</td></tr>}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={3}>{pluriel(t.lignes.length, "ligne")}{manques(t) > 0 && `, ${pluriel(manques(t), "précision")} demandée${manques(t) > 1 ? "s" : ""}`}</th>
            <td className="is-num">{montant(total(t))}</td>
            <td>TND</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Le verdict sur le tableau ouvert : valider ou renvoyer avec un motif (cabinet), transmettre (client). */
function Verdict({ x, t, k }) {
  const [motif, setMotif] = useState(null);
  useEffect(() => setMotif(null), [t.key]);
  if (x.client) {
    if (!modifiable(x, t)) return <p className={`${k}-verdict is-calme`}>{t.statut === "valide" ? "Ce tableau est validé par le cabinet." : `Transmis le ${dateCourte(t.transmisLe)}. Le cabinet l'examine.`}</p>;
    const reste = manques(t);
    return (
      <div className={`${k}-verdict`}>
        <p>{reste > 0 ? `Il reste ${pluriel(reste, "précision")} à donner avant de transmettre.` : "Tout est rempli : vous pouvez transmettre ce tableau."}</p>
        <button type="button" className="n-bouton is-encre" disabled={reste > 0} onClick={() => x.transmettre(t.key)}>Transmettre au cabinet</button>
      </div>
    );
  }
  if (t.cabinetSeul) return <p className={`${k}-verdict is-calme`}>Tableau tenu par le cabinet ; le client ne le voit pas.</p>;
  if (t.statut === "brouillon") return <p className={`${k}-verdict is-calme`}>Chez le client : rien à examiner pour l'instant.</p>;
  if (t.statut === "a_corriger") return <p className={`${k}-verdict is-calme`}>Renvoyé le {dateCourte(t.renvoyeLe)}. Le client le reprend.</p>;
  if (t.statut === "valide") return <p className={`${k}-verdict is-calme`}>Validé. Rouvrir le tableau le renverrait au client.</p>;
  return (
    <div className={`${k}-verdict`}>
      {motif === null ? (
        <>
          <p>Transmis le {dateCourte(t.transmisLe)}{manques(t) > 0 ? `, avec ${pluriel(manques(t), "précision")} encore ouverte${manques(t) > 1 ? "s" : ""}.` : "."}</p>
          <span className="n-gestes">
            <button type="button" className="n-bouton" onClick={() => setMotif("")}>Renvoyer au client</button>
            <button type="button" className="n-bouton is-encre" onClick={() => x.valider(t.key)}>Valider le tableau</button>
          </span>
        </>
      ) : (
        <form className={`${k}-motif`} onSubmit={(e) => (e.preventDefault(), motif.trim() && x.renvoyer(t.key, motif.trim()))}>
          <label htmlFor={`${k}-motif`}>Motif lu par le client sur le tableau</label>
          <textarea id={`${k}-motif`} rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Ex. il manque le relevé STB de la deuxième quinzaine." autoFocus />
          <span className="n-gestes">
            <button type="button" className="n-bouton" onClick={() => setMotif(null)}>Annuler</button>
            <button type="submit" className="n-bouton is-rouge" disabled={!motif.trim()}>Renvoyer avec ce motif</button>
          </span>
        </form>
      )}
    </div>
  );
}

function Relance({ x }) {
  if (!x.peutRelancer) return null;
  return <button type="button" className="n-bouton is-rouge" onClick={x.relancer}>Relancer le client</button>;
}

function Consigne({ x, k }) {
  if (!x.client) return null;
  return <aside className={`${k}-consigne`} aria-label="Consigne du cabinet"><b>Consigne du cabinet</b><p>{CONSIGNE}</p></aside>;
}

function Pieces({ x, k, filtre }) {
  const docs = filtre ? x.docs.filter((d) => d.table === filtre) : x.docs;
  return (
    <ul className={`${k}-pieces`} aria-label="Pièces jointes">
      {docs.map((d) => (
        <li key={d.id}><a href="#" onClick={(e) => e.preventDefault()}>{d.nom}</a><small>{d.taille}, déposé le {dateCourte(d.le)}</small></li>
      ))}
      {docs.length === 0 && <li className="is-vide">Aucune pièce jointe.</li>}
    </ul>
  );
}

function Demandes({ x, k }) {
  return (
    <ul className={`${k}-demandes`} aria-label="Pièces demandées">
      {x.demandes.map((d) => (
        <li key={d.id} className={d.statut === "recue" ? "is-recue" : undefined}>
          <span>{d.libelle}</span>
          <small>Demandée le {dateCourte(d.le)}</small>
          {d.statut === "recue" ? <em>Reçue</em> : !x.client && <button type="button" className="n-lien" onClick={() => x.recevoir(d.id)}>Marquer reçue</button>}
        </li>
      ))}
    </ul>
  );
}

function Journal({ x, k, n }) {
  const lignes = [...x.journal].reverse().slice(0, n);
  return (
    <ol className={`${k}-journal`} aria-label="Historique de la collecte">
      {lignes.map((e, i) => <li key={i}><time>{dateCourte(e.le)}</time><span><b>{e.qui}</b> {e.quoi}</span></li>)}
    </ol>
  );
}

const echeanceTexte = (x) => (x.statut === "valide" ? `Échéance le ${dateCourte(ECHEANCE)}` : `${RETARD} jours de retard`);

/* ================================================================ 1 · Le classeur */
function Classeur({ x }) {
  const [vue, setVue] = useState("tableau");
  const t = x.t;
  return (
    <section className="n1" aria-labelledby="n1-titre">
      <header className="n1-tete">
        <div>
          <h2 id="n1-titre">Collecte d'octobre 2026</h2>
          <p>{x.client ? `${pluriel(x.compte("brouillon") + x.compte("a_corriger"), "tableau", "tableaux")} à compléter ou reprendre` : `${x.recus} tableaux reçus sur ${x.demandeesN}`}, relancée le {dateCourte(x.relanceLe)}</p>
        </div>
        <span className={`n1-cachet is-${x.statut}`}>{LIB_STATUT[x.statut]}<small>{echeanceTexte(x)}</small></span>
        <Relance x={x} />
      </header>
      <Consigne x={x} k="n1" />
      <div className="n1-classeur">
        <article className="n1-page" aria-live="polite">
          {vue === "tableau" ? (
            <>
              <header className="n1-page-tete">
                <h3>{t.label}</h3>
                <span className={`n-etiquette is-${ETAPE[t.statut].ton}`}>{libelleEtape(x, t)}</span>
              </header>
              {t.motif && t.statut === "a_corriger" && <p className="n1-motif"><b>Motif du renvoi</b>{t.motif}</p>}
              <Feuille x={x} t={t} k="n1" />
              <Verdict x={x} t={t} k="n1" />
              <h4 className="n1-sous">Pièces de ce tableau</h4>
              <Pieces x={x} k="n1" filtre={t.key} />
            </>
          ) : vue === "pieces" ? (
            <>
              <header className="n1-page-tete"><h3>Pièces jointes et demandées</h3></header>
              <Pieces x={x} k="n1" />
              <h4 className="n1-sous">Pièces demandées au client</h4>
              <Demandes x={x} k="n1" />
            </>
          ) : (
            <>
              <header className="n1-page-tete"><h3>Historique</h3></header>
              <Journal x={x} k="n1" n={20} />
            </>
          )}
        </article>
        <nav className="n1-intercalaires" aria-label="Tableaux de la collecte">
          {x.tables.map((tb) => (
            <button key={tb.key} type="button" className={`is-${ETAPE[tb.statut].ton}`} aria-current={vue === "tableau" && tb.key === t.key ? "true" : undefined}
              onClick={() => (x.choisir(tb.key), setVue("tableau"))}>
              <b>{tb.label}</b>
              <small>{libelleEtape(x, tb)}{manques(tb) > 0 && `, ${manques(tb)} ?`}</small>
            </button>
          ))}
          <span className="n1-separe" aria-hidden="true" />
          <button type="button" className="is-papier" aria-current={vue === "pieces" ? "true" : undefined} onClick={() => setVue("pieces")}>
            <b>Pièces</b><small>{pluriel(x.docs.length, "jointe")}, {x.demandes.filter((d) => d.statut === "en_attente").length} demandée</small>
          </button>
          {!x.client && (
            <button type="button" className="is-papier" aria-current={vue === "journal" ? "true" : undefined} onClick={() => setVue("journal")}>
              <b>Historique</b><small>{pluriel(x.journal.length, "évènement")}</small>
            </button>
          )}
        </nav>
      </div>
    </section>
  );
}

const css1 = `
.n1 { display:grid; grid-template-columns:minmax(0,1fr); gap:14px; }
.n1-tete { display:flex; flex-wrap:wrap; align-items:center; gap:12px 20px; }
.n1-tete > div { flex:1 1 300px; }
.n1-tete h2 { margin:0; font:800 34px/1 var(--titre); }
.n1-tete p { margin:4px 0 0; color:#4E5A66; }
.n1-cachet { display:grid; padding:6px 14px 5px; border:3px double currentColor; color:#B3361F; font:800 20px/1 var(--titre); letter-spacing:.04em; text-transform:uppercase; transform:rotate(-3deg); }
.n1-cachet small { font:600 13px/1.3 var(--texte); letter-spacing:0; text-transform:none; }
.n1-cachet.is-transmis { color:#2D5A86; } .n1-cachet.is-valide { color:#3A4551; }
.n1-consigne { padding:10px 14px; border-left:6px solid #BF9853; background:#FDFCF8; }
.n1-consigne b { font:700 17px var(--titre); } .n1-consigne p { margin:2px 0 0; }
.n1-classeur { display:grid; grid-template-columns:minmax(0,1fr) 220px; align-items:start; }
.n1-page { min-height:540px; padding:22px 26px 26px 40px; background:#FDFCF8 repeating-linear-gradient(transparent 0 31px, #E7E3D8 31px 32px); box-shadow:0 0 0 1px #C7CED5, 6px 6px 0 #9AA5B0; position:relative; }
.n1-page::before { content:""; position:absolute; left:14px; top:30px; bottom:30px; width:10px; background:radial-gradient(circle at 5px 5px, #DDE2E6 4px, #9AA5B0 5px, transparent 6px) 0 0/10px 64px repeat-y; }
.n1-page-tete { display:flex; flex-wrap:wrap; align-items:baseline; gap:8px 14px; margin-bottom:12px; }
.n1-page-tete h3 { margin:0; font:800 28px/1 var(--titre); }
.n1-sous { margin:20px 0 6px; font:700 18px var(--titre); }
.n1-motif { margin:0 0 12px; padding:10px 14px; background:#EAD3C3; color:#5A1F17; transform:rotate(-.4deg); }
.n1-motif b { display:block; font:700 16px var(--titre); }
.n1-intercalaires { display:grid; gap:4px; padding-top:22px; }
.n1-intercalaires button { display:grid; justify-items:start; gap:1px; margin-left:-6px; padding:8px 12px 8px 18px; border:0; border-radius:0 8px 8px 0; background:#D8B878; text-align:left; transition:transform .16s var(--courbe); }
.n1-intercalaires button b { font:700 17px/1.1 var(--titre); }
.n1-intercalaires button small { font-size:12.5px; }
.n1-intercalaires .is-bleu { background:#C9D8E8; } .n1-intercalaires .is-rouge { background:#EAD3C3; color:#5A1F17; }
.n1-intercalaires .is-acier { background:#C7CED5; color:#3A4551; } .n1-intercalaires .is-papier { background:#E7E3D8; }
.n1-intercalaires button:hover { transform:translateX(4px); }
.n1-intercalaires button[aria-current] { margin-left:-14px; padding-left:26px; background:#FDFCF8; color:#212932; box-shadow:4px 0 0 #212932 inset; }
.n1-separe { height:10px; }
.n1-grille { overflow-x:auto; background:#FDFCF8; }
.n1-verdict { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px 16px; margin-top:14px; padding:12px 0 0; border-top:3px solid #212932; }
.n1-verdict p { margin:0; } .n1-verdict.is-calme { color:#4E5A66; border-top-width:1px; }
form.n1-motif { display:grid; gap:6px; width:100%; padding:0; background:none; transform:none; color:inherit; }
form.n1-motif label { font-weight:600; }
.n1-pieces, .n1-demandes, .n1-journal { margin:0; padding:0; list-style:none; }
.n1-pieces li, .n1-demandes li { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 12px; padding:6px 0; border-bottom:1px solid #DED9CC; }
.n1-pieces a { font-weight:600; color:#2D5A86; } .n1-pieces small, .n1-demandes small { color:#66727F; }
.n1-demandes span { flex:1 1 240px; font-weight:600; } .n1-demandes em { font-style:normal; color:#3A4551; font-weight:700; }
.n1-journal li { display:grid; grid-template-columns:70px 1fr; gap:10px; padding:6px 0; border-bottom:1px solid #DED9CC; }
.n1-journal time { font:700 16px var(--titre); }
@media (max-width:1023px) {
  .n1-classeur { grid-template-columns:minmax(0,1fr); }
  .n1-intercalaires { order:-1; display:flex; overflow-x:auto; padding:0; gap:4px; }
  .n1-intercalaires button { flex:none; margin:0; border-radius:8px 8px 0 0; padding:8px 12px; }
  .n1-intercalaires button[aria-current] { margin:0; padding:8px 12px; box-shadow:0 -4px 0 #212932 inset; }
  .n1-separe { display:none; }
  .n1-page { padding:16px 14px 18px 30px; min-height:0; }
  .n1-page::before { left:8px; }
}
`;

/* ================================================================ 2 · Le pupitre d'examen */
const PILES = [
  { s: "transmis", cabinet: "À examiner", client: "Transmis" },
  { s: "a_corriger", cabinet: "Renvoyés au client", client: "À reprendre" },
  { s: "brouillon", cabinet: "Chez le client", client: "À compléter" },
  { s: "valide", cabinet: "Validés", client: "Validés" },
];
function Pupitre({ x }) {
  const t = x.t;
  const [coup, setCoup] = useState(null);
  const ordre = x.client ? ["a_corriger", "brouillon", "transmis", "valide"] : ["transmis", "a_corriger", "brouillon", "valide"];
  const route = [
    { lib: "Demandée", d: j(-1), fait: true },
    { lib: "Échéance", d: ECHEANCE, fait: true, retard: x.statut !== "valide" },
    { lib: `${x.recus} sur ${x.demandeesN} reçus`, d: null, fait: x.recus > 0 },
    { lib: "Validée", d: null, fait: x.statut === "valide" },
  ];
  const tamponner = (gest) => { setCoup(gest); setTimeout(() => setCoup(null), 700); };
  const xx = { ...x, valider: (k) => (tamponner("Validé"), x.valider(k)), renvoyer: (k, m) => (tamponner("À reprendre"), x.renvoyer(k, m)) };
  return (
    <section className="n2" aria-labelledby="n2-titre">
      <header className="n2-tete">
        <h2 id="n2-titre">Octobre 2026</h2>
        <ol className="n2-route" aria-label="Parcours de la collecte">
          {route.map((r) => (
            <li key={r.lib} className={[r.fait && "is-fait", r.retard && "is-retard"].filter(Boolean).join(" ") || undefined}>
              <b>{r.lib}</b>{r.d && <small>{dateCourte(r.d)}{r.retard && `, ${RETARD} j de retard`}</small>}
            </li>
          ))}
        </ol>
        <Relance x={x} />
      </header>
      <Consigne x={x} k="n2" />
      <div className="n2-pupitre">
        <nav className="n2-piles" aria-label="Tableaux par geste">
          {ordre.map((s) => {
            const pile = PILES.find((p) => p.s === s);
            const ts = x.tables.filter((tb) => tb.statut === s);
            if (ts.length === 0) return null;
            return (
              <div key={s} className={`n2-pile is-${ETAPE[s].ton}`}>
                <h3>{x.client ? pile.client : pile.cabinet} <span>{ts.length}</span></h3>
                {ts.map((tb) => (
                  <button key={tb.key} type="button" aria-current={tb.key === t.key ? "true" : undefined} onClick={() => x.choisir(tb.key)}>
                    {tb.label}
                    <small>{pluriel(tb.lignes.length, "ligne")}{manques(tb) > 0 && `, ${manques(tb)} ?`}{tb.cabinetSeul && ", tenu par le cabinet"}</small>
                  </button>
                ))}
              </div>
            );
          })}
        </nav>
        <article className="n2-feuille" aria-live="polite">
          <header>
            <h3>{t.label}</h3>
            <span className={`n-etiquette is-${ETAPE[t.statut].ton}`}>{libelleEtape(x, t)}</span>
          </header>
          {t.motif && t.statut === "a_corriger" && <p className="n2-motif-lu"><b>Renvoyé le {dateCourte(t.renvoyeLe)}</b> {t.motif}</p>}
          <Feuille x={x} t={t} k="n2" />
          <Verdict x={xx} t={t} k="n2" />
          {coup && <span className={`n2-coup ${coup === "Validé" ? "is-bleu" : "is-rouge"}`} aria-hidden="true">{coup}</span>}
        </article>
        <aside className="n2-dossier" aria-label="Le dossier de la collecte">
          <h3>Pièces jointes</h3>
          <Pieces x={x} k="n2" />
          <h3>Pièces demandées</h3>
          <Demandes x={x} k="n2" />
          {!x.client && (<><h3>Derniers mouvements</h3><Journal x={x} k="n2" n={5} /></>)}
        </aside>
      </div>
    </section>
  );
}

const css2 = `
.n2 { display:grid; grid-template-columns:minmax(0,1fr); gap:12px; }
.n2-tete { display:flex; flex-wrap:wrap; align-items:center; gap:10px 24px; }
.n2-tete h2 { margin:0; font:800 38px/1 var(--titre); }
.n2-route { display:flex; flex:1 1 420px; margin:0; padding:0; list-style:none; }
.n2-route li { position:relative; flex:1; display:grid; padding:16px 8px 0 0; color:#66727F; }
.n2-route li::before { content:""; position:absolute; top:4px; left:0; right:0; height:4px; background:#C7CED5; }
.n2-route li::after { content:""; position:absolute; top:0; left:0; width:12px; height:12px; border:3px solid #C7CED5; border-radius:50%; background:#F2F0EA; }
.n2-route li.is-fait { color:#212932; } .n2-route li.is-fait::before { background:#212932; } .n2-route li.is-fait::after { border-color:#212932; background:#212932; }
.n2-route li.is-retard { color:#B3361F; } .n2-route li.is-retard::after { border-color:#B3361F; background:#B3361F; }
.n2-route b { font:700 16px/1.1 var(--titre); } .n2-route small { font-size:12.5px; }
.n2-consigne { padding:10px 14px; background:#FDFCF8; box-shadow:inset 4px 0 0 #BF9853; }
.n2-consigne b { font:700 17px var(--titre); } .n2-consigne p { margin:2px 0 0; }
.n2-pupitre { display:grid; grid-template-columns:230px minmax(0,1fr) 250px; gap:0; align-items:stretch; background:#2E3843; padding:14px; }
.n2-piles { display:grid; align-content:start; gap:12px; padding-right:14px; }
.n2-pile h3 { display:flex; justify-content:space-between; margin:0 0 4px; color:#E8ECEF; font:700 17px var(--titre); letter-spacing:.03em; }
.n2-pile h3 span { padding:0 6px; background:#3A4551; }
.n2-pile button { display:grid; width:100%; margin-bottom:3px; padding:7px 10px; border:0; border-left:6px solid #D8B878; background:#E7E3D8; text-align:left; font-weight:600 !important; }
.n2-pile button small { font-weight:400; font-size:12.5px; color:#4E5A66; }
.n2-pile.is-bleu button { border-left-color:#2D5A86; } .n2-pile.is-rouge button { border-left-color:#B3361F; } .n2-pile.is-acier button { border-left-color:#8E99A4; background:#C7CED5; }
.n2-pile button[aria-current] { background:#FDFCF8; transform:translateX(8px); box-shadow:-3px 3px 0 #0E1216; }
.n2-feuille { position:relative; min-width:0; padding:20px 22px; background:#FDFCF8; box-shadow:0 10px 24px rgb(0 0 0 / .35); }
.n2-feuille > header { display:flex; flex-wrap:wrap; align-items:baseline; gap:8px 14px; margin-bottom:12px; }
.n2-feuille h3 { margin:0; font:800 30px/1 var(--titre); }
.n2-motif-lu { margin:0 0 12px; padding:8px 12px; border:2px dashed #B3361F; color:#5A1F17; }
.n2-grille { overflow-x:auto; }
.n2-verdict { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px 16px; margin:16px -22px -20px; padding:14px 22px; background:#E7E3D8; }
.n2-verdict p { margin:0; } .n2-verdict.is-calme { color:#4E5A66; }
form.n2-motif { display:grid; gap:6px; width:100%; } form.n2-motif label { font-weight:600; }
.n2-coup { position:absolute; top:40%; left:50%; padding:6px 18px; border:5px double currentColor; font:800 44px/1 var(--titre); text-transform:uppercase; transform:translate(-50%,-50%) rotate(-8deg); animation:n2-coup .7s var(--courbe) both; pointer-events:none; }
.n2-coup.is-bleu { color:#2D5A86; } .n2-coup.is-rouge { color:#B3361F; }
@keyframes n2-coup { 0% { opacity:0; transform:translate(-50%,-50%) rotate(-8deg) scale(1.6); } 30% { opacity:1; transform:translate(-50%,-50%) rotate(-8deg) scale(1); } 100% { opacity:0; } }
@media (prefers-reduced-motion:reduce) { .n2-coup { animation:none; opacity:0; } .n2-pile button[aria-current] { transform:none; } }
.n2-dossier { padding-left:14px; color:#E8ECEF; }
.n2-dossier h3 { margin:0 0 4px; font:700 17px var(--titre); letter-spacing:.03em; }
.n2-pieces, .n2-demandes, .n2-journal { margin:0 0 14px; padding:0; list-style:none; }
.n2-pieces li { display:grid; padding:7px 10px 7px 26px; margin-bottom:3px; background:#3A4551; position:relative; }
.n2-pieces li::before { content:""; position:absolute; left:9px; top:8px; width:7px; height:16px; border:2px solid #C7CED5; border-radius:4px; }
.n2-pieces a { color:#F2F0EA; font-weight:600; } .n2-pieces small, .n2-demandes small { color:#AEB8C2; font-size:12.5px; }
.n2-demandes li { display:grid; gap:2px; padding:7px 10px; background:#D8B878; color:#212932; } .n2-demandes small { color:#4E3B16; }
.n2-demandes li.is-recue { background:#C7CED5; } .n2-demandes em { font-style:normal; font-weight:700; }
.n-lien { justify-self:start; padding:0; border:0; background:none; text-decoration:underline; font-weight:600 !important; }
.n2-journal li { display:grid; grid-template-columns:52px 1fr; gap:8px; padding:5px 0; border-bottom:1px solid #3A4551; font-size:13.5px; }
.n2-journal time { font:700 15px var(--titre); color:#D8B878; }
@media (max-width:1180px) { .n2-pupitre { grid-template-columns:210px minmax(0,1fr); } .n2-dossier { grid-column:1 / -1; padding:14px 0 0; display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:0 14px; } .n2-dossier h3 { grid-column:auto; } }
@media (max-width:1023px) {
  .n2-pupitre { grid-template-columns:minmax(0,1fr); padding:10px; }
  .n2-piles { padding:0 0 12px; display:flex; overflow-x:auto; gap:10px; }
  .n2-pile { flex:none; width:220px; }
  .n2-pile button[aria-current] { transform:none; box-shadow:inset 0 -3px 0 #212932; }
  .n2-feuille { padding:14px; } .n2-verdict { margin:14px -14px -14px; padding:12px 14px; }
}
`;

/* ================================================================ 3 · La chemise */
const MARQUE = { valide: "Reçu, validé", transmis: "Reçu", a_corriger: "À reprendre", brouillon: "Manquant" };
function Chemise({ x }) {
  const t = x.t;
  return (
    <section className="n3" aria-labelledby="n3-titre">
      <div className="n3-onglet">
        <h2 id="n3-titre">Octobre 2026</h2>
        <span>{LIB_STATUT[x.statut]}, {echeanceTexte(x)}</span>
      </div>
      <div className="n3-chemise">
        <aside className="n3-rabat" aria-label="Bordereau de la collecte">
          <h3>Bordereau</h3>
          <p className="n3-compte"><b>{x.recus}</b> sur {x.demandeesN} tableaux reçus</p>
          <Consigne x={x} k="n3" />
          <ul className="n3-bordereau">
            {x.tables.map((tb) => (
              <li key={tb.key}>
                <button type="button" aria-current={tb.key === t.key ? "true" : undefined} onClick={() => x.choisir(tb.key)}>
                  <i className={`is-${tb.statut}`} aria-hidden="true">{tb.statut === "valide" ? "✓" : tb.statut === "transmis" ? "○" : tb.statut === "a_corriger" ? "↺" : "–"}</i>
                  <span>{tb.label}</span>
                  <small>{tb.cabinetSeul ? "Tenu par le cabinet" : x.client ? libelleEtape(x, tb) : MARQUE[tb.statut]}{manques(tb) > 0 && `, ${manques(tb)} ?`}</small>
                </button>
              </li>
            ))}
          </ul>
          <h3>Agrafé au dossier</h3>
          <Pieces x={x} k="n3" />
          <h3>Encore demandé</h3>
          <Demandes x={x} k="n3" />
          <div className="n3-relance"><Relance x={x} /></div>
        </aside>
        <article className="n3-feuille" aria-live="polite">
          <header>
            <h3>{t.label}</h3>
            <span className={`n-etiquette is-${ETAPE[t.statut].ton}`}>{libelleEtape(x, t)}</span>
          </header>
          {t.motif && t.statut === "a_corriger" && <p className="n3-post"><b>Renvoyé le {dateCourte(t.renvoyeLe)}</b>{t.motif}</p>}
          <Feuille x={x} t={t} k="n3" />
          <Verdict x={x} t={t} k="n3" />
        </article>
      </div>
      {!x.client && (
        <footer className="n3-suivi">
          <h3>Fiche de suivi</h3>
          <ol>
            {x.journal.map((e, i) => <li key={i}><time>{dateCourte(e.le)}</time><span><b>{e.qui}</b> {e.quoi}</span></li>)}
          </ol>
        </footer>
      )}
    </section>
  );
}

const css3 = `
.n3 { display:grid; grid-template-columns:minmax(0,1fr); }
.n3-onglet { justify-self:start; display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 14px; padding:10px 22px 8px; border-radius:10px 10px 0 0; background:#BF9853; }
.n3-onglet h2 { margin:0; font:800 30px/1 var(--titre); }
.n3-onglet span { font-weight:600; }
.n3-chemise { display:grid; grid-template-columns:300px minmax(0,1fr); gap:0; padding:14px; background:#D8B878; box-shadow:0 2px 0 #BF9853; }
.n3-rabat { padding:4px 18px 10px 4px; border-right:2px dashed #BF9853; }
.n3-rabat h3 { margin:14px 0 4px; font:700 18px var(--titre); letter-spacing:.03em; }
.n3-rabat h3:first-child { margin-top:0; }
.n3-compte { margin:0 0 8px; } .n3-compte b { font:800 30px/1 var(--titre); }
.n3-consigne { margin:0 0 10px; padding:8px 10px; background:#FDFCF8; transform:rotate(-.6deg); box-shadow:2px 2px 0 #BF9853; }
.n3-consigne b { font:700 15px var(--titre); } .n3-consigne p { margin:2px 0 0; font-size:14px; }
.n3-bordereau { margin:0; padding:0; list-style:none; background:#FDFCF8; box-shadow:0 0 0 1px #BF9853; }
.n3-bordereau button { display:grid; grid-template-columns:28px 1fr; width:100%; padding:7px 10px 7px 6px; border:0; border-bottom:1px solid #DED9CC; background:none; text-align:left; }
.n3-bordereau button > span { font-weight:600; } .n3-bordereau small { grid-column:2; color:#4E5A66; font-size:12.5px; }
.n3-bordereau i { grid-row:span 2; font:800 20px/1 var(--titre); font-style:normal; color:#66727F; }
.n3-bordereau i.is-valide { color:#3A4551; } .n3-bordereau i.is-transmis { color:#2D5A86; } .n3-bordereau i.is-a_corriger, .n3-bordereau i.is-brouillon { color:#B3361F; }
.n3-bordereau button[aria-current] { background:#212932; color:#F2F0EA; } .n3-bordereau button[aria-current] small, .n3-bordereau button[aria-current] i { color:#D8B878; }
.n3-pieces, .n3-demandes { margin:0; padding:0; list-style:none; }
.n3-pieces li { display:grid; margin-bottom:4px; padding:6px 10px 6px 30px; background:#F2F0EA; position:relative; }
.n3-pieces li::before { content:""; position:absolute; left:10px; top:-4px; width:8px; height:22px; border:2px solid #66727F; border-radius:5px; }
.n3-pieces a { color:#2D5A86; font-weight:600; } .n3-pieces small, .n3-demandes small { font-size:12.5px; color:#4E5A66; }
.n3-demandes li { display:grid; padding:6px 10px; border:2px dashed #5A1F17; color:#3B140F; } .n3-demandes li.is-recue { border-style:solid; border-color:#66727F; }
.n3-demandes em { font-style:normal; font-weight:700; }
.n3-relance { margin-top:12px; }
.n3-feuille { min-width:0; margin-left:18px; padding:18px 22px; background:#FDFCF8; box-shadow:3px 3px 0 #BF9853; }
.n3-feuille > header { display:flex; flex-wrap:wrap; align-items:baseline; gap:8px 14px; margin-bottom:12px; }
.n3-feuille h3 { margin:0; font:800 30px/1 var(--titre); }
.n3-post { float:right; width:min(260px,100%); margin:-6px -8px 10px 14px; padding:10px 12px; background:#F1DCCF; color:#5A1F17; transform:rotate(2deg); box-shadow:2px 3px 0 #C7A99A; }
.n3-post b { display:block; font:700 16px var(--titre); }
.n3-grille { overflow-x:auto; clear:both; }
.n3-verdict { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:10px 16px; margin-top:14px; padding-top:12px; border-top:2px solid #212932; }
.n3-verdict p { margin:0; } .n3-verdict.is-calme { color:#4E5A66; border-top:1px solid #C7CED5; }
form.n3-motif { display:grid; gap:6px; width:100%; } form.n3-motif label { font-weight:600; }
.n3-suivi { margin-top:14px; padding:12px 16px; background:#FDFCF8; box-shadow:0 0 0 1px #C7CED5; }
.n3-suivi h3 { margin:0 0 8px; font:700 18px var(--titre); }
.n3-suivi ol { display:flex; gap:8px; margin:0; padding:0 0 6px; list-style:none; overflow-x:auto; }
.n3-suivi li { flex:none; display:grid; width:170px; padding:8px 10px; border:2px solid #3A4551; font-size:13px; }
.n3-suivi li:nth-child(odd) { transform:rotate(-1deg); } .n3-suivi li:nth-child(even) { transform:rotate(1deg); }
.n3-suivi time { font:800 18px var(--titre); }
@media (max-width:1023px) {
  .n3-chemise { grid-template-columns:minmax(0,1fr); padding:10px; }
  .n3-rabat { padding:0 0 14px; border-right:0; border-bottom:2px dashed #BF9853; }
  .n3-feuille { margin:14px 0 0; padding:14px; }
  .n3-post { float:none; width:auto; margin:0 0 10px; transform:none; }
}
`;

/* ================================================================ 4 · Le pupitre facilité */
// Le pupitre retenu, en version sobre : plateau d'acier, liste des tableaux à gauche (celui qu'on lit rejoint la feuille), feuille
// bristol au centre avec sa barre de décision, marge à droite (pièces, pièce attendue, main courante). Pas d'effet décoratif.
// Facilités : file de travail (le suivant s'ouvre seul), motifs tout prêts, « Annuler » après chaque décision, saut aux « ? », clavier.
const MOTIFS_PRETS = ["Relevé bancaire manquant", "Pièce illisible, merci de la redéposer", "Montant à justifier"];
const ORDRE_PILES = { cabinet: ["transmis", "a_corriger", "brouillon", "valide"], client: ["a_corriger", "brouillon", "transmis", "valide"] };
const typeFichier = (nom) => nom.split(".").pop().toUpperCase();

function questionsDe(t) {
  const qs = [];
  t.lignes.forEach((l) => t.cols.forEach(([c, lib]) => l[c] === "?" && qs.push(`Ligne du ${l.date} : ${lib.toLowerCase()} à préciser`)));
  return qs;
}

function PupitreFacile({ x }) {
  const t = x.t;
  const role = x.client ? "client" : "cabinet";
  const file = x.client
    ? [...x.tables.filter((tb) => tb.statut === "a_corriger"), ...x.tables.filter((tb) => tb.statut === "brouillon")]
    : x.tables.filter((tb) => tb.statut === "transmis");
  const pos = file.findIndex((tb) => tb.key === t.key);
  const [motif, setMotif] = useState(null);
  const [annonce, setAnnonce] = useState(null);
  const [collecteValidee, setCollecteValidee] = useState(false);
  useEffect(() => setMotif(null), [t.key]);
  useEffect(() => {
    if (!annonce) return undefined;
    const h = setTimeout(() => setAnnonce(null), 6000);
    return () => clearTimeout(h);
  }, [annonce]);

  const suivantApres = (key) => {
    const i = file.findIndex((tb) => tb.key === key);
    const reste = file.filter((tb) => tb.key !== key);
    return reste.length ? (reste[i] ?? reste[0]) : null;
  };
  const decider = (texte, action) => {
    const avant = { tables: x.etat, choisie: t.key };
    const suivant = suivantApres(t.key);
    action();
    if (suivant) x.choisir(suivant.key);
    setAnnonce({ texte: suivant ? `${texte} ${suivant.label} est ouvert.` : `${texte} Plus rien en attente.`, avant });
  };
  const annuler = () => { x.restaurer(annonce.avant.tables); x.choisir(annonce.avant.choisie); setAnnonce(null); };
  const qs = questionsDe(t);
  const valider = () => decider(`${t.label} validé.`, () => x.valider(t.key));
  const renvoyer = (m) => decider(`${t.label} renvoyé au client.`, () => x.renvoyer(t.key, m));
  const transmettre = () => decider(`${t.label} transmis au cabinet.`, () => x.transmettre(t.key));
  const ouvrirMotif = () => setMotif(qs.join(". "));
  const examinable = !x.client && t.statut === "transmis";
  const transmissible = modifiable(x, t) && qs.length === 0;
  const aller = (pas) => file.length && x.choisir(file[((pos < 0 ? (pas > 0 ? -1 : 0) : pos) + pas + file.length) % file.length].key);

  const allerAuxQuestions = () => {
    const el = document.querySelector(x.client ? ".p5-feuille .is-q input" : ".p5-feuille .is-q");
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    if (x.client) el.focus({ preventScroll: true });
    else { el.classList.remove("is-vu"); void el.offsetWidth; el.classList.add("is-vu"); }
  };

  useEffect(() => {
    const touche = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest("input, textarea, select")) { if (e.key === "Escape") setMotif(null); return; }
      const k = e.key.toLowerCase();
      if (k === "j" || k === "k") { e.preventDefault(); aller(k === "j" ? 1 : -1); }
      else if (k === "v" && examinable && motif === null) { e.preventDefault(); valider(); }
      else if (k === "r" && examinable && motif === null) { e.preventDefault(); ouvrirMotif(); }
      else if (k === "t" && transmissible) { e.preventDefault(); transmettre(); }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  });

  const toutValide = !x.client && x.statut === "valide";
  const libFile = x.client ? "à compléter" : "à examiner";
  const prochain = file.length
    ? `${pluriel(file.length, "tableau", "tableaux")} ${x.client ? "à compléter ou reprendre" : "à examiner"}`
    : x.client ? "Tout est transmis ; le cabinet examine vos tableaux" : toutValide ? "Tous les tableaux sont validés" : "Rien à examiner pour l'instant";
  const piecesIci = x.docs.filter((d) => d.table === t.key);
  const autres = x.docs.filter((d) => d.table !== t.key);
  const enRetard = x.statut !== "valide";

  return (
    <section className="p5" aria-labelledby="p5-titre">
      <header className="p5-tete">
        <div className="p5-titre">
          <h2 id="p5-titre">Collecte d'octobre 2026</h2>
          <p>{prochain}.</p>
        </div>
        <dl className="p5-indic">
          <div className={enRetard ? "is-retard" : undefined}>
            <dt>Échéance du {dateCourte(ECHEANCE)}</dt>
            <dd>{enRetard ? `${RETARD} jours de retard` : "Respectée"}</dd>
          </div>
          <div>
            <dt>Tableaux reçus</dt>
            <dd>{x.recus} sur {x.demandeesN}</dd>
            <span className="p5-jauge" aria-hidden="true">{Array.from({ length: x.demandeesN }, (_, i) => <i key={i} className={i < x.recus ? "is-plein" : undefined} />)}</span>
          </div>
        </dl>
        <span className="p5-actions">
          {file.length > 0 && pos < 0 && <button type="button" className="p5-b is-clair" onClick={() => x.choisir(file[0].key)}>{x.client ? "Commencer" : "Commencer l'examen"}</button>}
          {toutValide && !collecteValidee && <button type="button" className="p5-b is-clair" onClick={() => (setCollecteValidee(true), setAnnonce({ texte: "Collecte validée.", avant: null }))}>Valider la collecte</button>}
          {collecteValidee && <span className="p5-fait">Collecte validée</span>}
          {x.peutRelancer && <button type="button" className="p5-b is-alerte" onClick={x.relancer}>Relancer le client</button>}
        </span>
      </header>

      <div className="p5-plateau">
        <nav className="p5-liste" aria-label="Tableaux de la collecte">
          {ORDRE_PILES[role].map((s) => {
            const pile = PILES.find((p) => p.s === s);
            const ts = x.tables.filter((tb) => tb.statut === s);
            if (ts.length === 0) return null;
            return (
              <div key={s} className={`p5-groupe is-${s}`}>
                <h3>{pile[role]}<span>{ts.length}</span></h3>
                <ul>
                  {ts.map((tb) => (
                    <li key={tb.key}>
                      <button type="button" aria-current={tb.key === t.key ? "true" : undefined} onClick={() => x.choisir(tb.key)}>
                        <b>{tb.label}</b>
                        <small>
                          {pluriel(tb.lignes.length, "ligne")}{tb.cabinetSeul && ", tenu par le cabinet"}
                          {manques(tb) > 0 && <em>{pluriel(manques(tb), "précision")}</em>}
                        </small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <article className="p5-feuille" aria-labelledby="p5-tableau">
          <header className="p5-feuille-tete">
            <div>
              <h3 id="p5-tableau">{t.label}</h3>
              <span className={`p5-etape is-${t.statut}`}>{libelleEtape(x, t)}</span>
            </div>
            {file.length > 0 && (
              <div className="p5-file" role="group" aria-label="File de travail">
                <span>{pos >= 0 ? `${pos + 1} sur ${file.length} ${libFile}` : `${file.length} ${libFile}`}</span>
                <button type="button" aria-label="Tableau précédent" onClick={() => aller(-1)} disabled={file.length < 2 && pos >= 0}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg></button>
                <button type="button" aria-label="Tableau suivant" onClick={() => aller(1)} disabled={file.length < 2 && pos >= 0}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg></button>
              </div>
            )}
          </header>

          <div className="p5-corps" aria-live="polite">
            {x.client && <p className="p5-consigne"><b>Consigne du cabinet</b>{CONSIGNE}</p>}
            {t.motif && t.statut === "a_corriger" && <p className="p5-renvoi"><b>Renvoyé le {dateCourte(t.renvoyeLe)}</b>{t.motif}</p>}
            <div className="p5-resume">
              <span>{pluriel(t.lignes.length, "ligne")}, total {montant(total(t))} TND</span>
              {qs.length > 0 && (
                <button type="button" onClick={allerAuxQuestions}>
                  {x.client ? (qs.length > 1 ? `Répondre aux ${qs.length} précisions` : "Répondre à la précision demandée") : (qs.length > 1 ? `Voir les ${qs.length} précisions demandées` : "Voir la précision demandée")}
                </button>
              )}
            </div>
            <Feuille x={x} t={t} k="p5" />
          </div>

          <footer className="p5-decision">
            {examinable && motif === null && (
              <>
                <p>Transmis le {dateCourte(t.transmisLe)}{qs.length ? `, ${pluriel(qs.length, "précision")} encore ouverte${qs.length > 1 ? "s" : ""}` : ", complet"}.</p>
                <span className="p5-gestes">
                  <button type="button" className="p5-b is-renvoi" onClick={ouvrirMotif} aria-keyshortcuts="R">Renvoyer au client<kbd>R</kbd></button>
                  <button type="button" className="p5-b is-valide" onClick={valider} aria-keyshortcuts="V">Valider le tableau<kbd>V</kbd></button>
                </span>
              </>
            )}
            {examinable && motif !== null && (
              <form className="p5-motif" onSubmit={(e) => (e.preventDefault(), motif.trim() && renvoyer(motif.trim()))}>
                <label htmlFor="p5-motif">Motif du renvoi, lu par le client sur le tableau</label>
                <textarea id="p5-motif" rows={2} value={motif} onChange={(e) => setMotif(e.target.value)} placeholder="Choisissez un motif ou écrivez le vôtre." autoFocus />
                <div className="p5-motif-pied">
                  <span className="p5-prets" role="group" aria-label="Motifs tout prêts">
                    {[...qs, ...MOTIFS_PRETS].filter((m) => !motif.includes(m)).map((m) => (
                      <button key={m} type="button" onClick={() => setMotif((v) => (v.trim() ? `${v.trim().replace(/\.$/, "")}. ${m}` : m))}>{m}</button>
                    ))}
                  </span>
                  <span className="p5-gestes">
                    <button type="button" className="p5-b is-discret" onClick={() => setMotif(null)}>Annuler</button>
                    <button type="submit" className="p5-b is-renvoi-plein" disabled={!motif.trim()}>Renvoyer au client</button>
                  </span>
                </div>
              </form>
            )}
            {!examinable && modifiable(x, t) && (
              <>
                <p>{qs.length ? `Encore ${pluriel(qs.length, "précision")} à donner avant de transmettre.` : "Tout est rempli."}</p>
                <span className="p5-gestes">
                  <button type="button" className="p5-b is-valide" disabled={!transmissible} onClick={transmettre} aria-keyshortcuts="T">Transmettre au cabinet<kbd>T</kbd></button>
                </span>
              </>
            )}
            {!examinable && !modifiable(x, t) && (
              <p className="is-calme">
                {t.cabinetSeul ? "Tableau tenu par le cabinet ; le client ne le voit pas."
                  : t.statut === "valide" ? "Tableau validé."
                  : t.statut === "transmis" ? `Transmis le ${dateCourte(t.transmisLe)} ; le cabinet l'examine.`
                  : t.statut === "a_corriger" ? `Renvoyé le ${dateCourte(t.renvoyeLe)} ; le client le reprend.`
                  : "Chez le client : rien à examiner pour l'instant."}
              </p>
            )}
          </footer>
        </article>

        <aside className="p5-marge" aria-label="Pièces et suivi">
          <section>
            <h3>Pièces de ce tableau</h3>
            {x.client && (
              <label className="p5-depot">
                <input type="file" className="sr-only" />
                <b>Déposer une pièce</b>
                <small>Glisser un fichier ici ou parcourir</small>
              </label>
            )}
            <ul className="p5-fichiers">
              {piecesIci.map((d) => (
                <li key={d.id}><span className="p5-type">{typeFichier(d.nom)}</span><a href="#" onClick={(e) => e.preventDefault()}>{d.nom}</a><small>{d.taille}, déposé le {dateCourte(d.le)}</small></li>
              ))}
              {piecesIci.length === 0 && !x.client && <li className="is-vide">Aucune pièce jointe à ce tableau.</li>}
            </ul>
          </section>
          {autres.length > 0 && (
            <section>
              <h3>Autres pièces de la collecte</h3>
              <ul className="p5-fichiers is-compact">
                {autres.map((d) => <li key={d.id}><span className="p5-type">{typeFichier(d.nom)}</span><a href="#" onClick={(e) => e.preventDefault()}>{d.nom}</a></li>)}
              </ul>
            </section>
          )}
          {x.demandes.length > 0 && (
            <section>
              <h3>Pièces demandées au client</h3>
              <ul className="p5-attendues">
                {x.demandes.map((d) => (
                  <li key={d.id} className={d.statut === "recue" ? "is-recue" : undefined}>
                    <span>{d.libelle}</span>
                    <small>{d.statut === "recue" ? "Reçue" : `En attente depuis le ${dateCourte(d.le)}`}</small>
                    {d.statut !== "recue" && !x.client && <button type="button" onClick={() => x.recevoir(d.id)}>Marquer reçue</button>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {!x.client && (
            <section>
              <h3>Derniers mouvements</h3>
              <ol className="p5-courante">
                {[...x.journal].reverse().slice(0, 4).map((e, i) => <li key={i}><time>{dateCourte(e.le)}</time><span>{e.qui} {e.quoi}</span></li>)}
              </ol>
            </section>
          )}
        </aside>
      </div>
      <p className="p5-clavier">Raccourcis : J et K pour changer de tableau{x.client ? ", T pour transmettre" : ", V pour valider, R pour renvoyer"}.</p>
      {annonce && (
        <div className="p5-annonce" role="status">
          <span>{annonce.texte}</span>
          {annonce.avant && <button type="button" onClick={annuler}>Annuler</button>}
        </div>
      )}
    </section>
  );
}

const css4 = `
.n-message { display:none; }
.p5 { --acier:#27313B; --acier-2:#303B46; --acier-3:#3A4652; --trait:rgb(255 255 255 / .09); --clair:#E8ECEF; --doux:#A9B4BF;
  --bristol:#FDFCF8; --encre:#212932; --gris:#5C6874; --filet:#E6E2D8; --kraft:#D8B878; --rouge:#B3361F; --rouge-c:#F08C76; --bleu:#2D5A86; --bleu-c:#8DB3DA;
  display:grid; grid-template-columns:minmax(0,1fr); margin:-20px; padding:28px 28px 20px; background:var(--acier); color:var(--clair); }

/* En-tête de la collecte */
.p5-tete { display:grid; grid-template-columns:minmax(0,1fr) auto auto; align-items:end; gap:16px 36px; padding-bottom:22px; margin-bottom:24px; border-bottom:1px solid var(--trait); }
.p5-titre h2 { margin:0; color:#F7F5EF; font:800 42px/1 var(--titre); letter-spacing:.005em; }
.p5-titre p { margin:8px 0 0; color:var(--doux); }
.p5-indic { display:flex; margin:0; }
.p5-indic > div { display:grid; gap:2px; padding:0 24px; border-left:1px solid var(--trait); }
.p5-indic dt { color:var(--doux); font-size:12.5px; }
.p5-indic dd { margin:0; color:#F7F5EF; font:700 24px/1.1 var(--titre); letter-spacing:.01em; }
.p5-indic .is-retard dd { color:var(--rouge-c); }
.p5-jauge { display:flex; gap:3px; margin-top:4px; }
.p5-jauge i { width:22px; height:4px; background:var(--acier-3); } .p5-jauge i.is-plein { background:var(--kraft); }
.p5-actions { display:flex; flex-wrap:wrap; gap:8px; }
.p5-fait { padding:8px 0; color:var(--kraft); font-weight:600; }

/* Boutons */
.p5-b { display:inline-flex; align-items:center; gap:10px; height:40px; padding:0 16px; border:1px solid transparent; border-radius:3px; background:none; font-weight:600 !important; white-space:nowrap; transition:background .15s, border-color .15s, color .15s; }
.p5-b kbd { padding:0 5px; border:1px solid currentColor; border-radius:2px; font:600 11px/16px var(--texte); opacity:.55; }
.p5-b:disabled { opacity:.4; cursor:default; }
.p5-b.is-clair { background:#F7F5EF; color:var(--encre) !important; } .p5-b.is-clair:hover { background:#fff; }
.p5-b.is-alerte { border-color:var(--rouge-c); color:#F7C2B6 !important; } .p5-b.is-alerte:hover { background:rgb(240 140 118 / .12); }
.p5-b.is-valide { background:var(--bleu); color:#fff !important; } .p5-b.is-valide:hover:not(:disabled) { background:#244C72; }
.p5-b.is-renvoi { border-color:#D9A797; background:#fff; color:var(--rouge) !important; } .p5-b.is-renvoi:hover { border-color:var(--rouge); background:#FCF4F1; }
.p5-b.is-renvoi-plein { background:var(--rouge); color:#fff !important; } .p5-b.is-renvoi-plein:hover:not(:disabled) { background:#962C19; }
.p5-b.is-discret { color:var(--gris) !important; } .p5-b.is-discret:hover { background:#EFECE4; }

.p5-plateau { display:grid; grid-template-columns:236px minmax(0,1fr) 264px; gap:0 24px; align-items:start; }

/* Liste des tableaux */
.p5-liste { display:grid; gap:18px; position:sticky; top:72px; }
.p5-groupe h3 { display:flex; justify-content:space-between; margin:0 0 6px; color:var(--doux); font:600 13px var(--texte); }
.p5-groupe h3 span { color:var(--clair); font-variant-numeric:tabular-nums; }
.p5-groupe ul { display:grid; gap:2px; margin:0; padding:0; list-style:none; }
.p5-groupe button { display:grid; gap:1px; width:100%; padding:10px 12px 10px 14px; border:0; border-left:3px solid var(--kraft); background:var(--acier-2); color:var(--clair) !important; text-align:left; transition:background .15s; }
.p5-groupe.is-transmis button { border-left-color:var(--bleu-c); } .p5-groupe.is-a_corriger button { border-left-color:var(--rouge-c); } .p5-groupe.is-valide button { border-left-color:#7D8994; }
.p5-groupe button:hover { background:var(--acier-3); }
.p5-groupe b { font-size:15px; font-weight:600; }
.p5-groupe small { display:flex; flex-wrap:wrap; gap:0 10px; color:var(--doux); font-size:12.5px; }
.p5-groupe em { color:var(--rouge-c); font-style:normal; font-weight:600; }
.p5-groupe button[aria-current] { position:relative; margin-right:-24px; width:calc(100% + 24px); background:var(--bristol); color:var(--encre) !important; }
.p5-groupe button[aria-current] small { color:var(--gris); } .p5-groupe button[aria-current] em { color:var(--rouge); }

/* Feuille */
.p5-feuille { position:relative; min-width:0; background:var(--bristol); color:var(--encre); box-shadow:0 14px 32px rgb(0 0 0 / .28); }
.p5-feuille-tete { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 20px; padding:20px 28px 16px; border-bottom:1px solid var(--filet); }
.p5-feuille-tete > div:first-child { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; }
.p5-feuille-tete h3 { margin:0; font:800 30px/1 var(--titre); }
.p5-etape { padding:3px 9px; border-radius:2px; font-size:13px; font-weight:600; background:#F3E7CB; color:#6B4E14; }
.p5-etape.is-transmis { background:#E1EAF4; color:#1D3D5C; } .p5-etape.is-a_corriger { background:#F7E2DA; color:#7A2614; } .p5-etape.is-valide { background:#E6E9EC; color:#3A4551; }
.p5-file { display:flex; align-items:center; gap:6px; color:var(--gris); font-size:13.5px; }
.p5-file span { margin-right:6px; font-variant-numeric:tabular-nums; }
.p5-file button { display:grid; width:32px; height:32px; place-items:center; border:1px solid #CFD5DB; border-radius:3px; background:#fff; }
.p5-file button:hover:not(:disabled) { border-color:var(--encre); }
.p5-file button:disabled { opacity:.4; cursor:default; }
.p5-file svg { width:14px; height:14px; fill:none; stroke:var(--encre); stroke-width:1.8; }
.p5-corps { padding:16px 28px 4px; }
.p5-consigne, .p5-renvoi { margin:0 0 14px; padding:10px 14px; font-size:14px; }
.p5-consigne { background:#F6F0DF; box-shadow:inset 0 2px 0 var(--kraft); }
.p5-renvoi { background:#FAEDE7; box-shadow:inset 0 2px 0 var(--rouge); color:#5A1F17; }
.p5-consigne b, .p5-renvoi b { display:block; margin-bottom:1px; font-weight:700; font-size:13px; }
.p5-resume { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:6px 16px; margin-bottom:6px; color:var(--gris); font-size:13.5px; font-variant-numeric:tabular-nums; }
.p5-resume button { padding:4px 0; border:0; background:none; color:var(--rouge) !important; font-weight:600 !important; text-decoration:underline; text-underline-offset:3px; text-decoration-color:#E3B2A5; }
.p5-resume button:hover { text-decoration-color:var(--rouge); }
.p5-grille { overflow-x:auto; }
.p5-grille table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; font-size:14px; }
.p5-grille th { padding:8px 12px; border-bottom:1px solid #C9CFD5; color:var(--gris); font:600 13px var(--texte); text-align:left; white-space:nowrap; }
.p5-grille td { padding:9px 12px; border-bottom:1px solid #EFECE4; white-space:nowrap; }
.p5-grille tbody tr:hover td { background:#F8F6F0; }
.p5-grille .is-num { text-align:right; }
.p5-grille td.is-q { background:#FAEDE7 !important; color:var(--rouge); font-weight:600; font-size:13px; }
.p5-grille td.is-q > span { font-size:0; } .p5-grille td.is-q > span::before { content:"À préciser"; font-size:13px; }
.p5-grille td.is-q input { width:100%; min-width:120px; padding:4px 8px; border:1px solid #E0A493; border-radius:2px; background:#fff; }
.p5-grille td.is-q.is-vu { animation:p5-vu 1.4s ease-out; }
@keyframes p5-vu { 0%, 50% { box-shadow:inset 0 0 0 2px var(--rouge); } 100% { box-shadow:none; } }
.p5-grille tfoot th, .p5-grille tfoot td { padding:10px 12px; border:0; border-top:1px solid var(--encre); color:var(--encre); }
.p5-grille tfoot th { font:600 13px var(--texte); color:var(--gris); }
.p5-grille tfoot td { font-weight:700; }
.p5-grille .is-vide { padding:24px; color:var(--gris); text-align:center; }
.p5-decision { position:sticky; bottom:0; z-index:2; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px 20px; margin-top:16px; padding:14px 28px; border-top:1px solid var(--filet); background:#F7F5EF; }
.p5-decision > p { margin:0; color:#3A4551; font-size:14px; } .p5-decision .is-calme { color:var(--gris); }
.p5-gestes { display:flex; flex-wrap:wrap; gap:8px; }
.p5-motif { display:grid; gap:8px; width:100%; }
.p5-motif label { font-size:13.5px; font-weight:600; }
.p5-motif textarea { width:100%; padding:8px 10px; border:1px solid #C9CFD5; border-radius:3px; background:#fff; font:14px/1.5 var(--texte); resize:vertical; }
.p5-motif textarea:focus { border-color:var(--rouge); outline:none; box-shadow:0 0 0 3px rgb(179 54 31 / .15); }
.p5-motif-pied { display:flex; flex-wrap:wrap; align-items:flex-start; justify-content:space-between; gap:10px 16px; }
.p5-prets { display:flex; flex:1 1 320px; flex-wrap:wrap; gap:6px; }
.p5-prets button { padding:4px 10px; border:1px solid #DDD7CA; border-radius:3px; background:#fff; color:#3A4551 !important; font-size:13px; }
.p5-prets button:hover { border-color:var(--rouge); color:var(--rouge) !important; }

/* Marge */
.p5-marge { display:grid; gap:20px; }
.p5-marge h3 { margin:0 0 6px; color:var(--doux); font:600 13px var(--texte); }
.p5-fichiers, .p5-attendues, .p5-courante { margin:0; padding:0; list-style:none; background:var(--acier-2); }
.p5-fichiers li { display:grid; grid-template-columns:auto minmax(0,1fr); gap:1px 10px; padding:10px 12px; border-bottom:1px solid var(--trait); }
.p5-fichiers li:last-child, .p5-attendues li:last-child, .p5-courante li:last-child { border-bottom:0; }
.p5-type { grid-row:span 2; align-self:start; padding:1px 4px; border:1px solid #5C6874; border-radius:2px; color:var(--doux); font-size:10.5px; font-weight:700; letter-spacing:.04em; }
.p5-fichiers a { color:var(--clair); font-weight:600; font-size:14px; text-decoration:none; overflow-wrap:anywhere; } .p5-fichiers a:hover { text-decoration:underline; }
.p5-fichiers small { grid-column:2; color:var(--doux); font-size:12.5px; }
.p5-fichiers.is-compact li { padding:8px 12px; } .p5-fichiers.is-compact .p5-type { grid-row:auto; }
.p5-fichiers .is-vide { display:block; color:var(--doux); font-size:13.5px; }
.p5-depot { display:grid; gap:2px; margin-bottom:2px; padding:14px 12px; border:1px solid #56626F; border-radius:3px; background:#2B353F; text-align:center; cursor:pointer; transition:border-color .15s; }
.p5-depot:hover, .p5-depot:focus-within { border-color:var(--kraft); }
.p5-depot b { color:var(--clair); } .p5-depot small { color:var(--doux); }
.p5-attendues li { display:grid; gap:2px; padding:10px 12px 10px 14px; border-bottom:1px solid var(--trait); box-shadow:inset 3px 0 0 var(--kraft); }
.p5-attendues span { font-size:14px; font-weight:600; } .p5-attendues small { color:var(--doux); font-size:12.5px; }
.p5-attendues button { justify-self:start; margin-top:4px; padding:0; border:0; background:none; color:var(--kraft) !important; font-size:13px; font-weight:600 !important; text-decoration:underline; text-underline-offset:3px; }
.p5-attendues li.is-recue { box-shadow:inset 3px 0 0 #7D8994; }
.p5-courante li { display:grid; grid-template-columns:48px 1fr; gap:8px; padding:8px 12px; border-bottom:1px solid var(--trait); font-size:13px; }
.p5-courante time { color:var(--kraft); font-weight:600; font-variant-numeric:tabular-nums; }
.p5-courante span { color:#C7CED5; }
.p5-clavier { margin:18px 0 0; color:#8D98A3; font-size:12.5px; }
.p5-annonce { position:fixed; right:16px; bottom:16px; z-index:60; display:flex; align-items:center; gap:18px; max-width:calc(100vw - 32px); padding:12px 12px 12px 16px; border-radius:3px; background:var(--bristol); color:var(--encre); box-shadow:0 12px 28px rgb(0 0 0 / .3), inset 3px 0 0 var(--bleu); }
.p5-annonce button { height:32px; padding:0 12px; border:1px solid #C9CFD5; border-radius:3px; background:#fff; font-weight:600 !important; }
.p5-annonce button:hover { border-color:var(--encre); }
.p5 :focus-visible { outline:2px solid var(--bleu-c); outline-offset:2px; }
.p5-feuille :focus-visible { outline-color:var(--bleu); }
@media (prefers-reduced-motion:reduce) { .p5 * { transition:none !important; } .p5-grille td.is-q.is-vu { animation:none; box-shadow:inset 0 0 0 2px var(--rouge); } }
@media (max-width:1240px) {
  .p5-tete { grid-template-columns:minmax(0,1fr) auto; } .p5-actions { grid-column:1 / -1; }
  .p5-plateau { grid-template-columns:220px minmax(0,1fr); }
  .p5-marge { grid-column:1 / -1; grid-template-columns:repeat(auto-fit, minmax(240px, 1fr)); align-items:start; margin-top:24px; }
}
@media (max-width:1023px) {
  .p5 { margin:-12px -10px; padding:18px 12px; }
  .p5-tete { grid-template-columns:minmax(0,1fr); gap:14px; }
  .p5-titre h2 { font-size:34px; }
  .p5-indic > div:first-child { padding-left:0; border-left:0; }
  .p5-plateau { grid-template-columns:minmax(0,1fr); }
  .p5-liste { position:static; display:flex; gap:12px; overflow-x:auto; padding-bottom:14px; }
  .p5-groupe { flex:none; width:210px; }
  .p5-groupe button[aria-current] { margin-right:0; width:100%; }
  .p5-feuille-tete, .p5-corps { padding-left:16px; padding-right:16px; }
  .p5-decision { padding:12px 16px; }
  .p5-clavier, .p5-b kbd { display:none; }
  .p5-annonce { left:12px; right:12px; bottom:70px; }
}
`;

/* ---------------------------------------------------------------- Commun */
const cssCommun = `
.sr-only { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
.n-racine { --titre:"Big Shoulders Display","Arial Narrow",sans-serif; --texte:"Familjen Grotesk","Segoe UI",sans-serif; --courbe:cubic-bezier(.2,0,0,1);
  min-height:100vh; background:#DDE2E6; color:#212932; font:15px/1.45 var(--texte); }
.n-racine :where(button, input, select, a, textarea) { font:inherit; color:inherit; }
.n-racine button { cursor:pointer; }
.n-racine :focus-visible { outline:3px solid #2D5A86; outline-offset:2px; }
.n-bouton { height:38px; padding:0 14px; border:2px solid #212932; border-radius:0; background:#FDFCF8; font-weight:600 !important; white-space:nowrap; }
.n-bouton.is-encre { background:#212932; color:#F2F0EA !important; }
.n-bouton.is-rouge { border-color:#B3361F; background:#B3361F; color:#fff !important; }
.n-bouton:disabled { opacity:.5; cursor:default; }
.n-gestes { display:flex; flex-wrap:wrap; gap:8px; }
.n-etiquette { padding:2px 8px; font:700 14px/1.3 var(--titre); letter-spacing:.04em; text-transform:uppercase; background:#D8B878; }
.n-etiquette.is-bleu { background:#C9D8E8; color:#1D3D5C; } .n-etiquette.is-rouge { background:#EAD3C3; color:#5A1F17; } .n-etiquette.is-acier { background:#C7CED5; color:#3A4551; }
.n1-grille table, .n2-grille table, .n3-grille table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; font-size:14px; }
:is(.n1-grille,.n2-grille,.n3-grille) th { padding:6px 8px; border-bottom:2px solid #212932; font:700 15px var(--titre); text-align:left; white-space:nowrap; }
:is(.n1-grille,.n2-grille,.n3-grille) td { padding:5px 8px; border-bottom:1px solid #DED9CC; white-space:nowrap; }
:is(.n1-grille,.n2-grille,.n3-grille) .is-num { text-align:right; }
:is(.n1-grille,.n2-grille,.n3-grille) .is-q { background:#EAD3C3; color:#B3361F; font-weight:700; }
:is(.n1-grille,.n2-grille,.n3-grille) .is-q input { width:100%; min-width:110px; border:0; border-bottom:2px solid #B3361F; background:#FDFCF8; padding:2px 4px; }
:is(.n1-grille,.n2-grille,.n3-grille) tfoot th, :is(.n1-grille,.n2-grille,.n3-grille) tfoot td { border-top:2px solid #212932; border-bottom:0; font-weight:700; }
:is(.n1-grille,.n2-grille,.n3-grille) tfoot th { font:600 13.5px var(--texte); }
:is(.n1-grille,.n2-grille,.n3-grille) .is-vide { color:#66727F; text-align:center; padding:18px; }
form.n1-motif textarea, form.n2-motif textarea, form.n3-motif textarea { width:100%; padding:8px 10px; border:2px solid #212932; border-radius:0; background:#fff; font:inherit; resize:vertical; }
.n-message { position:fixed; left:50%; bottom:64px; z-index:50; margin:0; padding:10px 16px; background:#212932; color:#F2F0EA; transform:translateX(-50%); }
.n-message:empty { display:none; }
.kb { position:sticky; top:0; z-index:30; display:flex; align-items:center; gap:12px; height:58px; padding:0 18px; background:#212932; color:#E8ECEF; box-shadow:0 3px 0 #66727F; }
.kb-poignee { display:grid; width:42px; height:30px; flex:none; place-items:center; border-radius:4px; background:linear-gradient(#56626F,#3A4551); }
.kb-poignee span { width:20px; height:5px; border-radius:3px; background:#C7CED5; }
.kb-porte { display:flex; min-width:0; align-items:stretch; border:2px solid #8E99A4; border-radius:3px; background:linear-gradient(#A8B2BC,#7F8A96); }
.kb-porte a { display:flex; align-items:center; padding:0 10px; color:#1B2229 !important; font:600 13px var(--texte); text-decoration:none; white-space:nowrap; }
.kb-porte b { margin:3px 4px 3px 0; padding:2px 12px; overflow:hidden; background:#F2F0EA; color:#212932; font:700 20px/1.2 var(--titre); text-overflow:ellipsis; white-space:nowrap; }
.kb-ruban { flex:1; max-width:400px; margin-left:auto; padding:7px 14px; background:#0E1216; color:#8D98A3; font:600 15px var(--titre); letter-spacing:.08em; text-transform:uppercase; white-space:nowrap; overflow:hidden; }
.kb-outils { display:flex; align-items:center; gap:10px; font-size:13.5px; }
.kb-outils i { font-style:normal; } .kb-outils b { margin-left:5px; padding:0 5px; background:#B3361F; }
.kb-outils em { display:grid; width:32px; height:32px; place-items:center; border:2px solid #D8B878; color:#D8B878; font:800 15px var(--titre); font-style:normal; transform:rotate(-4deg); }
.nc { display:grid; grid-template-columns:minmax(0,1fr); padding:18px 26px 90px; }
.nc-plaque { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 16px; padding:10px 18px; background:#F2F0EA; box-shadow:inset 0 0 0 2px #C7CED5; }
.nc-plaque h1 { margin:0; font:800 30px/1 var(--titre); } .nc-plaque p { margin:0; color:#4E5A66; }
.nc-boites { display:flex; gap:4px; margin-top:10px; overflow-x:auto; }
.nc-boites a { flex:none; padding:8px 14px; background:#2E3843; color:#E8ECEF; font:700 16px var(--titre); letter-spacing:.03em; text-decoration:none; }
.nc-boites a[aria-current] { background:#D8B878; color:#212932; transform:translateY(4px); }
.nc-ouverte { padding:20px; background:#F2F0EA; box-shadow:0 4px 0 #C7CED5; }
@media (max-width:767px) { .kb-ruban, .kb-outils i, .kb-porte a:first-child { display:none; } .nc { padding:10px 8px 90px; } .nc-ouverte { padding:12px 10px; } }
`;

const DIRECTIONS = [
  { id: "1", nom: "1 · Le classeur", css: css1, V: Classeur },
  { id: "2", nom: "2 · Le pupitre", css: css2, V: Pupitre },
  { id: "3", nom: "3 · La chemise", css: css3, V: Chemise },
  { id: "4", nom: "4 · Le pupitre facilité", css: css4, V: PupitreFacile },
];

function Vue({ D, role }) {
  const x = useCollecte(role);
  return (
    <>
      <style>{D.css}</style>
      <D.V x={x} />
      <p className="n-message" role="status">{x.message}</p>
    </>
  );
}

function App() {
  const q = new URLSearchParams(location.search);
  const [id, setId] = useState(() => q.get("d") ?? "1");
  const [role, setRole] = useState(() => q.get("r") ?? "cabinet");
  const D = DIRECTIONS.find((d) => d.id === id) ?? DIRECTIONS[0];
  useEffect(() => history.replaceState(null, "", `?d=${id}&r=${role}`), [id, role]);
  const bouton = (actif) => ({ height: 30, padding: "0 12px", border: 0, borderRadius: 6, background: actif ? "#fff" : "transparent", color: actif ? "#111" : "#ddd", cursor: "pointer" });
  return (
    <div className="n-racine">
      <style>{cssCommun}</style>
      <Barre />
      <CaseClient>
        <Vue key={`${D.id}-${role}`} D={D} role={role} />
      </CaseClient>
      <nav aria-label="Directions" style={{ position: "fixed", left: 12, bottom: 12, zIndex: 100, display: "flex", flexWrap: "wrap", gap: 4, padding: 4, borderRadius: 8, background: "#111", boxShadow: "0 8px 24px rgb(0 0 0 / .35)", font: "13px system-ui" }}>
        {DIRECTIONS.map((d) => (
          <button key={d.id} onClick={() => setId(d.id)} aria-current={d.id === id ? "page" : undefined} style={bouton(d.id === id)}>{d.nom}</button>
        ))}
        <span style={{ width: 1, background: "#444", margin: "4px 4px" }} />
        <button onClick={() => setRole("cabinet")} aria-pressed={role === "cabinet"} style={bouton(role === "cabinet")}>Vu par le cabinet</button>
        <button onClick={() => setRole("client")} aria-pressed={role === "client"} style={bouton(role === "client")}>Vu par le client</button>
      </nav>
    </div>
  );
}

createRoot(document.getElementById("app")).render(<App />);
