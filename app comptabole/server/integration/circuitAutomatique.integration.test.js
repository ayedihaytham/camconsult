import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/**
 * Circuit stock, fournisseurs, banque et ventes en devise (décision du 19/12/2026) : les ventes du stock rejoignent seules la fiche du
 * client, la fiche de l'année suivante se crée avec le report du solde, un client mal écrit se rattache une fois, les ventes sans
 * facture sont signalées, et la banque se rapproche seule quand c'est sûr (et se défait d'un clic).
 * Contre un vrai PostgreSQL jetable (TEST_DATABASE_URL), données synthétiques ; ignoré sans cette variable.
 */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : circuit automatique stock, fournisseurs, banque, devise", () => {
  let base, serveur, admin, societe;
  const vente = (client, n, date, montant, extra = {}) => ({
    societeId: societe, natureMarchandise: "Pièces",
    client, venteNumFacture: n, venteDate: date, venteDevise: "EUR", venteCours: 3.4,
    venteLignes: [{ designation: "PIECES", quantite: 10, prixUnitaire: montant / 10, montantDevise: montant, montantTnd: montant * 3.4 }],
    ...extra,
  });
  const fiches = async () => (await admin("GET", `/api/suivi-devise?societeId=${societe}`)).json;
  const ficheDe = async (client, exercice) => (await fiches()).find((f) => f.client === client && f.exercice === exercice);
  const complete = async (id) => (await admin("GET", `/api/suivi-devise/${id}`)).json;

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    societe = (await admin("POST", "/api/societes", { raisonSociale: "Société Circuit Auto", code: "CAU" })).json.id;
  });
  afterAll(async () => {
    await serveur?.arreter();
    await base?.supprimer();
  });

  it("une vente facturée rejoint seule la fiche du client (même devise, même année) ; retirée à la main, elle n'y revient pas", async () => {
    const fiche = (await admin("POST", "/api/suivi-devise", { societeId: societe, client: "AGRI MACHINES", exercice: "2026", devise: "EUR" })).json.id;
    const m = await admin("POST", "/api/stock/mouvements", vente("Agri Machines", "V-1", "2026-03-10", 1000));
    expect(m.status, m.texte).toBe(201);
    let f = await complete(fiche);
    expect(f.factures.map((x) => x.nFacture)).toEqual(["V-1"]);
    expect((await ficheDe("AGRI MACHINES", "2026")).stockAReprendre).toBe(0);

    // retirée à la main : elle redevient « à reprendre » et la lecture suivante ne la remet pas
    const sup = await admin("DELETE", `/api/suivi-devise/factures/${f.factures[0].id}`);
    expect(sup.status, sup.texte).toBe(200);
    expect((await ficheDe("AGRI MACHINES", "2026")).stockAReprendre).toBe(1);
    f = await complete(fiche);
    expect(f.factures).toHaveLength(0);
    // reprise manuelle : elle revient, et la mise à l'écart est levée
    expect((await admin("POST", `/api/suivi-devise/${fiche}/factures/depuis-stock`, { mouvementIds: [m.json.id] })).status).toBe(201);
    expect((await complete(fiche)).factures).toHaveLength(1);
  });

  it("première vente de l'année suivante : la fiche de l'année se crée avec le solde de l'année d'avant en report", async () => {
    await admin("POST", "/api/stock/mouvements", vente("Agri Machines", "V-2", "2027-01-15", 500));
    const nouvelle = await ficheDe("AGRI MACHINES", "2027");
    expect(nouvelle).toBeTruthy();
    // 2026 : 1 000 dus ; le report se retranche du solde (un client qui doit 1 000 donne -1 000), d'où 1 000 + 500 dus en 2027
    expect(nouvelle.soldeOuverture).toBe(-1000);
    expect(nouvelle.solde).toBe(1500);
    expect((await complete(nouvelle.id)).factures.map((x) => x.nFacture)).toEqual(["V-2"]);
  });

  it("deux fiches possibles : rien n'est rangé seul, la vente reste à reprendre", async () => {
    await admin("POST", "/api/suivi-devise", { societeId: societe, client: "TRACTO", exercice: "", devise: "EUR" });
    await admin("POST", "/api/suivi-devise", { societeId: societe, client: "TRACTO", exercice: "2026", devise: "EUR" });
    await admin("POST", "/api/stock/mouvements", vente("TRACTO", "V-3", "2026-05-02", 800));
    const liste = (await fiches()).filter((f) => f.client === "TRACTO");
    expect(liste.map((f) => f.nbFactures)).toEqual([0, 0]);
    expect(liste.every((f) => f.stockAReprendre === 1)).toBe(true);
  });

  it("client mal écrit : rattaché une fois à la fiche, ses ventes y vont, maintenant et ensuite", async () => {
    const fiche = (await admin("POST", "/api/suivi-devise", { societeId: societe, client: "MECANORD SARL", exercice: "2026", devise: "EUR" })).json.id;
    await admin("POST", "/api/stock/mouvements", vente("MECNORD", "V-4", "2026-06-01", 300));
    expect((await complete(fiche)).factures).toHaveLength(0);
    const clients = (await admin("GET", `/api/suivi-devise/stock-clients?societeId=${societe}`)).json;
    expect(clients.map((c) => c.client)).toContain("MECNORD");

    const r = await admin("POST", `/api/suivi-devise/${fiche}/rattacher`, { client: "Mecnord" });
    expect(r.status, r.texte).toBe(200);
    expect(r.json.reprises).toBe(1);
    await admin("POST", "/api/stock/mouvements", vente("MECNORD", "V-5", "2026-07-01", 200));
    expect((await complete(fiche)).factures.map((x) => x.nFacture)).toEqual(["V-4", "V-5"]);
    expect((await admin("GET", `/api/suivi-devise/stock-clients?societeId=${societe}`)).json.map((c) => c.client)).not.toContain("MECNORD");
  });

  it("vente sans n° de facture : signalée hors des fiches ; le n° saisi dans le stock, elle rejoint seule la fiche", async () => {
    const fiche = (await admin("POST", "/api/suivi-devise", { societeId: societe, client: "SAHEL TRADING", exercice: "2026", devise: "EUR" })).json.id;
    const m = (await admin("POST", "/api/stock/mouvements", vente("SAHEL TRADING", "", "2026-08-01", 400))).json;
    const sans = (await admin("GET", `/api/suivi-devise/stock-sans-facture?societeId=${societe}`)).json;
    expect(sans).toEqual([expect.objectContaining({ mouvementId: m.id, client: "SAHEL TRADING", devise: "EUR", montantTotal: 400, dateVente: "2026-08-01" })]);
    expect((await complete(fiche)).factures).toHaveLength(0);

    const p = await admin("PATCH", `/api/stock/mouvements/${m.id}`, { venteNumFacture: "V-6" });
    expect(p.status, p.texte).toBe(200);
    expect((await complete(fiche)).factures.map((x) => x.nFacture)).toEqual(["V-6"]);
    expect((await admin("GET", `/api/suivi-devise/stock-sans-facture?societeId=${societe}`)).json).toEqual([]);
  });

  it("banque → fournisseur : un paiement sûr devient un règlement « automatique » ; défait, il n'est plus refait ; un cas douteux reste à valider", async () => {
    const achat = (fournisseur, n, montant) => admin("POST", "/api/stock/mouvements", {
      societeId: societe, natureMarchandise: "Acier", fournisseur, achatNumFacture: n, achatDate: "2026-02-01", achatDevise: "EUR", achatCours: 3.3,
      achatLignes: [{ designation: "ACIER", quantite: 10, prixUnitaire: montant / 10, montantDevise: montant, montantTnd: montant * 3.3 }],
    });
    const f1 = (await achat("FONDERIE LORRAINE", "F-1", 10000)).json;
    await achat("SKF EXPORT", "F-2", 5000);
    await achat("SKF EXPORT", "F-3", 5000);
    const compte = (await admin("POST", "/api/banque/comptes", { societeId: societe, banque: "BIAT", devise: "EUR" })).json.comptes[0].id;
    const imp = await admin("POST", `/api/banque/comptes/${compte}/import`, {
      mouvements: [
        { dateOp: "2026-03-01", libelle: "VIR FONDERIE LORRAINE", debit: 10000, credit: 0, type: "paiement_fournisseur" },
        { dateOp: "2026-03-02", libelle: "VIR SKF EXPORT", debit: 5000, credit: 0, type: "paiement_fournisseur" },
      ],
    });
    expect(imp.status, imp.texte).toBe(200);
    const paiementSur = imp.json.mouvements.find((x) => x.libelle === "VIR FONDERIE LORRAINE");
    const paiementDouteux = imp.json.mouvements.find((x) => x.libelle === "VIR SKF EXPORT");
    expect(paiementSur).toMatchObject({ rapprocheAuto: true });
    expect(paiementSur.reglementId).toBeTruthy();
    // deux factures SKF de 5 000 : laquelle ? rien n'est fait seul
    expect(paiementDouteux).toMatchObject({ rapprocheAuto: false, reglementId: null });

    const etat = (await admin("GET", `/api/fournisseurs?societeId=${societe}`)).json;
    const reg = etat.reglements.find((r) => r.mouvementBancaireId === paiementSur.id);
    expect(reg).toMatchObject({ automatique: true, devise: "EUR", brut: 10000, affectations: [{ mouvementId: f1.id, montant: 10000 }] });

    const d = await admin("POST", `/api/banque/mouvements/${paiementSur.id}/defaire-auto`);
    expect(d.status, d.texte).toBe(200);
    expect(d.json.mouvements.find((x) => x.id === paiementSur.id)).toMatchObject({ rapprocheAuto: false, reglementId: null });
    // relu (banque puis fournisseurs) : le rapprochement défait n'est pas refait
    expect((await admin("GET", `/api/banque?societeId=${societe}`)).json.mouvements.find((x) => x.id === paiementSur.id).reglementId).toBeNull();
    expect((await admin("GET", `/api/fournisseurs?societeId=${societe}`)).json.reglements.some((r) => r.mouvementBancaireId === paiementSur.id)).toBe(false);
  });

  it("banque → client en devise : un encaissement sûr devient un règlement « automatique » de la fiche, réparti sur la facture", async () => {
    const fiche = (await admin("POST", "/api/suivi-devise", { societeId: societe, client: "OLIVIER EXPORT", exercice: "2026", devise: "EUR" })).json.id;
    await admin("POST", "/api/stock/mouvements", vente("OLIVIER EXPORT", "V-7", "2026-04-01", 7864));
    const facture = (await complete(fiche)).factures.find((x) => x.nFacture === "V-7");
    expect(facture).toBeTruthy();
    const compte = (await admin("POST", "/api/banque/comptes", { societeId: societe, banque: "STB", devise: "EUR" })).json.comptes.find((c) => c.banque === "STB").id;
    const imp = await admin("POST", `/api/banque/comptes/${compte}/import`, {
      mouvements: [{ dateOp: "2026-04-20", libelle: "VIR RECU OLIVIER EXPORT", debit: 0, credit: 7864, type: "encaissement_client" }],
    });
    expect(imp.json.mouvements.find((x) => x.libelle === "VIR RECU OLIVIER EXPORT")).toMatchObject({ rapprocheAuto: true, affecteClient: 7864 });
    const f = await complete(fiche);
    const reg = f.mouvements.find((x) => x.type === "reglement");
    expect(reg).toMatchObject({ automatique: true, montant: 7864, affectations: [{ factureId: facture.id, montant: 7864 }] });
    expect(f.solde).toBe(0);
  });
});
