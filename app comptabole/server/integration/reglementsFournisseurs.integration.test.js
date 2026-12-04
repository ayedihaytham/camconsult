import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { api, connecterAdmin, creerBaseJetable, demarrerServeur } from "./helpers.js";

/** Règlements fournisseurs : refus (dépassement, devise, doublon, retenue, double rapprochement, autre société), droits par rôle, règlements simultanés. PostgreSQL jetable requis. */
const actif = Boolean(process.env.TEST_DATABASE_URL);
vi.setConfig({ testTimeout: 120_000, hookTimeout: 90_000 });

describe.skipIf(!actif)("intégration PostgreSQL : règlements fournisseurs", () => {
  let base, serveur, admin, sql, sA, sB, collabA, collabB, clientA, delegueA, fact1, fact2, factB, cle, mb1, mb2;
  const jetonDe = (lien) => new URL(lien).searchParams.get("token");
  const MDP = "Mdp-Reglements-Test-77!";

  async function compte(nom, corps) {
    const n = Math.random().toString(36).slice(2, 8);
    const identifiant = `${nom.toLowerCase()}.${n}`;
    const cree = await admin("POST", "/api/employes", { nom, prenom: "Test", identifiant, email: `${identifiant}@example.test`, statut: "actif", ...corps });
    expect(cree.status, cree.texte).toBe(201);
    await api(serveur.base)("POST", "/api/auth/activate", { token: jetonDe(cree.json.lienAcces), motDePasse: MDP });
    const c = await api(serveur.base)("POST", "/api/auth/login", { identifiant, motDePasse: MDP });
    return api(serveur.base, c.json.token);
  }
  const achat = (societeId, num, montant, extra = {}) =>
    admin("POST", "/api/stock/mouvements", {
      societeId, natureMarchandise: "Marchandise", fournisseur: "Fournisseur Test", achatDate: "2026-09-01", achatNumFacture: num, achatDevise: "EUR",
      achatLignes: [{ designation: "A", quantite: 1, prixUnitaire: montant, montantDevise: montant, montantTnd: montant * 3, unite: "kg" }], ...extra,
    });
  const reglement = (qui, societeId, affectations, extra = {}) =>
    qui("POST", "/api/fournisseurs/reglements", { societeId, fournisseurCle: cle, dateReglement: "2026-09-10", mode: "virement", reference: "VIR-1", devise: "EUR", cours: 3, affectations, ...extra });
  const aff = (mouvementId, montant) => ({ mouvementId, montant });

  beforeAll(async () => {
    base = await creerBaseJetable();
    serveur = await demarrerServeur(base.url);
    admin = await connecterAdmin(serveur.base);
    sql = await base.client();
    sA = (await admin("POST", "/api/societes", { raisonSociale: "Société A", code: "RA" })).json.id;
    sB = (await admin("POST", "/api/societes", { raisonSociale: "Société B", code: "RB" })).json.id;
    collabA = await compte("CollabA", { role: "collaborateur", type: "Comptable", societesAssignees: [sA] });
    collabB = await compte("CollabB", { role: "collaborateur", type: "Comptable", societesAssignees: [sB] });
    clientA = await compte("ClientA", { role: "societe_employe", societeId: sA, delegue: false });
    delegueA = await compte("DelegueA", { role: "societe_employe", societeId: sA, delegue: true });
    fact1 = (await achat(sA, "F-100", 1000)).json.id;
    fact2 = (await achat(sA, "F-200", 500)).json.id;
    factB = (await achat(sB, "FB-1", 800)).json.id;
    const etat = await admin("GET", `/api/fournisseurs?societeId=${sA}`);
    cle = etat.json.factures[0].fournisseurCle;
    const compteBanque = (await sql.query("insert into comptes_bancaires (societe_id, banque, devise) values ($1,'Banque','EUR') returning id", [sA])).rows[0].id;
    const mouv = async () => (await sql.query("insert into mouvements_bancaires (societe_id, compte_id, date_op, debit) values ($1,$2,'2026-09-10',100) returning id", [sA, compteBanque])).rows[0].id;
    mb1 = await mouv();
    mb2 = await mouv();
  });
  afterAll(async () => {
    await sql?.end();
    await serveur?.arreter();
    await base?.supprimer?.();
  });

  it("règlement valide : accepté, puis visible dans l'état (brut, retenue, viré)", async () => {
    const r = await reglement(admin, sA, [aff(fact1, 400)], { rsMontant: 40, reference: "OK-1" });
    expect(r.status, r.texte).toBe(200);
    const reg = r.json.reglements.find((x) => x.reference === "OK-1");
    expect(reg).toMatchObject({ brut: 400, rsMontant: 40, vire: 360 });
  });

  it("refus (400, message clair) : dépassement, devise, doublon de facture, retenue trop forte, facture d'une autre société", async () => {
    const cas = [
      ["dépasse", reglement(admin, sA, [aff(fact1, 700)], { reference: "R-DEP" }), /dépasse le solde de la facture F-100/],
      ["devise", reglement(admin, sA, [aff(fact1, 10)], { devise: "USD", reference: "R-DEV" }), /est en EUR, pas en USD/],
      ["doublon", reglement(admin, sA, [aff(fact1, 10), aff(fact1, 10)], { reference: "R-DBL" }), /choisie deux fois/],
      ["retenue", reglement(admin, sA, [aff(fact1, 50)], { rsMontant: 60, reference: "R-RS" }), /retenue à la source dépasse/],
      ["autre société", reglement(admin, sA, [aff(factB, 10)], { reference: "R-XS" }), /introuvable pour cette société/],
      ["aucune facture", reglement(admin, sA, [], { reference: "R-VIDE" }), /au moins une facture/],
      ["montant nul", reglement(admin, sA, [aff(fact1, 0)], { reference: "R-ZERO" }), /Montant affecté invalide/],
      ["montant négatif", reglement(admin, sA, [aff(fact1, -5)], { reference: "R-NEG" }), /Montant affecté invalide/],
    ];
    for (const [nom, promesse, motif] of cas) {
      const r = await promesse;
      expect(r.status, nom).toBe(400);
      expect(r.json.error, nom).toMatch(motif);
    }
  });

  it("double rapprochement bancaire refusé ; un même mouvement ne paie qu'un règlement", async () => {
    expect((await reglement(admin, sA, [aff(fact2, 100)], { reference: "RB-1", mouvementBancaireId: mb1 })).status).toBe(200);
    const deuxieme = await reglement(admin, sA, [aff(fact2, 100)], { reference: "RB-2", mouvementBancaireId: mb1 });
    expect(deuxieme.status).toBe(400);
    expect(deuxieme.json.error).toMatch(/déjà rapproché/);
    expect((await reglement(admin, sA, [aff(fact2, 100)], { reference: "RB-3", mouvementBancaireId: mb2 })).status).toBe(200);
  });

  it("valeurs illisibles : refus 400, jamais 500 (date, nombres non finis, mode inconnu)", async () => {
    const mauvais = [
      reglement(admin, sA, [aff(fact2, 10)], { dateReglement: "pas-une-date" }),
      reglement(admin, sA, [aff(fact2, "1e999")]),
      reglement(admin, sA, [aff(fact2, 10)], { cours: "1e999" }),
      reglement(admin, sA, [aff(fact2, 10)], { mode: "bitcoin" }),
      reglement(admin, sA, [aff("abc", 10)]),
    ];
    const codes = (await Promise.all(mauvais)).map((r) => r.status);
    expect(codes).toEqual([400, 400, 400, 400, 400]);
  });

  it("règlements simultanés sur la même facture : le solde n'est jamais dépassé", async () => {
    const f = (await achat(sA, "F-PAR", 100)).json.id;
    const rs = await Promise.all(Array.from({ length: 5 }, (_, i) => reglement(admin, sA, [aff(f, 40)], { reference: `PAR-${i}` })));
    const ok = rs.filter((r) => r.status === 200).length;
    expect(ok).toBe(2); // 2 × 40 = 80 ≤ 100 ; un troisième ferait 120
    const total = Number((await sql.query("select coalesce(sum(montant),0) as t from fournisseur_affectations where mouvement_id = $1", [f])).rows[0].t);
    expect(total).toBeLessThanOrEqual(100);
  });

  it("droits : le collaborateur de la société écrit, pas celui d'une autre société, pas le client ; sans jeton 401", async () => {
    expect((await reglement(collabA, sA, [aff(fact2, 10)], { reference: "C-A" })).status).toBe(200);
    expect((await reglement(collabB, sA, [aff(fact2, 10)], { reference: "C-B" })).status).toBe(403);
    expect((await reglement(clientA, sA, [aff(fact2, 10)], { reference: "C-CL" })).status).toBe(403);
    expect((await reglement(api(serveur.base), sA, [aff(fact2, 10)])).status).toBe(401);
    expect((await collabB("GET", `/api/fournisseurs?societeId=${sA}`)).status).toBe(403);
    // Lecture seule pour le responsable ou le délégué de la société (mêmes accès, voir docs/permissions.md) ; aucune écriture.
    expect((await clientA("GET", `/api/fournisseurs?societeId=${sA}`)).status).toBe(200);
    expect((await delegueA("GET", `/api/fournisseurs?societeId=${sA}`)).status).toBe(200);
    expect((await reglement(delegueA, sA, [aff(fact2, 10)], { reference: "C-DEL" })).status).toBe(403);
  });

  it("modification et suppression : mêmes refus et mêmes droits ; l'ajustement ne se compte pas deux fois", async () => {
    const r = await reglement(admin, sA, [aff(fact1, 100)], { reference: "MOD-1" });
    const id = r.json.reglements.find((x) => x.reference === "MOD-1").id;
    // modifier vers un montant encore valide : accepté (le règlement ne se compte pas lui-même)
    const patch = (qui, corps) => qui("PATCH", `/api/fournisseurs/reglements/${id}`, { fournisseurCle: cle, devise: "EUR", mode: "virement", affectations: [aff(fact1, 100)], ...corps });
    expect((await patch(admin, { affectations: [aff(fact1, 150)] })).status).toBe(200);
    expect((await patch(admin, { affectations: [aff(fact1, 5000)] })).status).toBe(400);
    expect((await patch(collabB, {})).status).toBe(403);
    expect((await patch(clientA, {})).status).toBe(403);
    expect((await collabB("DELETE", `/api/fournisseurs/reglements/${id}`)).status).toBe(403);
    expect((await clientA("DELETE", `/api/fournisseurs/reglements/${id}`)).status).toBe(403);
    expect((await admin("DELETE", `/api/fournisseurs/reglements/${id}`)).status).toBe(200);
    expect((await admin("DELETE", `/api/fournisseurs/reglements/${id}`)).status).toBe(404);
  });
});
