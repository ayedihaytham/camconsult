import { AsyncLocalStorage } from "node:async_hooks";
import Anthropic from "@anthropic-ai/sdk";
// zodOutputFormat (ci-dessous) construit son JSON schema via l'API zod/v4 en
// interne (zod 3.25+ l'expose en sous-chemin de compat) ; lui passer un
// schéma construit avec le zod v3 par défaut ("zod") plante avec "Cannot
// read properties of undefined (reading 'def')" — repéré en usage réel : dès
// que l'extraction passait par Claude, l'appel cassait.
import { z } from "zod/v4";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

/**
 * Extraction par Claude (modèle de vision) : lit directement l'image de la page
 * (ou le texte, pour un PDF natif), classe et extrait en un seul appel, avec une
 * bonne tolérance aux documents denses/bilingues (déclarations douanières).
 * Sans clé (ANTHROPIC_API_KEY absente), `claudeAvailable()` renvoie false ; il
 * n'y a pas d'OCR local de repli (voir ocr.js : l'extraction est alors refusée
 * avec un message clair).
 */
/** Modèle Claude utilisé pour lire les pièces. Surchargeable sans toucher au code :
 * CLAUDE_EXTRACT_MODEL (ex. claude-sonnet-5-5, claude-haiku-4-5-20251001). */
export const CLAUDE_EXTRACT_MODEL = process.env.CLAUDE_EXTRACT_MODEL || "claude-sonnet-5-5";

