import { DotLottieReact } from "@lottiefiles/dotlottie-react";

type LottieAssetProps = {
  src: string;
  label?: string;
  loop?: boolean;
};

export default function LottieAsset({ src, label = "انیمیشن کجاچی", loop = true }: LottieAssetProps) {
  return <div className="kojachee-lottie-asset" role="img" aria-label={label}>
    <DotLottieReact src={src} loop={loop} autoplay/>
  </div>;
}
