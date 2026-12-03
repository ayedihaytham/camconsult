import { ArrowLeftRight, FlaskConical, Upload } from "lucide-react";
import { ZoneDepot } from "./ZoneDepot";

/** Identifiant de l'entrée fichier de la zone de dépôt : le bouton « Ajouter » du bandeau et « Importer un fichier » l'ouvrent. */
export const ID_ENTREE_FICHIERS = "conv-fichiers";

/** Ouvre le choix de fichiers de la zone de dépôt affichée. */
export function ouvrirChoixFichiers() {
  document.getElementById(ID_ENTREE_FICHIERS)?.click();
}

interface Props {
  accept: string;
  extensions: string[];
  types: string;
  occupe: boolean;
  libelleOccupe: string;
  onFiles: (fichiers: File[]) => void;
  /** Charge les fichiers de démonstration (absent quand les données fictives sont désactivées). */
  onDemo?: () => void;
}

/** Écran de départ d'une conversion, avant tout dépôt : zone de dépôt, puis aperçu vide avec démonstration et import. */
export function ConversionVide({ accept, extensions, types, occupe, libelleOccupe, onFiles, onDemo }: Props) {
  return (
    <div className="conv-vide">
      <section className="conv-carte" aria-labelledby="conv-depot-titre">
        <header className="conv-carte__tete">
          <h2 id="conv-depot-titre">Dépôt &amp; File de conversion</h2>
          <span className="conv-carte__sous">0 document · suppression automatique à la fermeture</span>
          <code className="conv-carte__types">{types}</code>
        </header>
        <div className="conv-carte__corps">
          <ZoneDepot accept={accept} extensions={extensions} types={types} occupe={occupe} libelleOccupe={libelleOccupe} onFiles={onFiles} inputId={ID_ENTREE_FICHIERS} />
        </div>
      </section>

      <section className="conv-carte" aria-labelledby="conv-apercu-titre">
        <header className="conv-carte__tete conv-carte__tete--bloc">
          <h2 id="conv-apercu-titre">Aperçu du document</h2>
          <p>Sélectionnez un fichier ci-dessus pour inspecter les tableaux et télécharger.</p>
        </header>
        <div className="conv-apercu-vide">
          <span className="conv-apercu-vide__icone" aria-hidden="true"><ArrowLeftRight /></span>
          <h3>Aucun document sélectionné</h3>
          <p>
            Déposez un fichier ci-dessus{onDemo ? " ou chargez nos exemples comptables" : ""} pour visualiser la conversion Excel et PDF.
          </p>
          <div className="conv-apercu-vide__actions">
            {onDemo && (
              <button type="button" className="conv-bouton conv-bouton--marine" disabled={occupe} onClick={onDemo}>
                <FlaskConical aria-hidden="true" />
                Charger les fichiers de démonstration
              </button>
            )}
            <button type="button" className="conv-bouton" disabled={occupe} onClick={ouvrirChoixFichiers}>
              <Upload aria-hidden="true" />
              Importer un fichier
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
