import type { Needs } from "@full-circle/core";
import { useEffect, useState } from "preact/hooks";
import { bedroomWords, sizeWords } from "./words.ts";

type Props = { needs: Needs; areas: string[]; submitLabel: string; onSubmit: (needs: Needs) => void; onChange?: () => void; idPrefix: string };

const FLOORS: [floor: number, label: string][] = [[0, "Ground"], [1, "1st"], [2, "2nd"], [3, "3rd"]];

export function NeedsForm({ needs, areas, submitLabel, onSubmit, onChange, idPrefix }: Props) {
  const [draft, setDraft] = useState(needs);
  const [error, setError] = useState("");
  // A draft from the assistant, or a change made elsewhere, replaces the form.
  useEffect(() => { setDraft(needs); setError(""); setFirst(null); }, [JSON.stringify(needs)]);
  /** The size just picked, while the next tap can still stretch it into a range. */
  const [first, setFirst] = useState<number | null>(null);
  const change = (part: Partial<Needs>) => { setDraft({ ...draft, ...part }); setError(""); onChange?.(); };
  const submit = (event: Event) => {
    event.preventDefault();
    if (draft.areas.length === 0) return setError("Choose at least one area.");
    onSubmit(draft);
  };
  const { minBedrooms: min, maxBedrooms: max } = draft;
  /** One tap picks a size. A tap on another size makes a range between them. The tap after that starts again. */
  const pick = (n: number) => {
    const range = first !== null && first !== n;
    setFirst(range ? null : n);
    change(range ? { minBedrooms: Math.min(first, n), maxBedrooms: Math.max(first, n) } : { minBedrooms: n, maxBedrooms: n });
  };
  const sizes = Array.from({ length: Math.max(5, needs.maxBedrooms, max) + 1 }, (_, n) => n);
  const hint = first !== null ? "Tap another for a range" : min !== max ? sizeWords(draft) : "Tap one size";
  const floors = draft.maxFloor !== null && draft.maxFloor > 3 ? [...FLOORS, [draft.maxFloor, `${draft.maxFloor}th`] as (typeof FLOORS)[number]] : FLOORS;
  return (
    <form class="needs" onSubmit={submit} aria-describedby={error ? `${idPrefix}-error` : undefined}>
      <div role="group" aria-labelledby={`${idPrefix}-sizes`}>
        <div class="size-head"><span class="legend" id={`${idPrefix}-sizes`}>Bedrooms</span><span class="soft" role="status">{hint}</span></div>
        <div class="segments sizes">
          {sizes.map((n) => (
            <button key={n} type="button" aria-label={bedroomWords(n)} aria-pressed={n >= min && n <= max} onClick={() => pick(n)}>{n === 0 ? "Studio" : n}</button>
          ))}
        </div>
      </div>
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
