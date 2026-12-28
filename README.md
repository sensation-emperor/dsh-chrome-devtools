# Chrome DevTools plugin for DeepSeek Harness

Chromium automation and debugging in DeepSeek Harness through the Chrome
DevTools MCP server — packaged as one installable bundle with seven agent
skills and a **skill-activated tool contract** (the same activation model the
Office tools use).

- **Skill-activated tools**: loading any of the bundled skills — for example
  the paired `chrome-devtools` skill, by a model `skill` call or directly as
  `/chrome-devtools` — activates the browser tool suite
  (`mcp__chrome-devtools-mcp__*`: navigate, snapshot, click, fill, screenshot,
  network, console, performance, Lighthouse) for that conversation from the
  next step. Before the skill loads, browser tool calls fail with
  `UNKNOWN_TOOL`; if a browser tool is missing later, load the skill again.
  Activation survives native resume and fork through the session request
  header.
- **Browser**: each activated conversation gets its own chrome-devtools-mcp
  server process (pinned **1.9.0**) that launches a separate, isolated
  Chromium (visible window, in-memory profile; your personal Chrome is never
  touched). The server ends with the conversation.
- **Skills**: `a11y-debugging`, `chrome-devtools`, `cookie-debugging`,
  `debug-optimize-lcp`, `inspect-in-devtools`, `memory-leak-debugging`,
  `troubleshooting`.
- **No competing browser-use provider**: the plugin mounts its own server per
  activated Agent and does not register a shared browser-use provider, so it
  coexists with the Playwright-based Browser control plugin.

## Requirements

- DeepSeek Harness `>= 0.4.0-rc.1`
- Node `>= 20.19`
- Google Chrome at a default install location (auto-detected; override with
  `executablePath` in the plugin configuration)

## Install

From **Plugins → Discover** in the plugin market, or add this package from a
local directory / Git source. The npm dependencies come with the package;
after the profile recomposes, **start a new session**, load one of the skills
("…use the chrome-devtools skill to open example.com") and the browser tools
appear from the next step.

## Config

The plugin row (`chrome-devtools-plugin`) accepts:

| Field | Default | Meaning |
|---|---|---|
| `activationSkills` | all seven bundled skills | Skill names whose successful loading activates the browser tools |
| `mode` | `launch` | `launch` (own Chromium) or `attach` (existing browser: add `endpoint`) |
| `headless` | `false` | Launch without a visible window |
| `executablePath` | auto-detect | Chromium executable for launch |
| `endpoint` | — | HTTP(S) debugging URL or WS(S) endpoint (attach mode only) |
| `toolCallTimeoutMs` | `300000` | Per-call timeout; DSH's MCP client default of 60 s can kill slow captures (for example screenshots on a loaded machine) and cascade timeouts to queued browser calls. Raise it further if long Lighthouse runs time out. |

## Troubleshooting

- **Tool calls time out (e.g. `take_screenshot` hangs)** after long sessions:
  a server process from an *ended* conversation may still be running. Check
  for stale processes (Task Manager: `chrome-devtools-mcp` under a DeepSeek
  Harness parent), kill them, and load the skill again — the plugin spawns a
  fresh server on activation.
- **No browser tools after loading the skill**: activation applies from the
  next step; if a tool is still missing (for example after a plugin reload or
  a fork that lost the request header), load the skill again.
- **No browser window / fresh profile**: each activated conversation gets a
  *new* isolated Chromium; a conversation activated before the bundle was
  updated must be restarted or simply load the skill again.

## Development

```sh
node --check index.js      # syntax check the plugin entry
```

The bundle is a plain npm package: `package.json` declares
`dsh.bundle.patch` → `cordis.patch.yml`, which mounts the plugin entry. The
entry registers the seven skills and, per the Office activation contract,
mounts the pinned `chrome-devtools-mcp` server for an Agent after one of the
configured skills loads successfully.

## Source & license

Skills adapted from the upstream
[chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp)
skill set for the pinned server's tool surface. Server mounting reuses DSH's
official MCP client (`@deepseek-ai/dsh-mcp-client`).

Related: the IDE-agnostic skill pack
[`sensation-emperor/Chrome-DevTools-Plugin`](https://github.com/sensation-emperor/Chrome-DevTools-Plugin)
(private) serves the same skill set to Cursor, Windsurf, VS Code and Claude
Code via `npx chrome-devtools-mcp@latest`; this bundle is the DeepSeek Harness
packaging of that idea.

Apache-2.0 — see [LICENSE](LICENSE).

## Releases

- **v2.0.0** — Skill-activated browser tools (the Office activation
  contract). The browser suite is no longer mounted automatically for every
  session: loading any of the plugin's skills mounts the pinned
  `chrome-devtools-mcp` server for that conversation (model `skill` call,
  nested PTC call, or direct `/chrome-devtools` invocation), with per-Agent
  lifecycle, request-header restore across resume/fork, and the plugin's own
  config row (`activationSkills`, `mode`, `headless`, `executablePath`,
  `endpoint`, `toolCallTimeoutMs`). Replaces the always-on `browseruse` /
  `browseruse-chrome-devtools` provider rows, so it also coexists with other
  browser-use providers. Skills, tool names, and the pinned server (1.9.0)
  are unchanged.
- **v1.0.2** — Fixed the skill loader rejecting `SKILL.md` files on bundles
  with CRLF line endings (git `autocrlf` on Windows); parser is now
  line-ending agnostic. Added `.gitattributes` (`eol=lf`).
- **v1.0.1** — Raised the browser tool-call timeout to 5 minutes: DSH's MCP
  client default of 60 s could kill slow screenshots and cascade timeouts to
  queued browser calls.