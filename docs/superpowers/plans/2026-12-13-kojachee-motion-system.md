# KOJACHEE Motion System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox ( - [ ] ) syntax for tracking.

**Goal:** Integrate GSAP, Motion for React, Lottie, and Rive into KOJACHEE as a cohesive, accessible, administrator-controlled motion system.

**Architecture:** Use GSAP for scoped cinematic scroll choreography, Motion for React UI transitions, Lottie for compact JSON-based feedback/loading states, and Rive for optional interactive stateful visuals. Specialized engines and assets load lazily; existing motion preferences remain the single source of truth.

**Tech Stack:** React 19, TypeScript, Vite, GSAP + ScrollTrigger, Motion for React, @lottiefiles/dotlottie-react, @rive-app/react-canvas, Node test runner.

**Spec:** docs/superpowers/specs/2026-12-13-kojachee-motion-system-design.md

## Global Constraints

- Preserve the existing React 19 + TypeScript + Vite architecture.
- Preserve the existing SiteSettings motion switches and speed multiplier.
- Respect prefers-reduced-motion: reduce and render all content if animation setup fails.
- Do not eagerly import specialized animation engines from src/main.tsx.
- Do not animate layout-heavy properties or leave permanent will-change on large lists.
- Do not modify unrelated commerce, map, authentication, or admin business logic.

## Review Focus

- Motion disabled globally or per feature must reveal all content and stop active timelines; test preference resolution and cleanup.
- Reduced-motion preference must bypass non-essential movement even when admin motion is enabled; test effective preference resolution.
- Fast tab changes/unmounts must not leave stale GSAP timelines or ScrollTriggers; test the scoped cleanup contract.
- Missing/invalid Lottie or Rive assets must not blank the UI; test component fallback rendering and document a manual asset-failure check.
- Small-screen and low-powered devices must not load all engines at startup; verify dynamic imports and inspect production chunks.

---

### Task 1: Motion preferences and dependency foundation

**Files:**
- Modify: package.json
- Modify: package-lock.json
- Create: src/lib/motion-preferences.ts
- Create: tests/motion-preferences.test.mjs

**Interfaces:**
- Produces resolveMotionPreferences(settings, prefersReducedMotion), returning effective global/page/scroll/hover/button/modal flags and a normalized speed multiplier.

- [ ] **Step 1: Write failing tests** for global-off, per-feature-off, reduced-motion, missing legacy settings, and speed clamping.
- [ ] **Step 2: Run** npm test and verify the new tests fail because the resolver is not implemented.
- [ ] **Step 3: Implement** resolveMotionPreferences(settings, prefersReducedMotion) with safe defaults matching current SiteSettings behavior.
- [ ] **Step 4: Install** gsap, motion, @lottiefiles/dotlottie-react, and @rive-app/react-canvas using npm; regenerate the lockfile through npm.
- [ ] **Step 5: Run** npm test and npm run build; verify both pass and the lockfile is consistent.
- [ ] **Step 6: Commit** the dependency foundation and preference resolver.

### Task 2: GSAP scroll and cinematic timeline layer

**Files:**
- Create: src/lib/gsap-motion.ts
- Create: src/components/motion/useScrollMotion.ts
- Modify: src/App.tsx
- Modify: src/styles.css
- Create: tests/gsap-motion-contract.test.mjs

**Interfaces:**
- useScrollMotion(rootRef, options) owns a scoped GSAP context, optional ScrollTrigger timelines, and cleanup.
- The hook consumes the effective preferences from Task 1 and never creates timelines when scroll motion is disabled or reduced motion is requested.

- [ ] **Step 1: Write failing contract tests** for disabled/reduced motion bypass and the presence of scoped cleanup.
- [ ] **Step 2: Run** npm test and confirm failure.
- [ ] **Step 3: Implement** one-time ScrollTrigger registration and useScrollMotion using gsap.context(); revert the context on dependency change/unmount.
- [ ] **Step 4: Replace** the existing IntersectionObserver reveal setup in src/App.tsx with the hook, preserving selectors and existing admin switches.
- [ ] **Step 5: Add** one restrained ScrollTrigger sequence for the homepage hero/featured destination sections; avoid applying transforms to the same nodes owned by existing hover CSS.
- [ ] **Step 6: Add** CSS fallback rules so content is visible when GSAP is unavailable or motion is disabled.
- [ ] **Step 7: Run** npm test and npm run build; verify page changes do not leave duplicate ScrollTriggers.
- [ ] **Step 8: Commit** the GSAP integration.

