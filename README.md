# Chrome DevTools plugin for DeepSeek Harness

Chromium automation and debugging in DeepSeek Harness through the Chrome
DevTools MCP server — packaged as one installable bundle with seven agent
skills.

- **Browser**: each live session gets its own isolated Chromium (visible
  window, in-memory profile; your personal Chrome is never touched). Tools
  are exposed as `mcp__chrome-devtools-mcp__*` (navigate, snapshot, click,
  fill, screenshot, network, console, performance, Lighthouse).
- **Skills**: `a11y-debugging`, `chrome-devtools`, `cookie-debugging`,
  `debug-optimize-lcp`, `inspect-in-devtools`, `memory-leak-debugging`,
  `troubleshooting`.
- **Pinned server**: `chrome-devtools-mcp` **1.9.0** via the official
  experimental DSH provider (`@deepseek-ai/dsh-experimental-browser-use-chrome-devtools-mcp`).
  The skills target exactly that tool surface; see
  [docs/DETAIL.md](docs/DETAIL.md) for limitations (extension/memory flags,
  DevTools comments) and the standalone-server path.

## Requirements

- DeepSeek Harness `>= 0.4.0-rc.1`
- Node `>= 20.19`
- Google Chrome at a default install location (auto-detected; override with
  `executablePath` on the `browseruse-chrome-devtools` row)

## Install

From **Plugins → Discover** in the plugin market, or add this package from a
local directory / Git source. The npm dependencies come with the package;
after the profile recomposes, **start a new session** and ask it to open a
website.

> One browser backend at a time: if another browser-use provider (e.g. the
> Playwright provider of the Browser control plugin) is mounted in the same
> profile, disable its rows in the Plugins panel first.

## Config

The `browseruse-chrome-devtools` row accepts `mode` (`launch`/`attach`),
`headless`, `executablePath`, `endpoint` (attach), and `toolCallTimeoutMs`.
This bundle sets `toolCallTimeoutMs` to **300000** (5 minutes): DSH's MCP
client default of 60 s can kill slow captures (for example screenshots on a
loaded machine) and cascade timeouts to queued browser calls. Raise it further
if long Lighthouse runs time out.

## Troubleshooting

- **Tool calls time out (e.g. `take_screenshot` hangs)** after long sessions:
  a `chrome-devtools-mcp` server process from an *ended* session may still be
  running and wedging the shared browser service. Check for stale processes
  (Task Manager: `chrome-devtools-mcp` under a DeepSeek Harness parent),
  kill them, and retry — the provider respawns a fresh server on demand.
- **No browser window / fresh profile**: the provider launches a *new*
  isolated Chromium per live session; a session created before the bundle was
  enabled must be restarted to get the browser tools.

## Development

```sh
node --check index.js      # syntax check the plugin entry
```

The bundle is a plain npm package: `package.json` declares
`dsh.bundle.patch` → `cordis.patch.yml`, which mounts the skill entry, the
shared `@deepseek-ai/dsh-browser-use` service, and the Chrome DevTools MCP
provider row.

## Source & license

Skills adapted from the upstream
[chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp)
skill set for the pinned server's tool surface.

Related: the IDE-agnostic skill pack
[`sensation-emperor/Chrome-DevTools-Plugin`](https://github.com/sensation-emperor/Chrome-DevTools-Plugin)
(private) serves the same skill set to Cursor, Windsurf, VS Code and Claude
Code via `npx chrome-devtools-mcp@latest`; this bundle is the DeepSeek Harness
packaging of that idea.

Apache-2.0 — see [LICENSE](LICENSE).

## Releases

- **v1.0.2** — Fixed the skill loader rejecting `SKILL.md` files on bundles
  with CRLF line endings (git `autocrlf` on Windows); parser is now
  line-ending agnostic. Added `.gitattributes` (`eol=lf`).
- **v1.0.1** — Raised the browser tool-call timeout to 5 minutes: DSH's MCP
  client default of 60 s could kill slow screenshots and cascade timeouts to
  queued browser calls.
