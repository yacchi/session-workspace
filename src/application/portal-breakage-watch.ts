import type {
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";
import {
  PORTAL_BROKEN_AFTER_REJECTIONS,
  portalFailureClass,
} from "../domain/identity-center-portal";

export type PortalEndpoint =
  | "portal:federationCredentials"
  | "portal:appInstances"
  | "portal:profiles";

export interface PortalBreakage {
  endpoint: PortalEndpoint;
  code: IdentityCenterTransportCode;
}

export class PortalBreakageWatch {
  private rejections = 0;
  private isBroken = false;

  constructor(
    private readonly onBroken: (breakage: PortalBreakage) => void,
    private readonly onRecovered: () => void,
  ) {}

  observe<T>(
    endpoint: PortalEndpoint,
    result: IdentityCenterTransportResult<T>,
  ): IdentityCenterTransportResult<T> {
    if (result.ok) {
      this.recover();
      return result;
    }
    const cls = portalFailureClass(result.code);
    if (cls === "no-session") {
      this.recover();
      return result;
    }
    if (cls === "broken") {
      return this.markBroken(endpoint, result.code);
    }
    if (cls === "rejected") {
      this.rejections += 1;
      if (this.rejections >= PORTAL_BROKEN_AFTER_REJECTIONS) {
        return this.markBroken(endpoint, result.code);
      }
    }
    return result;
  }

  broken(): boolean {
    return this.isBroken;
  }

  private recover(): void {
    this.rejections = 0;
    if (!this.isBroken) {
      return;
    }
    this.isBroken = false;
    try {
      this.onRecovered();
    } catch {
      return;
    }
  }

  private markBroken<T>(
    endpoint: PortalEndpoint,
    code: IdentityCenterTransportCode,
  ): IdentityCenterTransportResult<T> {
    this.isBroken = true;
    try {
      this.onBroken({ endpoint, code });
    } catch {
      return { ok: false, code: "PORTAL_API_BROKEN" };
    }
    return { ok: false, code: "PORTAL_API_BROKEN" };
  }
}
