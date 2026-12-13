import { useEffect } from "react";

type ScrollMotionProps = {
  enabled: boolean;
  speed?: number;
  pageKey: string;
};

const revealSelector = [
  ".destgrid > .destination", ".productgrid > .product", ".feature-card", ".region-card", ".sectionhead",
  ".pagetitle", ".packing-group", ".trip-card", ".trip-route-stop", ".planner-home-card",
  ".admin-overview > .admin-overview-card", ".admin-module-card", ".stat", ".tripform-advanced",
  ".packing-panel", ".backup-tools", ".home-shop-banner", ".home-planner",
  ".home-travel-products", ".home-resume-trip", ".product-compare-panel", ".seller-storefront",
  ".vendor-metrics > *", ".vendor-quickstats > *", ".vendor-question-card",
  ".vendor-settlements article", ".vendor-returns article", ".admin-product-list > article",
  ".kojachee-map-search-results article", ".kojachee-map-layer-grid > button",
  ".kojachee-map-provenance", ".product-review-list article", ".product-question-list article"
].join(",");

export function ScrollMotion({ enabled, speed = 1, pageKey }: ScrollMotionProps) {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".page-stage");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const motionTier = document.documentElement.dataset.motionTier || "full";
    if (!root || !enabled || reduced || motionTier === "lite") return;

    let cancelled = false;
    let revert: (() => void) | undefined;
    const duration = motionTier === "balanced"
      ? Math.min(0.46, Math.max(0.28, 0.38 * Math.min(1.2, Math.max(0.7, speed))))
      : Math.min(0.9, Math.max(0.25, 0.68 * Math.min(1.6, Math.max(0.5, speed))));

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapModule, triggerModule]) => {
      if (cancelled) return;
      const gsap = gsapModule.gsap;
      const ScrollTrigger = triggerModule.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      const targets = Array.from(root.querySelectorAll<HTMLElement>(revealSelector));
      if (!targets.length) return;

      const context = gsap.context(() => {
        targets.forEach((element, index) => {
          element.dataset.kojacheeGsapReveal = "true";
          gsap.fromTo(element,
            motionTier === "balanced"
              ? { autoAlpha: 0, y: 12 }
              : { autoAlpha: 0, y: 22, scale: 0.99, filter: "blur(2px)" },
            {
              autoAlpha: 1,
              y: 0,
              ...(motionTier === "balanced" ? {} : { scale: 1, filter: "blur(0px)" }),
              duration,
              delay: (index % (motionTier === "balanced" ? 4 : 6)) * (motionTier === "balanced" ? 0.02 : 0.035),
              ease: "power2.out",
              clearProps: motionTier === "balanced" ? "transform" : "filter,transform",
              scrollTrigger: { trigger: element, start: "top 88%", once: true }
            }
          );
        });
      }, root);
      revert = () => context.revert();
    }).catch(() => {
      // If the optional animation engine fails, content remains fully visible.
      root.querySelectorAll<HTMLElement>("[data-kojachee-gsap-reveal]").forEach(element => {
        element.style.removeProperty("opacity");
        element.style.removeProperty("visibility");
        element.style.removeProperty("transform");
        element.style.removeProperty("filter");
        delete element.dataset.kojacheeGsapReveal;
      });
    });

    return () => {
      cancelled = true;
      revert?.();
      root.querySelectorAll<HTMLElement>("[data-kojachee-gsap-reveal]").forEach(element => {
        delete element.dataset.kojacheeGsapReveal;
        element.style.removeProperty("opacity");
        element.style.removeProperty("visibility");
        element.style.removeProperty("transform");
        element.style.removeProperty("filter");
      });
    };
  }, [enabled, speed, pageKey]);

  return null;
}
