import { describe, expect, it } from "vitest";

import { scriptTypesSourceOf } from "../src/domain/script-types";
import {
  buildAgentBridgeSource,
  buildAgentPrompt,
  createAgentCredentials,
  toBase64Url,
  type AgentBridgeConfig,
} from "../src/application/script-agent-bridge";
import { conversationLanguageInstruction } from "../src/application/script-ai-message";

const config: AgentBridgeConfig = {
  port: 50123,
  secret: "S3cr3t-test-value-for-prompt-check-0123",
  proof: "Pr00f-test-value-for-prompt-check-abcdefgh",
  origin: "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
};

const JAPANESE = /[぀-ヿ㐀-鿿]/;
const TAGS = ["de-DE", "ja", "en-US"] as const;

const promptOf = (
  browserLanguage: string,
  target: "script" | null = null,
): string => buildAgentPrompt({ target, browserLanguage, config });

const proseOf = (prompt: string): string =>
  prompt.slice(0, prompt.indexOf("# Bridge"));

describe("The prompt the user pastes into an agent", () => {
  it("embeds the port, secret and origin inside the bridge", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain(`const PORT = ${config.port};`);
    expect(prompt).toContain(`const SECRET = "${config.secret}";`);
    expect(prompt).toContain(`const PROOF = "${config.proof}";`);
    expect(prompt).toContain(`const ORIGIN = "${config.origin}";`);
    expect(prompt).toContain(
      "```javascript\n" + buildAgentBridgeSource(config) + "\n```",
    );
  });

  it("lists the steps and the commands", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("arw-bridge.mjs");
    expect(prompt).toContain("node arw-bridge.mjs context");
    expect(prompt).toContain("node arw-bridge.mjs preview`");
    expect(prompt).toContain("node arw-bridge.mjs apply`");
    expect(prompt).toContain("--manual-ini <file>");
    expect(prompt).not.toContain("--settings <file>");
    expect(prompt).not.toContain("--providers <file>");
    expect(prompt).not.toMatch(/arw-bridge\.mjs preview <file>/);
    expect(prompt).toContain("synchronously");
    expect(prompt).toContain("background");
    expect(prompt).toContain("approve running it outside the sandbox");
    expect(prompt).toContain("write each change to its own file");
    expect(prompt).toContain(
      "node arw-bridge.mjs preview` with one flag for each item you wrote",
    );
    expect(prompt).toContain("node arw-bridge.mjs apply` with the same flags");
    expect(prompt).toContain("INI file in the AWS config format");
    expect(prompt).toContain("plain JavaScript");
  });

  it("starts serve in the background before context, never with a shell ampersand, and stops it at the end", () => {
    const prompt = promptOf("en-US");
    const at = (needle: string): number => prompt.indexOf(needle);

    expect(at("`node arw-bridge.mjs serve`")).toBeGreaterThan(-1);
    expect(at("`node arw-bridge.mjs serve`")).toBeLessThan(
      at("`node arw-bridge.mjs context`"),
    );
    expect(prompt).toContain("listening on 127.0.0.1:<port>");
    expect(at("`node arw-bridge.mjs stop`")).toBeGreaterThan(
      at("`node arw-bridge.mjs apply"),
    );
    expect(prompt).toContain("`&`");
    expect(prompt).toContain("run-in-background feature");
    expect(prompt).toContain("Only `serve` runs in the background");
    expect(prompt).toContain("'Copy message' button on the options page");
  });

  it("asks first with three or four examples and waits before any file or command", () => {
    const prompt = promptOf("en-US");
    const at = (needle: string): number => prompt.indexOf(needle);

    expect(at("3 or 4")).toBeGreaterThan(at("node arw-bridge.mjs context"));
    expect(at("3 or 4")).toBeLessThan(at("node arw-bridge.mjs preview"));
    expect(prompt).toContain(
      "Then ask me what I want to do, and wait for my answer.",
    );
    expect(prompt).toContain("do not run `preview` or `apply` before I answer");
  });

  it("names the Script screen as the source only when the target is script", () => {
    const hint = "I came from the Script screen of the options page";

    expect(promptOf("en-US", "script")).toContain(hint);
    expect(promptOf("en-US")).not.toContain(hint);
  });

  it("lists what is out of scope and what to do when the values are off", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("the sync method of the settings");
    expect(prompt).toContain("connect / disconnect / sign-in");
    expect(prompt).toContain("switching multi-session on or off");
    expect(prompt).toContain('the "include actual input values" option is off');
    expect(prompt).toContain("Build the examples from the shapes");
  });

  it("sends settings, tags and Identity Center providers to the config file and the rest to the pages", () => {
    const prompt = promptOf("en-US");

    expect(prompt).not.toContain("UiSettingsPatch");
    expect(prompt).not.toContain("ProviderEntry");
    expect(prompt).toContain(
      "`provider_cache_max_age_minutes` (`providerCacheMaxAgeMinutes`)",
    );
    expect(prompt).toContain("`console_header_tint` (`headerTint`)");
    expect(prompt).toContain("`sws_s3_url`");
    expect(prompt).toContain("'Order' in the popup");
    expect(prompt).toContain(
      "'Columns shown' in the Effective configuration section",
    );
    expect(prompt).toContain(
      "Local service and AWS projects providers in the Providers section",
    );
  });

  it("has no request section and names no AI product", () => {
    const prompt = promptOf("en-US");

    expect(prompt).not.toContain("# Request");
    expect(prompt).not.toMatch(/Claude|ChatGPT|Copilot|Gemini/);
  });

  it("keeps no input value, type or current script in the text", () => {
    const prompt = promptOf("en-US");

    for (const secret of ["111122223333", "ProdAdminRole", "secret-value-xyz"])
      expect(prompt).not.toContain(secret);
    expect(prompt).not.toContain(scriptTypesSourceOf("en").trim());
    expect(prompt).not.toContain("# Current script");
  });

  it("puts the conversation-language sentence once, after the ask step, for every tag", () => {
    for (const tag of TAGS) {
      const prompt = promptOf(tag);
      const sentence = conversationLanguageInstruction(tag);
      const at = (needle: string): number => prompt.indexOf(needle);

      expect(prompt.split(sentence)).toHaveLength(2);
      expect(at(sentence)).toBeGreaterThan(at("3 or 4"));
      expect(at(sentence)).toBeLessThan(at("node arw-bridge.mjs preview"));
    }
  });

  it("keeps the conversation-language sentence before the script hint", () => {
    const prompt = promptOf("ja", "script");
    const sentence = conversationLanguageInstruction("ja");

    expect(prompt).toContain(
      `${sentence} I came from the Script screen of the options page`,
    );
  });

  it("writes no Japanese in its prose for any browser language", () => {
    for (const tag of TAGS)
      expect(proseOf(promptOf(tag, "script"))).not.toMatch(JAPANESE);
  });

  it("differs between two browser languages only by the tag", () => {
    const de = promptOf("de-DE");
    const ja = promptOf("ja");

    expect(de.replace(conversationLanguageInstruction("de-DE"), "")).toBe(
      ja.replace(conversationLanguageInstruction("ja"), ""),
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

describe("The rule about a bridge that did not answer", () => {
  it("tells the agent to ask for Resume listening", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain(
      'ask me to press "Resume listening" on the options page',
    );
    expect(prompt).toContain("start `serve` again");
  });

  it("tells the agent that tags in the effective rows are one comma-separated string", () => {
    expect(promptOf("en-US")).toContain("`tags` is one comma-separated string");
  });

  it("tells the agent to run wait after apply instead of asking me", () => {
    const prompt = promptOf("en-US");
    const at = (needle: string): number => prompt.indexOf(needle);

    expect(prompt).toContain("`node arw-bridge.mjs wait`");
    expect(at("`node arw-bridge.mjs wait`")).toBeGreaterThan(
      at("`node arw-bridge.mjs apply`"),
    );
    expect(at("`node arw-bridge.mjs wait`")).toBeLessThan(
      at("`node arw-bridge.mjs stop`"),
    );
    expect(prompt).toContain("`events`");
    expect(prompt).toContain("Do not ask me for these results.");
  });

  it("makes the agent loop on wait until the outcome is known, without ending its turn or reporting early", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain(
      "in a loop until you have seen what became of every item",
    );
    expect(prompt).toContain("run it again");
    expect(prompt).toContain(
      "Do not end your turn and do not report to me while you are waiting",
    );
    expect(prompt).toContain("do not tell me you are done yet");
    expect(prompt).not.toContain("Then tell me you are done");
  });

  it("describes refresh without sign-in and apply only as allowed by the user", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("`node arw-bridge.mjs refresh`");
    expect(prompt).toContain("refresh --provider <id>");
    expect(prompt).toContain("`node arw-bridge.mjs apply`");
    expect(prompt).toContain("It never signs in");
    expect(prompt).toContain("'Let the AI adopt'");
    expect(prompt).toContain(
      "Unless I have turned on 'Let the AI adopt' there, it adopts nothing",
    );
    expect(prompt).toContain("with the status `needs-confirmation`");
    expect(prompt).toContain("stays on the page as a pending proposal");
  });

  it("has the agent wait for a sign-in event after the options page asks, instead of asking me", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("signInRequired");
    expect(prompt).toContain("the options page asks me to sign in");
    expect(prompt).toContain("do not ask me yourself and do not end your turn");
    expect(prompt).toContain(
      "Run `wait` until a `sign-in` event for that provider arrives",
    );
    expect(prompt).toContain("if its `ok` is true");
    expect(prompt).toContain("otherwise tell me the `code` of the event");
  });

  it("keeps the out-of-scope list and numbers the steps in order", () => {
    const prompt = promptOf("en-US");
    const numbers = [...prompt.matchAll(/^(\d+)\. /gm)].map((match) =>
      Number(match[1]),
    );

    expect(numbers).toEqual(numbers.map((_, index) => index + 1));
    expect(numbers.length).toBeGreaterThanOrEqual(10);
    expect(prompt).toContain("connect / disconnect / sign-in");
  });
});

