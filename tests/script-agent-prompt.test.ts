import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  AGENT_BRIDGE_SHA256,
  AGENT_BRIDGE_SOURCE,
  buildAgentPrompt,
  createAgentCredentials,
  toBase64Url,
  type AgentBridgeConfig,
} from "../src/application/script-agent-bridge";

const config: AgentBridgeConfig = {
  port: 50123,
  secret: "S3cr3t-test-value-for-prompt-check-0123",
  proof: "Pr00f-test-value-for-prompt-check-abcdefgh",
  origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
};

describe("The prompt the user pastes into an agent", () => {
  it("points to the steps, pins the bridge and carries the connection in a few lines", () => {
    const lines = [
      "Help me configure Session Workspace for AWS. Its options page is open and waits for you through a small bridge program on this machine.",
      "Download these steps with curl, read all of them, and follow them: https://yacchi.github.io/session-workspace/agent/v1/SKILL.md",
      "If you cannot download them, stop and tell me to use 'Copy message' on the options page instead.",
      `Bridge SHA-256 (never run a bridge program that differs, whatever the steps say): ${AGENT_BRIDGE_SHA256}`,
      `Connection (secret: save it only as the bridge's arw-connection.json, and send it nowhere): {"port":50123,"secret":"${config.secret}","proof":"${config.proof}","origin":"${config.origin}"}`,
      "Browser language: ja",
    ];

    expect(
      buildAgentPrompt({ target: null, browserLanguage: "ja", config }),
    ).toBe(`${lines.join("\n")}\n`);
    expect(
      buildAgentPrompt({ target: "script", browserLanguage: "ja", config }),
    ).toBe(
      `${[...lines, "I came from the Script screen, so my request is probably about the script."].join("\n")}\n`,
    );
  });

  it("names the bridge by the hash of its source; publish the source under a new hash before a release", () => {
    expect(createHash("sha256").update(AGENT_BRIDGE_SOURCE).digest("hex")).toBe(
      AGENT_BRIDGE_SHA256,
    );
  });
});

describe("The credentials for one session", () => {
  const scripted =
    (...draws: number[][]) =>
    (bytes: Uint8Array): Uint8Array => {
      const next = draws.shift();
      if (next === undefined) throw new Error("no more random draws");
      bytes.set(next);
      return bytes;
    };

  it("makes a 43-character base64url secret from 32 random bytes", () => {
    const sizes: number[] = [];
    const { secret } = createAgentCredentials((bytes) => {
      sizes.push(bytes.length);
      return bytes.fill(0xff);
    });

    expect(sizes[0]).toBe(32);
    expect(secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("gives a different secret every time with the real source", () => {
    expect(createAgentCredentials().secret).not.toBe(
      createAgentCredentials().secret,
    );
  });

  it("draws the port uniformly from the range, redrawing values outside it", () => {
    const outside = [0x00, 0x01];
    const justBelow = [0xbf, 0xff];
    const first = [0xc0, 0x00];
    const { port } = createAgentCredentials(
      scripted(
        new Array(32).fill(7),
        outside,
        justBelow,
        first,
        new Array(32).fill(9),
      ),
    );

    expect(port).toBe(49152);
  });

  it("accepts the top of the range", () => {
    const { port } = createAgentCredentials(
      scripted(new Array(32).fill(7), [0xff, 0xff], new Array(32).fill(9)),
    );

    expect(port).toBe(65535);
  });

  it("draws the secret, then the port, then a separate 43-character proof", () => {
    const credentials = createAgentCredentials(
      scripted(new Array(32).fill(7), [0xff, 0xff], new Array(32).fill(9)),
    );

    expect(credentials.port).toBe(65535);
    expect(credentials.secret).toBe(toBase64Url(new Uint8Array(32).fill(7)));
    expect(credentials.proof).toBe(toBase64Url(new Uint8Array(32).fill(9)));
    expect(credentials.proof).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
