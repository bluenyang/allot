import { isPlainLine } from './plain-line.mjs'
import { decodeEscapes, looksLikePr } from './text-rules.mjs'

const MAX_INPUT = 100000

/**
 * Candidate check on the raw hook input. A line of plain data commands (echo, printf, grep, cat,
 * head, tail, wc, sort, `git commit -m`, read-only `gh`, DATA_PROGS and git with the options of
 * GIT_OPTS; see isPlainData and isPlainLine) is not a candidate: the PR
 * words in its quoted arguments and here-documents are data. Every other line is read with the text
 * rules below, exactly as before: any reading of the text that spells a PR operation.
 * Fails closed: input too large or too nested for the parser is a candidate.
 */
export function isCandidate(raw) {
  const text = String(raw ?? '')
  try {
    if (text.length > MAX_INPUT) return true
    const views = [text, decodeEscapes(text)]
    let c
    try {
      c = JSON.parse(text)?.tool_input?.command
    } catch {
      /* not JSON: raw views only */
    }
    if (typeof c === 'string') {
      if (isPlainLine(c)) return false
      views.push(c)
    }
    // shell line continuations (backslash-newline) vanish before the shell splits words: join them first
    for (const v of views.slice()) views.push(v.replace(/\\\r?\n/g, ''))
    // ANSI-C / locale quoting ($'..', $"..") can spell any word: always a candidate
    return views.some(
      (v) =>
        /\$['"]/.test(v) ||
        looksLikePr(v.replace(/\\/g, ' ').replace(/['"]/g, '')) ||
        looksLikePr(v.replace(/[\\'"]/g, '')),
    )
  } catch {
    return true
  }
}
