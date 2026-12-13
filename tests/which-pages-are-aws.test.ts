import { describe, expect, it } from "vitest";
import { isAwsTabUrl } from "../src/domain/session-observation";

describe("isAwsTabUrl", () => {
  it.each([
    "https://console.aws.amazon.com/ec2/home",
    "https://us-east-1.console.aws.amazon.com/console/home?region=us-east-1",
    "https://CONSOLE.AWS.AMAZON.COM/",
    "https://signin.aws.amazon.com/switchrole?roleName=x",
    "https://eu-west-1.signin.aws.amazon.com/sessions",
    "https://Signin.AWS.Amazon.com/",
  ])("accepts the AWS tab %s", (url) => {
    expect(isAwsTabUrl(url)).toBe(true);
  });

  it.each([
    "https://xsignin.aws.amazon.com/",
    "https://xconsole.aws.amazon.com/",
    "https://signin.aws.amazon.com.example.com/",
    "https://evilconsole.aws.amazon.com.example.com/",
    "http://console.aws.amazon.com/",
    "http://signin.aws.amazon.com/",
    "https://console.aws.amazon.com:8443/",
    "https://signin.aws.amazon.com:444/",
    "https://user:pw@console.aws.amazon.com/",
    "https://user@signin.aws.amazon.com/",
    "https://aws.amazon.com/",
    "https://example.com/",
    "chrome://extensions",
    "about:blank",
    "",
    "not a url",
    "https://",
  ])("refuses the page %s", (url) => {
    expect(isAwsTabUrl(url)).toBe(false);
  });
});
