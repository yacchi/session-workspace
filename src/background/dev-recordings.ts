const RECORDINGS_KEY = "dev.recordings";

export interface DevRecording {
  urlIncludes: string;
  status: number;
  contentType: string;
  body: string;
}

export type DevRecordings = DevRecording[];

const isRecording = (value: unknown): value is DevRecording => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.urlIncludes === "string" &&
    row.urlIncludes.length > 0 &&
    typeof row.status === "number" &&
    Number.isInteger(row.status) &&
    row.status >= 100 &&
    row.status <= 599 &&
    typeof row.contentType === "string" &&
    typeof row.body === "string"
  );
};

export const readDevRecordings = async (): Promise<DevRecordings | null> => {
  try {
    const stored = (await chrome.storage.session.get(RECORDINGS_KEY))[
      RECORDINGS_KEY
    ];
    if (!Array.isArray(stored) || stored.length === 0) return null;
    return stored.every(isRecording) ? (stored as DevRecordings) : null;
  } catch {
    return null;
  }
};

export const recordingFor = (
  recordings: DevRecordings,
  url: string,
): DevRecording | null =>
  recordings.find((recording) => url.includes(recording.urlIncludes)) ?? null;

export const responseFor = (recording: DevRecording): Response =>
  new Response(recording.body, {
    status: recording.status,
    headers: { "content-type": recording.contentType },
  });

export const installDevRecordings = (): void => {
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(
      typeof input === "string"
        ? input
        : input instanceof URL
          ? input.href
          : input.url,
    );
    const recordings = await readDevRecordings();
    if (recordings === null) return real(input, init);
    const recording = recordingFor(recordings, url);
    return recording === null ? real(input, init) : responseFor(recording);
  };
};
