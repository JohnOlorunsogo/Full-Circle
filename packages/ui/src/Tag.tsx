import type { Home } from "@full-circle/core";
import type { ComponentChildren } from "preact";
import { bedroomWords, floorWords } from "./words.ts";

/** A home's label, in its landlord's color. */
export function Tag({ home, tone, title, children }: { home: Home; tone: string; title?: string; children?: ComponentChildren }) {
  return (
    <div class="tag" data-tone={tone}>
      <strong>{title ?? home.id}</strong>
      <span>{home.area}</span>
      <span class="facts">{`${bedroomWords(home.bedrooms)}, ${floorWords(home.floor)}`}</span>
      {children}
    </div>
  );
}
