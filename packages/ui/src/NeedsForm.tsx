import type { Needs } from "@full-circle/core";
import { useEffect, useState } from "preact/hooks";
import { bedroomWords } from "./words.ts";

type Props = { needs: Needs; areas: string[]; submitLabel: string; onSubmit: (needs: Needs) => void; onChange?: () => void; idPrefix: string };

const FLOORS: [floor: number, label: string][] = [[0, "Ground"], [1, "1st"], [2, "2nd"], [3, "3rd"]];

export function NeedsForm({ needs, areas, submitLabel, onSubmit, onChange, idPrefix }: Props) {
  const [draft, setDraft] = useState(needs);
  const [error, setError] = useState("");
  // A draft from the assistant, or a change made elsewhere, replaces the form.
  useEffect(() => { setDraft(needs); setError(""); }, [JSON.stringify(needs)]);
  const change = (part: Partial<Needs>) => { setDraft({ ...draft, ...part }); setError(""); onChange?.(); };
  const submit = (event: Event) => {
    event.preventDefault();
    if (draft.areas.length === 0) return setError("Choose at least one area.");
    onSubmit(draft);
  };
  const { minBedrooms: min, maxBedrooms: max } = draft;
  /** The sizes are always a run, such as 1 to 3. Choosing one outside it stretches the run; clearing one cuts it there. */
  const size = (n: number, box: HTMLInputElement) => {
    if (box.checked) return change({ minBedrooms: Math.min(min, n), maxBedrooms: Math.max(max, n) });
    if (min === max) return void (box.checked = true);
    change(n === min ? { minBedrooms: n + 1 } : { maxBedrooms: n - 1 });
  };
  const floors = draft.maxFloor !== null && draft.maxFloor > 3 ? [...FLOORS, [draft.maxFloor, `${draft.maxFloor}th`] as (typeof FLOORS)[number]] : FLOORS;
  return (
    <form class="needs" onSubmit={submit} aria-describedby={error ? `${idPrefix}-error` : undefined}>
      <fieldset>
        <legend>Bedrooms <span class="soft">Pick one size or a few</span></legend>
        <div class="segments">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <label key={n}><input type="checkbox" aria-label={bedroomWords(n)} checked={n >= min && n <= max} onChange={(e) => size(n, e.currentTarget)} /><span>{n === 0 ? "Studio" : n}</span></label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>Highest floor</legend>
        <div class="segments">
          {floors.map(([n, label]) => (
            <label key={n}><input type="radio" name={`${idPrefix}-floor`} aria-label={n === 0 ? "Ground floor only" : `Up to the ${label} floor`} checked={draft.maxFloor === n} onChange={() => change({ maxFloor: n })} /><span>{label}</span></label>
          ))}
          <label><input type="radio" name={`${idPrefix}-floor`} aria-label="Any floor" checked={draft.maxFloor === null} onChange={() => change({ maxFloor: null })} /><span>Any</span></label>
        </div>
      </fieldset>
      <fieldset>
        <legend>Areas that work</legend>
        <div class="chips">
          {areas.map((area) => (
            <label key={area}>
              <input type="checkbox" checked={draft.areas.includes(area)}
                onChange={(e) => change({ areas: e.currentTarget.checked ? [...draft.areas, area] : draft.areas.filter((a) => a !== area) })} />
              <span>{area}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label class="switch">
        It must be step-free
        <input type="checkbox" checked={draft.stepFree} onChange={(e) => change({ stepFree: e.currentTarget.checked })} />
      </label>
      {error && <p class="error" id={`${idPrefix}-error`} role="alert">{error}</p>}
      <button type="submit">{submitLabel}</button>
    </form>
  );
}
