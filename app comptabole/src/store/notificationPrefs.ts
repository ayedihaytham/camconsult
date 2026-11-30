import { create } from "zustand";
import { safeLocalStorage } from "@/lib/safeStorage";
import type { NotificationType } from "@/types";

/** Préférences d'alerte de la cloche : quels types de notifications afficher (et annoncer). Retenues sur cet appareil ; toutes cochées par défaut.
 * Pure préférence d'affichage : le serveur continue d'enregistrer toutes les notifications. */
const CLE = "cc.notifications.types-masques.v1";

export interface CategorieNotification {
  cle: string;
  libelle: string;
  description: string;
  types: NotificationType[];
}

export const CATEGORIES_NOTIFICATION: CategorieNotification[] = [
  { cle: "taches", libelle: "Tâches", description: "Assignations, changements de statut, modifications", types: ["tache_assignee", "tache_statut", "tache_modifiee"] },
  { cle: "messages", libelle: "Messages", description: "Nouveaux messages de la messagerie", types: ["message"] },
  { cle: "collectes", libelle: "Collectes de pièces", description: "Pièces transmises, corrections, validations", types: ["collecte"] },
  { cle: "apurement", libelle: "Apurement", description: "Dossiers d'apurement à examiner", types: ["apurement"] },
  { cle: "documents", libelle: "Documents", description: "Documents ajoutés dans la structuration", types: ["document"] },
  { cle: "societes", libelle: "Sociétés", description: "Création et mise à jour des dossiers", types: ["societe"] },
  { cle: "compte", libelle: "Compte et accès", description: "Votre compte, droits et accès", types: ["compte", "acces"] },
  { cle: "swift", libelle: "État SWIFT", description: "Suivi des virements SWIFT", types: ["swift"] },
];

function lire(): string[] {
  try {
    const brut = JSON.parse(safeLocalStorage.getItem(CLE) ?? "[]");
    return Array.isArray(brut) ? brut.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

interface NotificationPrefsState {
  /** Types décochés (vide = tout est affiché). */
  typesMasques: string[];
  basculerCategorie: (cle: string, active: boolean) => void;
  toutActiver: () => void;
}

function enregistrer(typesMasques: string[]) {
  safeLocalStorage.setItem(CLE, JSON.stringify(typesMasques));
}

export const useNotificationPrefs = create<NotificationPrefsState>((set, get) => ({
  typesMasques: lire(),
  basculerCategorie: (cle, active) => {
    const types = CATEGORIES_NOTIFICATION.find((c) => c.cle === cle)?.types ?? [];
    const masques = new Set(get().typesMasques);
    for (const t of types) {
      if (active) masques.delete(t);
      else masques.add(t);
    }
    const typesMasques = [...masques];
    enregistrer(typesMasques);
    set({ typesMasques });
  },
  toutActiver: () => {
    enregistrer([]);
    set({ typesMasques: [] });
  },
}));

/** Vrai si une notification de ce type doit être affichée (un type inconnu l'est toujours). */
export function typeNotificationActif(type: string | null | undefined, typesMasques = useNotificationPrefs.getState().typesMasques): boolean {
  return !type || !typesMasques.includes(type);
}
