/** Devises proposées à l'ajout dans « Cours de change » : code ISO, libellé et unité de cotation (le yen se cote pour 1000). */
export interface DeviseConnue {
  code: string;
  libelle: string;
  unite: number;
}

export const DEVISES_CONNUES: readonly DeviseConnue[] = [
  { code: "USD", libelle: "Dollar américain", unite: 1 },
  { code: "EUR", libelle: "Euro", unite: 1 },
  { code: "GBP", libelle: "Livre sterling", unite: 1 },
  { code: "CHF", libelle: "Franc suisse", unite: 1 },
  { code: "JPY", libelle: "Yen japonais", unite: 1000 },
  { code: "CAD", libelle: "Dollar canadien", unite: 1 },
  { code: "AUD", libelle: "Dollar australien", unite: 1 },
  { code: "CNY", libelle: "Yuan chinois", unite: 1 },
  { code: "SEK", libelle: "Couronne suédoise", unite: 1 },
  { code: "NOK", libelle: "Couronne norvégienne", unite: 1 },
  { code: "DKK", libelle: "Couronne danoise", unite: 1 },
  { code: "TRY", libelle: "Livre turque", unite: 1 },
  { code: "RUB", libelle: "Rouble russe", unite: 1 },
  { code: "INR", libelle: "Roupie indienne", unite: 1 },
  { code: "SAR", libelle: "Riyal saoudien", unite: 1 },
  { code: "AED", libelle: "Dirham des Émirats", unite: 1 },
  { code: "QAR", libelle: "Riyal qatari", unite: 1 },
  { code: "KWD", libelle: "Dinar koweïtien", unite: 1 },
  { code: "BHD", libelle: "Dinar bahreïni", unite: 1 },
  { code: "LYD", libelle: "Dinar libyen", unite: 1 },
  { code: "DZD", libelle: "Dinar algérien", unite: 1 },
  { code: "MAD", libelle: "Dirham marocain", unite: 1 },
  { code: "EGP", libelle: "Livre égyptienne", unite: 1 },
];

/** Valeur de la liste qui ouvre la saisie libre d'un code. */
export const AUTRE_CODE = "__autre";
