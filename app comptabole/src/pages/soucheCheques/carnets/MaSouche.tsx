import { usePermissions } from "@/hooks/usePermissions";
import { SoucheCarnets } from "./SoucheCarnets";

/**
 * « Ma souche » (responsable ou délégué de société) : la souche de chèques de l'admin, figée sur la société du compte. Le compte y crée
 * ses chèques (« Ajouter des n° de chèque » : du n° au n°, et la banque), les remplit, les pointe débités, les exporte.
 */
export function MaSouche() {
  const { societeIds } = usePermissions();
  return <SoucheCarnets societeFixe={societeIds?.[0] ?? ""} />;
}
