import { DotLottieReact } from "@lottiefiles/dotlottie-react";

export default function DotLottieAsset({ src, label = "انیمیشن کجاچی", loop = true }: { src: string; label?: string; loop?: boolean }) {
  return <div className="kojachee-lottie-asset" role="img" aria-label={label}>
    <DotLottieReact src={src} autoplay loop={loop}/>
  </div>;
}
