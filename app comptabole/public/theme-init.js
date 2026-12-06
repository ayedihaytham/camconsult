// Applique la palette choisie avant le premier rendu. Doit rester alignée sur src/lib/theme.ts (clé et identifiants).
(function () {
  var ids = ["registre", "graphite", "bordeaux", "marine"];
  try {
    var v = window.localStorage.getItem("cabinet-theme");
    document.documentElement.setAttribute("data-theme", ids.indexOf(v) >= 0 ? v : "registre");
  } catch (e) {
    document.documentElement.setAttribute("data-theme", "registre");
  }
})();
