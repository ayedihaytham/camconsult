import type { EmailEnvoi } from "@/types";

/** Lien d'accès à usage unique (activation ou réinitialisation), montré une seule fois après sa création. */
export interface LienAcces {
  nom: string;
  lien: string;
  emailEnvoi?: EmailEnvoi;
  but?: "activation" | "reset";
}

export const ETAT_EMAIL: Record<EmailEnvoi, string> = {
  envoye: "Le lien a aussi été envoyé par email.",
  smtp: "L'envoi d'emails n'est pas configuré sur le serveur : transmettez le lien vous-même.",
  sans_email: "Ce compte n'a pas d'adresse email : transmettez le lien vous-même.",
  echec: "L'email n'a pas pu être envoyé : transmettez le lien vous-même.",
};
