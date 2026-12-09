// Audit de mise en page de b-eventail (à coller dans la console ou via l'outil navigateur). Non livré.
window.auditTailles = async () => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const W = innerWidth, H = innerHeight, R = (n) => Math.round(n);
  const dansDefilement = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === "auto" || o === "scroll" || o === "hidden") return true; } return false; };
  const debordants = () => [...document.querySelectorAll("body *")].filter((el) => { const r = el.getBoundingClientRect(); return r.width && (r.right > W + 1 || r.left < -1) && !dansDefilement(el) && !el.closest(".module"); }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${el.className}`.slice(0, 50) + ` [${R(el.getBoundingClientRect().left)}→${R(el.getBoundingClientRect().right)}]`);
  const out = { taille: `${W}x${H}`, tactile: matchMedia("(hover: none)").matches };
  scrollTo(0, 0); await pause(300);
  const nav = document.querySelector(".piles"), tete = document.querySelector(".tete");
  out.repos = {
    debordPage: document.documentElement.scrollWidth > W, debordants: debordants(),
    piles: { defilable: nav.scrollWidth > nav.clientWidth, visibles: [...nav.children].filter((p) => p.getBoundingClientRect().right <= W).length, hauteur: R(nav.getBoundingClientRect().height) },
    priorites: [...document.querySelectorAll(".prio")].map((p) => R(p.getBoundingClientRect().right)).join(","),
    teteH: R(tete.getBoundingClientRect().height),
    pilesHautPx: R(nav.getBoundingClientRect().top),
  };
  nav.children[1].click(); await pause(2400);
  const navR = nav.getBoundingClientRect(), cartes = [...document.querySelectorAll(".carte")];
  const tray = document.querySelector(".plateau").getBoundingClientRect();
  out.distribue = {
    navColle: R(navR.top) === 0, navH: R(navR.height), scrollY: R(scrollY),
    premiereCarteSousNav: cartes[0] && R(cartes[0].getBoundingClientRect().top) >= R(navR.bottom) - 30 && cartes[0].getBoundingClientRect().top < tray.top,
    colonnes: new Set(cartes.map((c) => R(c.getBoundingClientRect().left))).size,
    carteTropLarge: cartes.some((c) => c.getBoundingClientRect().right > W + 1),
    actifVisible: (() => { const r = nav.querySelector(".active").getBoundingClientRect(); return r.left >= 0 && r.right <= W; })(),
    debordPage: document.documentElement.scrollWidth > W, debordants: debordants(),
  };
  scrollTo(0, document.documentElement.scrollHeight); await pause(400);
  const derniere = cartes.at(-1).getBoundingClientRect();
  out.basDePage = { derniereCarteAuDessusDuPlateau: derniere.bottom <= tray.top + 1, plateauH: R(tray.height), plateauDefilable: (() => { const u = document.querySelector(".plateau ul"); return u.scrollWidth > u.clientWidth; })() };
  cartes[0].querySelector(".ouvrir").click(); await pause(900);
  const mod = document.querySelector(".module");
  out.module = mod ? { plein: R(mod.getBoundingClientRect().width) === W, barreDeborde: mod.querySelector(".barre").scrollWidth > mod.querySelector(".barre").clientWidth, titreDeborde: mod.querySelector("h1").scrollWidth > mod.querySelector("h1").clientWidth } : "non ouvert";
  dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); await pause(900);
  dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); await pause(1400);
  out.retour = { scrollY: R(scrollY), compact: nav.classList.contains("compactes") };
  return out;
};
