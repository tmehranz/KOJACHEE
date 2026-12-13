import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("global motion system integrates all four animation engines without blocking the app entry", async () => {
  const pkg = JSON.parse(await read("../package.json"));
  const app = await read("../src/App.tsx");
  const gsap = await read("../src/components/motion/ScrollMotion.tsx");
  const ui = await read("../src/components/motion/MotionShell.tsx");
  const assets = await read("../src/components/motion/AnimatedAsset.tsx");
  const lottiePlayer = await read("../src/components/motion/LottieAsset.tsx");
  const dotlottie = await read("../src/components/motion/DotLottieAsset.tsx");
  const rive = await read("../src/components/motion/RiveAsset.tsx");
  const loader = await read("../src/components/motion/MotionLoading.tsx");

  assert.ok(pkg.dependencies.gsap, "GSAP must be installed");
  assert.ok(pkg.dependencies.motion, "Motion for React must be installed");
  assert.ok(pkg.dependencies["@lottiefiles/dotlottie-react"], "DotLottie React must be installed");
  assert.ok(!pkg.dependencies["lottie-react"], "legacy lottie-web runtime must not be installed");
  assert.ok(pkg.dependencies["@rive-app/react-canvas"], "Rive React runtime must be installed");
  assert.match(gsap, /ScrollTrigger/);
  assert.match(gsap, /gsap\.context/);
  assert.match(ui, /AnimatePresence/);
  assert.match(ui, /MotionConfig/);
  assert.match(ui, /pageKey !== "map"/);
  assert.match(dotlottie, /@lottiefiles\/dotlottie-react/);
  assert.match(lottiePlayer, /DotLottieReact/);
  assert.match(rive, /@rive-app\/react-canvas/);
  assert.match(app, /MotionShell/);
  assert.match(app, /ScrollMotion/);
  assert.match(app, /AnimatedAsset kind="rive"/);
  assert.match(loader, /kojachee-loader\.json/);
});

test("global motion honors the admin controls and reduced-motion preference", async () => {
  const app = await read("../src/App.tsx");
  const shell = await read("../src/components/motion/MotionShell.tsx");
  const scroll = await read("../src/components/motion/ScrollMotion.tsx");
  const admin = await read("../src/components/AdminConsole.tsx");

  for (const setting of ["motionEnabled", "motionPage", "motionScroll", "motionHover", "motionButtons", "motionModals", "motionSpeed"]) {
    assert.ok(app.includes(setting) || shell.includes(setting) || scroll.includes(setting), `missing motion setting: ${setting}`);
  }
  assert.match(shell, /useReducedMotion/);
  assert.match(scroll, /prefers-reduced-motion/);
  assert.match(admin, /فعال‌سازی کلی موشن‌گرافی/);
});

test("motion components provide static fallbacks and clean up scroll animations", async () => {
  const scroll = await read("../src/components/motion/ScrollMotion.tsx");
  const assets = await read("../src/components/motion/AnimatedAsset.tsx");
  const admin = await read("../src/components/AdminConsole.tsx");

  assert.match(scroll, /revert|clearProps|context\.revert/);
  assert.match(assets, /fallback|aria-hidden/);
  assert.match(admin, /\.riv/);
  assert.match(assets, /dotlottie/);
});

test("dedicated motion coverage spans map, tourism, store, trip planning, admin and seller surfaces", async () => {
  const styles = await read("../src/styles-motion.css");
  const entry = await read("../src/main.tsx");
  const scroll = await read("../src/components/motion/ScrollMotion.tsx");

  assert.match(entry, /styles-motion\.css/);
  for (const selector of [
    ".hero-copy", ".hero-image", ".home-search", ".feature-strip > .feature-card",
    ".store-hero-copy", ".store-hero-art", ".destination-filters > *",
    ".destgrid > .destination", ".productgrid > .product", ".trip-route-stop",
    ".vendor-metrics > *", ".vendor-quickstats > *", ".admin-product-list > article",
    ".kojachee-map-search-results article", ".kojachee-map-layer-grid > button"
  ]) assert.ok(scroll.includes(selector), `missing GSAP reveal target: ${selector}`);
  for (const selector of [
    ".maplibregl-marker", ".kojachee-report-marker", ".product-gallery-main",
    ".cartline", ".vendor-portal", ".global-search-dialog"
  ]) assert.ok(styles.includes(selector), `missing dedicated motion style: ${selector}`);
  for (const selector of [
    ".destinationmodal > img", ".destination-facts > div", ".product-gallery-thumbs button:hover img",
    ".qty button:not(:disabled):active", ".checkout-start:not(:disabled):hover", ".trip-agenda-day",
    ".planner-inline-editor", ".admin-tabs button.active::after", ".vendor-order-card:focus-within"
  ]) assert.ok(styles.includes(selector), `missing advanced motion interaction: ${selector}`);
  assert.match(styles, /\.desktop-nav > button::after/);
  assert.match(styles, /\.searchbox:focus-within/);
  assert.match(styles, /prefers-reduced-motion:\s*reduce/);
  assert.match(styles, /data-motion-hover="off"/);
  assert.match(styles, /data-motion-buttons="off"/);
  assert.match(styles, /data-motion-modals="off"/);
});

test("map route geometry is progressively revealed and safely cancelled", async () => {
  const map = await read("../src/components/MapExplorer.tsx");
  assert.ok(map.includes("Reveal the calculated route progressively"));
  assert.ok(map.includes("requestAnimationFrame(draw)"));
  assert.ok(map.includes("cancelAnimationFrame(frame)"));
  assert.ok(map.includes("--kojachee-motion-speed"));
  assert.ok(map.includes("prefers-reduced-motion: reduce"));
  assert.ok(map.includes('document.documentElement.dataset.motion==="off"'));
  assert.ok(map.includes("visible.push(["));
});

test("branded Lottie feedback assets are valid and wired to real trip planner states", async () => {
  const [success, empty, attention, brand] = await Promise.all([
    read("../src/assets/kojachee-success.json"),
    read("../src/assets/kojachee-empty.json"),
    read("../src/assets/kojachee-attention.json"),
    read("../src/assets/kojachee-brand.json")
  ]);
  for (const raw of [success, empty, attention, brand]) {
    const asset = JSON.parse(raw);
    assert.ok(asset.fr > 0 && asset.op > asset.ip);
    assert.ok(asset.w > 0 && asset.h > 0);
    assert.ok(Array.isArray(asset.layers) && asset.layers.length > 0);
  }
  const feedback = await read("../src/components/motion/MotionFeedback.tsx");
  const planner = await read("../src/components/TripPlannerPage.tsx");
  const app = await read("../src/App.tsx");
  assert.match(feedback, /kojachee-success\.json/);
  assert.match(feedback, /kojachee-empty\.json/);
  assert.match(feedback, /kojachee-attention\.json/);
  assert.match(planner, /MotionFeedback variant="success"/);
  assert.match(planner, /MotionFeedback variant="empty"/);
  assert.match(app, /kojachee-brand\.json/);
  assert.match(app, /نشان متحرک کجاچی/);
});
