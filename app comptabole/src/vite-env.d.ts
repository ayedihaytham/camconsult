/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL de base de l'API si elle est hébergée sur un autre domaine. */
  readonly VITE_API_URL?: string;
  /** "true" : la page Honoraires affiche des données fictives de test (développement uniquement, voir src/mocks/honoraires.ts). */
  readonly VITE_HONORAIRES_MOCK?: string;
  readonly VITE_SOUCHE_MOCK?: string;
  readonly VITE_BORDEREAUX_MOCK?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
