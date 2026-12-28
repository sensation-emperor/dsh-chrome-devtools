---
name: chrome-devtools
description: Uses Chrome DevTools via MCP for efficient debugging, troubleshooting and browser automation. Use when debugging web pages, automating browser interactions, analyzing performance, or inspecting network requests. This skill does not apply to `--slim` mode (MCP configuration).
---

## Core Concepts

**Activation**: Loading this skill activates the Chrome DevTools browser tool suite (`mcp__chrome-devtools-mcp__*`) for this conversation from the next step — the same activation contract the Office tools use. If a browser tool is missing later (for example after a plugin reload or a fork), load this skill again.

**Browser lifecycle**: The server starts when the suite activates and launches a per-session, isolated Chromium (visible window, in-memory profile — it never touches the user's personal Chrome). Browser settings (mode, headless, executable path) live on the plugin's configuration (Plugins → chrome-devtools-plugin row, fields `mode`, `headless`, `executablePath`, `endpoint`, `toolCallTimeoutMs`). The pinned server is **chrome-devtools-mcp 1.9.0**; `npx chrome-devtools-mcp@latest --help` shows the standalone server options if one runs the server directly with extra flags (see the plugin README).

**Page targeting**: Page-scoped tools require a `pageId` parameter to target a specific page. Use `list_pages` to see available pages and their IDs (e.g. `pageId: 1`), or use the ID returned when creating a page with `new_page`. `evaluate_script` requires `pageId`.

**Element interaction**: Use `take_snapshot` to get page structure with element `uid`s. Each element has a unique `uid` for interaction. If an element isn't found, take a fresh snapshot — the element may have been removed or the page changed.

## Workflow Patterns

### Before interacting with a page

1. Navigate: `navigate_page` or `new_page`
2. Wait: `wait_for` to ensure content is loaded if you know what you look for.
3. Snapshot: `take_snapshot` with `pageId` to understand page structure
4. Interact: Use element `uid`s from snapshot for `click`, `fill`, etc., passing the corresponding `pageId`.

### Efficient data retrieval

- Use `filePath` parameter for large outputs (screenshots, snapshots, traces)
- Use pagination (`pageIdx`, `pageSize`) and filtering (`types`) to minimize data
- Set `includeSnapshot: false` on input actions unless you need updated page state

### Tool selection

- **Automation/interaction**: `take_snapshot` (text-based, faster, better for automation)
- **Visual inspection**: `take_screenshot` (when the user needs to see the visual state)
- **Computed styles & CSS**: The pinned server (1.9.0) has no dedicated CSS/styling tool. Use `evaluate_script` with `getComputedStyle`, `document.styleSheets`, or `el.matches(...)` to inspect computed styles, matched rules, the cascade, and CSS variables. Treat such output as authoritative for live values.
- **Additional details**: Use `evaluate_script` for runtime DOM/JS data not available via `take_snapshot`.
- **Console & issues**: Use `list_console_messages` (with `types: ["issue"]` and `includePreservedMessages: true` for native Chrome audits) and `get_console_message` for details. There is no logpoint tool in 1.9.0; debug runtime values by evaluating expressions with `evaluate_script` instead of editing code.
- **Network**: Use `list_network_requests` (filter by `resourceTypes`, paginate with `pageIdx`/`pageSize`) and `get_network_request` for full request/response details. No network-mocking tools exist in 1.9.0.

### Parallel execution

You can send multiple tool calls in parallel, but maintain correct order: navigate → wait → snapshot → interact.

### Feature flags in this plugin

Extension tools (`install_extension`, `list_extensions`, `trigger_extension_action`, ...) and memory-debugging tools (`take_heapsnapshot`, `compare_heapsnapshots`, ...) require server flags (`--categoryExtensions`, `--memoryDebugging`). The bundled provider does not pass those flags, so those tool sets are **not available through this plugin**. To use them, run `chrome-devtools-mcp` standalone with the flags (see the plugin README); the `memory-leak-debugging` skill explains that path.

## Troubleshooting

If the server is insufficient or fails, use the `troubleshooting` skill. General resources:

- https://developer.chrome.com/docs/devtools
- https://developer.chrome.com/docs/devtools/ai-assistance

If there are errors launching `chrome-devtools-mcp` or Chrome, refer to https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/troubleshooting.md.