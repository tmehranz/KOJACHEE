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
