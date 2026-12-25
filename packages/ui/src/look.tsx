import { signal } from "@preact/signals";
import type { LookName } from "./city/looks.ts";

/** Night or day, for the page and the city together. look.js sets it before the page is drawn. */
export const look = signal<LookName>(document.documentElement.dataset.look === "day" ? "day" : "night");

function change() {
  look.value = look.value === "day" ? "night" : "day";
  document.documentElement.dataset.look = look.value;
  try { localStorage.setItem("look", look.value); } catch { /* It lasts until the page closes. */ }
}

export const LookSwitch = () => {
  const next = look.value === "day" ? "night" : "day";
  return (
    <button class="look" aria-label={`Switch to ${next}`} title={`Switch to ${next}`} onClick={change}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <mask id="moon"><rect width="24" height="24" fill="#fff" /><circle class="look-bite" cx="17" cy="8" r="7.5" fill="#000" /></mask>
        <circle class="look-disc" cx="12" cy="12" r="5" mask="url(#moon)" />
        <g class="look-rays">{Array.from({ length: 8 }, (_, i) => <line x1="12" y1="1.5" x2="12" y2="4.2" transform={`rotate(${i * 45} 12 12)`} />)}</g>
      </svg>
    </button>
  );
};
