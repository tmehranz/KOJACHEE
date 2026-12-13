import { useRive, Layout, Fit, Alignment } from "@rive-app/react-canvas";

const riveLayout = new Layout({ fit: Fit.Contain, alignment: Alignment.Center });

type RiveAssetProps = {
  src: string;
  stateMachine?: string;
  label?: string;
};

export function RiveAsset({ src, stateMachine, label = "انیمیشن تعاملی کجاچی" }: RiveAssetProps) {
  const { RiveComponent } = useRive({
    src,
    autoplay: true,
    stateMachines: stateMachine,
    layout: riveLayout
  });
  return <div className="kojachee-rive-asset" role="img" aria-label={label}><RiveComponent/></div>;
}
