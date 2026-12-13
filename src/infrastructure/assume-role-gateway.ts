import { networkDeadline } from "../domain/network-deadline";
import type { AssumeRoleGateway } from "../application/identity-center-session-issuer";
import {
  buildAssumeRoleBody,
  buildCallerIdentityBody,
  readAssumeRoleError,
  readAssumeRoleResponse,
  readCallerIdentityArn,
  stsEndpoint,
  GLOBAL_STS_SIGNING_REGION,
} from "../domain/sts-assume-role";
import { readCappedText } from "./capped-response";
import { signStsPost } from "./sigv4";

const TRANSIENT_STS_CODES: ReadonlySet<string> = new Set([
  "Throttling",
  "ThrottlingException",
  "RequestLimitExceeded",
  "TooManyRequestsException",
  "ServiceUnavailable",
  "InternalFailure",
  "RequestTimeout",
]);

export class FetchAssumeRoleGateway implements AssumeRoleGateway {
  constructor(private readonly now: () => Date = () => new Date()) {}

  private async post(
    region: string,
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken: string;
    },
    body: string,
    signal: AbortSignal | undefined,
  ): Promise<{ ok: boolean; status: number; text: string } | null> {
    const global = stsEndpoint("");
    const endpoints = [stsEndpoint(region), global].filter(
      (endpoint, index, all) => all.indexOf(endpoint) === index,
    );
    for (const endpoint of endpoints) {
      if (signal?.aborted) return null;
      const signingRegion =
        endpoint === global ? GLOBAL_STS_SIGNING_REGION : region;
      try {
        const signed = await signStsPost({
          region: signingRegion,
          credentials,
          url: new URL(endpoint),
          body,
          now: this.now(),
        });
        const response = await fetch(signed.url, {
          method: "POST",
          headers: signed.headers,
          body,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
          referrerPolicy: "no-referrer",
          signal: signal
            ? AbortSignal.any([networkDeadline(), signal])
            : networkDeadline(),
        });
        const read = await readCappedText(response);
        if (!read.ok) continue;
        return { ok: response.ok, status: response.status, text: read.value };
      } catch {
        continue;
      }
    }
    return null;
  }

  async assume(input: {
    region: string;
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken: string;
    };
    roleArn: string;
    roleSessionName: string;
    durationSeconds: number;
    signal?: AbortSignal;
  }): Promise<
    | {
        ok: true;
        credentials: NonNullable<ReturnType<typeof readAssumeRoleResponse>>;
      }
    | { ok: false; code: string }
  > {
    const answered = await this.post(
      input.region,
      input.credentials,
      buildAssumeRoleBody({
        roleArn: input.roleArn,
        roleSessionName: input.roleSessionName,
        durationSeconds: input.durationSeconds,
      }),
      input.signal,
    );
    if (answered === null) return { ok: false, code: "unreachable" };
    const credentials = readAssumeRoleResponse(answered.text);
    if (answered.ok && credentials) return { ok: true, credentials };
    const code = readAssumeRoleError(answered.text);
    if (
      answered.ok ||
      answered.status >= 500 ||
      answered.status === 429 ||
      (code !== null && TRANSIENT_STS_CODES.has(code))
    )
      return { ok: false, code: "unreachable" };
    return { ok: false, code: code ?? "AssumeRoleFailed" };
  }

  async callerIdentity(input: {
    region: string;
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken: string;
    };
    signal?: AbortSignal;
  }): Promise<string | null> {
    const answered = await this.post(
      input.region,
      input.credentials,
      buildCallerIdentityBody(),
      input.signal,
    );
    return answered?.ok ? readCallerIdentityArn(answered.text) : null;
  }
}
