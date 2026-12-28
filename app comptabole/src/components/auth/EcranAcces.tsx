import type { CSSProperties, ReactNode } from "react";
import { ClipboardList, ListChecks, MessageSquare } from "lucide-react";
import "@/components/layout/casier/casier.css";
import "@/pages/acces.css";

const TOUCHES = ["×", "+", "÷", "−"];

/**
 * Habillage des écrans d'accès (connexion, mot de passe oublié, activation, mot de passe obligatoire), sur la table de l'accueil : à
 * gauche le cabinet (logo, titre, trois repères), à droite le panneau où se pose la carte du formulaire. Une seule animation, au
 * chargement : les quatre touches du logo se rangent en grille, puis la carte se pose. Styles : src/pages/acces.css.
 */
export function EcranAcces({ children, date }: { children: ReactNode; date?: string }) {
  const annee = new Date().getFullYear();
  return (
    <div className="ac">
      <section className="ac-marque" aria-label="CamConsult">
        <img className="ac-logo" src="/brand/logo-cabinet-white-640.webp" alt="Cabinet Ayadi Mohamed, Accounting & Consulting" width={640} height={163} />
        <div className="ac-heros">
          <div className="ac-touches" aria-hidden="true">
            {TOUCHES.map((t, i) => (
              <span key={t} style={{ "--i": i } as CSSProperties}>
                {t}
              </span>
            ))}
          </div>
          <div>
            <p className="ac-nom">CamConsult</p>
            <p className="ac-devise">L'espace de travail du cabinet et de ses clients.</p>
          </div>
        </div>
        <ul className="ac-reperes">
          <li>
            <ClipboardList aria-hidden="true" />
            <b>Collectes de pièces</b>
            <span>Le client dépose ses tableaux, le cabinet les valide.</span>
          </li>
          <li>
            <ListChecks aria-hidden="true" />
            <b>Tâches de l'équipe</b>
            <span>Qui fait quoi, pour quel dossier, où en est le travail.</span>
          </li>
          <li>
            <MessageSquare aria-hidden="true" />
            <b>Messagerie</b>
            <span>Les échanges restent rangés avec le dossier.</span>
          </li>
        </ul>
        <p className="ac-copy">© {annee} Cabinet AYADI Mohamed</p>
      </section>
      <main className="ac-panneau">
        {date && <p className="ac-date">{date}</p>}
        <div className="ac-pile">
          <span className="ac-pile__dos" aria-hidden="true" />
          <span className="ac-pile__dos is-2" aria-hidden="true" />
          <div className="ac-carte">
            {date && <p className="ac-date is-carte">{date}</p>}
            {children}
          </div>
        </div>
        <p className="ac-aide-acces">Un souci de connexion ? Écrivez au cabinet, qui réinitialise votre accès.</p>
        <p className="ac-copy is-bas">© {annee} Cabinet AYADI Mohamed</p>
      </main>
    </div>
  );
}
