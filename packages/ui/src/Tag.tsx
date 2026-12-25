import type { Home } from "@full-circle/core";
import type { ComponentChildren } from "preact";
import { bedroomWords, floorWords } from "./words.ts";

/** The nameplate in front of a home. Its top edge is its landlord's color. */
export function Tag({ home, tone, title, children }: { home: Home; tone: string; title?: string; children?: ComponentChildren }) {
  return (
    <div class="tag" data-tone={tone}>
      <strong>{title ?? home.id}</strong>
      <span>{bedroomWords(home.bedrooms)}</span>
      <span>{floorWords(home.floor)}</span>
      <span>{home.area}</span>
      {children}
    </div>
  );
}
