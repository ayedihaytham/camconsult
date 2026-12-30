import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus } from "lucide-react";
import { enregistrerLogoSociete, lireLogoSociete, preparerLogo } from "@/lib/logoSociete";

/** Le logo de la société, en tête des PDF de ses collectes : ajouté par le cabinet ou par la société. */
export function BoutonLogo({ societeId, ajouter = "Ajouter le logo de la société", className = "tt-b is-petit" }: { societeId: string; ajouter?: string; className?: string }) {
  const champ = useRef<HTMLInputElement>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  useEffect(() => {
    let annule = false;
    setLogo(null);
    void lireLogoSociete(societeId).then((l) => !annule && setLogo(l));
    return () => {
      annule = true;
    };
  }, [societeId]);
  async function choisir(f: File) {
    setOccupe(true);
    try {
      const image = await preparerLogo(f);
      await enregistrerLogoSociete(societeId, image);
      setLogo(image);
      toast.success("Logo enregistré : il figure en tête des PDF");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Le logo n'a pas pu être enregistré");
    } finally {
      setOccupe(false);
    }
  }
  return (
    <>
      <input ref={champ} type="file" accept="image/png,image/jpeg,image/webp" hidden aria-label="Logo de la société" onChange={(e) => (e.target.files?.[0] && void choisir(e.target.files[0]), (e.target.value = ""))} />
      <button type="button" className={className} disabled={occupe} onClick={() => champ.current?.click()}>
        {logo ? <img className="cl-logo" src={logo} alt="" /> : <ImagePlus aria-hidden="true" />}
        {logo ? "Changer le logo" : ajouter}
      </button>
    </>
  );
}
