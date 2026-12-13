export interface SandboxWindowPort {
  postMessage(message: unknown, targetOrigin: string): void;
}

export interface SandboxFramePort {
  ready(): Promise<SandboxWindowPort | null>;
  recreate(): void;
}

export interface SandboxFrameElement {
  addEventListener(type: "load", listener: () => void): void;
  readonly contentWindow: SandboxWindowPort | null;
  remove(): void;
}

export const SANDBOX_FRAME_READY_TIMEOUT_MS = 2_000;

export const SANDBOX_FRAME_TITLE = "Configuration script sandbox";

export const createSandboxFrameElement = (): SandboxFrameElement => {
  const frame = document.createElement("iframe");
  frame.src = "sandbox.html";
  frame.hidden = true;
  frame.title = SANDBOX_FRAME_TITLE;
  document.body.append(frame);
  return frame;
};

export class SandboxFrame implements SandboxFramePort {
  private element: SandboxFrameElement | null = null;
  private pending: Promise<SandboxWindowPort | null> | null = null;

  constructor(
    private readonly create: () => SandboxFrameElement = createSandboxFrameElement,
    private readonly readyTimeoutMs = SANDBOX_FRAME_READY_TIMEOUT_MS,
  ) {}

  ready(): Promise<SandboxWindowPort | null> {
    if (this.pending) return this.pending;
    let element: SandboxFrameElement;
    try {
      element = this.create();
    } catch {
      return Promise.resolve(null);
    }
    this.element = element;
    this.pending = new Promise<SandboxWindowPort | null>((resolve) => {
      let settled = false;
      const settle = (value: SandboxWindowPort | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => settle(null), this.readyTimeoutMs);
      element.addEventListener("load", () => settle(element.contentWindow));
    });
    return this.pending;
  }

  recreate(): void {
    this.removeElement();
    this.element = null;
    this.pending = null;
  }

  private removeElement(): void {
    try {
      this.element?.remove();
    } catch {
      return;
    }
  }
}
