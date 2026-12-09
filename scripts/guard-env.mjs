#!/usr/bin/env node
// Claude Code PreToolUse hook for Bash (audit 0.1.1 A-1): block shell commands that would load
// or print a real env file. File-tool deny rules do not cover a program that reads the file for
// the agent (docker compose env_file, source, cat).
//
// Activate it in .claude/settings.local.json (the user's file; the agent never edits settings):
//   { "hooks": { "PreToolUse": [ { "matcher": "Bash", "hooks": [
//       { "type": "command", "command": "node \"$CLAUDE_PROJECT_DIR/scripts/guard-env.mjs\"" } ] } ] } }
//
// Exit 2 blocks the call and shows the reason to the agent; exit 0 lets it run.
// Self-test: node scripts/guard-env.mjs --test
import { fileURLToPath } from 'node:url'

import { composeTexts } from './guard-env/compose.mjs'
import { recursiveSearch } from './guard-env/recursive.mjs'
import { selfTest } from './guard-env/selftest.mjs'

const ALLOWED_ENV = /\.env\.(example|dev)\b/

/** Returns the reason a command is refused, or null. `cwd`: where the command runs (the hook input's cwd). */
export function refuse(command, { cwd = process.cwd() } = {}) {
  const raw = String(command ?? '')
  let texts
  try {
    texts = composeTexts(raw)
  } catch {
    return 'The command is malformed (unterminated quote or substitution), too large or too deeply nested to check. Fix or split it into simple commands.'
  }
  let search = null
  try {
    search = recursiveSearch(raw, cwd)
  } catch {
    search =
      'The command could not be checked for a recursive search over env files. Split it into simple commands.'
  }
  if (search) return search
  for (const cmd of texts) {
    if (/\bdocker[ -]compose\b/.test(cmd)) {
      // `config` prints env_file values unless told not to resolve them
      if (/\bconfig\b/.test(cmd) && !/--no-env-resolution\b/.test(cmd)) {
        return 'docker compose config without --no-env-resolution expands env_file values (docker/.env). Add --no-env-resolution and --env-file docker/.env.example.'
      }
      // only the dev stack may run here; compose.yaml (production example) loads docker/.env
      const files = [...cmd.matchAll(/(?:-f|--file)[ =](\S+)/g)].map((m) => m[1])
      const isConfigOnly = /\bconfig\b/.test(cmd)
      if (
        !isConfigOnly &&
        (files.length === 0 ||
          files.some((f) => !f.endsWith('compose.dev.yaml') && !/\.loctx\//.test(f)))
      ) {
        return 'Local servers use docker/compose.dev.yaml only (docker/compose.yaml is the production example and loads docker/.env). Pass -f docker/compose.dev.yaml.'
      }
    }
  }
  // reading or loading an env file through the shell
  const envRef = /(^|[\s'"=/])\.env(\.[\w-]+)?(?=$|[\s'";|&)])/g
  for (const m of raw.matchAll(envRef)) {
    const name = m[0].trim().replace(/^['"=/]/, '')
    if (ALLOWED_ENV.test(name)) continue
    if (
      /\b(cat|less|more|head|tail|bat|grep|rg|awk|sed|source|xargs|env|export|dotenv|direnv)\b|(^|[;&|]\s*)\.\s/.test(
        raw,
      ) ||
      /--env-file[ =]\S*\.env\b/.test(raw)
    ) {
      return `The command would read ${name}. Real env files are never read (AGENTS.md Red lines, C4); use docker/.env.example or docker/.env.dev.`
    }
  }
  return null
}

const isMain = process.argv[1] === fileURLToPath(import.meta.url)
if (!isMain) {
  // imported by the unit tests: export only
} else if (process.argv[2] === '--test') {
  selfTest(refuse)
} else {
  let input = ''
  process.stdin.on('data', (d) => {
    input += d
  })
  process.stdin.on('end', () => {
    let command = ''
    let cwd = process.cwd()
    try {
      const j = JSON.parse(input)
      command = j?.tool_input?.command ?? ''
      if (typeof j?.cwd === 'string' && j.cwd) cwd = j.cwd
    } catch {
      process.exit(0)
    }
    const why = refuse(command, { cwd })
    if (why) {
      console.error(`guard-env: ${why}`)
      process.exit(2)
    }
    process.exit(0)
  })
}
