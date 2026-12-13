import { describe, expect, it } from "vitest";

import { consoleUrlWithoutSlot } from "../src/domain/session";

// THE FORM OF A CONSOLE LINK THAT CAN BE HANDED TO SOMEBODY ELSE.
//
// A multi-session Console carries the session in the hostname, so the URL in
// the address bar names a slot that exists only in this browser. Sending it to
// a colleague points them at nothing. This is the one real cost of requiring
// multi-session, and stripping the label is the whole of the fix: AWS routes a
// plain host itself — straight in when the browser holds one session, through
// its own chooser when it holds several — and the path, query and fragment
// survive either way (measured 2026-08-23, both cases).
describe("A Console URL with the slot taken out", () => {
  it("keeps everything except the label that names the session", () => {
    expect(
      consoleUrlWithoutSlot(
        "https://123456789012-lr4nym6k.ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#logsV2:log-groups",
      ),
    ).toBe(
      "https://123456789012.ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#logsV2:log-groups",
    );
  });

  // Nothing to strip is not a failure, and it is not "return it unchanged"
  // either: the caller shows a control only when there is something to do, and
  // an unchanged URL would make it offer to copy what the address bar already
  // holds.
  it("declines a Console URL that has no slot in it", () => {
    expect(
      consoleUrlWithoutSlot(
        "https://ap-northeast-1.console.aws.amazon.com/console/home?region=ap-northeast-1",
      ),
    ).toBeNull();
    expect(
      consoleUrlWithoutSlot("https://console.aws.amazon.com/console/home"),
    ).toBeNull();
  });

  it("declines an account-only Console URL instead of stripping the account", () => {
    expect(
      consoleUrlWithoutSlot(
        "https://210987654321.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1",
      ),
    ).toBeNull();
  });

  it("keeps the account when the slot follows it", () => {
    expect(
      consoleUrlWithoutSlot(
        "https://210987654321-abcd1234.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:",
      ),
    ).toBe(
      "https://210987654321.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:",
    );
  });

  it("declines anything that is not a Console page", () => {
    expect(
      consoleUrlWithoutSlot("https://signin.aws.amazon.com/switchrole"),
    ).toBeNull();
    expect(
      consoleUrlWithoutSlot(
        "https://slot.ap-northeast-1.console.aws.amazon.com.example.com/",
      ),
    ).toBeNull();
    expect(consoleUrlWithoutSlot("about:blank")).toBeNull();
    expect(consoleUrlWithoutSlot("")).toBeNull();
  });

  // A hostname is not the only thing that can be put in front of a host.
  it("declines a URL carrying credentials or a port", () => {
    expect(
      consoleUrlWithoutSlot(
        "https://who:secret@slot.ap-northeast-1.console.aws.amazon.com/",
      ),
    ).toBeNull();
    expect(
      consoleUrlWithoutSlot(
        "https://slot.ap-northeast-1.console.aws.amazon.com:8443/",
      ),
    ).toBeNull();
  });
});
