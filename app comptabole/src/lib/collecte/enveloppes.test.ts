import { describe, expect, it } from "vitest";
import type { Collecte, CollecteFull, CollecteSection } from "@/types";
import { dateCourte, enveloppe, etatTableau, FILTRES_COLLECTES_VIDES, filtrerCollectes, nombreFiltresCollectes, rangerEnveloppes } from "./enveloppes";

const MAINTENANT = new Date(2026, 11, 10, 9);
const collecte = (p: Partial<Collecte>): Collecte => ({
  id: "c1",
  societeId: "s1",
  periode: "Novembre 2026",
  statut: "brouillon",
  onglets: ["virements_recus", "chiffre_affaires"],
  devise: "TND",
  echeance: null,
  derniereRelanceLe: null,
  relanceCadenceJours: 3,
  creeLe: "2026-11-02T00:00:00.000Z",
  majLe: "2026-11-02T00:00:00.000Z",
  transmisLe: null,
  valideLe: null,
  ...p,
});

describe("enveloppes des collectes", () => {
  it("met à examiner dès qu'un tableau est transmis, en disant ce qui reste chez le client", () => {
    const e = enveloppe(collecte({ tableauxTransmis: 2, tableauxDemandes: 4, tableauxValides: 1, piecesDemandees: 1 }), MAINTENANT);
    expect(e.phase).toBe("examiner");
    expect(e.feuillets).toEqual({ valides: 1, transmis: 2, reste: 1 });
    expect(e.phrase).toBe("2 tableaux transmis à examiner ; encore chez le client : 1 tableau et 1 pièce demandée.");
  });

  it("compte le retard d'une collecte chez le client", () => {
    const e = enveloppe(collecte({ echeance: "2026-12-05", tableauxDemandes: 3 }), MAINTENANT);
    expect(e).toMatchObject({ phase: "client", ton: "retard", retard: 5 });
    expect(e.phrase).toBe("En retard de 5 jours. Chez le client : 3 tableaux.");
  });

  it("ne dit « renvoyé » que pour des tableaux réellement renvoyés, pas sur le seul état de la collecte", () => {
    expect(enveloppe(collecte({ statut: "a_corriger" }), MAINTENANT).phrase).toBe("Rien n'est encore demandé au client.");
    expect(enveloppe(collecte({ statut: "a_corriger", tableauxDemandes: 3, tableauxACorriger: 1, piecesDemandees: 1 }), MAINTENANT).phrase).toBe(
      "1 tableau renvoyé pour correction ; chez le client aussi : 2 autres tableaux et 1 pièce demandée.",
    );
  });

  it("met à préparer une collecte dont rien n'est encore envoyé au client, et range validées et archivées ensemble", () => {
    expect(enveloppe(collecte({}), MAINTENANT)).toMatchObject({ phase: "preparer", ton: "preparer", phrase: "Rien n'est encore demandé au client." });
    expect(enveloppe(collecte({ piecesDemandees: 1 }), MAINTENANT).phase).toBe("client");
    expect(enveloppe(collecte({ tableauxDemandes: 1 }), MAINTENANT).phase).toBe("client");
    expect(enveloppe(collecte({ statut: "valide", valideLe: "2026-12-04T10:00:00Z" }), MAINTENANT).phrase).toBe("Tout est validé le 4 déc.");
    expect(enveloppe(collecte({ statut: "archive", tableauxTransmis: 1 }), MAINTENANT)).toMatchObject({ phase: "validee", ton: "archivee" });
  });

  it("range : les plus en retard d'abord chez le client, et cherche sans accents", () => {
    const r = rangerEnveloppes({
      collectes: [
        collecte({ id: "a", echeance: "2026-12-08", societeId: "s1", tableauxDemandes: 1 }),
        collecte({ id: "b", echeance: "2026-11-20", societeId: "s2", tableauxDemandes: 1 }),
        collecte({ id: "c", tableauxTransmis: 1, societeId: "s2" }),
        collecte({ id: "d", societeId: "s1" }),
      ],
      societes: [{ id: "s1", code: "ATL", raisonSociale: "Atlas" }, { id: "s2", code: "DJE", raisonSociale: "Djerba Évasion" }],
      recherche: "",
      maintenant: MAINTENANT,
    });
    expect(r.client.map((e) => e.collecte.id)).toEqual(["b", "a"]);
    expect(r.examiner.map((e) => e.collecte.id)).toEqual(["c"]);
    expect(r.preparer.map((e) => e.collecte.id)).toEqual(["d"]);
    const q = rangerEnveloppes({ collectes: [collecte({ societeId: "s2" })], societes: [{ id: "s2", code: "DJE", raisonSociale: "Djerba Évasion" }], recherche: "evasion", maintenant: MAINTENANT });
    expect(q.preparer).toHaveLength(1);
  });

  it("dit où en est un tableau, vu du cabinet", () => {
    const section = (onglet: string, p: Partial<CollecteSection>): CollecteSection => ({
      id: onglet, onglet, commentaire: "", recapStatut: "none", recuManuel: false, dateSuivi: null, totalSaisi: null, statut: "brouillon", transmisLe: null, valideLe: null, motifRenvoi: "", ...p,
    });
    const c = { statut: "brouillon", sections: [section("virements_recus", { recapStatut: "envoye" }), section("chiffre_affaires", { statut: "transmis" })] } as Pick<CollecteFull, "sections" | "statut">;
    expect(etatTableau(c, "virements_recus")).toBe("chez_client");
    expect(etatTableau(c, "chiffre_affaires")).toBe("transmis");
    expect(etatTableau(c, "etat_caisse")).toBe("pas_demande");
    expect(dateCourte("2026-12-05")).toBe("5 déc.");
  });
});

describe("filtres de la liste des collectes (app comptabole)", () => {
  const liste = [
    collecte({ id: "nov", periode: "Novembre 2026", echeance: "2026-12-05" }),
    collecte({ id: "dec", periode: "Décembre 2026", statut: "transmis", echeance: "2026-12-10", onglets: ["caisse"] }),
    collecte({ id: "oct", periode: "Octobre 2026", statut: "valide" }),
    collecte({ id: "arc", periode: "Octobre 2026", statut: "archive", echeance: "2026-12-20" }),
  ];
  const ids = (f: Partial<typeof FILTRES_COLLECTES_VIDES>) => filtrerCollectes(liste, { ...FILTRES_COLLECTES_VIDES, ...f }, MAINTENANT).map((c) => c.id);

  it("garde tout sans filtre, et filtre par mois de l'exercice, statut et tableau", () => {
    expect(ids({})).toEqual(["nov", "dec", "oct", "arc"]);
    expect(ids({ mois: "2026-10" })).toEqual(["oct", "arc"]);
    expect(ids({ statut: "archive" })).toEqual(["arc"]);
    expect(ids({ tableau: "caisse" })).toEqual(["dec"]);
  });

  it("filtre par échéance : en retard, aujourd'hui, à venir, sans échéance", () => {
    expect(ids({ echeance: "retard" })).toEqual(["nov"]);
    expect(ids({ echeance: "aujourdhui" })).toEqual(["dec"]);
    expect(ids({ echeance: "avenir" })).toEqual(["arc"]);
    expect(ids({ echeance: "sans" })).toEqual(["oct"]);
  });

  it("compte les filtres actifs, le mois compris", () => {
    expect(nombreFiltresCollectes(FILTRES_COLLECTES_VIDES)).toBe(0);
    expect(nombreFiltresCollectes({ mois: "2026-10", statut: "valide", echeance: "sans", tableau: "caisse" })).toBe(4);
  });
});
