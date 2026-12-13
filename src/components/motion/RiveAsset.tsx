import { useRive, Layout, Fit, Alignment } from "@rive-app/react-canvas";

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
    layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center })
  });
  return <div className="kojachee-rive-asset" role="img" aria-label={label}><RiveComponent/></div>;
}
