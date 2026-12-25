import type { Needs } from "@full-circle/core";
import { useEffect, useState } from "preact/hooks";
import { floorWords } from "./words.ts";

type Props = { needs: Needs; areas: string[]; submitLabel: string; onSubmit: (needs: Needs) => void; onChange?: () => void; idPrefix: string };

export function NeedsForm({ needs, areas, submitLabel, onSubmit, onChange, idPrefix }: Props) {
  const [draft, setDraft] = useState(needs);
  const [error, setError] = useState("");
  // A draft from the assistant, or a change made elsewhere, replaces the form.
  useEffect(() => { setDraft(needs); setError(""); }, [JSON.stringify(needs)]);
  const change = (part: Partial<Needs>) => { setDraft({ ...draft, ...part }); setError(""); onChange?.(); };
  const submit = (event: Event) => {
    event.preventDefault();
    if (draft.areas.length === 0) return setError("Choose at least one area.");
    if (draft.minBedrooms > draft.maxBedrooms) return setError("The fewest bedrooms can't be more than the most.");
    onSubmit(draft);
  };
  const beds = (value: number, set: (n: number) => void, id: string) => (
    <select id={id} value={value} onChange={(e) => set(Number(e.currentTarget.value))}>
      {[0, 1, 2, 3, 4, 5].map((n) => <option value={n}>{n === 0 ? "Studio" : n}</option>)}
    </select>
  );
  return (
    <form class="needs" onSubmit={submit} aria-describedby={error ? `${idPrefix}-error` : undefined}>
      <div class="needs-row">
        <label for={`${idPrefix}-min`}>Bedrooms</label>
        {beds(draft.minBedrooms, (n) => change({ minBedrooms: n, maxBedrooms: Math.max(n, draft.maxBedrooms) }), `${idPrefix}-min`)}
        <label for={`${idPrefix}-max`}>to</label>
        {beds(draft.maxBedrooms, (n) => change({ maxBedrooms: n, minBedrooms: Math.min(n, draft.minBedrooms) }), `${idPrefix}-max`)}
      </div>
      <div class="needs-row">
        <label for={`${idPrefix}-floor`}>Highest floor</label>
        <select id={`${idPrefix}-floor`} value={draft.maxFloor ?? "any"}
          onChange={(e) => change({ maxFloor: e.currentTarget.value === "any" ? null : Number(e.currentTarget.value) })}>
          {[0, 1, 2, 3].map((n) => <option value={n}>{n === 0 ? "Ground floor only" : `Up to the ${floorWords(n)}`}</option>)}
          <option value="any">Any floor</option>
        </select>
      </div>
      <fieldset>
        <legend>Areas that work</legend>
        {areas.map((area) => (
          <label class="check">
            <input type="checkbox" checked={draft.areas.includes(area)}
              onChange={(e) => change({ areas: e.currentTarget.checked ? [...draft.areas, area] : draft.areas.filter((a) => a !== area) })} />
            {area}
          </label>
        ))}
      </fieldset>
      <label class="check">
        <input type="checkbox" checked={draft.stepFree} onChange={(e) => change({ stepFree: e.currentTarget.checked })} />
        It must be step-free
      </label>
      {error && <p class="error" id={`${idPrefix}-error`} role="alert">{error}</p>}
      <button type="submit">{submitLabel}</button>
    </form>
  );
}
