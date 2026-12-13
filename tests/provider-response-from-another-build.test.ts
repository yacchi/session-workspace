import { describe, expect, it } from "vitest";

import { validateProviderIntegrationResponse } from "../src/shared/provider-integration-messages";

// AN MV3 SERVICE WORKER OUTLIVES THE PAGE IT ANSWERS.
//
// The worker is cached and survives reloads of the options page, so the two
// sides of every message are not reliably the same build. When `derivedFrom`
// was added to a provider entry, a worker one field behind answered with
// entries that lacked it — and the page, judging the list all-or-nothing,
// refused the ENTIRE response. Every provider disappeared and the only thing
// the page could say was that the list would not load.
//
// Storage had already been taught to read this way; the message path had not.

const entry = (extra: Record<string, unknown> = {}) => ({
  id: "s3-abcd",
  name: "example",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  // Nothing here is read with credentials, so there is no identity to name.
  fetchIdentity: null,
  derivedFrom: null,
  ...extra,
});

const response = (settings: unknown) => ({
  protocolVersion: 1,
  requestId: "r1",
  ok: true,
  code: null,
  status: null,
  settings,
});

const read = (settings: unknown) =>
  validateProviderIntegrationResponse(response(settings), "r1");

describe("a provider list answered by a different build", () => {
  it("loads when an entry is missing a field this build added", () => {
    const older = { ...entry() };
    delete (older as Record<string, unknown>).derivedFrom;
    const result = read({ schemaVersion: 2, providers: [older] });

    expect(result).not.toBeNull();
    // Filled in with what a build that could not describe it meant: nobody
    // read this connection out of the manual configuration, so somebody typed
    // it.
    expect(result?.settings?.providers).toEqual([entry()]);
  });

  it("keeps the readable neighbours of an entry it cannot read", () => {
    const result = read({
      schemaVersion: 2,
      providers: [
        entry({ id: "s3-unreadable", kind: "something-newer" }),
        entry(),
      ],
    });

    expect(result?.settings?.providers).toEqual([entry()]);
  });

  it("still refuses a value that is not a settings list at all", () => {
    // A response is not storage. There is nothing here to salvage, and
    // answering with the defaults would tell the page an empty list is the
    // truth.
    for (const settings of [42, "settings", [], { providers: [] }]) {
      expect(read(settings), JSON.stringify(settings)).toBeNull();
    }
  });

  it("passes a null list through as null", () => {
    expect(read(null)?.settings).toBeNull();
  });

  it("refuses a list whose every entry is unreadable", () => {
    // Nothing survived, so nothing was understood. Saying "you have no
    // providers" would be a claim this build has no grounds to make.
    expect(
      read({ schemaVersion: 2, providers: [{ kind: "something-newer" }] }),
    ).toBeNull();
  });
});
