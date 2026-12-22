import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { lireMontant, montant } from "@/lib/etatsFinanciers/cloture";
import { computeImmoVariation, MASSE_LABELS } from "@/lib/etatsFinanciers/immobilisations";
import { substituteTokens } from "@/lib/etatsFinanciers/notes";
import { signForPoste } from "@/lib/etatsFinanciers/postes";
import { useNotes } from "@/store/notes";
import type { Associe, BlocLibre, FicheSociete, ImmoMasse, ObjetSocialBloc } from "@/types";
import { Vide } from "./pieces";
import type { Cloture } from "./useCloture";

/*
 * Notes aux états financiers de l'exercice : la fiche de la société (gardée d'un exercice à l'autre), les principes comptables (modèle du
 * cabinet, personnalisable), le détail des postes tiré de la balance, et les notes libres. Chaque texte s'enregistre en sortant du champ.
 */

/*
 * Les notes de détail, par groupe (5 actif, 6 passif, 7 résultat, 8 trésorerie). Leurs numéros se suivent sans trou : une note sans
 * montant ne s'affiche pas et ne garde pas son numéro (22/12/2026, demande du cabinet : « 5.1 puis 5.3 » n'est pas ordonné).
 */
const DETAILS: [5 | 6 | 7, string, string[]][] = [
  [5, "Clients et comptes rattachés", ["actif.clients"]],
  [5, "Autres actifs courants", ["actif.autres_courants"]],
  [5, "Liquidités et équivalents de liquidités", ["actif.liquidites"]],
  [6, "Fournisseurs et comptes rattachés", ["passif.fournisseurs"]],
  [6, "Autres passifs courants", ["passif.autres_passifs_courants"]],
  [6, "Concours bancaires et autres passifs financiers", ["passif.concours_bancaires"]],
  // Les deux rubriques des charges d'exploitation : la condensée (charges externes) et celle du modèle du cabinet.
  [7, "Autres charges d'exploitation", ["cpc.charges_externes", "cpc.autres_charges_exploitation"]],
];
const IMMO: [ImmoMasse, string][] = [
  ["incorporelles", "actif.immo_incorp_brut"],
  ["corporelles", "actif.immo_corp_brut"],
  ["financieres", "actif.immo_fin"],
];

/** Numéros continus par groupe : 5.1, 5.2… dans l'ordre d'affichage. */
function numeroteur() {
  const compte = new Map<number, number>();
  return (groupe: number) => {
    const n = (compte.get(groupe) ?? 0) + 1;
    compte.set(groupe, n);
    return `${groupe}.${n}`;
  };
}

