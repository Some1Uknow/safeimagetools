
import { useI18n } from "./i18n/I18nProvider";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

/** Preview-only zoom/pan; output pixels are unaffected. Uses the phone-validated native touch path. */
export function GesturePreview({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  const { tx } = useI18n();

  const surfaceRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const surface = surfaceRef.current, content = contentRef.current;
    if (!surface || !content) return;
    let zoom = 1, x = 0, y = 0;
    let gesture: { distance: number; zoom: number; x: number; y: number; cx: number; cy: number; count: number } | null = null;
    const center = (touches: TouchList) => ({ x: touches.length > 1 ? (touches[0].clientX + touches[1].clientX) / 2 : touches[0].clientX, y: touches.length > 1 ? (touches[0].clientY + touches[1].clientY) / 2 : touches[0].clientY });
    const begin = (event: TouchEvent) => {
      event.preventDefault();
      if (!event.touches.length) { gesture = null; return; }
      const bounds = surface.getBoundingClientRect(), c = center(event.touches);
      gesture = { distance: event.touches.length > 1 ? Math.max(1, Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY)) : 1, zoom, x, y, cx: c.x - bounds.left - bounds.width / 2, cy: c.y - bounds.top - bounds.height / 2, count: event.touches.length };
    };
    const move = (event: TouchEvent) => {
      event.preventDefault();
      if (!gesture || !event.touches.length) return;
      if (event.touches.length !== gesture.count) { begin(event); return; }
      const bounds = surface.getBoundingClientRect(), c = center(event.touches);
      const distance = event.touches.length > 1 ? Math.hypot(event.touches[0].clientX - event.touches[1].clientX, event.touches[0].clientY - event.touches[1].clientY) : 1;
      zoom = Math.max(1, Math.min(5, gesture.zoom * distance / gesture.distance));
      const factor = zoom / gesture.zoom;
      x = c.x - bounds.left - bounds.width / 2 - (gesture.cx - gesture.x) * factor;
      y = c.y - bounds.top - bounds.height / 2 - (gesture.cy - gesture.y) * factor;
      content.style.transform = `translate(${x}px, ${y}px) scale(${zoom})`;
    };
    const reset = () => { zoom = 1; x = 0; y = 0; gesture = null; content.style.transform = ""; };
    surface.addEventListener("touchstart", begin, {passive:false});
    surface.addEventListener("touchmove", move, {passive:false});
    surface.addEventListener("touchend", begin, {passive:false});
    surface.addEventListener("touchcancel", begin, {passive:false});
    surface.addEventListener("dblclick", reset);
    return () => {
      surface.removeEventListener("touchstart", begin); surface.removeEventListener("touchmove", move);
      surface.removeEventListener("touchend", begin); surface.removeEventListener("touchcancel", begin); surface.removeEventListener("dblclick", reset);
    };
  }, []);
  return <div ref={surfaceRef} data-gesture-preview className={className} style={{...style, touchAction:"none", userSelect:"none", WebkitUserSelect:"none", WebkitTouchCallout:"none"}}><div ref={contentRef} className="flex max-h-full min-h-0 w-full items-center justify-center">{tx(children)}</div></div>;
}