describe("The inspect step and the expectations in the prompt", () => {
  it("puts inspect as the first step after the answer, before any file is written", () => {
    const prompt = promptOf("en-US");
    const lines = prompt.split("\n");
    const step = (number: number) =>
      lines.find((line) => line.startsWith(`${number}. `)) ?? "";

    expect(step(4)).not.toBe("");
    expect(step(5)).toContain("node arw-bridge.mjs inspect --script <file>");
    expect(step(6)).toMatch(
      /^6\. After my answer, write each change to its own file/,
    );
    expect(step(3)).toContain("node arw-bridge.mjs context");
  });

  it("explains inspect's input, its reply, the cut and the withheld values", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("function inspect(input)");
    expect(prompt).toContain("`{ sources, effective }`");
    expect(prompt).toContain("64 KiB");
    expect(prompt).toContain("`truncated`");
    expect(prompt).toContain("`VALUES_WITHHELD`");
    expect(prompt).toContain("`context` cuts a large source to its head");
  });

  it("asks for expectations with arw's builders and checks them in preview, refresh and wait", () => {
    const prompt = promptOf("en-US");

    expect(prompt).toContain("const expectations = [...]");
    expect(prompt).toContain("arw.expectProfile(pattern)");
    expect(prompt).toContain("arw.expectNoProfile(pattern)");
    expect(prompt).toContain("arw.expectCount(min, max)");
    expect(prompt).toContain(
      "If the reply has `expectations` and its `ok` is false",
    );
    expect(prompt).toContain("it also prints `expectations`");
    expect(prompt).toContain("a failure is a warning");
  });

  it("lists inspect in the bridge's usage line", () => {
    expect(buildAgentBridgeSource(config)).toContain(
      'const USAGE = "usage: node arw-bridge.mjs serve | node arw-bridge.mjs stop | node arw-bridge.mjs context | node arw-bridge.mjs wait | node arw-bridge.mjs refresh [--provider <id>] | node arw-bridge.mjs inspect --script <file> | node arw-bridge.mjs <preview|apply>',
    );
    expect(buildAgentBridgeSource(config)).toContain(
      'const KINDS = ["context", "inspect", "preview", "refresh", "apply"];',
    );
  });

  it("tells the agent where the signed-in identity is and to ask before using a name", () => {
    expect(promptOf("en-US")).toContain(
      "`context.signedIn` shows who is signed in; if a script needs the user's name, confirm with the user and write it as a constant.",
    );
  });
});
