import { consoleHomeUrlForRegion } from "./console-federation";
import { SUPPORTED_CONSOLE_DOMAIN } from "./session";

export type ConsoleNavigationHomeReason =
  | "absent"
  | "unparseable"
  | "insecure"
  | "untrusted"
  | "not-console";

export const CONSOLE_DESTINATION_HOME_NOTE: Readonly<
  Record<ConsoleNavigationHomeReason, string>
> = {
  absent: "CONSOLE_DESTINATION_HOME_ABSENT",
  unparseable: "CONSOLE_DESTINATION_HOME_UNPARSEABLE",
  insecure: "CONSOLE_DESTINATION_HOME_INSECURE",
  untrusted: "CONSOLE_DESTINATION_HOME_UNTRUSTED",
  "not-console": "CONSOLE_DESTINATION_HOME_NOT_CONSOLE",
};

export type ConsoleNavigationPlan =
  | { kind: "preserve"; url: string }
  | { kind: "home"; url: string; reason: ConsoleNavigationHomeReason };

const CONSOLE_REGION = /^[a-z0-9-]{1,32}$/;
const REGION_LABEL = /^[a-z]{2}(?:-[a-z]+)+-\d+$/;

export const planConsoleNavigation = (
  sourceUrl: string | null,
  targetRegion: string | null,
): ConsoleNavigationPlan => {
  const region =
    targetRegion !== null && CONSOLE_REGION.test(targetRegion)
      ? targetRegion
      : null;
  const home = (
    reason: ConsoleNavigationHomeReason,
  ): ConsoleNavigationPlan => ({
    kind: "home",
    url: consoleHomeUrlForRegion(region),
    reason,
  });
  if (sourceUrl === null || sourceUrl.length === 0) {
    return home("absent");
  }
  let url: URL;
  try {
    url = new URL(sourceUrl);
  } catch {
    return home("unparseable");
  }
  if (url.protocol !== "https:") {
    return home("insecure");
  }
  if (url.username || url.password || url.port) {
    return home("untrusted");
  }
  const host = url.hostname.toLowerCase();
  const suffix = `.${SUPPORTED_CONSOLE_DOMAIN}`;
  const labels =
    host === SUPPORTED_CONSOLE_DOMAIN
      ? []
      : host.endsWith(suffix)
        ? host.slice(0, -suffix.length).split(".")
        : null;
  if (labels === null || labels.some((label) => !label)) {
    return home("not-console");
  }
  const withoutSlot = labels.length >= 2 ? labels.slice(1) : labels;
  const serviceHost =
    withoutSlot.length === 1 && !REGION_LABEL.test(withoutSlot[0]);
  url.hostname = [
    ...(region !== null && !serviceHost ? [region] : withoutSlot),
    SUPPORTED_CONSOLE_DOMAIN,
  ].join(".");
  if (region !== null && url.search.length > 1) {
    const rewritten = url.search
      .slice(1)
      .split("&")
      .map((pair) =>
        pair === "region" || pair.startsWith("region=")
          ? `region=${region}`
          : pair,
      )
      .join("&");
    if (rewritten !== url.search.slice(1)) {
      url.search = rewritten;
    }
  }
  return { kind: "preserve", url: url.href };
};

export const attachSessionSlot = (
  plan: ConsoleNavigationPlan,
  differentiator: string,
  fallbackRegion: string,
): string | null => {
  if (!/^[a-z0-9-]{1,253}$/i.test(differentiator)) return null;
  let url: URL;
  try {
    url = new URL(plan.url);
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (
    host !== SUPPORTED_CONSOLE_DOMAIN &&
    !host.endsWith(`.${SUPPORTED_CONSOLE_DOMAIN}`)
  )
    return null;
  const region = [url.searchParams.get("region") ?? "", fallbackRegion].find(
    (candidate) => CONSOLE_REGION.test(candidate),
  );
  const regional =
    host === SUPPORTED_CONSOLE_DOMAIN
      ? region === undefined
        ? null
        : `${region}.${host}`
      : host;
  if (regional === null) return null;
  url.hostname = `${differentiator.toLowerCase()}.${regional}`;
  return url.href;
};
