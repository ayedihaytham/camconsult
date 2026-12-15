// Applique la palette choisie avant le premier rendu. Doit rester alignée sur src/lib/theme.ts (clé, identifiants, CHOIX_PALETTE_VISIBLE).
(function () {
  var ids = ["registre", "graphite", "bordeaux", "marine"];
  // Choix de la palette masqué : Graphite pour tous, même si une autre palette avait été enregistrée.
  var choixOuvert = false;
  try {
    var v = choixOuvert ? window.localStorage.getItem("cabinet-theme") : null;
    document.documentElement.setAttribute("data-theme", ids.indexOf(v) >= 0 ? v : "graphite");
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "graphite");
  }
})();
