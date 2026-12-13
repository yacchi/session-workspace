import { describe, expect, it, vi } from "vitest";

import { PortalBreakageWatch } from "../src/application/portal-breakage-watch";
import type {
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../src/domain/identity-center-authorization";

const ENDPOINT = "portal:federationCredentials" as const;
const ok: IdentityCenterTransportResult<number> = { ok: true, value: 1 };
const failure = (
  code: IdentityCenterTransportCode,
): IdentityCenterTransportResult<number> => ({ ok: false, code });
const rejected = (): IdentityCenterTransportResult<number> =>
  failure("STATUS_REJECTED");
const expired = (): IdentityCenterTransportResult<number> =>
  failure("AUTHORIZATION_EXPIRED");
const timeout = (): IdentityCenterTransportResult<number> => failure("TIMEOUT");
const unavailable = (): IdentityCenterTransportResult<number> =>
  failure("PROVIDER_UNAVAILABLE");

const watchWith = () => {
  const onBroken = vi.fn();
  const onRecovered = vi.fn();
  const watch = new PortalBreakageWatch(onBroken, onRecovered);
  return { watch, onBroken, onRecovered };
};

describe("A portal endpoint whose own API stopped answering as expected", () => {
  it("is reported broken at once when access is denied, and the result says so", () => {
    const { watch, onBroken } = watchWith();
    const input = failure("ACCESS_DENIED");

    const result = watch.observe(ENDPOINT, input);

    expect(result).toStrictEqual({ ok: false, code: "PORTAL_API_BROKEN" });
    expect(watch.broken()).toBe(true);
    expect(onBroken).toHaveBeenCalledTimes(1);
    expect(onBroken).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      code: "ACCESS_DENIED",
    });
  });

  it("is not reported on the second status rejection and is reported on the third", () => {
    const { watch, onBroken } = watchWith();
    const first = rejected();
    const second = rejected();

    expect(watch.observe(ENDPOINT, first)).toBe(first);
    expect(watch.observe(ENDPOINT, second)).toBe(second);
    expect(watch.broken()).toBe(false);
    expect(onBroken).not.toHaveBeenCalled();

    const third = watch.observe(ENDPOINT, rejected());

    expect(third).toStrictEqual({ ok: false, code: "PORTAL_API_BROKEN" });
    expect(watch.broken()).toBe(true);
    expect(onBroken).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      code: "STATUS_REJECTED",
    });
  });

  it("is not reported when a success interrupts a run of rejections", () => {
    const { watch, onBroken } = watchWith();
    watch.observe(ENDPOINT, rejected());
    watch.observe(ENDPOINT, rejected());
    watch.observe(ENDPOINT, ok);
    watch.observe(ENDPOINT, rejected());
    watch.observe(ENDPOINT, rejected());

    expect(watch.broken()).toBe(false);
    expect(onBroken).not.toHaveBeenCalled();
  });

  it("is not reported when a session expiry interrupts a run of rejections", () => {
    const { watch } = watchWith();
    watch.observe(ENDPOINT, rejected());
    watch.observe(ENDPOINT, rejected());
    const expiredResult = expired();

    expect(watch.observe(ENDPOINT, expiredResult)).toBe(expiredResult);
    watch.observe(ENDPOINT, rejected());

    expect(watch.broken()).toBe(false);
  });

  it("does not count or reset a run on timeouts or provider outages", () => {
    const { watch, onBroken } = watchWith();
    watch.observe(ENDPOINT, rejected());
    watch.observe(ENDPOINT, rejected());
    const timed = timeout();
    const down = unavailable();

    expect(watch.observe(ENDPOINT, timed)).toBe(timed);
    expect(watch.observe(ENDPOINT, down)).toBe(down);
    expect(watch.observe(ENDPOINT, rejected())).toStrictEqual({
      ok: false,
      code: "PORTAL_API_BROKEN",
    });
    expect(onBroken).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      code: "STATUS_REJECTED",
    });
  });

  it("stays broken on further timeouts without announcing recovery", () => {
    const { watch, onRecovered } = watchWith();
    watch.observe(ENDPOINT, failure("ACCESS_DENIED"));
    const timed = timeout();

    expect(watch.observe(ENDPOINT, timed)).toBe(timed);
    expect(watch.broken()).toBe(true);
    expect(onRecovered).not.toHaveBeenCalled();
  });

  it("reports every broken answer, not only the change", () => {
    const { watch, onBroken } = watchWith();
    watch.observe(ENDPOINT, failure("ACCESS_DENIED"));
    watch.observe(ENDPOINT, failure("RESPONSE_INVALID"));

    expect(onBroken).toHaveBeenCalledTimes(2);
    expect(onBroken).toHaveBeenLastCalledWith({
      endpoint: ENDPOINT,
      code: "RESPONSE_INVALID",
    });
  });

  it("recovers once when a session answer follows a broken answer", () => {
    const { watch, onRecovered } = watchWith();
    watch.observe(ENDPOINT, failure("ACCESS_DENIED"));

    const result = expired();
    expect(watch.observe(ENDPOINT, result)).toBe(result);
    expect(watch.broken()).toBe(false);
    expect(onRecovered).toHaveBeenCalledTimes(1);

    watch.observe(ENDPOINT, ok);
    expect(onRecovered).toHaveBeenCalledTimes(1);
  });

  it("recovers on a success that follows a broken answer, and only once", () => {
    const { watch, onRecovered } = watchWith();
    watch.observe(ENDPOINT, failure("ACCESS_DENIED"));

    const result = ok;
    expect(watch.observe(ENDPOINT, result)).toBe(result);
    expect(watch.broken()).toBe(false);
    expect(onRecovered).toHaveBeenCalledTimes(1);

    watch.observe(ENDPOINT, ok);
    expect(onRecovered).toHaveBeenCalledTimes(1);
  });

  it("returns a success as the same object", () => {
    const { watch } = watchWith();
    expect(watch.observe(ENDPOINT, ok)).toBe(ok);
  });

  it("keeps the original result when onBroken throws", () => {
    const watch = new PortalBreakageWatch(() => {
      throw new Error("callback");
    }, vi.fn());

    expect(watch.observe(ENDPOINT, failure("ACCESS_DENIED"))).toStrictEqual({
      ok: false,
      code: "PORTAL_API_BROKEN",
    });
    expect(watch.broken()).toBe(true);
  });

  it("keeps the original result when onRecovered throws", () => {
    const watch = new PortalBreakageWatch(vi.fn(), () => {
      throw new Error("callback");
    });
    watch.observe(ENDPOINT, failure("ACCESS_DENIED"));

    const result = expired();
    expect(watch.observe(ENDPOINT, result)).toBe(result);
    expect(watch.broken()).toBe(false);
  });
});