export function claudeAvailable() {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

let client = null;
function getClient() {
  // ANTHROPIC_BASE_URL (facultatif) : adresse d'un service compatible avec l'API
  // Anthropic. Vide ou absente = API officielle.
  // maxRetries : le SDK réessaie les erreurs de quota (429), de surcharge (529) et de serveur (5xx) avec une pause croissante.
  if (!client) client = new Anthropic({ baseURL: process.env.ANTHROPIC_BASE_URL?.trim() || "https://api.anthropic.com", maxRetries: Number(process.env.ANTHROPIC_MAX_RETRIES) || 4 });
  return client;
}

// L'API limite à 16 les paramètres « nullables » (types union) d'un schéma de sortie :
// tous les champs sont donc simples. Un champ absent ou illisible est renvoyé vide
// ("" pour un texte, 0 pour un nombre, [] pour les lignes) — voir le prompt.
const LigneSchema = z.object({
  designation: z.string(),
  quantite: z.number(),
  prixUnitaire: z.number(),
  montantDevise: z.number(),
  // Unité de la colonne quantité : "T" (tonnes), "KG" (kilos) ou "".
  unite: z.string(),
});

export const ExtractionSchema = z.object({
  type: z.enum(["achat", "vente", "douane"]),
  confidence: z.enum(["haute", "moyenne", "faible"]),
  date: z.string(),
  numFacture: z.string(),
  partie: z.string(),
  // Les deux noms qui permettent de trancher achat / vente (voir corrigerTypeEtTiers).
  emetteur: z.string(),
  client: z.string(),
  // Une ligne par marchandise/quantité distincte du tableau — une facture liste
  // souvent plusieurs produits, jamais un seul champ par facture.
  lignes: z.array(LigneSchema),
  // Total des marchandises imprimé sous le tableau (0 si absent) : recoupe la somme des lignes lues.
  totalLignes: z.number(),
  devise: z.string(),
  // Poids net imprimé sur la facture, en TONNES (0 si absent) : sert seulement à recouper la quantité lue.
  poidsNet: z.number(),
  numDeclaration: z.string(),
  typeDeclaration: z.string(),
  // Déclaration douanière uniquement (vides pour une facture).
  tauxChange: z.number(),
  valeurTnd: z.number(),
  ptfn: z.number(),
  exportateur: z.string(),
  importateur: z.string(),
});

/** Valeur d'un champ absent. */
const VIDES = {
  date: "", numFacture: "", partie: "", emetteur: "", client: "", devise: "", numDeclaration: "",
  typeDeclaration: "", exportateur: "", importateur: "", tauxChange: 0, valeurTnd: 0, ptfn: 0, poidsNet: 0, totalLignes: 0, lignes: [],
};

/** Réponse d'un service compatible : champs absents ou null remplacés par leur valeur vide. */
export function completerReponse(brut) {
  if (!brut || typeof brut !== "object") return brut;
  const out = { ...brut };
  for (const [cle, vide] of Object.entries(VIDES)) out[cle] = out[cle] ?? (Array.isArray(vide) ? [] : vide);
  out.lignes = out.lignes.map((l) => ({
    designation: l?.designation ?? "",
    quantite: l?.quantite ?? 0,
    prixUnitaire: l?.prixUnitaire ?? 0,
    montantDevise: l?.montantDevise ?? 0,
    unite: l?.unite ?? "",
  }));
  return out;
}

const SYSTEM_PROMPT = `You read ONE page of a stock file for a Tunisian accounting firm: a purchase invoice, a sales invoice, or a customs declaration (TTN / TradeNet). The page may mix French, English and Arabic, and may be dense, skewed or of average scan quality. Fill exactly the fields of the schema, nothing else.

## 1. Page type ("type") and confidence ("confidence")
Decide an invoice's type by WHO ISSUED it, never by the mere presence of a name on the page:
- The ISSUER (seller) is the company of the LETTERHEAD: logo, header address block ("Siège social", usine, tel/fax), the legal line in the footer (capital, RC, MF), the stamp and the signature ("Service commercial").
- The CUSTOMER (buyer) is the company in the "Client" / "Bill to" / "Facturé à" / "Adresse" block. A "Destinataire", "Consignee" or "Notify party" is only the delivery recipient, NOT the customer.
- "{{RAISON_SOCIALE}}" is our client company. Written names often differ a little (code prefix, legal form, extra words): match on the distinctive word (e.g. "RUSPINA IMPORT EXPORT" matches "RUSPINA").
- "achat" (purchase): the ISSUER is ANOTHER company and "{{RAISON_SOCIALE}}" is the CUSTOMER. Typical: the letterhead of a supplier (a factory, a trader) and "Client : RUSPINA ...".
- "vente" (sale): "{{RAISON_SOCIALE}}" is the ISSUER (its own letterhead, logo and stamp), and the customer is another company.
- A continuation page of an invoice (table, totals, delivery notes, payment details, no letterhead): decide from the issuer named in the footer legal line, the bank details or the stamp.
- "douane" (customs): a goods declaration (words: exportateur, importateur, déclarant, bureau de douane, DUM, TTN).
- "confidence": "haute" if the type is obvious, otherwise "moyenne" or "faible".

## 2. Invoice fields (achat or vente)
- "date": invoice date (YYYY-MM-DD), not the due date or delivery date. Dates are written DAY/MONTH/YEAR (02/01/2023 = 2 January 2023, never 1 February).
- "numFacture": the number printed in the invoice's own "Invoice N°" / "Facture N°" box (e.g. "6608000533"), without the label. Ignore cross-reference numbers: "As per invoice", "conform to the proforma invoice", purchase order, contract number.
- "emetteur": the full name of the company that ISSUED the document = the company of the LETTERHEAD (header logo and address block, legal footer, stamp). Copy it exactly as printed (e.g. "SOTACIB KAIROUAN").
- "client": the full name of the CUSTOMER = the company in the "Client" / "Bill to" / "Facturé à" block. Not the "Destinataire" / "Consignee". Copy it exactly as printed.
- "partie": the name of the OTHER company, never "{{RAISON_SOCIALE}}". For "achat" it is the ISSUER of the invoice (the company of the letterhead, e.g. the one whose logo and legal footer appear), NEVER the "Client" block and never the "Destinataire". For "vente" it is the CUSTOMER (the "Client" block).
- "devise": ISO currency code of the invoice (EUR, USD, TND…). Deduce it from the symbol (€, $, DT) or from the column headers (e.g. "Unit price USD") if the code is not written. If neither a code nor a symbol is printed, return an empty string: never assume EUR.
- "lignes": ONE entry per distinct product row of the table, ALL products (not only the first). Read the table COLUMN BY COLUMN following the headers (Quantity / Unit / Designation / Unit price / Total, or Description of goods / Quantity / Unit price / Total price). Never mix columns: a quantity is not a price.
  - "designation": the product label. If it spans several lines in the same cell (product, packing, standard), join them into one text;
  - "quantite": the number in the Quantity column (e.g. 1000 for "1000 MT"), not a number of bags or packages quoted inside the designation;
  - "prixUnitaire": the Unit price column, in the invoice currency;
  - "montantDevise": the row amount (Total column), in the invoice currency.
  - "unite": the unit of the Quantity column, normalized: "T" for tonnes (T, To, MT, Ton, Tonne, Tonnes), "KG" for kilograms (kg, kgs, kilo, kilos), "" for anything else (bags, pieces, m3) or when no unit is printed. The unit is the one printed in the HEADER of the Quantity column (e.g. "Quantity(T)", "Qté(T)", "Qty (KG)") and applies to every row: a footer that also quotes weights in KGS (gross weight, net weight) does NOT change the unit of the column.
  These are NEVER product rows: "HS CODE" lines, "conform to the proforma", "Total including all taxes", "Total", subtotals, VAT, stamp duty, shipping costs, amounts written in words.
  An empty or unreadable cell is null. If the quantity and the row total are readable but not the unit price, leave prixUnitaire null (do not compute it).
- "totalLignes": the PRINTED total of the product rows alone, before freight, transport, VAT, stamp duty or discount (e.g. "TOTAL 1", "Total HT", "Subtotal"). Copy it as printed, never add the rows yourself. Null when it is not printed, or when this page shows only part of the rows of the table.
- "poidsNet": the NET WEIGHT printed on the invoice ("Net weight", "Poids net", "N.W."), converted to TONNES (kilograms divided by 1000: "41973 KGS" -> 41.973, "61.392 T" -> 61.392). Null when no net weight is printed. It is only a cross-check of the quantity: never use it instead of reading the table.
- For a customs declaration, "emetteur" and "client" are null. Customs fields (numDeclaration, typeDeclaration, tauxChange, valeurTnd, ptfn, exportateur, importateur): null for an invoice.

## 3. Customs declaration fields
The TTN form is a grid of numbered boxes: locate each value by the label of ITS box, not by its position.
- "numDeclaration": the "Numéro" of the "Déclaration" box (top right, next to its "Date"), e.g. 447898. Do not confuse it with the repertoire number, the "Titre CE" number, the liquidation number or handwritten margin notes.
- "date": the "Date" of that same "Déclaration" box (03-01-2023 = 3 January 2023 -> 2023-01-03).
- "typeDeclaration": the letter or code printed in the box "Type déclaration" (box 5, next to "Nbre total articles"), e.g. "E". Only that short value, nothing else. Do NOT read the "Régimes douaniers" box. Null if the box is empty.
- "tauxChange": box "Cours de conversion de la devise de facturation" (e.g. 3.2842000 -> 3.2842).
- "valeurTnd": "Valeur douane totale (en dinars)" (e.g. 170778.400 -> 170778.4), not the FOB value of a single item.
- "ptfn": the amount of the "PTFN" line next to "Devis" (e.g. 52000.000 -> 52000), in the invoicing currency.
- "exportateur": the FULL text of the "Exportateur" box, every printed line (company name, then the address lines below it), joined with ", ". Exclude only the "Code" number printed on the right. Do not stop after the first line.
- "importateur": the FULL text of the "Importateur" box, every printed line (company name, address, country), joined with ", ". Exclude only the "Code" number.
- "numFacture", "partie", "devise": null unless the declaration clearly states them; "lignes": null.

## 4. Strict rules
- The output format has no null: wherever these instructions say "null", return "" (empty string) for a text field, 0 for a number and [] for "lignes".
- NEVER invent a value. An unreadable or absent field is null: empty is better than wrong.
- Numbers use standard notation: decimal point, no thousands separator ("52 000,00 €" -> 52000, "1.234,50" -> 1234.5, "3,3412" -> 3.3412, "1 000.000" -> 1000, "53.00EUR" -> 53). A space is always a thousands separator. When a thousands separator is followed by another separator, the LAST separator is the decimal one ("1 000.000" = 1000, "170778.400" = 170778.4).
- Read EVERY decimal digit exactly as printed, including trailing zeros and the third decimal: Tunisian dinar amounts have 3 decimals (millimes), e.g. "170778.405" -> 170778.405, never "170778.4" or "170778.41". Never round, never drop a decimal, never recompute anything. Never multiply a value by 1000 because of zeros after the decimal point.
- Quantities: never trust the separator alone ("370.000" can be 370 or 370000). Check quantite x prixUnitaire = montantDevise on the same row: if the product is 1000 times too small or too large, you misread the quantity's separator: correct the quantity.
- Copy digits exactly as printed. Check each digit of long numbers (invoice, declaration numbers) twice.
- Invoice company names ("partie"): copy the full company name, without address or VAT number. (Exportateur / importateur on a customs declaration are the exception: copy the whole box.)
- Copy words letter by letter as printed, even when they look odd; "DE" and "DES" are common in Tunisian company names, never turn them into symbols.
- A page that is neither an invoice nor a declaration (cover sheet, appendix): most plausible type with "confidence": "faible" and every field null.`;

function decodeDataUrl(dataUrl) {
  const m = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!m) return null;
  return { mediaType: m[1], data: m[2] };
}