export function FeuilleNotes({ c }: { c: Cloture }) {
  const societeId = c.societe?.id ?? "";
  const n = useNotes();
  const { fetchModele, fetchFiche, clearFiche, fetchDetailComptes, clearDetailComptes, fetchNotesExercice, clearNotesExercice } = n;
  useEffect(() => {
    void fetchModele();
    void fetchFiche(societeId);
    void fetchDetailComptes(societeId);
    return () => {
      clearFiche();
      clearDetailComptes();
    };
  }, [societeId, fetchModele, fetchFiche, clearFiche, fetchDetailComptes, clearDetailComptes]);
  useEffect(() => {
    if (!c.exercice) return;
    void fetchNotesExercice(societeId, c.exercice);
    return () => clearNotesExercice();
  }, [societeId, c.exercice, fetchNotesExercice, clearNotesExercice]);

  const e = c.postes!;
  const exercices = [c.exercice, ...(c.avant ? [c.avant.exercice] : [])];
  const notesEx = n.notesExercice?.exercice === c.exercice ? n.notesExercice : null;
  const masseVisible = (masse: ImmoMasse, cle: string) =>
    (e.postes[cle] ?? 0) !== 0 || c.immoMouvements.some((m) => m.exercice === c.exercice && m.masse === masse && (m.acquisitions || m.cessions || m.dotations || m.reprises));

  const numero = numeroteur();
  const immoVisibles = IMMO.filter(([masse, cle]) => masseVisible(masse, cle)).map(([masse]) => ({ masse, num: "" }));
  immoVisibles.forEach((x) => (x.num = numero(5)));
  const details = DETAILS.map(([groupe, titre, postes]) => {
    const ls = n.detailComptes.filter((l) => postes.includes(l.poste) && exercices.includes(l.exercice));
    return { groupe, titre, postes, ls, comptes: [...new Set(ls.map((l) => l.compte))].sort(), num: "" };
  }).filter((d) => d.comptes.length > 0);
  details.forEach((d) => (d.num = numero(d.groupe)));
  const numImpot = numero(7);
  const numTresorerie = numero(8);

  return (
    <div className="ef5-notes">
      {n.fiche ? <Fiche c={c} fiche={n.fiche} /> : <div className="ef-chargement" aria-busy="true" aria-label="Chargement de la fiche" />}

      {n.modele && (
        <Principes
          lecture={c.lecture}
          modele={n.modele.texte}
          perso={notesEx?.texteOverride ?? ""}
          societe={c.societe?.raisonSociale ?? ""}
          exercice={c.exercice}
          onEnregistrer={(texte) => n.saveNotesExercice(societeId, c.exercice, { texteOverride: texte, blocsLibres: notesEx?.blocsLibres ?? [] })}
        />
      )}

      {immoVisibles.map(({ num, masse }) => {
        const l = computeImmoVariation(c.exercice, e.postes, null, c.immoMouvements).find((x) => x.masse === masse);
        if (!l) return null;
        const lignes: [string, number][] = [
          [`Total brut au 31 décembre ${c.exercice}`, l.brutCloture],
          ["Total brut au début de l'exercice", l.brutOuverture],
          ...(l.acquisitions ? ([[`Acquisitions ${c.exercice}`, l.acquisitions]] as [string, number][]) : []),
          ...(l.cessions ? ([[`Cessions ${c.exercice}`, -l.cessions]] as [string, number][]) : []),
          ["Dotations antérieures", l.amortOuverture],
          [`Dotations aux amortissements et provisions ${c.exercice}`, l.dotations],
          [`Valeur comptable nette au 31 décembre ${c.exercice}`, l.netCloture],
        ];
        return (
          <section key={masse} aria-label={`${num} ${MASSE_LABELS[masse]}`}>
            <h4>
              {num} {MASSE_LABELS[masse]}
            </h4>
            <table className="ef-etat ef5-note">
              <tbody>
                {lignes.map(([lib, v], i) => (
                  <tr key={lib} className={i === lignes.length - 1 ? "ef5-total" : undefined}>
                    <th scope="row">{lib}</th>
                    <td>{montant(v)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        );
      })}

      {details.map(({ num, titre, postes, ls, comptes }) => {
        const signe = signForPoste(postes[0]);
        const solde = (compte: string, ex: string) => signe * ls.filter((l) => l.compte === compte && l.exercice === ex).reduce((t, l) => t + l.solde, 0);
        return (
          <section key={titre} aria-label={`${num} ${titre}`}>
            <h4>
              {num} {titre}
            </h4>
            <table className="ef-etat ef5-note">
              <thead>
                <tr>
                  <th scope="col">Compte</th>
                  {exercices.map((x) => (
                    <th key={x} scope="col">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comptes.map((k) => (
                  <tr key={k}>
                    <th scope="row">
                      <span className="ef-compte">{k}</span> {ls.find((l) => l.compte === k && l.libelle)?.libelle ?? ""}
                    </th>
                    {exercices.map((x) => (
                      <td key={x}>{montant(solde(k, x))}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  {exercices.map((x) => (
                    <td key={x}>{montant(comptes.reduce((t, k) => t + solde(k, x), 0))}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </section>
        );
      })}

      <section aria-label="Impôt sur les sociétés et trésorerie">
        <h4>{numImpot} Impôt sur les sociétés</h4>
        <p>Le calcul de l'impôt sur les sociétés figure au tableau de détermination du résultat fiscal (TDRF).</p>
        <h4 className="ef5-espace">{numTresorerie} Trésorerie nette</h4>
        <table className="ef-etat ef5-note">
          <tbody>
            {[c.postes, c.avant].filter(Boolean).map((x) => (
              <tr key={x!.exercice}>
                <th scope="row">Liquidités à l'actif au 31 décembre {x!.exercice}</th>
                <td>{montant(x!.postes["actif.liquidites"] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {notesEx && (
        <NotesLibres
          lecture={c.lecture}
          blocs={notesEx.blocsLibres}
          onEnregistrer={(blocs) => n.saveNotesExercice(societeId, c.exercice, { texteOverride: notesEx.texteOverride, blocsLibres: blocs })}
        />
      )}
    </div>
  );
}

/* ---------- La fiche de la société ---------- */
function Fiche({ c, fiche }: { c: Cloture; fiche: FicheSociete }) {
  const saveFiche = useNotes((s) => s.saveFiche);
  const [f, setF] = useState(fiche);
  useEffect(() => setF(fiche), [fiche]);
  const societeId = c.societe?.id ?? "";
  const enregistrer = (suivante = f) => {
    const { societeId: _s, majLe: _m, ...data } = suivante;
    return saveFiche(societeId, data);
  };
  const texte = (k: "formeJuridique" | "statutFiscal", lib: string, ph: string) => (
    <label className="ef5-champ">
      <span>{lib}</span>
      {c.lecture ? <b>{f[k] || "–"}</b> : <input value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} onBlur={() => void enregistrer()} />}
    </label>
  );
  const nombre = (k: "capitalInitial" | "partsInitiales" | "valeurNominale", lib: string) => (
    <label className="ef5-champ">
      <span>{lib}</span>
      {c.lecture ? (
        <b>{f[k] ? f[k].toLocaleString("fr-FR") : "–"}</b>
      ) : (
        <input
          inputMode="decimal"
          defaultValue={f[k] ? String(f[k]).replace(".", ",") : ""}
          key={`${k}-${fiche.majLe}`}
          onBlur={(e) => {
            const v = lireMontant(e.target.value);
            if (v === null || v === f[k]) return;
            const suivante = { ...f, [k]: v };
            setF(suivante);
            void enregistrer(suivante);
          }}
        />
      )}
    </label>
  );
  const objet = (i: number, x: Partial<ObjetSocialBloc>) => setF({ ...f, objetSocial: f.objetSocial.map((b, j) => (j === i ? { ...b, ...x } : b)) });
  const associe = (i: number, x: Partial<Associe>) => setF({ ...f, associes: f.associes.map((a, j) => (j === i ? { ...a, ...x } : a)) });
  const retirer = <T,>(liste: T[], i: number, cle: "objetSocial" | "associes", nom: string) => {
    const avant = f;
    const suivante = { ...f, [cle]: liste.filter((_, j) => j !== i) };
    setF(suivante);
    void enregistrer(suivante).then(() =>
      toast.success(`${nom} retiré de la fiche`, { action: { label: "Annuler", onClick: () => (setF(avant), void enregistrer(avant)) } }),
    );
  };
  const totalValeur = f.associes.reduce((t, a) => t + a.valeurParts, 0);
  const totalParts = f.associes.reduce((t, a) => t + a.parts, 0);
  return (
    <>
      <section aria-label="Présentation de la société">
        <h4>1. Présentation de la société</h4>
        <div className="ef5-grille is-trois">
          <label className="ef5-champ">
            <span>Raison sociale</span>
            <b>{c.societe?.raisonSociale}</b>
          </label>
          <label className="ef5-champ">
            <span>RNE</span>
            <b>{c.societe?.rne || "Non renseigné"}</b>
          </label>
          {texte("formeJuridique", "Forme juridique", "SARL, SA…")}
          {texte("statutFiscal", "Statut fiscal", "Résidente, totalement exportatrice…")}
          <label className="ef5-champ">
            <span>Date de création</span>
            {c.lecture ? (
              <b>{f.dateCreation ? new Date(`${f.dateCreation}T00:00:00`).toLocaleDateString("fr-FR") : "–"}</b>
            ) : (
              <input type="date" value={f.dateCreation ?? ""} onChange={(e) => setF({ ...f, dateCreation: e.target.value || null })} onBlur={() => void enregistrer()} />
            )}
          </label>
          {nombre("capitalInitial", "Capital initial (DT)")}
          {nombre("partsInitiales", "Nombre de parts initiales")}
          {nombre("valeurNominale", "Valeur nominale d'une part (DT)")}
        </div>
      </section>

      <section aria-label="Objet social">
        <div className="ef5-note-libre">
          <span>Objet social</span>
          {!c.lecture && (
            <button type="button" className="efq-lien" onClick={() => setF({ ...f, objetSocial: [...f.objetSocial, { titre: "", texte: "" }] })}>
              <Plus aria-hidden="true" />
              Ajouter une rubrique
            </button>
          )}
        </div>
        {!f.objetSocial.length && <p className="efq-doux">Aucune rubrique.</p>}
        {f.objetSocial.map((b, i) =>
          c.lecture ? (
            <p key={i}>
              <b>{b.titre}</b> {b.texte}
            </p>
          ) : (
            <div key={i} className="ef5-bloc">
              <span className="ef5-libre">
                <input className="ef5-libelle is-titre" aria-label="Rubrique" placeholder="Rubrique (ex. Objet social)" value={b.titre} onChange={(e) => objet(i, { titre: e.target.value })} onBlur={() => void enregistrer()} />
                <button type="button" className="efq-menu__bouton" aria-label={`Supprimer la rubrique ${b.titre || i + 1}`} onClick={() => retirer(f.objetSocial, i, "objetSocial", "Rubrique")}>
                  <Trash2 aria-hidden="true" />
                </button>
              </span>
              <textarea className="ef5-texte" rows={3} aria-label={`Texte de la rubrique ${b.titre || i + 1}`} value={b.texte} onChange={(e) => objet(i, { texte: e.target.value })} onBlur={() => void enregistrer()} />
            </div>
          ),
        )}
      </section>

      <section aria-label="Structure du capital social">
        <div className="ef5-note-libre">
          <span>Structure du capital social</span>
          {!c.lecture && (
            <button type="button" className="efq-lien" onClick={() => setF({ ...f, associes: [...f.associes, { nom: "", valeurParts: 0, parts: 0 }] })}>
              <Plus aria-hidden="true" />
              Ajouter un associé
            </button>
          )}
        </div>
        {f.associes.length ? (
          <table className="ef-etat ef5-note">
            <thead>
              <tr>
                <th scope="col">Associé</th>
                <th scope="col">Valeur des parts (DT)</th>
                <th scope="col">Part</th>
                <th scope="col">Parts</th>
                {!c.lecture && (
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {f.associes.map((a, i) => (
                <tr key={i}>
                  <th scope="row">
                    {c.lecture ? a.nom : <input className="ef5-libelle" aria-label={`Nom de l'associé ${i + 1}`} value={a.nom} onChange={(e) => associe(i, { nom: e.target.value })} onBlur={() => void enregistrer()} />}
                  </th>
                  <td>
                    {c.lecture ? (
                      montant(a.valeurParts)
                    ) : (
                      <input
                        className="ef5-montant"
                        inputMode="decimal"
                        aria-label={`Valeur des parts de ${a.nom || `l'associé ${i + 1}`}`}
                        defaultValue={a.valeurParts ? String(a.valeurParts).replace(".", ",") : ""}
                        onBlur={(e) => {
                          const v = lireMontant(e.target.value);
                          if (v === null) return;
                          const suivante = { ...f, associes: f.associes.map((x, j) => (j === i ? { ...x, valeurParts: v } : x)) };
                          setF(suivante);
                          void enregistrer(suivante);
                        }}
                      />
                    )}
                  </td>
                  <td>{totalValeur > 0 ? `${((a.valeurParts / totalValeur) * 100).toFixed(2).replace(".", ",")} %` : "–"}</td>
                  <td>
                    {c.lecture ? (
                      a.parts
                    ) : (
                      <input
                        className="ef5-montant is-court"
                        inputMode="numeric"
                        aria-label={`Parts de ${a.nom || `l'associé ${i + 1}`}`}
                        defaultValue={a.parts || ""}
                        onBlur={(e) => {
                          const v = lireMontant(e.target.value);
                          if (v === null) return;
                          const suivante = { ...f, associes: f.associes.map((x, j) => (j === i ? { ...x, parts: v } : x)) };
                          setF(suivante);
                          void enregistrer(suivante);
                        }}
                      />
                    )}
                  </td>
                  {!c.lecture && (
                    <td className="ef5-actions">
                      <button type="button" className="efq-menu__bouton" aria-label={`Retirer ${a.nom || `l'associé ${i + 1}`}`} onClick={() => retirer(f.associes, i, "associes", a.nom || "Associé")}>
                        <Trash2 aria-hidden="true" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{montant(totalValeur)}</td>
                <td>100 %</td>
                <td>{totalParts}</td>
                {!c.lecture && <td />}
              </tr>
            </tfoot>
          </table>
        ) : (
          <p className="efq-doux">Aucun associé.</p>
        )}
      </section>
    </>
  );
}

/* ---------- Principes comptables ---------- */
function Principes({
  lecture,
  modele,
  perso,
  societe,
  exercice,
  onEnregistrer,
}: {
  lecture: boolean;
  modele: string;
  perso: string;
  societe: string;
  exercice: string;
  onEnregistrer: (texte: string) => Promise<unknown>;
}) {
  const duModele = substituteTokens(modele, societe, exercice);
  const affiche = perso || duModele;
  const [v, setV] = useState(affiche);
  useEffect(() => setV(affiche), [affiche]);
  return (
    <section aria-label="Principes comptables">
      <div className="ef5-note-libre">
        <span>2. Principes comptables</span>
        {perso && <small className="efq-ton is-bleu">Personnalisés pour {exercice}</small>}
        {perso && !lecture && (
          <button type="button" className="efq-lien" onClick={() => void onEnregistrer("").then(() => toast.success("Principes : retour au modèle du cabinet"))}>
            <RotateCcw aria-hidden="true" />
            Revenir au modèle du cabinet
          </button>
        )}
      </div>
      {lecture ? (
        <p className="ef5-paragraphes">{affiche}</p>
      ) : (
        <textarea
          className="ef5-texte"
          rows={6}
          aria-label="Principes comptables"
          value={v}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            const t = v.trim() === duModele.trim() ? "" : v;
            if (t !== perso) void onEnregistrer(t);
          }}
        />
      )}
    </section>
  );
}

/* ---------- Notes libres ---------- */
function NotesLibres({ lecture, blocs, onEnregistrer }: { lecture: boolean; blocs: BlocLibre[]; onEnregistrer: (b: BlocLibre[]) => Promise<unknown> }) {
  const [ls, setLs] = useState(blocs);
  useEffect(() => setLs(blocs), [blocs]);
  const maj = (i: number, x: Partial<BlocLibre>) => setLs(ls.map((b, j) => (j === i ? { ...b, ...x } : b)));
  const retirer = (i: number) => {
    const avant = ls;
    const suivantes = ls.filter((_, j) => j !== i);
    setLs(suivantes);
    void onEnregistrer(suivantes).then(() =>
      toast.success("Note supprimée", { action: { label: "Annuler", onClick: () => (setLs(avant), void onEnregistrer(avant)) } }),
    );
  };
  if (lecture && !ls.length) return null;
  return (
    <section aria-label="Notes complémentaires">
      <div className="ef5-note-libre">
        <span>Notes complémentaires</span>
        {!lecture && (
          <button type="button" className="efq-lien" onClick={() => setLs([...ls, { titre: "", texte: "" }])}>
            <Plus aria-hidden="true" />
            Ajouter une note
          </button>
        )}
      </div>
      {!ls.length && <Vide>Aucune note pour cet exercice. Ajoutez-en une si un événement le justifie : faits marquants, régularisation, restructuration.</Vide>}
      {ls.map((b, i) =>
        lecture ? (
          <p key={i}>
            <b>{b.titre}</b> {b.texte}
          </p>
        ) : (
          <div key={i} className="ef5-bloc">
            <span className="ef5-libre">
              <input className="ef5-libelle is-titre" aria-label={`Titre de la note ${i + 1}`} placeholder="Titre de la note" value={b.titre} onChange={(e) => maj(i, { titre: e.target.value })} onBlur={() => void onEnregistrer(ls)} />
              <button type="button" className="efq-menu__bouton" aria-label={`Supprimer la note ${b.titre || i + 1}`} onClick={() => retirer(i)}>
                <Trash2 aria-hidden="true" />
              </button>
            </span>
            <textarea className="ef5-texte" rows={4} aria-label={`Texte de la note ${b.titre || i + 1}`} value={b.texte} onChange={(e) => maj(i, { texte: e.target.value })} onBlur={() => void onEnregistrer(ls)} />
          </div>
        ),
      )}
    </section>
  );
}
