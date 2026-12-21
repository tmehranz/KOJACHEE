import React from "react"; import { createRoot } from "react-dom/client"; import App from "./App";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/query-client"; import { startRuntimeMonitor } from "./lib/runtime-monitor"; import "./styles.css"; import "./styles-accessibility.css"; import "./styles-motion.css"; import "./styles-visual-qa.css"; import "./styles-contrast.css";
import "./styles-trip-gear.css";
import "./styles-ui-primitives.css";
import "./styles-admin-fixes.css";
startRuntimeMonitor();

// Select a conservative motion profile before React mounts. This keeps the
// visual system polished while avoiding blur filters and stacked animations
// on memory- or CPU-constrained phones.
const updateMotionTier = () => {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const memory = nav.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency || 8;
  const compact = window.matchMedia("(max-width: 700px)").matches;
  const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  document.documentElement.dataset.motionTier = memory <= 4 || cores <= 4
    ? "lite"
    : compact || touch ? "balanced" : "full";
};
updateMotionTier();
window.addEventListener("resize", updateMotionTier, { passive: true });

createRoot(document.getElementById("root")!).render(<React.StrictMode><QueryClientProvider client={queryClient}><App/></QueryClientProvider></React.StrictMode>);
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      // The app remains usable online if service-worker registration is unavailable.
    });
  });
}
