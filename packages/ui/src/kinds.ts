export const BUILDINGS = ["tower", "terrace", "wharf", "court"] as const;
/** Each landlord has its own kind of building. */
export type BuildingKind = (typeof BUILDINGS)[number];