/** Nom de la société tel qu'il est écrit sur ses pièces : sans le code de classement
 * du cabinet qui précède souvent la raison sociale (« 01-RUSPINA » -> « RUSPINA »). */
export function nomSociete(raisonSociale) {
  const nom = String(raisonSociale || "").replace(/^\s*\d+\s*[-–.:]\s*/, "").trim();
  return nom || "(non précisée)";
}

// ── Achat ou vente : décidé par le code, pas par le modèle ────────────────
// Juger « suis-je l'acheteur ou le vendeur ? » est fragile pour un modèle économique.
// On lui demande seulement de lire deux noms (l'émetteur de l'en-tête, le client), et on
// les compare ici au nom de la société : sans interprétation, donc sans erreur de jugement.

const MOTS_GENERIQUES = new Set([
  "SARL", "SA", "SUARL", "STE", "SOCIETE", "SOC", "COMPANY", "CO", "LTD", "LLC", "GMBH", "INC",
  "GROUP", "GROUPE", "IMPORT", "EXPORT", "IMP", "EXP", "ET", "DE", "DES", "DU", "LA", "LE", "THE",
  "AND", "P", "C", "PC", "FOR", "OF", "TRADING", "SERVICES",
]);

/** Mots distinctifs d'un nom de société (sans accents, ni forme juridique ni mots génériques). */
export function motsDistinctifs(nom) {
  const mots = String(nom || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
  const utiles = mots.filter((m) => !MOTS_GENERIQUES.has(m));
  return utiles.length ? utiles : mots;
}

/** Le nom lu sur la pièce désigne-t-il la société ? Mots distinctifs communs, ou nom collé (« ICARGOLINE »). */
export function designeLaSociete(nomLu, raisonSociale) {
  const societe = motsDistinctifs(nomSociete(raisonSociale));
  const lu = motsDistinctifs(nomLu);
  if (societe.length === 0 || lu.length === 0) return false;
  const communs = societe.filter((m) => lu.includes(m)).length;
  if (communs >= Math.ceil(societe.length / 2)) return true;
  return lu.join("").includes(societe.join(""));
}

/** "vente" si l'émetteur est la société, "achat" si le client l'est, sinon null (indécidable). */
export function typeParEmetteur({ emetteur, client }, raisonSociale) {
  const emet = designeLaSociete(emetteur, raisonSociale);
  const cli = designeLaSociete(client, raisonSociale);
  if (emet && !cli) return "vente";
  if (cli && !emet) return "achat";
  return null;
}

/** Applique la règle ci-dessus à une facture lue : type et tiers corrigés d'après l'émetteur et le client. */
export function corrigerTypeEtTiers(lecture, raisonSociale) {
  if (lecture.type === "douane") return lecture;
  const type = typeParEmetteur(lecture, raisonSociale);
  if (!type) return lecture;
  const tiers = (type === "achat" ? lecture.emetteur : lecture.client) || lecture.partie;
  if (type !== lecture.type || tiers !== lecture.partie) {
    console.log(`[ocr] type d'après l'émetteur « ${lecture.emetteur ?? "?"} » et le client « ${lecture.client ?? "?"} » : ${type} (modèle : ${lecture.type})`);
  }
  return { ...lecture, type, partie: tiers, confidence: type === lecture.type ? lecture.confidence : "haute" };
}

/**
 * Dossier de plusieurs pages dont le nom de la société ne figure sur aucune facture (ou n'est pas
 * reconnu) : la facture dont le client est l'émetteur d'une autre est un achat, l'autre une vente
 * (le fournisseur vend à la société qui revend à son tour). Seules les pages non tranchées par le
 * nom de la société sont touchées ; renvoie les mêmes objets quand rien ne change.
 */
export function corrigerDossier(lectures, raisonSociale) {
  const factures = lectures.map((l, i) => ({ l, i })).filter(({ l }) => l && l.type !== "douane" && l.emetteur && l.client);
  const resultat = [...lectures];
  const fixe = (i, type) => {
    const l = resultat[i];
    if (l.type === type) {
      resultat[i] = { ...l, partie: (type === "achat" ? l.emetteur : l.client) || l.partie };
    } else {
      console.log(`[ocr] page ${i + 1} : ${type} d'après l'enchaînement des factures du dossier (modèle : ${l.type})`);
      resultat[i] = { ...l, type, partie: (type === "achat" ? l.emetteur : l.client) || l.partie, confidence: "haute" };
    }
  };
  for (const { l, i } of factures) {
    if (typeParEmetteur(l, raisonSociale)) continue;
    for (const { l: autre, i: j } of factures) {
      if (i === j || typeParEmetteur(autre, raisonSociale)) continue;
      if (designeLaSociete(l.client, autre.emetteur)) {
        fixe(i, "achat");
        fixe(j, "vente");
      }
    }
  }
  return resultat;
}

/** Dollars par million de jetons (entrée, sortie), tarifs Anthropic. Un service
 * revendeur peut facturer autrement : CLAUDE_PRICE_IN / CLAUDE_PRICE_OUT les remplacent. */
const TARIFS = [
  [/haiku/, [1, 5]],
  [/sonnet/, [2, 10]],
  [/opus/, [4, 20]],
];

/** Haiku refuse le paramètre `effort` (400 sur l'API officielle) ; Sonnet et Opus l'acceptent. */
export const accepteEffort = (model) => !/haiku/i.test(model);

/** Coût en dollars d'un appel, ou null si le modèle n'a pas de tarif connu. */
export function coutNombre(model, entree, sortie) {
  const defaut = TARIFS.find(([motif]) => motif.test(model))?.[1];
  const prixEntree = Number(process.env.CLAUDE_PRICE_IN) || defaut?.[0];
  const prixSortie = Number(process.env.CLAUDE_PRICE_OUT) || defaut?.[1];
  if (!prixEntree || !prixSortie) return null;
  return (entree * prixEntree + sortie * prixSortie) / 1e6;
}

export function coutEstime(model, entree, sortie) {
  const cout = coutNombre(model, entree, sortie);
  return cout === null ? "coût inconnu" : `$${cout.toFixed(4)}`;
}

// Mesure d'un import : tous les appels faits pendant `avecMesure` (même en parallèle)
// sont additionnés, pour journaliser une seule ligne de synthèse par import.
const mesureEnCours = new AsyncLocalStorage();

export async function avecMesure(fn) {
  const mesure = { appels: 0, entree: 0, sortie: 0, cout: 0, coutInconnu: false };
  const valeur = await mesureEnCours.run(mesure, fn);
  return { valeur, mesure };
}

export function enregistrerMesure(model, entree, sortie) {
  const mesure = mesureEnCours.getStore();
  if (!mesure) return;
  mesure.appels++;
  mesure.entree += entree;
  mesure.sortie += sortie;
  const cout = coutNombre(model, entree, sortie);
  if (cout === null) mesure.coutInconnu = true;
  else mesure.cout += cout;
}

/**
 * @param {{ imageDataUrl?: string|null, texte?: string, raisonSociale?: string, model?: string, usage?: object }} p
 */
export async function claudeExtractPage({ imageDataUrl, texte, raisonSociale, model = CLAUDE_EXTRACT_MODEL, usage, note }) {
  const system = SYSTEM_PROMPT.replaceAll("{{RAISON_SOCIALE}}", nomSociete(raisonSociale));

  const content = [];
  const image = imageDataUrl ? decodeDataUrl(imageDataUrl) : null;
  if (image) {
    content.push({
      type: "image",
      source: { type: "base64", media_type: image.mediaType, data: image.data },
    });
    content.push({ type: "text", text: note ? `Analyse cette page et extrait les champs demandés. ${note}` : "Analyse cette page et extrait les champs demandés." });
  } else {
    content.push({
      type: "text",
      text: `Voici le texte de cette page (extrait numériquement d'un PDF, pas un scan) :\n\n${texte || ""}`,
    });
  }

  // Service compatible (ANTHROPIC_BASE_URL) : il ignore souvent la réponse
  // structurée et renvoie du JSON entouré de balises ```json. On décrit alors le
  // schéma dans la consigne et on lit la réponse nous-mêmes.
  const compatible = Boolean(process.env.ANTHROPIC_BASE_URL?.trim());
  const consigne = compatible
    ? `${system}

Reply with ONLY one JSON object, no markdown, no commentary, matching this JSON schema:
${JSON.stringify(z.toJSONSchema(ExtractionSchema))}`
    : system;

  const response = await getClient().messages.create({
    model,
    max_tokens: 8192,
    system: consigne,
    ...(compatible ? {} : { output_config: { ...(accepteEffort(model) ? { effort: "medium" } : {}), format: zodOutputFormat(ExtractionSchema) } }),
    messages: [{ role: "user", content }],
  });

  // Jetons consommés (comparaison de coût, voir scripts/benchmark-extraction.mjs).
  const inputTokens = response.usage?.input_tokens ?? 0;
  const outputTokens = response.usage?.output_tokens ?? 0;
  if (usage) {
    usage.inputTokens = inputTokens;
    usage.outputTokens = outputTokens;
  }
  enregistrerMesure(model, inputTokens, outputTokens);
  console.log(`[ocr] Claude ${model} : ${inputTokens} jetons entrée, ${outputTokens} sortie ≈ ${coutEstime(model, inputTokens, outputTokens)}`);
  // Réponse coupée (facture à très nombreuses lignes) : un JSON tronqué donnerait des lignes manquantes sans erreur visible.
  if (response.stop_reason === "max_tokens") {
    const err = new Error("Réponse tronquée : page trop dense pour être lue en une fois");
    err.code = "REPONSE_TRONQUEE";
    throw err;
  }
  const texteReponse = (response.content || []).filter((c) => c.type === "text").map((c) => c.text).join("");
  // Un service compatible peut omettre les champs vides ou les mettre à null.
  const parsed = ExtractionSchema.safeParse(completerReponse(extraireJson(texteReponse)));
  if (!parsed.success) throw new Error(`Réponse Claude non exploitable : ${parsed.error.issues[0]?.message ?? "format inattendu"}`);
  return corrigerTypeEtTiers(parsed.data, raisonSociale);
}

/** JSON d'une réponse de modèle, balises ```json et texte autour tolérés. */
export function extraireJson(texte) {
  const debut = texte.indexOf("{");
  const fin = texte.lastIndexOf("}");
  if (debut < 0 || fin < debut) return null;
  try {
    return JSON.parse(texte.slice(debut, fin + 1));
  } catch {
    return null;
  }
}

/** Nettoie les lignes brutes du modèle (valeurs null tolérées, filtre les
 * lignes totalement vides) vers le contrat attendu côté front (voir
 * StockLigne dans src/types) — jamais de null qui se propage jusqu'à
 * l'écran. */
/** Quantité vérifiée par quantité x prix unitaire = montant de la ligne : un facteur 1000
 * d'écart trahit un séparateur mal lu (« 370.000 » lu 370000, ou « 1.000 » lu 1). */
export function corrigerQuantiteLigne(ligne) {
  const { quantite: q, prixUnitaire: pu, montantDevise: m } = ligne;
  if (!q || !pu || !m) return ligne;
  const proche = (a, b) => Math.abs(a - b) <= Math.max(0.01, Math.abs(b) * 0.005);
  if (proche(q * pu, m)) return ligne;
  for (const facteur of [1000, 0.001]) {
    if (proche(q * facteur * pu, m)) {
      const corrigee = { ...ligne, quantite: Math.round(q * facteur * 1000) / 1000 };
      // Des kilos ramenés à un millième, avec un prix qui vaut pour la tonne : la ligne est maintenant en tonnes. Garder « KG »
      // ferait convertir deux fois (kilos en tonnes) à l'affichage.
      if (facteur === 0.001 && ligne.unite === "KG") corrigee.unite = "T";
      return corrigee;
    }
  }
  return ligne;
}

/** Quantité totale en tonnes d'un ensemble de lignes, ou null si une unité n'est ni T ni KG (sacs, pièces : pas de comparaison possible). */
function totalTonnes(lignes) {
  let total = 0;
  for (const l of lignes) {
    if (l.unite === "T") total += l.quantite;
    else if (l.unite === "KG") total += l.quantite / 1000;
    else return null;
  }
  return total;
}

/**
 * Recoupe la quantité lue avec le poids net imprimé sur la facture. Un écart d'un facteur 1000 (séparateur décimal mal lu) est corrigé,
 * toutes les lignes passant en tonnes ; tout autre écart est signalé sans rien modifier.
 */
export function validerAvecPoidsNet(lignesLues, poidsNet) {
  const net = Number(poidsNet) || 0;
  let lignes = lignesLues;
  // Unité absente : si la quantité correspond au poids net imprimé, on en déduit l'unité (tonnes, ou kilos pour un millier).
  if (net > 0 && lignes.length > 0 && lignes.some((l) => l.unite === "") && lignes.every((l) => l.unite === "" || l.unite === "T")) {
    const brut = lignes.reduce((t, l) => t + l.quantite, 0);
    const tol = Math.max(0.002, net * 0.005);
    if (Math.abs(brut - net) <= tol) lignes = lignes.map((l) => ({ ...l, unite: "T" }));
    else if (lignes.every((l) => l.unite === "") && Math.abs(brut / 1000 - net) <= tol) lignes = lignes.map((l) => ({ ...l, unite: "KG" }));
  }
  const total = net > 0 && lignes.length > 0 ? totalTonnes(lignes) : null;
  if (total === null || total <= 0) return { lignes, avertissements: [] };
  const tolerance = Math.max(0.002, net * 0.005);
  if (Math.abs(total - net) <= tolerance) return { lignes, avertissements: [] };
  for (const facteur of [1000, 0.001]) {
    if (Math.abs(total * facteur - net) <= tolerance) {
      return {
        lignes: lignes.map((l) => ({ ...l, quantite: Math.round((l.unite === "KG" ? l.quantite / 1000 : l.quantite) * facteur * 1000) / 1000, unite: "T" })),
        avertissements: [],
      };
    }
  }
  const fmt = (n) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });
  return { lignes, avertissements: [`Quantité lue (${fmt(Math.round(total * 1000) / 1000)} T) différente du poids net imprimé (${fmt(net)} T)`] };
}

