import { useState } from "react";

/** Lignes par page : huit sur téléphone, dix sinon (sans dépendre d'un matchMedia absent en test). */
export function useParPage(): number {
  const [n] = useState(() => (typeof window !== "undefined" && window.matchMedia?.("(max-width: 767px)").matches ? 8 : 10));
  return n;
}
