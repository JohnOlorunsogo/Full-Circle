import type { Home } from "@full-circle/core";
import { Building, type Place } from "@full-circle/ui";
import { useLayoutEffect, useRef } from "preact/hooks";
import { landlordOf } from "./search.ts";
import { CENTER, RADIUS, VIEW, arc, place } from "./track.ts";

type Props = { homes: Home[]; n: number; moves: { i: number; n: number; cut: boolean }[]; lost: (h: Home) => boolean; onPlaces: (places: Map<string, Place>) => void };

/** The ring as a plain drawing, for computers that can't draw the city. */
export function FlatRing({ homes, n, moves, lost, onPlaces }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const spots = homes.map((home, i) => ({ home, ...place(i, n) }));
  const key = homes.map((h) => h.id).join();
  useLayoutEffect(() => {
    const put = () => {
      const { width, height, top: from } = svg.current!.getBoundingClientRect();
      const above = from - svg.current!.parentElement!.getBoundingClientRect().top;
      const scale = Math.min(width / VIEW.width, height / VIEW.height);
      const [left, top] = [(width - VIEW.width * scale) / 2, above + (height - VIEW.height * scale) / 2];
      onPlaces(new Map(spots.map(({ home, x, y }) => [home.id, { x: left + x * scale, top: top + (y - 178) * scale, base: top + (y + 50) * scale, half: 76 * scale }])));
    };
    const watch = new ResizeObserver(put);
    watch.observe(svg.current!);
    return () => watch.disconnect();
  }, [key, n]);
  return (
    <svg ref={svg} class="flat" viewBox={`0 0 ${VIEW.width} ${VIEW.height}`} aria-hidden="true">
      <g transform={`translate(${CENTER.x} ${CENTER.y}) scale(1 0.5)`}>
        <circle class="flat-track" r={RADIUS} />
        {moves.map((m) => <path class={m.cut ? "flat-move cut" : "flat-move"} d={arc(m.i, m.n)} />)}
      </g>
      {[...spots].sort((a, b) => a.y - b.y).map(({ home, x, y }) => (
        <g data-tone={landlordOf(home.id).id} transform={`translate(${x} ${y})`}>
          <ellipse class="flat-plot" rx="92" ry="46" />
          <Building kind={landlordOf(home.id).building} tone={landlordOf(home.id).id} home={home} dark={lost(home)} />
        </g>
      ))}
    </svg>
  );
}
