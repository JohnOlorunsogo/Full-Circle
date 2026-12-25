// Shows a proposed ring in this landlord's own window and waits for the visitor.
// Nothing is saved until they confirm here.
import { NAME } from "../config.js";
import { api } from "../api.js";

const FLOORS = ["ground floor", "first floor", "second floor", "third floor"];
const describe = (h) =>
  `${h.bedrooms === 0 ? "studio" : `${h.bedrooms} bedroom${h.bedrooms === 1 ? "" : "s"}`}, ${FLOORS[h.floor] ?? `floor ${h.floor}`}, ${h.area}`;

function element(tag, text = "", className = "") {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function stylesheet(path) {
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = new URL(path, import.meta.url).href;
  return link;
}

export async function confirmProposal(args, { callerOrigin }) {
  const review = await api("review", args);
  if (!review.ok) return review;
  const self = review.moves.find((m) => m.self);
  const others = review.moves.filter((m) => !m.self);

  document.documentElement.lang = "en";
  // Night or day, as last chosen on this site. Reading it can fail when storage is off.
  try { document.documentElement.dataset.look = localStorage.getItem("look") ?? "night"; } catch { /* Night. */ }
  document.title = `Confirm with ${NAME}`;
  document.head.append(stylesheet("../theme.css"), stylesheet("../window.css"));
  const heading = element("h1", self ? "Put your home forward for this swap?" : "Send this swap to our tenants?");
  heading.tabIndex = -1;
  const list = element("ul");
  if (self) list.append(element("li", `You would leave ${self.from} and move to ${self.to.id}: ${describe(self.to)}.`));
  for (const m of others) {
    list.append(element("li", `We will ask the household in ${m.from} if they want to move to ${m.to.id}: ${describe(m.to)}.`));
  }
  const alert = element("p", "", "error");
  alert.setAttribute("role", "alert");
  const yes = element("button", self ? "Yes, put my home forward" : "Send to our tenants");
  const no = element("button", "Don't send", "quiet");
  const actions = element("div", "", "actions");
  actions.append(yes, no);
  const main = element("main");
  main.append(
    heading,
    element("p", `Full Circle at ${new URL(callerOrigin).host} asked for this. It is a ring of ${args.moves.length} homes.`),
    list,
    element("p", "This is not permission to move. Every household must agree, and then each one applies to its own landlord. The proposal ends after 7 days."),
    alert,
    actions,
  );
  document.body.append(element("header", NAME), main);
  heading.focus();

  return new Promise((resolve) => {
    no.addEventListener("click", () => resolve({ ok: false, cancelled: true, reason: "You chose not to send it. Nothing was saved." }));
    yes.addEventListener("click", async () => {
      yes.disabled = no.disabled = true;
      alert.textContent = "";
      try {
        const saved = await api("propose", args);
        resolve(saved.ok ? { ok: true, reference: saved.reference, expiresAt: saved.expiresAt } : saved);
      } catch (error) {
        // Sending the same proposal again is safe: the server keeps the first one.
        alert.textContent = `${error.message} You can try again. It won't be sent twice.`;
        yes.disabled = no.disabled = false;
      }
    });
  });
}
