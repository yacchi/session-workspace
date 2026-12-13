import { describe, expect, it, vi } from "vitest";

import { FetchAssumeRoleGateway } from "../src/infrastructure/assume-role-gateway";

const CREDENTIALS = {
  accessKeyId: "ASIAEXAMPLEEXAMPLE00",
  secretAccessKey: "sEcReTkEyExAmPlE/0000000000000000000000",
  sessionToken: "session-token-example-0000000000",
};

const input = {
  region: "ap-northeast-1",
  credentials: CREDENTIALS,
  roleArn: "arn:aws:iam::210987654321:role/example-admin",
  roleSessionName: "example-session",
  durationSeconds: 3600,
};

const oversized = () =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array(70 * 1024));
        controller.close();
      },
    }),
  );

const stubFetch = (answer: (index: number) => Promise<Response>): string[] => {
  const asked: string[] = [];
  vi.stubGlobal("fetch", (url: string) => {
    asked.push(String(url));
    return answer(asked.length - 1);
  });
  return asked;
};

describe("An oversized STS answer", () => {
  it("is reported as unreachable after both endpoints answer oversized", async () => {
    try {
      const asked = stubFetch(async () => oversized());

      expect(
        await new FetchAssumeRoleGateway().assume({
          ...input,
          signal: new AbortController().signal,
        }),
      ).toEqual({ ok: false, code: "unreachable" });
      expect(asked).toEqual([
        "https://sts.ap-northeast-1.amazonaws.com/",
        "https://sts.amazonaws.com/",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("asks the global endpoint when the regional answer is oversized", async () => {
    try {
      const asked = stubFetch(async (index) => {
        if (index === 0) return oversized();
        return new Response(
          "<ErrorResponse><Error><Code>AccessDenied</Code></Error></ErrorResponse>",
          { status: 403 },
        );
      });

      expect(
        await new FetchAssumeRoleGateway().assume({
          ...input,
          signal: new AbortController().signal,
        }),
      ).toEqual({ ok: false, code: "AccessDenied" });
      expect(asked).toEqual([
        "https://sts.ap-northeast-1.amazonaws.com/",
        "https://sts.amazonaws.com/",
      ]);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("makes the caller identity lookup return null", async () => {
    try {
      const asked = stubFetch(async () => oversized());

      expect(
        await new FetchAssumeRoleGateway().callerIdentity({
          region: input.region,
          credentials: CREDENTIALS,
        }),
      ).toBeNull();
      expect(asked).toHaveLength(2);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("An STS failure that is not a refusal", () => {
  const assumeWith = async (response: () => Response) => {
    try {
      stubFetch(async () => response());
      return await new FetchAssumeRoleGateway().assume({
        ...input,
        signal: new AbortController().signal,
      });
    } finally {
      vi.unstubAllGlobals();
    }
  };
  const error = (code: string, status: number) => () =>
    new Response(
      `<ErrorResponse><Error><Code>${code}</Code></Error></ErrorResponse>`,
      { status },
    );

  it.each([
    ["a 500", error("InternalFailure", 500)],
    ["a 503", () => new Response("", { status: 503 })],
    ["a 429", () => new Response("", { status: 429 })],
    ["Throttling", error("Throttling", 400)],
    ["RequestLimitExceeded", error("RequestLimitExceeded", 400)],
    ["a 200 that cannot be read", () => new Response("<x/>", { status: 200 })],
  ])("is reported as unreachable for %s", async (_, response) => {
    expect(await assumeWith(response)).toEqual({
      ok: false,
      code: "unreachable",
    });
  });

  it("keeps a real refusal as its own code", async () => {
    expect(await assumeWith(error("AccessDenied", 403))).toEqual({
      ok: false,
      code: "AccessDenied",
    });
  });
});
