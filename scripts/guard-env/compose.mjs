import { PH, parseShell } from '../shell-words.mjs'

export const ASSIGN = /^[A-Za-z_]\w*=/
// options of `docker` that take a value in the next word
const DOCKER_VALUE_FLAGS = new Set([
  '--context',
  '-c',
  '-H',
  '--host',
  '--config',
  '-l',
  '--log-level',
])
const MAX_INPUT = 100000

/**
 * A docker command that is not compose and mentions no compose: its `-f` is not a compose file
 * (`inspect -f` format, `rm -f` force, `logs -f` follow, `ps -f` filter). Only this is exempt.
 */
function isPlainDocker(words) {
  let k = 0
  while (k < words.length && ASSIGN.test(words[k])) k++
  if (words[k] !== 'docker') return false
  let j = k + 1
  while (j < words.length && words[j].startsWith('-')) j += DOCKER_VALUE_FLAGS.has(words[j]) ? 2 : 1
  if (words[j] === undefined || words[j] === 'compose') return false
  return !words.some((w) => w === 'compose' || w === 'docker-compose' || w.includes(PH))
}

/**
 * The texts the compose rules read. By default the whole command, as written (so a compose command
 * is found wherever it is: behind sudo, redirections, sh -c, find -exec, ...).
 * The one exemption: a line whose every simple command is a plain `docker` / `docker-compose`
 * command (no env assignment, wrapper or here-document, joined only by ; && || | and newlines) is
 * read command by command, with the `-f X` of docker commands that are not compose removed.
 * Throws on input the parser cannot take.
 */
export function composeTexts(cmd) {
  if (cmd.length > MAX_INPUT) throw new Error('command too large')
  const segs = parseShell(cmd)
  const dockerOnly =
    !segs.weird &&
    segs.length > 0 &&
    segs.every(
      (s) =>
        (s.words[0] === 'docker' || s.words[0] === 'docker-compose') && s.heredocs.length === 0,
    )
  if (!dockerOnly) return [cmd]
  return segs.map((seg) => {
    let w = seg.words
    if (isPlainDocker(w)) w = w.filter((x, i) => !(x === '-f' || w[i - 1] === '-f'))
    if (w[0] === 'docker') {
      // `docker --context x compose ...` reads as `docker compose ...`
      let j = 1
      while (j < w.length && w[j].startsWith('-')) j += DOCKER_VALUE_FLAGS.has(w[j]) ? 2 : 1
      if (w[j] === 'compose') w = ['docker', ...w.slice(j)]
    }
    return w.join(' ').replaceAll(PH, '$')
  })
}
