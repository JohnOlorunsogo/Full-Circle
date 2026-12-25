// Calls this landlord's own server. Used by the bridge, the confirmation window and the assistant.
export const SHARED_SESSION = "SHAREDDEMX";

/** Reads with short answers use GET. Everything else, including any change, uses POST. */
const GETS = new Set(["list_homes", "proposal_status"]);

export async function api(name, body) {
  const url = new URL(`./api/${name}`, import.meta.url);
  if (GETS.has(name)) url.search = new URLSearchParams(body);
  const response = await fetch(url, GETS.has(name) ? {} : {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const reply = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(reply.error || `The landlord's server answered ${response.status}.`);
  return reply;
}
