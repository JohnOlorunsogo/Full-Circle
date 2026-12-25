import "./assistant.css";

type Engine = { mockLLM: boolean; publisherFundedLLM: boolean; byokKey?: string };
type Runtime = { boot(root: string, options: object): Promise<{ engine: Engine }> };

/** Loads the pinned agent runtime into #agent-app. The page keeps working if it fails. */
export async function bootAssistant(greeting: string): Promise<Engine | null> {
  const status = document.querySelector("#assistant-status")!;
  const base = new URL("./", document.baseURI).href;
  try {
    const { boot } = (await import(/* @vite-ignore */ `${base}runtime/index.js`)) as Runtime;
    const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: `${base}runtime/sandbox-worker.js` });
    const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
    status.textContent = needsKey
      ? "To chat, add your AI provider key in AI model settings below. Everything else on this page works without one."
      : "The assistant is ready.";
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (!needsKey && first) first.textContent = greeting;
    return engine;
  } catch (error) {
    status.textContent = "The assistant didn't load. Everything else on this page still works.";
    console.error("Assistant startup failed", error);
    return null;
  }
}
