import type { ReactNode } from "react";
import { AnimatedAsset } from "./AnimatedAsset";
import emptySrc from "../../assets/kojachee-empty.json?url";
import successSrc from "../../assets/kojachee-success.json?url";
import attentionSrc from "../../assets/kojachee-attention.json?url";

type MotionFeedbackProps = {
  variant: "empty" | "success" | "attention";
  label: string;
  detail?: string;
  fallback?: ReactNode;
};

const sources = { empty: emptySrc, success: successSrc, attention: attentionSrc };

export function MotionFeedback({ variant, label, detail, fallback }: MotionFeedbackProps) {
  return <div className={"kojachee-motion-feedback kojachee-motion-feedback-" + variant}>
    <AnimatedAsset kind="lottie" src={sources[variant]} label={label} loop={variant !== "success"}
      fallback={fallback || <span className="kojachee-motion-feedback-fallback" aria-hidden="true">{variant === "success" ? "✓" : variant === "attention" ? "!" : "✦"}</span>}/>
    <div><b>{label}</b>{detail && <small>{detail}</small>}</div>
  </div>;
}