/** Recoupe la somme des lignes lues avec le total imprimé : une ligne mal lue (« $5.04 » lu 55,04) ou oubliée se voit. Rien n'est corrigé. */
export function alerteTotal(lignes, totalImprime) {
  const total = Number(totalImprime) || 0;
  if (total <= 0 || lignes.length === 0) return [];
  const somme = lignes.reduce((t, l) => t + (Number(l.montantDevise) || 0), 0);
  if (Math.abs(somme - total) <= Math.max(0.05, total * 0.0001)) return [];
  const fmt = (n) => n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
  return [`Les lignes lues totalisent ${fmt(Math.round(somme * 1000) / 1000)}, la facture imprime ${fmt(total)} : comparez chaque quantité et chaque prix à la pièce`];
}

/** Code d'unité normalisé : "T", "KG" ou "". */
export function uniteNormalisee(brut) {
  const u = String(brut || "").trim().toUpperCase().replace(/\./g, "");
  if (["T", "TO", "MT", "TON", "TONNE", "TONNES", "TONS"].includes(u)) return "T";
  if (["KG", "KGS", "KILO", "KILOS", "KILOGRAMME", "KILOGRAMMES"].includes(u)) return "KG";
  return "";
}

function normaliserLignes(lignes) {
  return (lignes || [])
    .map((l) =>
      corrigerQuantiteLigne({
        designation: l?.designation || "",
        quantite: l?.quantite ?? 0,
        prixUnitaire: l?.prixUnitaire ?? 0,
        montantDevise: l?.montantDevise ?? 0,
        unite: uniteNormalisee(l?.unite),
      }),
    )
    .filter((l) => l.designation || l.quantite || l.montantDevise);
}

