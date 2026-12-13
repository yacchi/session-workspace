import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  inspectConfiguration,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";

class MemoryRepository implements ConfigurationRepository {
  value: ActiveConfiguration | null = null;
  writes = 0;
  constructor(private readonly failWrites = false) {}
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.writes += 1;
    if (this.failWrites) throw new Error("storage refused");
    this.value = value;
  }
}

const USABLE = [
  "[profile base]",
  "aws_account_id = 000000000000",
  "role_name = Base",
  "[profile child]",
  "role_arn = arn:aws:iam::000000000000:role/Child",
  "source_profile = base",
  "",
].join("\n");

const MALFORMED = USABLE.replace(
  "role_name = Base",
  "role_name = Base\nthis line is not a key value pair",
);

const codes = (items: readonly { code: string }[]) =>
  items.map((item) => item.code);

describe("Activating a configuration after the check was split out", () => {
  it("activates a usable configuration and bumps the revision", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);

    const first = await service.activateManual(USABLE);
    const second = await service.activateManual(USABLE);

    expect(first.ok && first.active.revision).toBe(1);
    expect(second.ok && second.active.revision).toBe(2);
    expect(repository.value?.rawIni).toBe(USABLE);
    expect(inspectConfiguration(USABLE, "strict").ok).toBe(true);
  });

  it("refuses text without a profile with the parser's diagnostics and writes nothing", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);
    const text = "this is not a configuration\n";

    const result = await service.activateManual(text);
    const inspection = inspectConfiguration(text, "strict");

    expect(result.ok).toBe(false);
    expect(repository.writes).toBe(0);
    expect(inspection.ok).toBe(false);
    expect(!result.ok && result.diagnostics).toEqual(
      !inspection.ok && inspection.diagnostics,
    );
    expect(
      (!result.ok ? result.diagnostics : []).map((item) => item.message),
    ).not.toContain("Configuration could not be activated.");
  });

  it("holds a malformed line to an error when manual and to a warning when provided", async () => {
    const manual = await new ConfigurationService(
      new MemoryRepository(),
    ).activateManual(MALFORMED);
    const provided = await new ConfigurationService(
      new MemoryRepository(),
    ).activateProvided(MALFORMED);
    const severities = (result: typeof manual) =>
      result.ok
        ? result.active.diagnostics
            .filter((item) => item.code === "CONFIG_PARSE_RECOVERED")
            .map((item) => item.severity)
        : null;

    expect(severities(manual)).toEqual(["error"]);
    expect(severities(provided)).toEqual(["warning"]);
  });

  it("refuses a configuration without a usable profile and keeps the previous one", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);
    await service.activateManual(USABLE);

    const result = await service.activateManual("[profile lonely]\n");

    expect(result.ok).toBe(false);
    expect(codes(!result.ok ? result.diagnostics : []).at(-1)).toBe(
      "NO_USABLE_PROFILE",
    );
    expect(!result.ok && result.active?.rawIni).toBe(USABLE);
    expect(repository.writes).toBe(1);
  });

  it("reports a failed write as CONFIG_PARSE_FAILED", async () => {
    const repository = new MemoryRepository(true);
    const service = new ConfigurationService(repository);

    const result = await service.activateManual(USABLE);

    expect(repository.writes).toBe(1);
    expect(result).toEqual({
      ok: false,
      active: null,
      diagnostics: [
        expect.objectContaining({
          code: "CONFIG_PARSE_FAILED",
          message: "Configuration could not be activated.",
        }),
      ],
    });
  });
});
