import { Lottie } from "lottie-react";

type LottieAssetProps = {
  src: string;
  label?: string;
  loop?: boolean;
};

export default function LottieAsset({ src, label = "انیمیشن کجاچی", loop = true }: LottieAssetProps) {
  return <div className="kojachee-lottie-asset" role="img" aria-label={label}>
    <Lottie src={src} loop={loop} autoplay/>
  </div>;
}
