import type { DevRecordings } from "../background/dev-recordings";

export interface DevSurfaceDeps {
  document: Document;
  setRecordings: (recordings: DevRecordings | null) => Promise<void>;
  startDirectSwitch: (targetProfileName: string) => Promise<{
    ok: boolean;
    code?: string;
  }>;
}

export interface DevSurface {
  element: HTMLElement;
}

export const createDevSurface = (deps: DevSurfaceDeps): DevSurface => {
  const { document } = deps;
  const element = document.createElement("section");
  element.className = "options-dev-surface";

  const heading = document.createElement("h2");
  heading.textContent = "Development surface";
  element.append(heading);

  const note = document.createElement("p");
  note.textContent =
    "Not present in a released build. Starts a switch the way the popup would, for driving the extension when the popup cannot be opened.";
  element.append(note);

  const input = document.createElement("input");
  input.type = "text";
  input.id = "dev-surface-profile";
  input.placeholder = "profile name";
  element.append(input);

  const button = document.createElement("button");
  button.type = "button";
  button.id = "dev-surface-switch";
  button.textContent = "Start direct switch";
  element.append(button);

  const recordingsLabel = document.createElement("label");
  recordingsLabel.htmlFor = "dev-surface-recordings";
  recordingsLabel.textContent = "Recorded answers (JSON, empty for none)";
  element.append(recordingsLabel);

  const recordings = document.createElement("textarea");
  recordings.id = "dev-surface-recordings";
  recordings.rows = 6;
  element.append(recordings);

  const apply = document.createElement("button");
  apply.type = "button";
  apply.id = "dev-surface-apply-recordings";
  apply.textContent = "Replay these";
  element.append(apply);

  const status = document.createElement("p");
  status.id = "dev-surface-status";
  status.setAttribute("role", "status");
  element.append(status);

  apply.addEventListener("click", () => {
    void (async () => {
      const text = recordings.value.trim();
      if (text.length === 0) {
        await deps.setRecordings(null);
        status.textContent = "replaying nothing — the real service answers";
        return;
      }
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch (error) {
        status.textContent = `not JSON: ${String(error)}`;
        return;
      }
      if (!Array.isArray(parsed)) {
        status.textContent = "a script is a LIST of recordings";
        return;
      }
      try {
        await deps.setRecordings(parsed as DevRecordings);
        status.textContent = `wrote ${parsed.length} recording(s)`;
      } catch (error) {
        status.textContent = `threw: ${String(error)}`;
      }
    })();
  });

  button.addEventListener("click", () => {
    void (async () => {
      const profileName = input.value.trim();
      if (!profileName) {
        status.textContent = "Name a profile first.";
        return;
      }
      button.disabled = true;
      status.textContent = `Starting ${profileName}…`;
      try {
        const result = await deps.startDirectSwitch(profileName);
        status.textContent = result.ok
          ? `ok: ${profileName}`
          : `refused: ${result.code ?? "unknown"}`;
      } catch (error) {
        status.textContent = `threw: ${String(error)}`;
      } finally {
        button.disabled = false;
      }
    })();
  });

  return { element };
};
