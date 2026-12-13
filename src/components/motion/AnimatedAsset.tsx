import { Suspense, lazy, type ReactNode } from "react";

const LottieAsset = lazy(() => import("./LottieAsset"));
const DotLottieAsset = lazy(() => import("./DotLottieAsset"));
const RiveAsset = lazy(() => import("./RiveAsset").then(module => ({ default: module.RiveAsset })));

type AnimatedAssetProps = {
  kind: "lottie" | "dotlottie" | "rive";
  src?: string;
  animationData?: object;
  stateMachine?: string;
  label?: string;
  loop?: boolean;
  fallback?: ReactNode;
};

export function AnimatedAsset({ kind, src, animationData, stateMachine, label, loop = true, fallback = null }: AnimatedAssetProps) {
  if (kind === "lottie" && !animationData && !src) return <>{fallback}</>;
  if (kind === "dotlottie" && !src) return <>{fallback}</>;
  if (kind === "rive" && !src) return <>{fallback}</>;

  return (
    <Suspense fallback={<>{fallback}</>}>
      {kind === "lottie"
        ? <LottieAsset src={src} animationData={animationData} label={label} loop={loop}/>
        : kind === "dotlottie"
          ? <DotLottieAsset src={src!} label={label} loop={loop}/>
          : <RiveAsset src={src!} stateMachine={stateMachine} label={label}/>}
    </Suspense>
  );
}
