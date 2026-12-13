import { lazy, Suspense } from "react";
import animationSrc from "../../assets/kojachee-loader.json?url";

const AnimatedAsset = lazy(() => import("./AnimatedAsset").then(module => ({ default: module.AnimatedAsset })));

export function MotionLoading({ label = "در حال آماده‌سازی کجاچی…" }: { label?: string }) {
  return <div className="kojachee-motion-loading" role="status" aria-live="polite">
    <Suspense fallback={<span className="kojachee-motion-spinner" aria-hidden="true"/>}>
      <AnimatedAsset kind="lottie" src={animationSrc} label={label} fallback={<span className="kojachee-motion-spinner" aria-hidden="true"/>}/>
    </Suspense>
    <span>{label}</span>
  </div>;
}
