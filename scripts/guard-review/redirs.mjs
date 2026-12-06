export const REDIR = /^\d*(?:>>?|<|<>|>\||>&|&>)/
export const REDIR_ONLY = /^\d*(?:>>?|<|<>|>\||>&|&>)$/
// `{fd}>f` is one redirection to bash and zsh (a named descriptor; bash also takes an array element, `{a[0]}>f`):
// the tests below see it without its name (review 6 H-1, review 7 I-1)
export const fdless = (w) => w.replace(/^\{[A-Za-z_]\w*(?:\[[^\]]*\])?\}(?=[<>&])/, '')

/**
 * Words without redirections (`2>/dev/null`, `> f`, `< f`, `>&2`, `<<< w`); `hasIn` when stdin comes from a file.
 * A quoted word (`quoted[i]`, from parseShell) is an argument, never a redirection (`"<"`; review 3).
 */
export function stripRedirs(words, quoted = []) {
  const args = []
  const argq = [] // quoted[] of the kept words
  let hasIn = false
  for (let i = 0; i < words.length; i++) {
    const w = quoted[i] ? words[i] : fdless(words[i])
    if (quoted[i] || !REDIR.test(w)) {
      args.push(words[i])
      argq.push(!!quoted[i])
      continue
    }
    if (/^\d*<(?!<)/.test(w)) hasIn = true
    if (REDIR_ONLY.test(w) || /^\d*<<<$/.test(w)) i++ // the operator stands alone: its target is the next word
  }
  return { args, argq, hasIn }
}

export const GIT_FILE =
  /(?:^|[/=:])\.git(?:$|\/|attributes|config|modules)|\/git\/(?:config|attributes)$/
/** A word that writes to a file. Any `>` counts, also inside a word: the parser leaves `a>f` as one word. */
export function writesFile(words) {
  for (let i = 0; i < words.length; i++) {
    const w = fdless(words[i])
    // `>&2` copies a descriptor; a standalone `>&` before a word that is not a descriptor writes that file (review 2 G-2)
    if (/^\d*>&$/.test(w)) {
      if (/^(?:\d+-?|-|\/dev\/null)$/.test(words[i + 1] ?? '')) {
        i++
        continue
      }
      return true
    }
    if (
      !w.includes('>') ||
      /^\d*>&\d+-?$|^\d*>&-$/.test(w) ||
      /^\d*(?:>>?|&>>?|>\|)\/dev\/null$/.test(w)
    )
      continue
    if (/^\d*(?:>>?|&>>?|>\|)$/.test(w) && words[i + 1] === '/dev/null') {
      i++
      continue
    }
    return true
  }
  return false
}
