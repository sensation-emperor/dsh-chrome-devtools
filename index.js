/**
 * chrome-devtools-plugin — one installable DSH bundle for Chromium
 * automation and debugging through the pinned Chrome DevTools MCP server,
 * with a skill-activated tool contract: the same activation model the
 * Office tools use.
 *
 * Two capabilities are registered:
 *
 * 1. The seven agent skills (a11y-debugging, chrome-devtools,
 *    cookie-debugging, debug-optimize-lcp, inspect-in-devtools,
 *    memory-leak-debugging, troubleshooting), loaded from `./skills/` with
 *    names and descriptions read from each SKILL.md front matter so they
 *    never drift.
 * 2. The browser tool suite (`mcp__chrome-devtools-mcp__*`: navigate,
 *    snapshot, click, fill, screenshot, network, console, performance,
 *    Lighthouse). Following the same activation contract the Office tools
 *    use, the tools are mounted for an Agent only after that Agent
 *    successfully loads one of the configured skills — by a model `skill`
 *    call, a nested PTC call, or a direct user invocation such as
 *    `/chrome-devtools` — and persist across native resume and fork through
 *    the session request header. Before the skill loads, calls fail with
 *    `UNKNOWN_TOOL`. Loading any one skill activates the whole suite for
 *    that conversation.
 *
 * Each activated Agent gets its own chrome-devtools-mcp server process
 * (pinned 1.9.0) that launches a separate, isolated Chromium (visible
 * window, in-memory profile — it never touches the user's personal Chrome).
 * The server ends when the Agent ends or the plugin unloads.
 *
 * @module chrome-devtools-plugin
 */

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import z from '@deepseek-ai/schemastery'
import { createScope } from '@deepseek-ai/dsh-scope'
import * as McpClient from '@deepseek-ai/dsh-mcp-client'

export const name = 'chrome-devtools-plugin'

/** Services consumed: the skill registry; the tool registry the mounted MCP
 * client registers into; agents, working directory, and system-prompt
 * assembly for per-Agent mounting. */
export const inject = ['skills', 'tools', 'agents', 'workingDirectory', 'systemPrompt']

const SKILLS_BASE = new URL('./skills/', import.meta.url)
const SKILLS_DIR = fileURLToPath(SKILLS_BASE)

/** Skill directories in load order, matching the folder names. */
const SKILL_DIRS = [
  'a11y-debugging',
  'chrome-devtools',
  'cookie-debugging',
  'debug-optimize-lcp',
  'inspect-in-devtools',
  'memory-leak-debugging',
  'troubleshooting',
]

/** Model-facing namespace of the mounted server's tools. */
const SERVER_NAME = 'chrome-devtools-mcp'
const TOOL_PREFIX = `mcp__${SERVER_NAME}__`

/** Plugin configuration: which skill names activate the browser tools, and
 * the browser choice for the mounted server. */
export const Config = z.object({
  activationSkills: z.array(z.string().pattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).min(1)
    .default([...SKILL_DIRS]),
  mode: z.union([z.const('launch'), z.const('attach')]).default('launch'),
  headless: z.boolean().default(false),
  executablePath: z.string().min(1),
  endpoint: z.string().min(1),
  toolCallTimeoutMs: z.natural().min(1).default(300000),
})

export const DEFAULT_CONFIG = {
  activationSkills: [...SKILL_DIRS],
  mode: 'launch',
  headless: false,
  toolCallTimeoutMs: 300000,
}

/** Load one SKILL.md and read its `name` and `description` front matter. */
function loadSkill(dir) {
  const content = readFileSync(new URL(`${dir}/SKILL.md`, SKILLS_BASE), 'utf8')
  // Line endings depend on how the package was checked out or packed
  // (git autocrlf may produce CRLF on Windows); accept both.
  const front = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(content)
  if (front === null) {
    throw new Error(`chrome-devtools-plugin: skills/${dir}/SKILL.md has no front matter`)
  }
  const field = (key) => {
    const line = new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(front[1])
    return line === null ? undefined : line[1].trim()
  }
  const skillName = field('name')
  const description = field('description')
  if (skillName === undefined || description === undefined) {
    throw new Error(`chrome-devtools-plugin: skills/${dir}/SKILL.md front matter misses name or description`)
  }
  return { name: skillName, description, content }
}

/** Every bundled skill: name, description, and full body. */
const SKILLS = SKILL_DIRS.map(loadSkill)

const SKILL_MAP = new Map(SKILLS.map((skill) => [skill.name, skill]))

/** Auto-detect an installed Google Chrome / Chromium at the common per-platform locations. */
function detectExecutablePath() {
  const candidates = [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]
  return candidates.find((path) => {
    try { return existsSync(path) } catch { return false }
  })
}

/**
 * Register the seven skills and mount the browser tool suite for an Agent
 * after one of the configured skills loads (Office activation contract).
 *
 * @param ctx - plugin context.
 * @param rawConfig - validated activation skills and browser settings.
 */
