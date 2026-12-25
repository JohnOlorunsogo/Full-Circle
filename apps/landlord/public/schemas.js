// Input schemas for the shared actions, in the subset of JSON Schema the runtime supports.
// The server checks every request again.
const text = (description, minLength, maxLength) => ({ type: "string", minLength, maxLength, description });
const object = (properties, required = Object.keys(properties)) => ({ type: "object", additionalProperties: false, required, properties });

export const session = text("The visitor's demo code.", 10, 10);
export const proposal = text("The proposal's id.", 36, 36);
export const home = object({
  id: text("Home reference, such as EAS-212.", 7, 7),
  area: text("Area.", 1, 30),
  bedrooms: { type: "integer", minimum: 0, maximum: 9 },
  floor: { type: "integer", minimum: 0, maximum: 50, description: "0 is the ground floor." },
  stepFree: { type: "boolean" },
});
export { object };
