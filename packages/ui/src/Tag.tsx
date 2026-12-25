import type { Home } from "@full-circle/core";
import type { ComponentChildren } from "preact";
import { bedroomWords, floorWords } from "./words.ts";

/** A home, drawn as the key tag on its door key. The plastic is its landlord's color. */
export function Tag({ home, tone, title, children }: { home: Home; tone: string; title?: string; children?: ComponentChildren }) {
  return (
    <div class="tag" data-tone={tone}>
      <span class="tag-hole" aria-hidden="true" />
      <div class="tag-paper">
        <strong>{title ?? home.id}</strong>
        <span>{bedroomWords(home.bedrooms)}</span>
        <span>{floorWords(home.floor)}</span>
        <span>{home.area}</span>
        {children}
      </div>
    </div>
  );
}
