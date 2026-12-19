import { useLayoutEffect, useRef } from "react";

export default function MobileSegments({ label, value, options, onChange, className = "" }) {
  const active = useRef(null);
  useLayoutEffect(() => {
    const button = active.current;
    const strip = button?.parentElement;
    if (!strip || strip.scrollWidth <= strip.clientWidth) return;
    const selected = button.getBoundingClientRect();
    const visible = strip.getBoundingClientRect();
    if (selected.left < visible.left || selected.right > visible.right) {
      strip.scrollLeft += selected.left - visible.left - (strip.clientWidth - button.offsetWidth) / 2;
    }
  }, [value]);

  return <div className={`bl-mobile-segments ${className}`.trim()} role="group" aria-label={label} data-no-tab-swipe>
    {options.map(([key, text]) => <button key={key} type="button" aria-pressed={value === key}
      ref={value === key ? active : undefined} onClick={() => onChange(key)}>{text}</button>)}
  </div>;
}
