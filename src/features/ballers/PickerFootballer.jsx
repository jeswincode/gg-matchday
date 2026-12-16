import { useId } from "react";

export default function PickerFootballer({ playing, floor }) {
  const figure = useId();
  const ball = useId();

  return <svg className="bl-picker-footballer" viewBox="0 0 36 48" aria-hidden="true" focusable="false"
    data-playing={playing || undefined} style={{ "--bl-footballer-floor": floor + "px" }}>
    <defs>
      <g id={figure} className="bl-footballer-figure">
        <path fill="#110f1b" d="M12 2h9v2h2v9h-3v2h4v3h3v6h-5v5h-1v7h-7v-4h-3v4H4v-5h4v-5H6v-9h4v-4H9V5h3z" />
        <path fill="#43273a" d="M12 4h9v3h-4v2h-6V6h1z" />
        <path fill="#dc9d72" d="M14 8h7v4h-3v3h-5v-3h-2V9h3zM7 19h3v5H7zM22 20h3v3h-3z" />
        <path fill="var(--bl-accent)" d="M11 15h9v3h3v3h-4v5h-9v-6H8v-3h3z" />
        <path fill="var(--bl-ink)" d="M14 18h4v2h-2v4h-2z" />
        <path fill="#262239" d="M10 25h10v5H9z" />
        <path fill="var(--bl-accent)" d="M9 30h3v3H9z" />
        <path fill="var(--bl-ink)" d="M5 33h7v2H5z" />
        <g className="bl-footballer-leg">
          <path fill="#110f1b" d="M15 27h5v5h6v4H15z" />
          <path fill="#dc9d72" d="M16 29h3v2h-3z" />
          <path fill="var(--bl-accent)" d="M16 31h3v2h-3z" />
          <path fill="var(--bl-ink)" d="M16 33h9v2h-9z" />
        </g>
      </g>
      <g id={ball} className="bl-footballer-ball">
        <path fill="#110f1b" d="M26 31h5v1h1v3h-1v1h-5v-1h-1v-3h1z" />
        <path fill="#f3ebdb" d="M26 32h5v3h-5z" />
        <path fill="#51465d" d="M28 33h2v2h-2z" />
      </g>
      <linearGradient id={figure + "-fade"} x2="0%" y2="100%">
        <stop stopColor="white" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </linearGradient>
      <mask id={figure + "-reflection"}><path fill={"url(#" + figure + "-fade)"} d="M0 36h36v10H0z" /></mask>
    </defs>
    <ellipse cx="18" cy="37" rx="15" ry="2" fill="var(--bl-signal)" opacity=".23" />
    <g mask={"url(#" + figure + "-reflection)"} opacity=".24" transform="translate(0 49) scale(1 -.36)">
      <use href={"#" + figure} /><use href={"#" + ball} />
    </g>
    <use href={"#" + figure} /><use href={"#" + ball} />
  </svg>;
}
