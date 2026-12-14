import { networkDeadline } from "../domain/network-deadline";
import { DEFAULT_S3_TIMEOUT_MS } from "../domain/s3-configuration";
import { readCappedText } from "./capped-response";
import { signS3Get } from "./sigv4";

export type OrganizationObjectFailure =
  | "ACCESS_DENIED"
  | "NOT_FOUND"
  | "UNAVAILABLE"
  | "TOO_LARGE";

export type OrganizationObjectRead =
  | { ok: true; text: string }
  | { ok: false; code: OrganizationObjectFailure };

export interface OrganizationObjectRequest {
  url: URL;
  region: string;
  expectedBucketOwner: string;
  credentials: {
    accessKeyId: string;
    secretAccessKey: string;
    sessionToken: string;
  };
  maxBytes: number;
  signal?: AbortSignal;
}

export type OrganizationObjectReader = (
  request: OrganizationObjectRequest,
) => Promise<OrganizationObjectRead>;

const UNAVAILABLE: OrganizationObjectRead = {
  ok: false,
  code: "UNAVAILABLE",
};

export const createOrganizationObjectReader =
  (ports: {
    fetch: typeof fetch;
    now: () => number;
  }): OrganizationObjectReader =>
  async (request) => {
    let signed;
    try {
      signed = await signS3Get({
        url: request.url,
        region: request.region,
        credentials: request.credentials,
        now: new Date(ports.now()),
        expectedBucketOwner: request.expectedBucketOwner,
      });
    } catch {
      return UNAVAILABLE;
    }
    try {
      const deadline = networkDeadline(DEFAULT_S3_TIMEOUT_MS);
      const response = await ports.fetch(signed.url, {
        method: "GET",
        headers: signed.headers,
        body: null,
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: request.signal
          ? AbortSignal.any([deadline, request.signal])
          : deadline,
      });
      if (response.redirected || response.type === "opaqueredirect")
        return UNAVAILABLE;
      if (response.status === 401 || response.status === 403)
        return { ok: false, code: "ACCESS_DENIED" };
      if (response.status === 404) return { ok: false, code: "NOT_FOUND" };
      if (response.status !== 200) return UNAVAILABLE;
      const read = await readCappedText(response, request.maxBytes);
      if (read.ok) return { ok: true, text: read.value };
      if (read.code === "RESPONSE_TOO_LARGE")
        return { ok: false, code: "TOO_LARGE" };
      return UNAVAILABLE;
    } catch {
      return UNAVAILABLE;
    }
  };

export const readOrganizationObject: OrganizationObjectReader =
  createOrganizationObjectReader({
    fetch: (input, init) => globalThis.fetch(input, init),
    now: () => Date.now(),
  });
