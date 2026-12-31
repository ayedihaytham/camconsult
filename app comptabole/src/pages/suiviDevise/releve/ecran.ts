import { useLocation, useNavigate, useSearchParams } from "react-router-dom";

/**
 * Les écrans du suivi devise tiennent dans l'adresse (saisie, piece, lot, enc, ligne) : la flèche du haut revient à l'écran précédent.
 * `aller` ouvre un écran ; `fermer` revient en arrière quand l'écran a été ouvert d'ici, sinon retire les clés de l'adresse.
 */
export function useEcran() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const aller = (cles: Record<string, string | null>, remplacer = false) => {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(cles)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    const s = p.toString();
    navigate({ pathname: location.pathname, search: s ? `?${s}` : "" }, { replace: remplacer, state: remplacer ? location.state : { sd: true } });
  };
  const fermer = (cles: Record<string, string | null>) => ((location.state as { sd?: boolean } | null)?.sd ? navigate(-1) : aller(cles, true));
  return { params, aller, fermer };
}
