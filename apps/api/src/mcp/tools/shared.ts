import { type CallToolResult } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { issueText } from '../../messages'
import { AI_LISTS, AI_SINGLES, RESOURCES, singleSchema } from '../../ops'
import { ProposalError, proposalText, type ProposalView } from '../../proposals'
import { guarded } from '../safe'

export const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'use YYYY-MM')
/**
 * What "month" means in every tool (spec 018 S-3): the period of the user's month basis, named YYYY-MM. Said once here and
 * put into the description of each tool that takes or answers a month.
 */
export const MONTH =
  'A month (YYYY-MM) is the period of the user\'s month basis, not always the calendar month: settings.monthBasis is calendar (the 1st to the last day), card (the usage period of the card monthBasisCardId) or pay (from one actual pay date to the day before the next); period { from, to } in the answer gives its dates, and "this month" is the month whose period holds today.'
export const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const
/** A time GET /api/changes takes for its period (the same check: Date.parse reads it). */
export const isTime = (s: string) => !Number.isNaN(Date.parse(s))

/** Structured data and the same JSON as text (clients that only show text still get the data). */
export const json = (data: Record<string, unknown>): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(data) }],
  structuredContent: data,
})

export const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const
export const APPLY = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
} as const

/** What can be proposed: one shape per resource, with the same rules (zod) as the screen's request body. */
export const change = z.discriminatedUnion('resource', [
  ...AI_LISTS.map((resource) =>
    z
      .object({
        resource: z.literal(resource),
        action: z.enum(['create', 'update', 'delete']),
        id: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe('the row to update or delete; leave out for create (the server assigns it)'),
        data: RESOURCES[resource].schema
          .optional()
          .describe(
            'the whole new row for create or update (an update replaces the row); leave out for delete',
          ),
      })
      .strict(),
  ),
  ...AI_SINGLES.map((resource) =>
    z
      .object({
        resource: z.literal(resource),
        action: z.literal('update'),
        data: singleSchema(resource).describe(
          resource === 'living'
            ? 'the three old living amounts (food, transit, allowance): they set the amounts of the three living items moved from them; other living items are resource living-items'
            : 'the whole new record; it replaces the saved one',
        ),
      })
      .strict(),
  ),
] as unknown as [
  z.ZodObject<{ resource: z.ZodLiteral<string> }>,
  ...z.ZodObject<{ resource: z.ZodLiteral<string> }>[],
])

/** The same schema, with our rule messages in English (the SDK sends them to the client as they are). */
export function englishIssues<S extends z.ZodType>(schema: S) {
  const std = schema['~standard']
  type Res = Awaited<ReturnType<typeof std.validate>>
  const fix = (r: Res): Res =>
    'issues' in r && r.issues
      ? { issues: r.issues.map((i) => ({ ...i, message: issueText('en', i.message) })) }
      : r
  return {
    '~standard': {
      ...std,
      validate: (v: unknown) => {
        const r = std.validate(v)
        return r instanceof Promise ? r.then(fix) : fix(r)
      },
    },
  } as unknown as S
}

/** A failure the AI can act on: a code and a sentence (never SQL or internals — guarded() hides those). */
const fail = (code: string, message: string): CallToolResult => ({
  isError: true,
  content: [{ type: 'text', text: JSON.stringify({ error: code, message }) }],
})

export function proposalOut(p: ProposalView): Record<string, unknown> {
  const next =
    p.status !== 'pending'
      ? undefined
      : p.confirm === 'ui'
        ? 'The user confirms or rejects this in Allot, under Pending changes. You cannot apply it. Check its state with get_proposal.'
        : 'Show the user this preview (what changes, and the transfer and distribution of this month and the next). Only after the user agrees in this conversation, call apply_proposal.'
  return {
    proposalId: p.id,
    status: p.status,
    confirm: p.confirm,
    expiresAt: p.expiresAt,
    ...(p.revertOf ? { revertOf: p.revertOf } : {}),
    ...(p.note ? { note: p.note } : {}),
    ...(p.changeSetId ? { changeSetId: p.changeSetId } : {}),
    preview: p.preview,
    ...(next ? { next } : {}),
  }
}

/** Run a proposal tool: what the proposals refuse comes back as a readable failure, anything else is the generic one. */
export function proposalTool<A>(tool: string, fn: (args: A) => Promise<CallToolResult>) {
  return guarded<A>(tool, async (args) => {
    try {
      return await fn(args)
    } catch (e) {
      if (e instanceof ProposalError) return fail(e.code, proposalText(e, 'en'))
      throw e
    }
  })
}
