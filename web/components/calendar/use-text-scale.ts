import { useEffect, useState } from "react";

const USUAL = 16;

/** How much larger than usual the student has set the text in the browser: 2 is 200%. */
export function useTextScale(): number {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return;
    const probe = document.createElement("span");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;visibility:hidden;width:1rem;height:0";
    document.body.append(probe);
    const observer = new ResizeObserver(() => setScale(probe.offsetWidth / USUAL || 1));
    observer.observe(probe);
    return () => {
      observer.disconnect();
      probe.remove();
    };
  }, []);
  return scale;
}
