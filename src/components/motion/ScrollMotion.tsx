import { useEffect } from "react";

type ScrollMotionProps = {
  enabled: boolean;
  speed?: number;
  pageKey: string;
};

const revealSelector = [
  ".hero-copy", ".hero-image", ".hero-photo-caption", ".hero-photo-index", ".site-announcement",
  ".home-search", ".home-discovery", ".home-product-links > button", ".feature-strip > .feature-card",
  ".home-shop-photo", ".home-shop-content", ".home-planner > *", ".home-resume-trip > *",
  ".store-hero-copy", ".store-hero-art", ".store-hero-benefits > *", ".destination-filters > *",
  ".destination-search", ".result-count", ".store-toolbar > *", ".store-filters > *",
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
    if (!root || !enabled || reduced) return;

    let cancelled = false;
    let revert: (() => void) | undefined;
    const duration = Math.min(0.9, Math.max(0.25, 0.68 * Math.min(1.6, Math.max(0.5, speed))));

    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([gsapModule, triggerModule]) => {
      if (cancelled) return;
      const gsap = gsapModule.gsap;
      const ScrollTrigger = triggerModule.ScrollTrigger;
      gsap.registerPlugin(ScrollTrigger);
      const targets = Array.from(root.querySelectorAll<HTMLElement>(revealSelector));
      if (!targets.length) return;

      // Avoid animating the same node twice when a broad card selector and a
      // page-specific selector both match it. Preserve DOM order for rhythm.
      const uniqueTargets = [...new Set(targets)];

      const context = gsap.context(() => {
        uniqueTargets.forEach((element, index) => {
          element.dataset.kojacheeGsapReveal = "true";
          const isHeroVisual = element.matches(".hero-image, .store-hero-art, .home-shop-photo");
          gsap.fromTo(element,
            { autoAlpha: 0, y: isHeroVisual ? 16 : 20, x: isHeroVisual ? 8 : 0, scale: isHeroVisual ? 0.985 : 0.99, filter: "blur(2px)" },
            {
              autoAlpha: 1,
              y: 0,
              x: 0,
              scale: 1,
              filter: "blur(0px)",
              duration: isHeroVisual ? duration * 1.18 : duration,
              delay: Math.min(index % 7, 6) * 0.045,
              ease: isHeroVisual ? "power3.out" : "power2.out",
              clearProps: "filter",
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
