# KOJACHEE Motion System Design

**Date:** 2026-12-13  
**Status:** Proposed for implementation  
**Repository:** tmehranz/KOJACHEE

## Intent

Upgrade KOJACHEE's existing motion behavior into a cohesive, production-grade motion system using GSAP, Motion for React, Lottie, and Rive. The outcome should feel polished and cinematic across tourism discovery, destination cards, product browsing, navigation, dialogs, and loading/empty states without compromising mobile performance, accessibility, or the existing administrator controls.

## Current state discovered

- The application is React 19 + TypeScript + Vite.
- src/App.tsx already defines administrator-controlled motion preferences: global motion, page transitions, scroll motion, hover motion, button motion, modal motion, and a motion speed multiplier.
- The same file currently uses IntersectionObserver to add motion-reveal / motion-visible classes to selected content.
- src/styles.css already contains page-entry, hero, scroll-reveal, hover, modal, and reduced-motion CSS. Some rules are repeated across the large stylesheet.
- The app currently has no GSAP, Motion, Lottie, or Rive dependencies.
- The homepage is assembled from ordered, administrator-configurable section nodes. The application uses lazy-loaded route components and Suspense boundaries.

## Goals

1. Use **GSAP + ScrollTrigger** for orchestrated scroll sequences, staggered reveals, parallax and selected cinematic hero/destination scenes.
2. Use **Motion for React** for everyday React UI transitions: page/section transitions, menus, cards, buttons, and modal presence where appropriate.
3. Use **Lottie** for compact, self-contained JSON animations such as branded loading, success, and empty-state illustrations.
4. Integrate **Rive** as the runtime for stateful, interactive animations and a reusable guide/mascot surface; support an optional .riv asset URL and a graceful static fallback.
5. Preserve and connect the existing administrator motion controls rather than creating a second, conflicting settings system.
6. Keep animation libraries out of the initial critical path where possible through lazy imports and route/feature-level loading.
7. Respect reduced-motion preferences, keyboard interaction, touch input, and low-powered mobile devices.

## Non-goals

- Do not animate every element or make the whole site move continuously.
- Do not add autoplay video backgrounds or large animation payloads to the first viewport.
- Do not require a paid third-party animation account for the core runtime.
- Do not replace the site's existing visual identity or rewrite unrelated application modules.
- Do not make Rive asset hosting a runtime dependency for ordinary browsing; the feature must degrade gracefully when no .riv asset is configured.

## Approaches considered

1. **Keep CSS-only motion.** Lowest dependency cost, but insufficient for coordinated scroll timelines, richer stateful interactions, and reusable vector animation assets.
2. **Use one JavaScript animation engine for everything.** Simpler dependency surface, but either overuses a heavy timeline engine for basic UI interactions or lacks the specialized JSON/state-machine workflows.
3. **Use a coordinated four-tool system (recommended).** GSAP owns cinematic scroll/timeline choreography; Motion owns React UI state transitions; Lottie owns lightweight authored JSON animation; Rive owns optional stateful interactive scenes. Each engine has a narrow responsibility and loads only where needed.

The user asked to use all four technologies and delegated implementation choices. Approach 3 is selected.

## Architecture and implementation decisions

- Add dependencies for gsap, motion, @lottiefiles/dotlottie-react, and @rive-app/react-canvas; update the lockfile with the package manager, not by hand.
- Create focused motion components/hooks under src/components/motion/ and src/lib/; do not place all integrations in App.tsx.
- Register GSAP's ScrollTrigger once in a dedicated module. Scope timelines to the active page/section and revert them on unmount or tab changes.
- Replace the existing scroll reveal observer with a GSAP-backed implementation while retaining a no-library/reduced-motion fallback and the existing SiteSettings switches.
- Use Motion for selected React transitions and interaction primitives. Avoid simultaneous CSS and Motion transforms on the same DOM node.
- Use a small local Lottie JSON asset for a KOJACHEE loading/success state; lazy-load the Lottie runtime and show a static/CSS fallback until it is ready.
- Add a reusable Rive component with explicit .riv source, state-machine inputs, accessible label, and static fallback. The component must not fetch or instantiate Rive when the feature is disabled or no source is configured.
- Avoid loading GSAP, Lottie, and Rive from src/main.tsx. Split chunks and dynamically import specialized engines.
- Keep existing motion settings authoritative: global off disables all engines; page/scroll/hover/button/modal switches gate their respective behaviors; speed scales authored durations; prefers-reduced-motion: reduce disables non-essential movement.
- Use transforms and opacity for animated movement, avoid layout-thrashing properties, stop offscreen loops, and avoid permanent will-change on large collections.

## Performance and accessibility budgets

- No animation engine should be eagerly imported from the application entry point.
- Lottie and Rive assets must be loaded only when their UI is rendered and visible/needed.
- Keep the first viewport free of blocking animation initialization.
- No infinite animation for decorative content when reduced motion is requested.
- Ensure all content remains visible if JavaScript animation initialization fails.
- Keep tap targets, focus states, and semantic HTML unchanged.
- Verify build chunk output and compare the generated bundle before/after; do not claim a performance improvement without measured evidence.

## Acceptance criteria

- All four technologies are represented by working, reusable integration points and each has at least one intentional application use or a clearly gated admin-configurable surface.
- Existing administrator motion settings continue to control the corresponding effects.
- Switching tabs/unmounting components cleans up GSAP timelines and observers.
- No hidden content remains invisible when motion is disabled, reduced, or unsupported.
- The site builds and existing tests pass; new tests cover motion preference resolution and fallback behavior.
- Production chunks are split so specialized engines are not loaded on routes that do not use them.
- No unrequested visual redesign or unrelated feature regression is introduced.
