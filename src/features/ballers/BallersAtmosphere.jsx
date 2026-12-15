import useBallersMobile from "./useBallersMobile";

export default function BallersAtmosphere() {
  const mobile = useBallersMobile();
  return mobile ? <div className="ballers-atmosphere" aria-hidden="true"><div /></div> : null;
}