### Task 3: Motion for React interaction primitives

**Files:**
- Create: src/components/motion/MotionPrimitives.tsx
- Modify: src/App.tsx
- Modify: src/components/PublicCatalogPages.tsx (only if needed for card ownership)
- Modify: src/styles.css
- Create: tests/motion-primitives-contract.test.mjs

**Interfaces:**
- Export MotionSection, MotionPresence, and MotionButton wrappers with reduced-motion-safe defaults and no implicit animation when the corresponding preference is off.

- [ ] **Step 1: Write failing tests** for reduced-motion static rendering and feature-flag behavior.
- [ ] **Step 2: Run** npm test and confirm failure.
- [ ] **Step 3: Implement** wrappers using motion/react; use transform/opacity only.
- [ ] **Step 4: Apply** wrappers to selected home sections and modal/menu presence without wrapping the entire DOM tree or changing semantic elements.
- [ ] **Step 5: Remove/disable** only the overlapping CSS transition on nodes now controlled by Motion; preserve unrelated hover styling.
- [ ] **Step 6: Run** npm test and npm run build; manually inspect navigation, modal open/close, keyboard focus, and mobile tap behavior.
- [ ] **Step 7: Commit** Motion UI integration.

### Task 4: Lottie loading and feedback animations

**Files:**
- Create: src/components/motion/LottieAnimation.tsx
- Create: src/assets/kojachee-loader.json
- Modify: src/App.tsx
- Modify: src/styles.css
- Create: tests/lottie-asset.test.mjs

**Interfaces:**
- LottieAnimation accepts a validated JSON animation, label, loop/autoplay options, and a static fallback.
- KojacheeLoader exposes an accessible status label and never hides the loading message from assistive technology.

- [ ] **Step 1: Write failing tests** validating the local JSON structure and fallback contract.
- [ ] **Step 2: Run** npm test and confirm failure.
- [ ] **Step 3: Implement** a small local branded compass/route loader JSON and a lazy Lottie wrapper.
- [ ] **Step 4: Replace** one or two high-value loading/empty states with KojacheeLoader; retain plain text status.
- [ ] **Step 5: Verify** that the Lottie runtime is not imported until the component is rendered.
- [ ] **Step 6: Run** npm test and npm run build; commit the Lottie integration.

### Task 5: Rive interactive animation surface

**Files:**
- Create: src/components/motion/RiveAnimation.tsx
- Modify: src/lib/adminData.ts (optional, backward-compatible Rive asset setting)
- Modify: src/components/AdminConsole.tsx (only the relevant visual/motion settings area)
- Modify: src/styles.css
- Create: tests/rive-config.test.mjs

**Interfaces:**
- RiveAnimation accepts src, optional state-machine name, accessible label, and a static fallback.
- An absent or invalid .riv source must render the fallback and must not initialize the Rive runtime.
- Any optional admin asset URL is additive and backward-compatible; existing settings rows remain valid.

- [ ] **Step 1: Write failing tests** for absent-source fallback and safe URL validation.
- [ ] **Step 2: Run** npm test and confirm failure.
- [ ] **Step 3: Implement** a lazy Rive wrapper with explicit source validation and optional state-machine inputs.
- [ ] **Step 4: Add** a Rive guide/mascot slot to an appropriate existing public or admin surface, with a static icon fallback until a .riv asset is configured.
- [ ] **Step 5: Add** an optional administrator-controlled .riv asset URL only if the existing settings editor can persist it without a database migration.
- [ ] **Step 6: Verify** missing source, invalid source, and reduced-motion behavior; run npm test and npm run build; commit.

### Task 6: Production verification and performance review

**Files:**
- Modify: vite.config.ts (only if measured chunking requires it)
- Modify: tests/*motion*.test.mjs as needed
- Modify: docs/superpowers/specs/2026-12-13-kojachee-motion-system-design.md with measured outcomes

- [ ] **Step 1: Run** npm test, npm run typecheck, npm run validate:catalog, npm run validate:supabase, and npm run build.
- [ ] **Step 2: Inspect** build output to confirm GSAP, Motion, Lottie, and Rive are split into on-demand chunks and are not all part of the initial entry.
- [ ] **Step 3: Verify** global-off, individual switches, reduced-motion, mobile layout, and rapid tab changes.
- [ ] **Step 4: Record** actual bundle/chunk sizes and any remaining external asset requirements; do not claim speed gains without a before/after measurement.
- [ ] **Step 5: Commit** final verification notes and open a pull request for review.
