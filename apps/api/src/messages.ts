// Every message the server shows to a person, in both languages (spec 008 S-10). The screen sends
// `Accept-Language: ko|en`; `msg(c, key, vars)` picks the list. A missing or unknown language is Korean.
// MCP tool descriptions and errors stay English and do not come from here.
import type { Context } from 'hono'

import { en } from './messages/en'
import { ko, type MsgKey } from './messages/ko'

export type Lang = 'ko' | 'en'
export type Vars = Record<string, string | number>
export type { MsgKey }

const lists: Record<Lang, Record<MsgKey, string>> = { ko, en }

/** A message and its values, not yet in a language: what a rule that fails deep in the code carries up to the route. */
export interface Msg {
  key: MsgKey
  vars?: Vars
}
export const m = (key: MsgKey, vars?: Vars): Msg => ({ key, vars })

/** An error that carries a message to translate where the request (and its language) is known. */
export class MsgError extends Error {
  constructor(public ref: Msg) {
    super(text('en', ref))
  }
}

/** The language of an Accept-Language header: the first listed tag (by q) that is ko or en; else Korean. */
export function langFromHeader(h: string | null | undefined): Lang {
  const tags = (h ?? '')
    .split(',')
    .map((part, i) => {
      const [tag = '', ...params] = part.trim().split(';')
      const q = Number(
        params
          .find((p) => p.trim().startsWith('q='))
          ?.trim()
          .slice(2) ?? 1,
      )
      return { tag: tag.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0, i }
    })
    .filter((x) => x.tag)
    .sort((a, b) => b.q - a.q || a.i - b.i)
  for (const { tag } of tags) {
    if (tag === 'en' || tag.startsWith('en-')) return 'en'
    if (tag === 'ko' || tag.startsWith('ko-')) return 'ko'
  }
  return 'ko'
}

export const langOf = (c: Context) => langFromHeader(c.req.header('accept-language'))

/** The message in `lang`, `{name}` replaced by the values. */
export function text(lang: Lang, ref: Msg | MsgKey, vars?: Vars): string {
  const { key, vars: v } = typeof ref === 'string' ? { key: ref, vars } : ref
  const all = { ...v, ...vars }
  return lists[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => String(all[k] ?? `{${k}}`))
}

/** The message for this request's language. */
export const msg = (c: Context, ref: Msg | MsgKey, vars?: Vars) => text(langOf(c), ref, vars)

/** A zod issue message: a key, or a JSON {key, vars} for messages with values; anything else is shown as it is. */
export function issueText(lang: Lang, message: string | undefined): string {
  if (!message) return text(lang, 'invalidInput')
  if (message in ko) return text(lang, message as MsgKey)
  if (message.startsWith('{"key"')) {
    try {
      return text(lang, JSON.parse(message) as Msg)
    } catch {
      /* not ours */
    }
  }
  return message
}

/** What a rule says when it names no message of ours: zod's text is English, so the issue's kind picks a generic message. */
const byCode: Record<string, MsgKey> = {
  invalid_type: 'invalidType',
  too_small: 'tooSmall',
  too_big: 'tooBig',
  invalid_value: 'invalidValue',
  invalid_format: 'invalidFormat',
  not_multiple_of: 'invalidValue',
  invalid_key: 'invalidValue',
  invalid_element: 'invalidValue',
  invalid_union: 'invalidInput',
  unrecognized_keys: 'unknownField',
  custom: 'invalidInput',
}

/** The message of a zod issue in `lang`: our key (explicit) when the rule has one, else a generic one by the issue's code; never zod's own English. */
export function issueMessage(
  lang: Lang,
  issue: { code?: string; message?: string } | undefined,
): string {
  const raw = issue?.message
  if (raw && (raw in ko || raw.startsWith('{"key"'))) return issueText(lang, raw)
  return text(lang, byCode[issue?.code ?? ''] ?? 'invalidInput')
}

/** The language of a request given to a Better Auth hook (it has headers or a request). */
export function langOfCtx(ctx: unknown): Lang {
  const c = ctx as { headers?: Headers; request?: Request } | null
  return langFromHeader((c?.headers ?? c?.request?.headers)?.get('accept-language'))
}

export const MSG_KEYS = Object.keys(ko) as MsgKey[]
export const MESSAGES = lists