/** Construit les 3 jeux de champs (achat/vente/douane) à partir d'une
 * extraction Claude — même contrat que `champsPourTousLesTypes` (ocr.js),
 * pour que le reste du pipeline (routes, front) n'ait pas à distinguer la
 * source. `partie` alimente fournisseur ET client : si l'utilisateur corrige
 * le type deviné à l'écran (achat -> vente), le nom de la société reste
 * disponible plutôt que de repasser à vide. */
/** Une devise non lue reste vide : la fenêtre d'import la signale au lieu de supposer l'euro. */
export function champsByTypeFromClaude(out) {
  const { lignes, avertissements } = validerAvecPoidsNet(normaliserLignes(out.lignes), out.poidsNet);
  const toutes = [...avertissements, ...alerteTotal(lignes, out.totalLignes)];
  const alertes = toutes.length > 0 ? { avertissements: toutes } : {};
  return {
    achat: {
      date: out.date || "",
      numFacture: out.numFacture || "",
      fournisseur: out.partie || "",
      devise: out.devise || "",
      lignes,
      ...alertes,
    },
    vente: {
      date: out.date || "",
      numFacture: out.numFacture || "",
      client: out.partie || "",
      devise: out.devise || "",
      lignes,
      ...alertes,
    },
    douane: {
      numDeclaration: out.numDeclaration || "",
      date: out.date || "",
      typeDeclaration: out.typeDeclaration || "",
      reference: "",
      tauxChange: out.tauxChange ?? 0,
      valeurTnd: out.valeurTnd ?? 0,
      ptfn: out.ptfn ?? 0,
      exportateur: out.exportateur || "",
      importateur: out.importateur || "",
    },
  };
}

export function champsByTypeVide() {
  return {
    achat: { date: "", numFacture: "", fournisseur: "", devise: "EUR", lignes: [] },
    vente: { date: "", numFacture: "", client: "", devise: "EUR", lignes: [] },
    douane: { numDeclaration: "", date: "", typeDeclaration: "", reference: "", tauxChange: 0, valeurTnd: 0, ptfn: 0, exportateur: "", importateur: "" },
  };
}
