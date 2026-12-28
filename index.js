/**
 * chrome-devtools-plugin — one installable DSH bundle for Chromium
 * automation and debugging through the pinned Chrome DevTools MCP server.
 *
 * The browser rows themselves come from this package's `cordis.patch.yml`
 * (shared @deepseek-ai/dsh-browser-use service + the experimental
 * chrome-devtools-mcp provider). This entry only registers the seven
 * bundled skills, whose bodies live under `./skills/` and whose names and
 * descriptions are read from each skill's front matter so they never drift.
 *
 * @module chrome-devtools-plugin
 */

import { readFileSync } from 'node:fs'

export const name = 'chrome-devtools-plugin'

/** Services consumed: the skill registry. The browser rows are patch rows. */
export const inject = ['skills']

const SKILLS_BASE = new URL('./skills/', import.meta.url)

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

/** Every bundled skill: name, description, invocation, and full body. */
const SKILLS = SKILL_DIRS.map(loadSkill)

const SKILL_MAP = new Map(SKILLS.map((skill) => [skill.name, skill]))

/** @param ctx - plugin context. */
export function apply(ctx) {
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
      }
    },
  }
  ctx.effect(() => ctx.skills.registerProvider(() => provider))
}
