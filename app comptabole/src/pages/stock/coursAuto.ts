import { completerCours, type CoursAuto } from "@/lib/coursStock";
import { coteRenseigne } from "@/lib/stockLot";
import type { StockMouvementInput } from "@/store/stock";
import type { CoursChange, DeviseChange, StockMouvement } from "@/types";
import { avecTauxDouane } from "./StockMouvementFormSheet";

interface Tables {
  cours: CoursChange[];
  devises: DeviseChange[];
  coursUsd?: CoursChange[];
}

/**
 * Lot déjà enregistré dont un cours manque : sa saisie complétée dans l'ordre de choix (la facture, sinon la douane, sinon le cours
 * moyen du mois du tableau « Cours de change »), comme à l'enregistrement. Seuls les côtés renseignés (achat, vente) en devise sont
 * touchés ; un cours saisi n'est jamais remplacé. null quand rien ne change (cours déjà là, ou aucun cours connu).
 */
export function coursCompletes(m: StockMouvement, t: Tables): StockMouvementInput | null {
  const { id: _id, ordre: _ordre, ecart: _ecart, ecartUnite: _ecartUnite, ecartParDesignation: _parDesignation, creeLe: _creeLe, majLe: _majLe, ...s } = m;
  const auto: CoursAuto = { achat: !s.achatCours, vente: !s.venteCours, achatUsd: !s.achatCoursUsd, venteUsd: !s.venteCoursUsd };
  const avecDouane = s.douaneTauxChange ? avecTauxDouane(s, s.douaneTauxChange, auto) : s;
  const x = completerCours(completerCours(avecDouane, "achat", auto, t), "vente", auto, t);
  const garde = (c: "achat" | "vente") => !coteRenseigne(m, c) || (c === "achat" ? s.achatDevise : s.venteDevise).trim().toUpperCase() === "TND";
  const r: StockMouvementInput = {
    ...s,
    ...(garde("achat") ? {} : { achatCours: x.achatCours, achatCoursUsd: x.achatCoursUsd, achatLignes: x.achatLignes }),
    ...(garde("vente") ? {} : { venteCours: x.venteCours, venteCoursUsd: x.venteCoursUsd, venteLignes: x.venteLignes }),
  };
  const change =
    r.achatCours !== s.achatCours || r.venteCours !== s.venteCours || (r.achatCoursUsd ?? 0) !== (s.achatCoursUsd ?? 0) || (r.venteCoursUsd ?? 0) !== (s.venteCoursUsd ?? 0);
  return change ? r : null;
}
