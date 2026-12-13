import { lazy, Suspense } from "react";
import animationData from "../../assets/kojachee-loader.json";

const AnimatedAsset = lazy(() => import("./AnimatedAsset").then(module => ({ default: module.AnimatedAsset })));

export function MotionLoading({ label = "در حال آماده‌سازی کجاچی…" }: { label?: string }) {
  return <div className="kojachee-motion-loading" role="status" aria-live="polite">
    <Suspense fallback={<span className="kojachee-motion-spinner" aria-hidden="true"/>}>
      <AnimatedAsset kind="lottie" animationData={animationData} label={label} fallback={<span className="kojachee-motion-spinner" aria-hidden="true"/>}/>
    </Suspense>
    <span>{label}</span>
  </div>;
}
