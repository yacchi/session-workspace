import { describe, expect, it } from "vitest";

import { scriptInputsRevision } from "../src/domain/script-cache";
import type { ScriptSource } from "../src/domain/script";

// WHAT THE CACHE IS ALLOWED TO IGNORE.
//
// The tag used to be a list of fields somebody remembered to name. A field left
// off it was not a slower cache — it was a SILENT one: the run kept returning
// the answer it had computed before the field existed, and nothing anywhere
// said so. The built-in stages were never on the list at all, and a changed
// stage went on serving the previous configuration until a source moved.
//
// So the direction of a mistake is reversed. The tag is a digest of the WHOLE
// input record, and anything added to that record invalidates by default.
// Getting it wrong now costs a recomputation, which is a second of local work;
// getting it wrong before cost the reader a stale set of roles.
//
// This test is the part that keeps it true. It walks the record's own keys
// rather than a list written here, so a field added tomorrow is covered by a
// test written today.

const source: ScriptSource = {
  kind: "s3",
  providerId: "s3-one",
  providerName: "Published catalogue",
  revision: "etag-1",
  identity: { region: "ap-northeast-1", bucket: "acme", key: "roles.ini" },
  text: "[profile a]\nrole_arn = arn:aws:iam::111111111111:role/R\n",
  profiles: null,
};

const inputs = { product: "0.1.0", sources: [source] };

describe("The tag a script cache is keyed on", () => {
  it("changes when any field of any source changes", async () => {
    const base = await scriptInputsRevision(inputs);

    for (const key of Object.keys(source)) {
      const moved = {
        ...inputs,
        sources: [
          {
            ...source,
            [key]: `${JSON.stringify(source[key as keyof ScriptSource])}!`,
          },
        ],
      } as typeof inputs;

      expect(
        await scriptInputsRevision(moved),
        `changing \`${key}\` left the tag alone — the cache would serve the old answer`,
      ).not.toBe(base);
    }
  });

  // THE BUILT-IN STAGES ARE AN INPUT. They are the product's own code, they
  // decide what every profile ends up called, and they change when the
  // extension is updated. A tag that ignores them keeps the previous release's
  // answer until something else happens to move.
  it("changes when the product changes, sources and script alike untouched", async () => {
    expect(
      await scriptInputsRevision({ ...inputs, product: "0.2.0" }),
    ).not.toBe(await scriptInputsRevision(inputs));
  });

  // Structural, not enumerated: a field nobody here has heard of still counts.
  it("changes when a field this test does not know about appears", async () => {
    const base = await scriptInputsRevision(inputs);

    expect(
      await scriptInputsRevision({
        ...inputs,
        sources: [
          {
            ...source,
            somethingAddedLater: true,
          } as unknown as ScriptSource,
        ],
      }),
    ).not.toBe(base);
  });

  // Order is significant — a script may treat the first contribution as the
  // base and the rest as overlays — but key order inside a record is not.
  it("is the same tag when only the order of keys differs", async () => {
    const reordered = {
      profiles: source.profiles,
      text: source.text,
      identity: { key: "roles.ini", bucket: "acme", region: "ap-northeast-1" },
      revision: source.revision,
      providerName: source.providerName,
      providerId: source.providerId,
      kind: source.kind,
    } as ScriptSource;

    expect(
      await scriptInputsRevision({ ...inputs, sources: [reordered] }),
    ).toBe(await scriptInputsRevision(inputs));
  });

  it("tells a reordered collection from the same one", async () => {
    const other = { ...source, providerId: "s3-two" };

    expect(
      await scriptInputsRevision({
        ...inputs,
        sources: [source, other],
      }),
    ).not.toBe(
      await scriptInputsRevision({
        ...inputs,
        sources: [other, source],
      }),
    );
  });
});
