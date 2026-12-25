import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { RefObject } from "preact";
import type { City, CityState, Place } from "./city/city.ts";
import { look } from "./look.tsx";

type Props = {
  state: CityState;
  ring?: boolean;
  districts?: number;
  /** The empty part of the page that the ring or the homes should fill. */
  view: RefObject<HTMLElement | null>;
  /** Where the homes stand, in pixels from the corner of `view`. */
  onPlaces: (places: Map<string, Place>) => void;
  /** Called when this computer can't draw the city. */
  onFlat: () => void;
  /** Changes when everyone should go round again. */
  replay?: number;
};

const still = matchMedia("(prefers-reduced-motion: reduce)");

/** The city behind the page. It loads after the page itself, which works without it. */
export function CityView({ state, ring = false, districts = 0, view, onPlaces, onFlat, replay = 0 }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const city = useRef<City | null>(null);
  const latest = useRef({ state, onPlaces, onFlat });
  latest.current = { state, onPlaces, onFlat };
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const [c, v] = [canvas.current!, view.current!];
    const sky = c.parentElement!;
    let gone = false;
    let shift = { x: 0, y: 0 };
    const fail = () => { city.current = null; setFailed(true); latest.current.onFlat(); };
    const fit = () => {
      const area = v.getBoundingClientRect();
      // On a phone the sky ends just under the ring. On a wide screen it fills the window.
      sky.style.setProperty("--reach", `${Math.round(area.bottom - sky.parentElement!.getBoundingClientRect().top)}px`);
      const box = c.getBoundingClientRect();
      shift = { x: area.left - box.left, y: area.top - box.top };
      if (box.width > 0 && area.height > 0) city.current?.fit(box.width, box.height, { ...shift, width: area.width, height: area.height });
    };
    const watch = new ResizeObserver(fit);
    import("./city/city.ts").then(({ City }) => {
      if (gone) return;
      city.current = new City(c, {
        ring, districts, look: look.value, still: still.matches, onFail: fail,
        onPlaces: (places) => latest.current.onPlaces(new Map([...places].map(([id, p]) => [id, { ...p, x: p.x - shift.x, top: p.top - shift.y, base: p.base - shift.y }]))),
      });
      city.current.set(latest.current.state);
      // The page around the view can move it without resizing it.
      for (const part of [c, v, sky.parentElement!]) watch.observe(part);
      fit();
      setReady(true);
    }).catch(fail);
    return () => { gone = true; watch.disconnect(); city.current?.destroy(); city.current = null; };
  }, []);

  const key = JSON.stringify(state);
  useLayoutEffect(() => city.current?.set(state), [key]);
  useEffect(() => look.subscribe((name) => city.current?.setLook(name)), []);
  useEffect(() => { if (replay > 0) city.current?.replay(); }, [replay]);

  return <div class="sky" data-ready={ready} aria-hidden="true">{!failed && <canvas ref={canvas} />}</div>;
}

/** Keeps a home's label with its building as the city moves. */
export function setPlace(el: HTMLElement, place: Place | undefined, room: number) {
  el.classList.toggle("placed", !!place);
  if (!place) return;
  const { x, top, base, half } = place;
  const label = (el.firstElementChild as HTMLElement).offsetWidth / 2;
  const nudge = Math.max(0, label + 4 - x) - Math.max(0, x + label + 4 - room);
  el.style.cssText = `left:${(x - half).toFixed(1)}px;top:${top.toFixed(1)}px;width:${(half * 2).toFixed(1)}px;height:${(base - top).toFixed(1)}px;--nudge:${nudge.toFixed(1)}px`;
}
