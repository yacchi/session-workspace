import { describe, expect, it } from "vitest";

import { validateScriptSource } from "../src/domain/script";

const base = {
  providerId: "p1",
  providerName: "Provider One",
  revision: null,
};

const sources: Record<string, Record<string, unknown>> = {
  manual: { ...base, kind: "manual", text: "", profiles: null },
  "identity-center": {
    ...base,
    kind: "identity-center",
    identity: {
      startUrl: "https://example.awsapps.com/start",
      region: "us-east-1",
    },
    assignments: [],
  },
  s3: {
    ...base,
    kind: "s3",
    identity: {
      region: "us-east-1",
      bucket: "example-config-bucket",
      key: "config.ini",
    },
    text: "",
    profiles: null,
  },
  loopback: {
    ...base,
    kind: "loopback",
    identity: { endpoint: "http://127.0.0.1:8080/" },
    text: "",
    profiles: null,
  },
  project: { ...base, kind: "project", projects: [] },
};

const kinds = Object.keys(sources);
const withTags = (tags: unknown): Record<string, unknown>[] =>
  kinds.map((kind) => ({ ...sources[kind], tags }) as Record<string, unknown>);

describe("ScriptSource tags", () => {
  it.each(kinds)("accepts a source without tags (%s)", (kind) => {
    expect(validateScriptSource(sources[kind])).toBe(true);
  });

  it.each(kinds)("accepts provider tags (%s)", (kind) => {
    expect(
      validateScriptSource({
        ...(sources[kind] as object),
        tags: ["team-a", "prod"],
      }),
    ).toBe(true);
  });

  it.each(kinds)("accepts 16 distinct tags and rejects 17 (%s)", (kind) => {
    const tags = Array.from({ length: 16 }, (_, index) => `t${index}`);
    expect(validateScriptSource({ ...(sources[kind] as object), tags })).toBe(
      true,
    );
    expect(
      validateScriptSource({
        ...(sources[kind] as object),
        tags: [...tags, "t16"],
      }),
    ).toBe(false);
  });

  it.each(kinds)("rejects an unknown key next to tags (%s)", (kind) => {
    expect(
      validateScriptSource({
        ...(sources[kind] as object),
        tags: ["team-a"],
        extra: 1,
      }),
    ).toBe(false);
  });

  it.each(withTags([]))("rejects an empty tag list (%o)", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags(["a", "a"]))("rejects a repeated tag", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags(["Team"]))("rejects an uppercase tag", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags(["bad tag"]))("rejects a tag with a space", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags([""]))("rejects an empty tag string", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags([1]))("rejects a non-string tag", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags("a"))("rejects tags that are not an array", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags(null))("rejects null tags", (source) => {
    expect(validateScriptSource(source)).toBe(false);
  });

  it.each(withTags(undefined))(
    "rejects a present but undefined tags key",
    (source) => {
      expect(validateScriptSource(source)).toBe(false);
    },
  );
});