export function apply(ctx, rawConfig) {
  const config = { ...DEFAULT_CONFIG, ...(rawConfig ?? {}) }
  const skills = new Set(config.activationSkills)

  // --- Server launch arguments ------------------------------------------
  // The same invocation the official DSH experimental provider uses, kept
  // inline so this bundle owns its lifecycle: one server per activated
  // Agent, launched with the pinned chrome-devtools-mcp binary.
  const cli = fileURLToPath(import.meta.resolve('chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js'))
  const serverArgs = [cli, '--no-usage-statistics']
  if (config.mode === 'attach') {
    if (config.endpoint === undefined) {
      throw new Error('chrome-devtools-plugin: attach mode requires an endpoint (ws(s):// or http(s)://)')
    }
    serverArgs.push(/^wss?:/u.test(config.endpoint) ? '--ws-endpoint' : '--browser-url', config.endpoint)
  } else {
    serverArgs.push('--isolated', `--headless=${String(config.headless)}`)
    const executablePath = config.executablePath ?? detectExecutablePath()
    if (executablePath !== undefined) serverArgs.push('--executable-path', executablePath)
  }

  // --- Skill provider -----------------------------------------------------
  const provider = {
    name: 'chrome-devtools-plugin',
    async list() {
      return {
        candidates: SKILLS.map((skill) => ({
          name: skill.name,
          description: skill.description,
          invocation: { modelInvocable: true, userInvocable: true },
          source: 'bundled',
          provider: 'chrome-devtools-plugin',
          rank: 0,
          locator: 'bundled',
        })),
        complete: true,
      }
    },
    async get(candidate) {
      const skill = SKILL_MAP.get(candidate?.name)
      if (skill === undefined) return undefined
      return {
        name: skill.name,
        description: skill.description,
        invocation: { modelInvocable: true, userInvocable: true },
        source: 'bundled',
        provider: 'chrome-devtools-plugin',
        content: skill.content,
        // Resolve `references/...` links in skill bodies against the
        // bundled `skills/` directory on the local host.
        resourceBase: { kind: 'directory', path: SKILLS_DIR },
      }
    },
  }
  ctx.effect(() => ctx.skills.registerProvider(() => provider), 'chrome-devtools-plugin.skills')

  // --- Skill-activated browser tools (Office activation contract) --------
  // A successful model or PTC `skill` call for a configured skill mounts the
  // browser server (and its `mcp__chrome-devtools-mcp__*` tools) for the
  // calling Agent from the next step. Direct user invocation such as
  // `/chrome-devtools` does the same from the step after the invocation.
  const mounts = new Map()      // agent -> { scope, instance } once ready
  const activating = new Map()  // agent -> in-flight activation promise

  const disposeMount = async (agent) => {
    const entry = mounts.get(agent)
    if (entry === undefined) return
    mounts.delete(agent)
    await entry.instance.dispose().catch(() => undefined)
    await entry.scope.dispose().catch(() => undefined)
  }

  /**
   * Mount the browser server for one Agent. Idempotent: a second call while
   * an activation is in flight, or after a successful mount, is a no-op.
   * @returns whether this call performed the mount.
   */
  const activate = (agent) => {
    const inFlight = activating.get(agent)
    if (inFlight !== undefined) return inFlight
    const promise = (async () => {
      if (mounts.has(agent)) return false
      // Disposing the Agent closes its browser server.
      agent.ctx.effect(() => () => { void disposeMount(agent) }, 'chrome-devtools-plugin.browser')
      const scope = createScope(ctx, agent)
      let instance
      try {
        const host = new McpClient.McpClientHost(scope.ctx.isolate('mcpClientHost'))
        instance = host.mount(McpClient.Config({
          transport: 'stdio',
          serverName: SERVER_NAME,
          command: process.execPath,
          args: serverArgs,
          cwd: await ctx.workingDirectory.ensure(agent),
          toolCallTimeoutMs: config.toolCallTimeoutMs,
          failOnStartupError: true,
          reconnect: { enabled: false },
        }))
        await instance.ready
        mounts.set(agent, { scope, instance })
        return true
      } catch (error) {
        await scope.dispose().catch(() => undefined)
        ctx.logger.warn(`chrome-devtools-plugin: could not activate browser tools: ${String(error)}`)
        return false
      } finally {
        activating.delete(agent)
      }
    })()
    activating.set(agent, promise)
    return promise
  }

  ctx.on('tools/result', (exec, result) => {
    if (exec.agent === undefined || exec.name !== 'skill' || result.isError) return
    const args = exec.arguments
    if (typeof args === 'object' && args !== null && 'name' in args && typeof args.name === 'string' && skills.has(args.name)) {
      void activate(exec.agent)
    }
  })

  ctx.on('session/event', (session, event) => {
    if (event.type !== 'user/message' || event.data.source.kind !== 'skill-invocation' || !skills.has(event.data.source.name)) return
    const agent = ctx.agents.get(session.id)
    if (agent?.session === session) void activate(agent)
  })

  // Native request headers retain the `mcp__chrome-devtools-mcp__*`
  // declarations across resume and fork, so an Agent that had the tools
  // before keeps them; a PTC agent must load a skill again.
  const restore = (agent) => {
    const headerTools = agent.session.requestHeader()?.tools
    if (Array.isArray(headerTools) && headerTools.some((tool) => typeof tool === 'object' && tool !== null
      && 'name' in tool && typeof tool.name === 'string' && tool.name.startsWith(TOOL_PREFIX))) {
      void activate(agent)
    }
  }
  ctx.on('agent/created', ({ agent }) => { restore(agent) })

  // Agents created before this plugin loaded receive no creation event.
  for (const agent of ctx.agents.list()) restore(agent)

  // Unload closes every mounted browser server before the plugin ends.
  ctx.effect(() => async () => {
    await Promise.allSettled([...mounts.keys()].map((agent) => disposeMount(agent)))
  }, 'chrome-devtools-plugin.sessions')
}