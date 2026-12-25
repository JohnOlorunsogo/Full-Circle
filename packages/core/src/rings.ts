import { MAX_RING } from "./schemas.ts";

/** For each home, the homes its household could move to. */
export type Edges = ReadonlyMap<string, ReadonlySet<string>>;

/**
 * Every closed loop of two to `max` homes through the visitor's home. A ring lists homes
 * in order: each household moves to the next one, and the last moves to the first.
 * Shorter rings come first, because fewer people can drop out. Ties sort by id, so the
 * same answers always give the same order.
 */
export function findRings(edges: Edges, visitor: string, max = MAX_RING): string[][] {
  const rings: string[][] = [];
  const walk = (path: string[]) => {
    const next = [...(edges.get(path[path.length - 1]!) ?? [])];
    if (path.length > 1 && next.includes(visitor)) rings.push(path);
    if (path.length === max) return;
    for (const home of next) if (!path.includes(home)) walk([...path, home]);
  };
  walk([visitor]);
  return rings.sort((a, b) => a.length - b.length || (a.join() < b.join() ? -1 : 1));
}
