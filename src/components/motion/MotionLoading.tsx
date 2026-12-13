import { AnimatedAsset } from "./AnimatedAsset";
import animationSrc from "../../assets/kojachee-loader.json?url";

export function MotionLoading({ label = "در حال آماده‌سازی کجاچی…" }: { label?: string }) {
  return <div className="kojachee-motion-loading" role="status" aria-live="polite">
    <AnimatedAsset kind="lottie" src={animationSrc} label={label} fallback={<span className="kojachee-motion-spinner" aria-hidden="true"/>}/>
    <span>{label}</span>
  </div>;
}
