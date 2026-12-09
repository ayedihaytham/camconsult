import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
// Polices auto-hébergées (latin chargé seul grâce à unicode-range) : interface, titres, codes.
import "@fontsource-variable/ibm-plex-sans/wght.css";
import "@fontsource-variable/source-serif-4/opsz.css";
import "@fontsource/ibm-plex-mono/400.css";
import "@fontsource/ibm-plex-mono/500.css";
// Casier de tri (barre des modules, tableau de bord) : titres en Big Shoulders, texte en Familjen Grotesk.
import "@fontsource/big-shoulders-display/700";
import "@fontsource/big-shoulders-display/800";
import "@fontsource/familjen-grotesk/400";
import "@fontsource/familjen-grotesk/500";
import "@fontsource/familjen-grotesk/600";
import "@fontsource/familjen-grotesk/700";
import "./index.css";

// Après un redéploiement, l'index.html en cache peut pointer vers d'anciens
// chunks JS qui n'existent plus → import dynamique en échec. On recharge une
// fois pour récupérer la version courante (garde-fou anti-boucle : 1×/minute).
window.addEventListener("vite:preloadError", (event) => {
  event.preventDefault();
  const now = Date.now();
  const last = Number(sessionStorage.getItem("chunk-reload-at") || 0);
  if (now - last > 60_000) {
    sessionStorage.setItem("chunk-reload-at", String(now));
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
