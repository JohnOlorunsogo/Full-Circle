/** Talks to one landlord's action bridge from page code, with the runtime's own client. */
type Client = {
  connect(popup?: boolean): Promise<void>;
  request(type: "execute", payload: object): Promise<unknown>;
  dispose(): void;
};
type Transport = {
  ActionBridgeClient: new (url: string, brand: string) => Client;
  setActionWindowPrompt(prompt: (info: { url: string }) => Promise<Window>): void;
};

const TIMEOUT = 8000;
const transport = import(/* @vite-ignore */ new URL("runtime/action-transport.js", document.baseURI).href) as Promise<Transport>;
let loaded: Transport | undefined;
void transport.then((t) => (loaded = t));

const execute = (client: Client, name: string, args: object) =>
  client.request("execute", { name, args, requestId: crypto.randomUUID(), slyData: {} });

export class WindowBlocked extends Error {}

export class LandlordBridge {
  #url: string;
  #client: Client | null = null;
  #queue: Promise<unknown> = Promise.resolve();

  constructor(site: string, private readonly name: string) {
    this.#url = `${site}/bridge/action-bridge.html`;
  }

  /** Reads run one at a time, because a bridge refuses a second question while it answers one. */
  read(action: string, args: object): Promise<unknown> {
    const turn = this.#queue.then(() => this.#read(action, args));
    this.#queue = turn.catch(() => {});
    return turn;
  }

  async #read(action: string, args: object): Promise<unknown> {
    const { ActionBridgeClient } = await transport;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${this.name} didn't answer in time.`)), TIMEOUT);
    });
    const ask = async () => {
      if (!this.#client) {
        this.#client = new ActionBridgeClient(this.#url, this.name);
        await this.#client.connect();
      }
      return execute(this.#client, action, args);
    };
    try {
      return await Promise.race([ask(), late]);
    } catch (error) {
      // Start again with a fresh frame next time.
      this.#client?.dispose();
      this.#client = null;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * Opens the landlord's own window and waits for the visitor's choice there. Call it
   * straight from a click, or the browser blocks the window.
   */
  async confirmInWindow(action: string, args: object): Promise<unknown> {
    if (!loaded) throw new WindowBlocked("Still loading. Try again in a moment.");
    // This replaces the chat's own prompt. No agent here can start a landlord's write, so the chat never needs it.
    loaded.setActionWindowPrompt(({ url }) => {
      const opened = window.open(url, "_blank", "popup,width=720,height=760");
      return opened ? Promise.resolve(opened) : Promise.reject(new WindowBlocked("Your browser blocked the window. Allow pop-ups for this page, then try again."));
    });
    const client = new loaded.ActionBridgeClient(this.#url, this.name);
    try {
      await client.connect(true);
      return await execute(client, action, args);
    } finally {
      client.dispose();
    }
  }
}
