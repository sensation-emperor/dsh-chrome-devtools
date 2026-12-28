# Chrome DevTools

Chromium automation and debugging for DeepSeek Harness, powered by the
Chrome DevTools MCP server (`chrome-devtools-mcp`, pinned to **1.9.0**).

## Skill-activated browser tools

The browser tools follow the **same activation contract the Office tools
use**: loading any of the seven bundled skills — by a model `skill` call, a
nested PTC call, or a direct user invocation such as `/chrome-devtools` —
mounts the Chrome DevTools MCP server for that conversation, and the tools
appear from the next model step. Before the skill loads, browser tool calls
fail with `UNKNOWN_TOOL`; if a tool is missing later (for example after a
plugin reload), load the skill again. Activation persists across native
resume and fork through the session request header.

## What an activated conversation gets

Each activated conversation owns its **isolated Chromium**, launched by the
plugin (visible window, in-memory profile — your personal Chrome is never
touched, and the browser state survives across turns inside that
conversation). The tools appear under the `mcp__chrome-devtools-mcp__*`
prefix:

| Area | Tools |
|---|---|
| Pages | `list_pages`, `new_page`, `close_page`, `select_page`, `resize_page`, `navigate_page` |
| Inspect | `take_snapshot`, `wait_for`, `take_screenshot`, `evaluate_script` |
| Interact | `click`, `click_at`, `drag`, `hover`, `fill`, `fill_form`, `press_key`, `type_text`, `handle_dialog` |
| Network | `list_network_requests`, `get_network_request` |
| Console | `list_console_messages`, `get_console_message` |
| Performance | `performance_start_trace`, `performance_stop_trace`, `performance_analyze_insight`, `emulate`, `lighthouse_audit` |

### Skills

Seven skills are registered with the session and loaded on demand; loading
any one of them activates the tool suite above:

- **a11y-debugging** — Lighthouse accessibility audits, semantics, focus
  and keyboard navigation, tap targets, and color contrast.
- **chrome-devtools** — the core workflow: navigate → wait → snapshot →
  interact, efficient data retrieval, and tool selection.
- **cookie-debugging** — cookie/session state, 401/403 and redirect
  diagnosis, consent-banner conformance, SameSite/CHIPS issues.
- **debug-optimize-lcp** — LCP breakdown, performance traces, insight
  analysis, and prioritized optimization strategies.
- **inspect-in-devtools** — DevTools UI review and comment workflows
  (availability-gated; see note below).
- **memory-leak-debugging** — heap snapshot capture, comparison, retainers
  and dominator analysis.
- **troubleshooting** — connection and target failure wizard.

## Requirements

- DSH `>= 0.4.0-rc.1`
- Node `>= 20.19`
- Google Chrome installed at a default location (auto-detected at
  activation; otherwise the `executablePath` configuration sets one, or the
  server downloads a Chrome for Testing build on first use).

## Install

1. In DSH: **Plugins → Discover → your market → Chrome DevTools → Install**.
   The npm dependencies (`chrome-devtools-mcp` 1.9.0 and DSH's MCP client)
   come with the package; a profile restart (or HMR recomposition) mounts
   the row.
2. Start a new session and load a skill — for example "use the
   chrome-devtools skill to open example.com". The browser tools appear
   from the next step.

## Config

The plugin row (`chrome-devtools-plugin`) accepts:

| Field | Default | Meaning |
|---|---|---|
| `activationSkills` | all seven bundled skills | Skill names whose successful loading activates the browser tools |
| `mode` | `launch` | `launch` (own Chromium) or `attach` (existing browser: add `endpoint`) |
| `headless` | `false` | Launch without a visible window |
| `executablePath` | auto-detect | Chromium executable for launch |
| `endpoint` | — | HTTP(S) debugging URL or WS(S) endpoint (attach mode only) |
| `toolCallTimeoutMs` | `300000` | Per-call timeout in milliseconds |

## Known limitations of the pinned server (1.9.0)

- **Extension tools** (`install_extension`, ...) and **memory-debugging
  tools** (`take_heapsnapshot`, ...) require server flags
  (`--categoryExtensions`, `--memoryDebugging`) that the bundled server does
  not pass. To use them, run a standalone server:
  `npx chrome-devtools-mcp@latest --categoryExtensions --memoryDebugging`
  and connect it as a custom MCP server — then the corresponding skills
  apply to that connection.
- **DevTools comment tools** (`open_devtools`, `reveal_in_devtools`,
  `get_devtools_comments`, `resolve_devtools_comment`) exist only in newer
  releases with `--devtools-comments`. The `inspect-in-devtools` skill
  gates on their availability and documents fallbacks.
- Tools like `get_css_styles`, `set_logpoints`, and network mocks are not in
  1.9.0; the skills use their `evaluate_script` equivalents. The bundled
  skills all target this pinned surface.
- **PTC conversations** record only `run_code` in their request header, so a
  resumed or forked PTC conversation must load a skill again to restore the
  tools.

## Source

Skills are adapted from the upstream
[chrome-devtools-mcp](https://github.com/ChromeDevTools/chrome-devtools-mcp)
skill set (Apache-2.0, © Google LLC) for the pinned server's tool surface.
Server mounting reuses DSH's official MCP client
(`@deepseek-ai/dsh-mcp-client`).

## License

Apache-2.0 — see [LICENSE](./LICENSE).