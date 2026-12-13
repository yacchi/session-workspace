export const OFFSCREEN_DOCUMENT_PATH = "offscreen.html";

export const OFFSCREEN_JUSTIFICATION =
  "Runs the user's configuration script inside a sandboxed iframe, which a service worker cannot host.";

export interface OffscreenDocumentPort {
  acquire(): Promise<void>;
  release(): Promise<void>;
}

interface OffscreenApi {
  hasDocument(): Promise<boolean>;
  createDocument(parameters: {
    url: string;
    reasons: `${chrome.offscreen.Reason}`[];
    justification: string;
  }): Promise<void>;
  closeDocument(): Promise<void>;
}

export class ChromeOffscreenDocument implements OffscreenDocumentPort {
  private claims = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(private readonly api: OffscreenApi = chrome.offscreen) {}

  acquire(): Promise<void> {
    return this.serialize(async () => {
      if (!(await this.api.hasDocument()))
        await this.api.createDocument({
          url: OFFSCREEN_DOCUMENT_PATH,
          reasons: ["IFRAME_SCRIPTING"],
          justification: OFFSCREEN_JUSTIFICATION,
        });
      this.claims += 1;
    });
  }

  release(): Promise<void> {
    return this.serialize(async () => {
      this.claims = Math.max(0, this.claims - 1);
      if (this.claims > 0) return;
      try {
        if (await this.api.hasDocument()) await this.api.closeDocument();
      } catch {
        return;
      }
    });
  }

  private serialize(step: () => Promise<void>): Promise<void> {
    const queued = this.queue.then(step, step);
    this.queue = queued.then(
      () => undefined,
      () => undefined,
    );
    return queued;
  }
}
