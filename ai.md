# Configuring with an AI agent

You can share your configuration with an AI from the settings page in two ways:

- **Copy message** copies one message with the types, the current script and the shape of your input. Paste it into a chat such as claude.ai, and copy the answer back yourself.
- **Ask an AI agent** copies a request for a coding agent such as Claude Code. The request is a few lines: where the steps are on this site, a value to check the bridge program with, and the connection. The agent downloads the small bridge program and runs it with Node.js on your machine. Through it the agent can read your configuration, check and preview a draft, send a change and fetch the providers again.

Changes the AI sends appear on the settings page and do not take effect until you adopt them.

## What is sent {#what-is-sent}

**Include the actual input values** decides what reaches the AI:

- **Off**: the kinds and counts of the sources, the shape of the manual and effective configuration, well-known key names, the current script as written, and your settings except the tag rules, which are sent only as counts. Profile names and values are not sent.
- **On**: the actual values too, including account IDs, role names, start URLs and profile names.

Everything that is sent is transmitted to the AI's service.

## Let the AI adopt

Off by default, and only for the current connection; it is never saved. While it is on, the AI can adopt its own changes to the manual configuration, the settings, the script, and an existing provider's name, enabled state and fetch identity.

The AI never adds or deletes a provider, changes where one reads from, or touches sign-in, sync or multi-session. Those stay on the settings page for you to change.

## The local bridge

- It listens on 127.0.0.1 only and refuses any other Host header.
- The steps tell the agent to compare the downloaded program with the SHA-256 in the request and not to run it if it differs. The text of the steps itself is not checked. If `github.io` cannot be opened, use **Copy message**.
- The copied request and the saved `arw-connection.json` contain a secret, and anything that has it is treated as the agent. Handle them like a password.
- The settings page sends that secret only after the bridge proves it has a second secret from the same request.

## A skill for writing the configuration {#skill}

To have an agent write configuration files without connecting it to the settings page, for example an S3 setup for a team, use the skill published on this site. It holds the steps and the points to check, and reads this guide only when needed.

```sh
# Use it once, without installing (Claude Code)
npx skills use https://yacchi.github.io/session-workspace/agent/v1/SKILL.md | claude

# Install it
npx skills add https://yacchi.github.io/session-workspace/agent/v1/SKILL.md
```

- After installing it in Claude Code, call it with `/session-workspace-config`. Claude does not load it on its own.
- `npx skills` is a third-party tool that sends anonymous usage data. To stop that, set `DISABLE_TELEMETRY=1`.
- Without `npx`, save the [SKILL.md](https://yacchi.github.io/session-workspace/agent/v1/SKILL.md) as `~/.claude/skills/session-workspace-config/SKILL.md` for Claude Code, or give an agent its URL.
