import React from "react"; import { createRoot } from "react-dom/client"; import App from "./App"; import { startRuntimeMonitor } from "./lib/runtime-monitor"; import "./styles.css"; import "./styles-accessibility.css"; import "./styles-motion.css";
startRuntimeMonitor();
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // The app remains usable online if service-worker registration is unavailable.
    });
  });
}
