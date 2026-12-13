import { Lottie } from "lottie-react";

type LottieAssetProps = {
  src?: string;
  animationData?: object;
  label?: string;
  loop?: boolean;
};

export default function LottieAsset({ src, animationData, label = "انیمیشن کجاچی", loop = true }: LottieAssetProps) {
  if (!animationData) return <div className="kojachee-lottie-fallback" role="img" aria-label={label}><span/></div>;
  return <div className="kojachee-lottie-asset" role="img" aria-label={label}>
    <Lottie animationData={animationData} loop={loop} autoplay/>
  </div>;
}
