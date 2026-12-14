import { todayIn } from '@allot/core/calc'
import { SEARCH_KINDS } from '@allot/core/search'
import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { listSets } from '../../changes'
import { asUser } from '../../db/scope'
import { readMarks } from '../../notice-marks'
import { pendingCount } from '../../proposals'
import { readState } from '../../state'
import { guarded, isTimestamp } from '../safe'
import { notificationList, searchView, type Data } from '../views'
import { READ_ONLY, isTime, json } from './shared'

export function registerListTools(server: McpServer, uid: string) {
  const data = () => asUser(uid, (q) => readState(q, uid)) as Promise<Data>
  /** "Today" in the user's time zone (spec 013 S-22). */
  const dayOf = (d: Data) => todayIn(d.preferences?.timezone)

  server.registerTool(
    'list_changes',
    {
      title: 'Change history',
      description:
        "The history of changes to the data, newest first: who changed what and when (one entry per saved change, with the rows before and after). Optionally only a period: `since` (that time or later) and `until` (before that time), ISO times or dates (a date is midnight UTC); the same as the change history's period filter. For the next page pass `before` and `beforeId` from `next` of the previous answer (and the same period).",
      inputSchema: z
        .object({
          before: z
            .string()
            .max(64)
            .refine(isTimestamp, 'use the `before` value of the previous page')
            .optional()
            .describe('time of the last entry of the previous page'),
          beforeId: z
            .string()
            .min(1)
            .max(100)
            .optional()
            .describe('id of the last entry of the previous page'),
          limit: z.number().int().min(1).max(50).optional().describe('1 to 50; default 20'),
          since: z
            .string()
            .refine(isTime, 'use an ISO time or date')
            .optional()
            .describe('only changes at this time or later (ISO time or YYYY-MM-DD)'),
          until: z
            .string()
            .refine(isTime, 'use an ISO time or date')
            .optional()
            .describe('only changes before this time (ISO time or YYYY-MM-DD)'),
        })
        .refine((x) => (x.before === undefined) === (x.beforeId === undefined), {
          message: '`before` and `beforeId` go together',
        }),
      annotations: READ_ONLY,
    },
    guarded('list_changes', async ({ before, beforeId, limit, since, until }) => {
      const n = limit ?? 20
      const sets = await asUser(uid, (q) =>
        listSets(q, uid, before && beforeId ? { at: before, id: beforeId } : undefined, n, {
          since,
          until,
        }),
      )
      const lastSet = sets[sets.length - 1]
      return json({
        sets,
        next: sets.length === n && lastSet ? { before: lastSet.at, beforeId: lastSet.id } : null,
      })
    }),
  )

  server.registerTool(
    'search',
    {
      title: 'Search by name and memo',
      description:
        "Find the user's subscriptions, one-off spendings, living items, bank accounts, cards, allocation targets, plan events and check items whose name (an event's title, a check item's text) or memo holds `query` (any part, case-insensitive, Korean as typed), as the header search of the app does. Results are grouped by kind in that order; in a kind name matches come before memo matches. Each result has its kind, id, name, note, matched (name or note) and page (the app page that shows it). Read the row itself with the other tools (list_subscriptions, list_spendings, get_budget, list_accounts, get_allocation, get_schedule).",
      inputSchema: z.object({
        query: z.string().describe('the text to find; an empty one finds nothing'),
        kinds: z
          .array(z.string())
          .optional()
          .describe(
            `only these kinds (${SEARCH_KINDS.join(', ')}); default all; an unknown kind matches nothing`,
          ),
      }),
      annotations: READ_ONLY,
    },
    guarded('search', async ({ query, kinds }) =>
      json(
        searchView(
          await data(),
          query,
          kinds?.filter((k): k is (typeof SEARCH_KINDS)[number] =>
            (SEARCH_KINDS as readonly string[]).includes(k),
          ),
        ),
      ),
    ),
  )

  server.registerTool(
    'list_notifications',
    {
      title: 'Notifications',
      description:
        "What the bell of the app lists now, worked out from the data (nothing is pushed or mailed): proposals waiting for the user's confirmation, goal cards and maturity cards (group pending; maturities: Savings items whose maturity month is this month or past and that still send, with accounts listing each one; a maturity the user answered \"keep sending\" in the app is left out, as the app does), subscription charges and one-off spending rounds from today to three days on (group pay, with date and dday), and this month's remainder short (this month = the month of the user's month basis that holds today), a calendar year's limit used 90% or more, or a buffer short, and an account that will hold less than its cards' next bill takes on that day (billShort: date, need, have; only an account with a balance record before that day), an account whose last balance record is the settings' balanceStaleDays days old or older (balanceStale: lastDate, days) and an account whose card bill left the day before or earlier with no balance record on or after that day (balanceAfterBill: billDate, lastDate; it takes the place of balanceStale for that account) — both only for an account with a balance record, not for a stopped account that pays no card and no subscription, and none when balanceStaleDays is 0 (group budget). Each has an id, its kind, its numbers, the app page, a sentence (message) and read: whether the user has read it in the app (the same on every device). You cannot mark one read.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    guarded('list_notifications', async () => {
      // the marks are not in the state: reading a notice must not make a waiting proposal stale (spec 016 W-4)
      const [st, proposals, marks] = await asUser(
        uid,
        async (q) =>
          [await readState(q, uid), await pendingCount(q, uid), await readMarks(q, uid)] as const,
      )
      return json(notificationList(st as Data, dayOf(st as Data), proposals, marks))
    }),
  )
}
