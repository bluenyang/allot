// The MCP server of one request: built per request and bound to the user the key belongs to
// (stateless; spec 008 S-5, S-6). Twelve read-only tools for every key (get_budget and list_accounts: spec 013
// S-10; search and list_notifications: S-19, S-20; get_income: spec 014 S-10) and, for a key with the write scope, four more that propose changes and apply them after confirmation
// (spec 009 S-6); each runs
// as that user under row-level security, and what the read tools compute comes from server/mcp/views.ts.
// Descriptions and errors are in English (spec 008 S-10); the data is as the user entered it.
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { todayIn } from '../../src/lib/calc'
import { SEARCH_KINDS } from '../../src/lib/search'
import { ROUND_MAX } from '../../src/lib/spending-rules'
import { listSets } from '../changes'
import { asUser } from '../db/scope'
import { issueText } from '../messages'
import { readMarks } from '../notice-marks'
import { AI_LISTS, AI_SINGLES, RESOURCES, singleSchema } from '../ops'
import {
  applyProposal,
  getProposal,
  MAX_OPS,
  pendingCount,
  propose,
  ProposalError,
  proposalText,
  type KeyInfo,
  type ProposalView,
} from '../proposals'
import { readState } from '../state'
import { SERVER_INFO } from './info'
import { instructionsFor } from './instructions'
import { guarded, isTimestamp } from './safe'
import {
  accountList,
  allocation,
  budget,
  incomeView,
  notificationList,
  overview,
  planChangeList,
  schedule,
  searchView,
  spendingList,
  subscriptionList,
  thisMonth,
  type Data,
} from './views'

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'use YYYY-MM')
/**
 * What "month" means in every tool (spec 018 S-3): the period of the user's month basis, named YYYY-MM. Said once here and
 * put into the description of each tool that takes or answers a month.
 */
const MONTH =
  'A month (YYYY-MM) is the period of the user\'s month basis, not always the calendar month: settings.monthBasis is calendar (the 1st to the last day), card (the usage period of the card monthBasisCardId) or pay (from one actual pay date to the day before the next); period { from, to } in the answer gives its dates, and "this month" is the month whose period holds today.'
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const
/** A time GET /api/changes takes for its period (the same check: Date.parse reads it). */
const isTime = (s: string) => !Number.isNaN(Date.parse(s))

/** Structured data and the same JSON as text (clients that only show text still get the data). */
const json = (data: Record<string, unknown>): CallToolResult => ({
  content: [{ type: 'text', text: JSON.stringify(data) }],
  structuredContent: data,
})

const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: false,
  openWorldHint: false,
} as const
const APPLY = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: false,
  openWorldHint: false,
} as const

/** What can be proposed: one shape per resource, with the same rules (zod) as the screen's request body. */
const change = z.discriminatedUnion('resource', [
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
function englishIssues<S extends z.ZodType>(schema: S) {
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

function proposalOut(p: ProposalView): Record<string, unknown> {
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
function proposalTool<A>(tool: string, fn: (args: A) => Promise<CallToolResult>) {
  return guarded<A>(tool, async (args) => {
    try {
      return await fn(args)
    } catch (e) {
      if (e instanceof ProposalError) return fail(e.code, proposalText(e, 'en'))
      throw e
    }
  })
}

/** The proposal tools of a write key. */
function registerWrite(server: McpServer, uid: string, key: KeyInfo) {
  server.registerTool(
    'propose_changes',
    {
      title: 'Propose changes',
      description:
        `Propose changes to the user's data. Nothing changes yet: the proposal is stored with a preview (the rows before and after, and the subscription transfer and salary distribution of this month and the next, before and after) and waits for the user's confirmation. Up to ${MAX_OPS} changes per proposal, all applied together or not at all. You can change subscriptions, plan changes, phases (with their fixed amounts per allocation target), allocation targets, the remainder split, plan events, check items, the settings (net pay, pay days, exchange rate, savingSplit and investSplit: amount or ratio, and payShift, transferShift and billingShift: what the pay day, the transfer day and the card billing day each do on a weekend or holiday - 'before' = the business day before, 'after' = the one after, 'none' = stay; a card's own billing day follows billingShift; the older dayShift is still taken and sets each of the three that is left out or sent as it is saved, but no answer has it any more; and the month basis, each optional, left out = the saved value: monthBasis - calendar, card or pay - what a month is: the calendar month, the usage period of the card monthBasisCardId (a card id from list_accounts, or null; a card without usageFrom counts as the calendar month), or one actual pay date to the day before the next; monthNaming - auto, start or end - which calendar month a card or pay period is named after. payAccountId (spec 019; optional, left out = the saved value) - the id of the account the salary comes into (from list_accounts), or null = the unnamed pay account: the projected balance of that account then gets every income the distribution splits - the salary on the pay day, every other regular income on its day (a yearly one on its date) and money that came in once on its date, each what was received, else expected - and sends the distribution out on the transfer day - what the targets linked to other accounts, the Savings and Investment items and the card and refill money of other paying accounts get; the shares of targets linked to no account (an older target the user has not linked yet) stay in it, and its own card bills and the spendings paid from the salary leave it on their dates; deleting the account sets it back to null. Changing them moves no saved value: phases, month adjustments, receipts and from or stop months keep their month names, and what has a date is counted in the month whose period holds it, a card bill in the month of the pay before it), the living items, the bank accounts, their balance records, the cards, one-off spendings, one month's amounts of targets (month adjustments), the user's own monthly dates, the foreign currencies, the regular incomes, the money received for them and money that came in once; deleting is allowed. A date of a subscription or a spending in a foreign currency (a subscription's nextDate, a plan change's effective date, a spending's bought and its round dates) is the date in the user's time zone (a display setting, default Asia/Seoul), not the merchant's: a charge made abroad on the evening of the 3rd that the user's card statement shows on the 4th is written as the 4th. A subscription (resource 'subscriptions') also takes how it is paid, each optional (left out = the saved value): cardId (one of the user's cards, or null) or accountId (one of their accounts, or null), never both with a value in one body, both null = not said; naming one with a value and leaving the other out sets that one and clears the other; ids from list_accounts. The projected balances then take its charges out: paid from an account, out of it on each charge date; paid with a card, out of the card's paying account on the card's bill date for that charge (a card without a paying account moves nothing). The projection takes out the charges that leave the account after its last balance record (list_accounts); a charge earlier than one billing cycle before nextDate (the next payment date saved with the row) is not taken out, also when its card bill is still to come. payPath (direct, app store, telecom) is another thing and stays as it is. Deleting a card or an account sets the subscriptions paid with it back to not said. A plan change (resource 'plan-changes': subId, effective = YYYY-MM-DD or null for no date yet, to = only the plan fields that change, note) applies to every charge dated on its effective date or later - an earlier charge keeps the plan it had, a cancellation removes the charges from that date on and a return brings them back from its date - while the monthly cost and the subscription transfer use it from the month whose period holds that date. "This month" and "today" are in the user's time zone (a display setting, default Asia/Seoul). Read the current data with the other tools first (get_budget, list_accounts, get_allocation, list_spendings show the shapes); update and delete need the row's id, and an update sends the whole row. ` +
        `Living items (resource 'living-items'): name, kind and payMethod (free text up to 40 characters, may be empty), amount (whole KRW a month), from (YYYY-MM, or null = from the start), code (only the three items moved from the old living costs: food, transit or allowance; else null), note, amounts (phaseId to the amount in that phase; leave empty for the monthly amount). A 나가는 만큼 living target sends their sum, less the items in an outgo card on another account (those leave from that card's source). The old resource 'living' (food, transit, allowance) still sets the three coded items. ` +
        `Bank accounts (resource 'accounts'): name, role, inflow and outflow (free text, as before), and, optional (left out = the stored value): bank, kind, rate and term (free text up to 40), last4 (exactly 4 digits, or empty), buffer (KRW kept in the account), goal and annualLimit (KRW, or null), use (spec 023: what the account is for — living, subs, saving, invest or other; saving and invest make it an item of the Savings or Investment menu; every screen reads it), group (up to 0.1.10, still taken: saving or invest = that use; null = not an item, the use kept unless it is saving or invest, then other), from and stopFrom (YYYY-MM or null: an item sends from its from month until the month before stopFrom), goalAck, afterMaturity (free text up to 200 characters: where the money goes when the term matures, e.g. to the living account; get_budget shows it in the maturity schedule), note; only an account whose use is saving or invest may have amount (whole KRW a month, for the amount split), ratio (0 to 1 with at most 4 decimals, for the ratio split: the share of the phase amount of the menu's target) and amounts (phaseId to amount). Deleting an account deletes its balance records, phase amounts and regular transfers (either side) and unlinks its cards and targets; it is refused while a buffer use is paid from it. ` +
        `Regular transfers (resource 'transfers'; spec 019): money moved every month from one of the user's accounts to another: name (1 to 60 characters), fromAccountId and toAccountId (two different accounts of the user, ids from list_accounts), amount (whole KRW, 1 or more), day (1 to 31; a month without that day uses its last day), fromYm (YYYY-MM, the first month), stopYm (YYYY-MM after fromYm = the first month without it, or null = no end; left out = no end for a new one, the stored value on an update), shift (optional: 'before', 'none' or 'after' on a weekend or holiday; left out = the stored value, 'none' for a new one), note (optional, up to 500 characters), icon (optional: a kit icon name of 1 to 40 characters, or null = the icon of the account it goes to; left out = the stored value). The projected balances (list_accounts) take the amount out of the first account and put it into the second on that date (the receiving account's yearly contribution counts it); a transfer whose account is stopped (stopFrom) moves nothing from that month on. As for the left over and the distribution: one out of the account the salary comes into comes off the left over (spec 019 S-31); one into an account that a 나가는 만큼 (outgo) target sends to lowers that target's amount by it, never below 0 (the money is there already); one out of an account that a 나가는 만큼 (outgo) target sends to (to any account but the pay account) raises that target by the amount, and so lowers the left over; any other changes neither the left over nor the distribution - the preview shows it. ` +
        `Outgo cards (resource 'outgo-cards'; spec 019 S-35): bundles of what goes out on the money flow map, attached to an income card or an account card: kind ('regular' = subscriptions and living items, 'general' = spendings and credit cards, 'deposit' = a savings deposit or installment account, shown with what goes into it that month), name (1 to 60 characters), icon (optional), exactly one of sourceAccountId (an account id) and sourceIncome ('salary' or an income id), depositAccountId (a deposit card's account, required for it), items (for regular and general: a list of {type: 'subscription' | 'living' | 'spending' | 'card', id}; left out of an update = the stored items). One item can be in one outgo card only, and an item with its own paying account (a subscription's card or account, a card's paying account, a card spending's card) only in a card attached to that account (an income card counts as the account the salary comes into); both are refused. A living item, or a subscription with no way of paying said, in a card leaves from the card's source. Deleting a subscription, living item, spending or card takes it out of its card; deleting an account or an income deletes the cards attached to it. get_allocation lists them. ` +
        `Balance records (resource 'balances'): accountId, date (YYYY-MM-DD), amount (the balance on that date, whole KRW), deposit (money put in at once that day, such as a maturity payout, whole KRW, or null; the yearly contribution counts it, a balance alone is not counted as paid in), note; money put in at once is written as a new balance with its deposit. ` +
        `Cards (resource 'cards'): name, last4 (4 digits or empty), accountId (the account its bill is paid from, or null), billingDay (1 to 31, or null = the settings' billing day), usageFrom (optional, left out = the stored value; 1 to 31, or null: the first day of the card's usage period, which runs from that day of a month to the day before it in the next month - something bought in a period is billed on the first billing day after the period ends, e.g. billing day 25 with usageFrom 12: bought from the 12th of November to the 11th of December, billed on the 25th of December; null = billed on the billing day of the month after the purchase; plan the first round of a new card spending on that bill - the rounds already saved keep their dates), note; deleting a card is refused while a buffer use uses it. ` +
        `Month adjustments (resource 'month-adjusts'): one month's amount of a fixed, saving or invest target, in place of its phase amount for that month only: ym (the month, YYYY-MM), targetId, amount (whole KRW, 0 or more), reason (optional). For a fixed target the target gets that amount that month; for an amount-split Savings or Investment target it is spread over that month's items in proportion to their amounts (each gets its share rounded down, the last item the rest; when no item sends that month the target gets it itself); for a ratio split it is that month's total the items share by their ratios. One per month and target: update the existing one (get_overview and get_budget list them as monthAdjusts) or delete it to go back to the phase amount. To change the amount for the rest of a phase instead, update the phase. ` +
        `Own monthly dates (resource 'schedules'): a day that comes back every month besides the pay, transfer and billing days: name, day (1 to 31; a month without that day uses its last day), accountId (an account, or null), direction ('in' = money comes in, 'out' = money goes out), note (optional), shift (optional: this date's own weekend and holiday rule, 'before', 'none' or 'after'; left out keeps the saved value, 'none' for a new one). No amount: they show on the calendar and in get_schedule, each moved off weekends and holidays by its own shift, and are not part of the distribution or transfer. ` +
        `Foreign currencies (resource 'currencies'): the currencies other than KRW and USD that subscriptions, plan changes and spendings may use: code (three capital letters, not KRW or USD), rate (KRW per unit, more than 0), buffer (percent added to the rate, 0 to 100), auto (optional boolean: refresh the rate once a day from the public ECB rates; left out keeps the saved value). Deleting a currency, or changing its code, is refused while a subscription, plan change or spending uses the code. The USD rate is not a row here: it is the settings' fxRate, fxBuffer and fxAuto (resource 'settings'). ` +
        `Incomes (resource 'incomes'): a regular income besides the salary (the salary is the settings' netPay on payDay and has no row): name, cycle ('monthly', or 'yearly' = once a year in month), month (1 to 12 for a yearly income; null or left out for a monthly one), day (1 to 31; a month without that day uses its last day), amount (the expected amount, whole KRW), accountId (the account it is paid into, or null; optional), note. Deleting an income deletes what was received for it. ` +
        `Money received (resource 'income-receipts'): what really came in for an income in a month, in place of its expected amount: itemId (an income's id, or null = the salary), ym (the month, YYYY-MM), amount (whole KRW), date (YYYY-MM-DD or null; optional), note, source (optional: 'receipt', 'manual' or 'agent' - who wrote it down; use 'agent' for what you work out yourself and 'receipt' for what you read off a receipt the user gave you; left out = 'manual' for a new one, the saved one on an update). Actual amounts (resource 'actuals'; spec 020): what was really paid for a subscription's charge of a month or for a one-off spending, in place of its expected amount, so the line reads confirmed (확인됨) instead of expected (예상): subject ('sub' = a subscription's charge: subId and ym = the month whose period holds the charge date; 'spend' = a lump-sum spending: spendingId; 'round' = one round of an installment, split or buffer use: spendingId and roundNo), amount (whole KRW really charged, 0 or more; a foreign charge as billed in KRW), date (YYYY-MM-DD the day it was paid, or null; optional, any date, shown only), source ('receipt', 'manual' or 'agent', as for money received; left out = 'manual' for a new one), note. One per key: creating one for a key that has one changes that one (no refusal); to go back to the expected amount, delete it. The subscription, spending or round must be the user's. Where the difference goes: a round paid by card or from the salary counts its actual in that month's left over, and so does a subscription charged from the account the salary comes into (settings.payAccountId: straight from it or with a card it pays - a card's charge in the month of its bill), as no transfer fills that account; any other subscription's charge, and a round paid from the subscription account, keep the transfer at the expected amount, so the difference only changes what stays in the account it leaves (its projected balance in list_accounts), not the left over. The preview says which. Reading a receipt: propose an actual amount for that month's charge (or that round) with source 'receipt'; the subscription's receiptVerified (verified) means only that its plan's amount and VAT were checked once - leave it as it is. Several receipts for one income in one month add up; the month counts their sum instead of the expected amount (get_income shows each income's receipts, expected and received). ` +
        `Money that came in once (resource 'income-extras'): date (YYYY-MM-DD; it counts in the month whose period holds that date), name, amount (whole KRW), note. Received money and money that came in once add to that month's left over (get_income and get_overview show leftOverKrw); the preview names each income row and shows the left over of its month before and after. ` +
        `Allocation targets (resource 'targets'): name, kind (the label: living, subscriptions, saving, invest, fixed = other, remainder; living, subscriptions and remainder at most once each; saving, invest and fixed any number (a saving or invest target on an item account sends that account's items)), note, accountId (the account it sends to: a target saved without one is refused - an older target may still read null until the user picks one; never the account the salary comes into, settings.payAccountId - such a change is refused; choosing a pay account in the settings that targets point to unlinks them), amountMode (optional) - how its amount is found: 'amount' = its phase amount, 'outgo' = what leaves its account that month (the subscriptions paid from it or with a card it pays, at the month's share with the round-up and the currency buffer; the card spendings and refills through its cards; its regular transfers out; for the living target's account the living items; the first 'outgo' target of an account sends it all), 'remainder' = the left over (saved as kind remainder); left out = the saved mode while the kind stays, else living and subscriptions 'outgo', remainder 'remainder', the others 'amount'; saving and invest take their items' sum. icon (optional: a kit icon name of 1 to 40 characters, or null = the default of its kind), fromYm and stopYm (spec 019; optional, left out = the saved values, null = no bound): a living, subscriptions or fixed target sends from fromYm until the month before stopYm and gets nothing outside them. sendsCardBills and sendsTransfers are accepted and ignored. A bank account takes icon the same way. ` +
        `A spending (resource 'spendings') is sent whole with its rounds: name, category, bought (YYYY-MM-DD; in a foreign currency too, the date in the user's time zone), amount, currency (KRW, USD or a code in the user's currency list), fxRate and fxBuffer (a foreign currency only, else null; fxRate at most 6 decimals, fxBuffer at most 2), how (lump, installment, split or buffer), payBy (card, salary or subs), count (1 for lump, 1 to 60 for buffer, else 2 to 60), fee (KRW; only a card installment has one, else 0), interval (monthly, biweekly or custom for split only, else null), cancelled, cardId (a card, only when payBy is card; or null), refillFrom (buffer only, else null), and rounds (no from 1, date, amount in whole KRW, state left, paid or merged, edited). A buffer use (how 'buffer') is a card purchase paid at once from the buffer of the card's paying account and put back over count months: payBy card, a cardId whose card has a paying account, fee 0, interval null, refillFrom (YYYY-MM-DD: the first refill, normally the first pay day on or after the card's billing date), and its rounds are the refills: round 1 on refillFrom, then the pay day of each next month, each floor(principal / count / 10) * 10 KRW with the rest on the last. The server does not work the rounds out: plan them so they add up to the amount plus the fee (round amounts are whole KRW), and keep what is paid or still to pay to at most ${ROUND_MAX.toLocaleString('en-US')} KRW in total. An update replaces the rounds too, so send all of them. ` +
        `Examples: to record the balance of a CMA account after a maturity payout went into it, create a 'balances' row with that account's id, the date and the new balance. To plan a mini PC bought by card from a buffer, create a 'spendings' row with how 'buffer', payBy 'card', the cardId of a card that has a paying account (list_accounts lists the cards), count 6, refillFrom and the six refill rounds. ` +
        `If a rule is broken (for example phases overlapping) no proposal is made and the reason is returned. The server assigns the ids of created rows, so a row and another row that refers to it cannot be in the same proposal (a new allocation target and a phase amount for it, a new account and its balance or card, a new card and a spending with it, a new card or account and a subscription paid with it): propose the first, then the others once it exists (read its id with get_allocation or list_accounts).`,
      inputSchema: englishIssues(
        z
          .object({
            changes: z
              .array(change)
              .min(1)
              .max(MAX_OPS)
              .describe('the changes, in the order they are applied'),
            note: z
              .string()
              .max(500)
              .optional()
              .describe('why, in a sentence; the user sees it next to the proposal'),
          })
          .strict(),
      ),
      annotations: WRITE,
    },
    proposalTool('propose_changes', async ({ changes, note }) =>
      json(proposalOut(await propose(uid, key, { changes, note }))),
    ),
  )

  server.registerTool(
    'propose_revert',
    {
      title: 'Propose reverting a change',
      description:
        "Propose undoing one saved change (a change set from list_changes), like git revert: the opposite change is applied as a new change. Nothing changes yet; it waits for confirmation like propose_changes. It is refused, and nothing changes, when a rule would break, and in these cases among others. A row of that change set was changed or deleted again since, also by another change set: revert the later one first. It would undo the creation of a row that something outside that change set points at: rows that hang off it (a subscription's plan changes, a spending's rounds, an account's balance records and phase amounts, a phase's amounts, a target's phase amounts and month adjustments, a living item's phase amounts, an income's money received - remove them first), or what uses a card or an account (a spending or a subscription paid with the card, the month basis card of the settings; a subscription, a card, a target, an income or a monthly date that names the account - unlink it first). It would write a row naming a card or an account deleted since: revert that delete first. Reverting the delete of a card brings back the card and what the delete unlinked; the month basis goes back to it only when it has not been changed since.",
      inputSchema: z
        .object({
          changeSetId: z
            .string()
            .min(1)
            .max(100)
            .describe('the id of a change set from list_changes'),
          note: z.string().max(500).optional().describe('why, in a sentence'),
        })
        .strict(),
      annotations: WRITE,
    },
    proposalTool('propose_revert', async ({ changeSetId, note }) =>
      json(proposalOut(await propose(uid, key, { revertOf: changeSetId, note }))),
    ),
  )

  server.registerTool(
    'get_proposal',
    {
      title: 'State of a proposal',
      description:
        'The state of a proposal this key made: pending, applied, rejected, expired (not confirmed in time) or stale (the data changed after it was proposed), with its preview. Use it to see whether the user confirmed a proposal in Allot.',
      inputSchema: z.object({ proposalId: z.string().min(1).max(100) }).strict(),
      annotations: READ_ONLY,
    },
    proposalTool('get_proposal', async ({ proposalId }) =>
      json(
        proposalOut(
          await getProposal(uid, proposalId, { id: key.id, source: key.source ?? 'api_key' }),
        ),
      ),
    ),
  )

  server.registerTool(
    'apply_proposal',
    {
      title: 'Apply a confirmed proposal',
      description:
        'Apply a proposal after the user agreed to it in this conversation. Works only for a key whose proposals are confirmed in the conversation, and only for its own pending proposals; a proposal that is confirmed in Allot cannot be applied here. Everything is checked again: it is refused if it has expired, if the data changed since it was proposed (propose again), or if a rule would break. Applying makes one change set the user can revert in the change history.',
      inputSchema: z.object({ proposalId: z.string().min(1).max(100) }).strict(),
      annotations: APPLY,
    },
    proposalTool('apply_proposal', async ({ proposalId }) => {
      const done = await applyProposal(uid, proposalId, {
        kind: 'key',
        keyId: key.id,
        source: key.source ?? 'api_key',
        confirm: key.confirm,
      })
      return json({ proposalId, status: 'applied', changeSetId: done.changeSetId })
    }),
  )
}

export function buildMcpServer(uid: string, key: KeyInfo | null = null): McpServer {
  const server = new McpServer(SERVER_INFO, { instructions: instructionsFor(key) })
  const data = () => asUser(uid, (q) => readState(q, uid)) as Promise<Data>
  /** "Today" in the user's time zone (spec 013 S-22). */
  const dayOf = (d: Data) => todayIn(d.preferences?.timezone)

  server.registerTool(
    'get_overview',
    {
      title: 'Overview of a month',
      description:
        MONTH +
        " The month at a glance (default: this month), with period = the dates it stands for: the pay, transfer and card-billing dates of that month - each is the occurrence of its day in that period, then moved by its own weekend and holiday rule, so a moved date can lie a day or two outside the period (each with date, nominal = the set day, shift = that date's own weekend and holiday rule - before, none or after - and shifted = which way it moved this month, or null), the subscription transfer calculation, how the salary is distributed over the allocation targets (without a remainder target, what is left stays in the pay account as unallocatedKrw; a month adjustment replaces a target's phase amount that month; distribution.payouts = what goes that month to each account a card or the subscriptions are paid from: subscriptionsKrw, cardKrw, refillKrw and totalKrw, see get_allocation), the remainder split, the month adjustments (monthAdjusts: target, amount and the planned amount it replaces), the subscription charges (payments; each at the plan in force on its own date, see list_subscriptions) and the scheduled plan changes dated in that period, the one-off spending rounds the month counts (spendingRounds, kept apart from the charges: the rounds its transfer and remainder take - a card bill counts in the month of the pay before it, so its date may lie after the period; list_spendings has the rule), the settings (net pay, pay days, exchange rate; monthBasis, monthBasisCardId and monthNaming = which calendar month a card or pay period is named after: start, end, or auto = start when its first day is the 15th or earlier, else end; payShift, transferShift and billingShift are the three rules - settings.dayShift, the one rule of earlier versions, is gone), what comes in that month (income: expectedKrw, totalKrw = what counts, diffKrw; the lines are in get_income) and the month's left over (leftOverKrw, the remainder after the distribution; negative = short). Expected and actual (spec 020): each payment and spending round also has expectedKrw, actualKrw (what was really paid, written down with propose_changes resource actuals; null while it is expected), diffKrw (actual minus expected, 0 while expected), confirmed and, once written down, actual (id, source, date, note); a paid round with nothing written down is confirmed at its amount. actuals: what they move - leftOverKrw (the left over's change from the actuals and the money received, already in leftOverKrw), accounts (actual minus expected by the account it leaves: subscription charges and rounds paid from the subscription account, which the transfer does not follow; a subscription charged from the pay account, which no transfer fills, moves the left over instead), and how many lines are confirmed and still expected. moneyFlow (spec 021, the 자금 흐름 screen): the same month as cards - incomes (each into its account; one that comes into another account goes on to the pay account, where every income is split), accounts (kind = what it is for, from the targets that send to it: pay, living, subs, saving, invest or other; in and out lines with the card at the other end; leftKrw = in minus out, for the pay account the left over), outgoCards (every outgo item in exactly one: a credit card's charges, spendings and refills in that card's bill on its paying account, dated its billing day; an item the user put in another outgo card is listed there under moved with countedIn = the card it is in) and outgoNeeded (each 나가는 만큼 target's amount as lines: its outgo cards, transfers, the currency margin fx and the round-up). Display only: the amounts are the distribution's.",
      inputSchema: z.object({ month: month.optional().describe('YYYY-MM; default this month') }),
      annotations: READ_ONLY,
    },
    guarded('get_overview', async ({ month: ym }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(overview(d, ym ?? thisMonth(d, today())))
    }),
  )

  server.registerTool(
    'get_income',
    {
      title: 'Income of a month',
      description:
        MONTH +
        " What comes in in a month (default: this month), worked out as the Income page does (the salary, the monthly incomes and the receipts go by the month's name; money that came in once and a yearly income by their date in the period): incomes = the salary (salary true, incomeId null, name \"salary\": the settings' net pay on the pay day) and every regular income of that month (monthly ones always; a yearly one in the month whose period holds its calendar date - yearlyMonth and day, given as date - or in another month when something was received for it there, with nothing expected), each with cycle, day, accountId, expectedKrw, receivedKrw (the receipts of that month added up; null = nothing written down yet), countedKrw (received, else expected), diffKrw (counted minus expected), confirmed (something received is written down; else the month counts the expected amount) and its receipts (id, amountKrw, date, source); extras = money that came in once that month (id, date, name, amountKrw) and extrasKrw; expectedKrw, totalKrw (what the month counts: counted amounts plus extras; the distribution splits this as the pay) and diffKrw; allReceived; leftOverKrw = the month's left over after the distribution (as get_overview's distribution.remainderKrw; negative = short); later = the yearly incomes of other months with the month each comes next. Change them with propose_changes (resources incomes, income-receipts, income-extras).",
      inputSchema: z.object({ month: month.optional().describe('YYYY-MM; default this month') }),
      annotations: READ_ONLY,
    },
    guarded('get_income', async ({ month: ym }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(incomeView(d, ym ?? thisMonth(d, today())))
    }),
  )

  server.registerTool(
    'list_subscriptions',
    {
      title: 'Subscriptions',
      description:
        MONTH +
        " Every subscription with the plan in force this month (month and period in the answer; the scheduled plan changes whose effective date lies in this month's period or before it are applied), its monthly cost in KRW (yearly plans divided by 12, a foreign currency (USD or one of the user's currency list) converted with its exchange rate, buffer and VAT) and its next payment date (nextPayment = the next charge that will really be made, whatever the row's status; null when it is never charged again). A charge uses the plan in force on its own date: a change dated after a charge leaves that charge as it was, one dated on it or before it applies to it, a cancellation removes the charges from its date on, and a cancelled plan that comes back is charged again from the date it comes back. So when the next charge is not what the row shows (another plan or amount, or a row that reads cancelled this month while a charge before the cancellation date is still made or a later change brings the plan back), nextCharge gives it: date, plan, krw. How it is paid: cardId and card (the name) = one of the user's cards, accountId and account (the name) = one of their accounts, never both; all null = not said. list_accounts takes the charges of a subscription that says so out of the projected balance (of the card's paying account, or of the account). payPath (direct, google, apple or telecom) is where it is billed, another thing. thisMonth (spec 020): this month's charge - dates (the charges dated in the period), expectedKrw (in KRW at the rate, no transfer buffer), actualKrw (what was really charged, written down with propose_changes resource actuals subject sub; null while expected), diffKrw, confirmed and actual (id, source, date, note) - or null when it is not charged this month. receiptVerified means the plan's amount and VAT were checked once, not this month's charge. Dates of a foreign-currency subscription are in the user's time zone.",
      inputSchema: z.object({
        status: z
          .enum(['active', 'cancelled', 'company'])
          .optional()
          .describe('only subscriptions with this status this month'),
      }),
      annotations: READ_ONLY,
    },
    guarded('list_subscriptions', async ({ status }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(subscriptionList(d, today(), status))
    }),
  )

  server.registerTool(
    'list_spendings',
    {
      title: 'One-off spendings',
      description:
        "Every one-off spending (a purchase paid at once, in card installments or in rounds the user splits) with its rounds. Per spending: the amount and currency, the KRW principal (a foreign currency converted with the rate and buffer saved with it), the fee, how and payBy (card, salary or subs account), `state` (planned, billing = bought but the card is not billed yet, paid, cancelled), `progress` (rounds paid, left and merged by an early payoff, and the next round to pay) and every round with its date, KRW amount, state and countsIn (the month whose remainder or transfer takes it; null for a round that counts nowhere: merged, or left on a cancelled spending). Rounds paid from salary or card come off a month's remainder; those paid from the subscription account add to its transfer (get_overview shows both). The month a round counts in: a card bill (a round of a lump sum or an installment paid by card) counts in the month of the pay before the bill - the pay whose actual date (the pay day moved by payShift) is the last one before the bill's date; it is paid with that pay, and the month is that pay's own (the month it is named for, also when the weekend rule dates it in the neighbouring month; with a pay month basis the month that starts on it); a bill dated on a pay date counts with the pay before - so with pay day 25 and calendar months a bill of 14 December comes off November's remainder; every other round (a buffer refill, a split, a round paid from the salary or the subscription account) counts in the month whose period holds its date. Each round also has expectedKrw (its amount), actualKrw (what was really paid, written down with propose_changes resource actuals: subject spend for a lump sum, round for any other; null while expected), diffKrw, confirmed (a paid round with nothing written down is confirmed at its amount) and actual (id, source, date, note) once written down; a round paid by card or from the salary counts its actual in the left over, one paid from the subscription account only in that account. The bought and round dates of a foreign-currency spending are in the user's time zone. Optional filters: `status` (active = not cancelled and not fully paid, done = fully paid, cancelled; default all) and `month` (YYYY-MM: only spendings with a round that counts in that month, plus that month's totals and its period). " +
        MONTH,
      inputSchema: z.object({
        status: z.enum(['active', 'done', 'cancelled', 'all']).optional().describe('default all'),
        month: month.optional().describe('YYYY-MM: only spendings with a round in this month'),
      }),
      annotations: READ_ONLY,
    },
    guarded('list_spendings', async ({ status, month: ym }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(spendingList(d, today(), { status, month: ym }))
    }),
  )

  server.registerTool(
    'list_plan_changes',
    {
      title: 'Scheduled plan changes',
      description:
        'Plan changes scheduled for subscriptions, soonest first (those without a date last), with the plan fields they change and how much they move the monthly subscription total (the monthly cost and the transfer use a change from the month whose period holds its effective date; a charge uses it when the charge is dated on that date or later, see list_subscriptions). ' +
        MONTH,
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    guarded('list_plan_changes', async () => json(planChangeList(await data()))),
  )

  server.registerTool(
    'get_allocation',
    {
      title: 'Salary allocation definition',
      description:
        "How the salary is split: payAccount (spec 019: the account the salary comes into, id and name from settings.payAccountId, or null = the unnamed pay account), living costs (the three old amounts; every living item is in get_budget), allocation targets (kind living, subscriptions, fixed, remainder, saving or invest, amountMode, and accountId: the account each sends to; null only for an older target the user has not linked yet), the phases with their fixed amounts per target (for a saving or invest target split by ratio: the total of that menu), how the remainder is split, the bank accounts (with their use - pay for the pay account, else living, subs, saving, invest or other - and group: saving, invest or null; the details are in list_accounts), the debts and the outgo cards of the money flow (spec 019 S-35: kind, name, source, deposit account, items with their names). Plus payouts: this month's transfers to the paying accounts (month, period and, per account that a card or the subscriptions are paid from and that gets something: accountId, account = its name, subscriptionsKrw = the subscription transfer when the subscriptions target sends to it, cardKrw = the card rounds this month counts through its cards - a card bill counts in the month of the pay before it -, refillKrw = this month's buffer refills through its cards, totalKrw = the three added up). cardKrw and refillKrw are already off the month's remainder (they are part of its one-off spendings), and subscriptionsKrw is the same money as the subscriptions target's row: payouts says where the money goes, it adds nothing to the distribution. get_overview has distribution.payouts for any month.",
      inputSchema: z.object({}),
      annotations: READ_ONLY,
    },
    guarded('get_allocation', async () => {
      const d = await data()
      return json(allocation(d, dayOf(d)))
    }),
  )

  server.registerTool(
    'get_budget',
    {
      title: 'Living, savings and investment budget of a month',
      description:
        MONTH +
        " The budget menus of a month (default: this month; from months, stop months, phases and month adjustments are month names and are compared as names), worked out as the Living, Savings and Investment pages do. living: every living item (name, kind, payMethod, its monthly amount, from, code, phase amounts) with what it costs that month (0 before its from month; a phase amount replaces the monthly amount in that phase) and their sum (what a 나가는 만큼 living target sends, less the items in an outgo card on another account). saving and invest: how the menu splits (mode amount: each item sends its monthly amount, or its share of that month's adjustment; mode ratio: the phase amount of the menu target is split by the item ratios, rounded to 1,000 KRW), the target (id, name, accountId), the total, every item (an account of that use: accountId, name, kind, bank, last4, amount, phase amounts, ratio, what it sends that month, from, stopFrom, goal, annualLimit; nothing before from or from stopFrom on), the sum of the items, what the target gets (targetKrw) and the ratio sum (1 = 100%; what a ratio sum under 100% leaves stays in the remainder), and the month adjustment of the target (adjustment: an amount split spreads it over the items in proportion to their amounts; a ratio split's items share it as that month's total). targets: what every allocation target gets that month; the remainder; monthAdjusts: that month's adjustments with the planned amount each replaces; and maturity: the savings maturity schedule (Savings items that have a from month and whose term reads N months, also in Korean, or YYYY-MM followed by the Korean word for until: maturityMonth, months paid in, expectedKrw, before tax and without interest = with basis projection (the account has a balance record) the projected balance at the end of the month before the maturity month, else with basis amount what the pay split sends the item from its from month up to the month before maturity (its monthly or phase amounts, month adjustments, stop month and the ratio split followed; 0 when the pay split has no Savings target), afterMaturity, state past, due or upcoming relative to the month).",
      inputSchema: z.object({ month: month.optional().describe('YYYY-MM; default this month') }),
      annotations: READ_ONLY,
    },
    guarded('get_budget', async ({ month: ym }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(budget(d, ym ?? thisMonth(d, today())))
    }),
  )

  server.registerTool(
    'list_accounts',
    {
      title: 'Bank accounts, balances and cards',
      description:
        "Every bank account with its fields (name, use (spec 023: what it is for, set on the account itself - pay for the pay account, else living, subs, saving, invest or other; the targets that send to it no longer decide it), role, inflow, outflow, bank, last4, kind, rate, term, maturityMonth (the month the term matures: N months after from for a term of N months, also in Korean, or the YYYY-MM of a term that reads YYYY-MM followed by the Korean word for until; else null), afterMaturity, group, amount, ratio, from, stopFrom, buffer, goal, annualLimit, note), its balance records (date, amount and deposit = money put in at once that day, oldest first) and the last one, the projected balance month by month from this month for `months` months (no interest: from the last record, the transfers into it on the transfer day, buffer refills in on pay days, card bills paid from it out on billing days - and, with the transfer of the month that counts them, the money for those card bills in (the cardKrw of get_overview's distribution.payouts; an account that takes the remainder is no exception: the card money comes in beside the remainder, which has the spendings off already) -, a one-off round paid from the subscription account out of the account the subscriptions target sends to on its date, and the charges of every subscription that says how it is paid (list_subscriptions: cardId or accountId) out - paid from this account on each charge date, paid with one of its cards on that card's bill date for the charge (the first billing day after the usage period that holds it), each at the plan in force on the charge date and at the exchange rate without the transfer buffer, also when the account takes the remainder (subscriptions are never off the remainder), while a subscription that does not say how it is paid, or is paid with a card that has no paying account, takes nothing out; of these charges, as of every movement, only the ones that leave the account after the last record are taken out, and a charge earlier than one billing cycle before the subscription's saved next payment date (nextDate, the date the user entered) is not taken out, also when its card bill is still to come; null without a balance record; projectionMonths lists each projected month with the dates it stands for), the month the projection first reaches its goal (null when it does not within 50 years, or without a goal or a record), this calendar year's contribution against its yearly limit (the year is always the calendar year: with a card or pay month basis what goes in counts by its date; the money that comes in for the card bills an account pays only passes through and is no contribution) (left, and state near = 90% or more, over = above it), the buffer gauge (its buffer, what buffer uses through its cards took and have not refilled yet, what is left), the allocation targets that send to it, the cards paid from it and its regular transfers (transfers: direction out = it sends, in = it gets, with the other account, amountKrw, day, fromYm, stopYm and shift; the projection takes them out of the sending account and puts them into the receiving one on their date, from fromYm until the month before stopYm, nothing while either account is stopped). Plus every regular transfer (transfers) and every card with its paying account, its billing day (null = the settings' billing day; effectiveBillingDay is the day used) and usageFrom, the first day of its usage period (1 to 31: what is bought from that day of a month to the day before it in the next month is billed on the first billing day after that period ends; null = billed on the billing day of the month after the purchase).",
      inputSchema: z.object({
        months: z
          .number()
          .int()
          .optional()
          .describe(
            'how many months of projection; default 12 (fewer than 1 counts as 1, more than 120 as 120)',
          ),
      }),
      annotations: READ_ONLY,
    },
    guarded('list_accounts', async ({ months }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(accountList(d, today(), Math.min(120, Math.max(1, months ?? 12))))
    }),
  )

  server.registerTool(
    'get_schedule',
    {
      title: 'Schedule over several months',
      description:
        MONTH +
        " For each month from `from` (default: this month in the user's time zone), with period = the dates it stands for: the pay, transfer and billing dates of that month - the occurrence of each day in that period, then moved by its own weekend and holiday rule, so a moved date can lie a day or two outside the period (each with its own weekend and holiday rule in shift: before, none or after; shifted says which way it moved, or null), the user's own monthly dates (ownDates: id, name, day, date = the occurrence of the day in that period after the item's own weekend and holiday rule, which can move it outside the period the same way, nominal, shifted, shift = that rule, accountId or null, direction in or out, note; they have no amount and are not part of the distribution), the regular transfers between two accounts (transfers: id, name, the two accounts, amountKrw, day and date = the occurrence of the day in that period after the transfer's own weekend and holiday rule shift, nominal, shifted; they move money between accounts and are not part of the distribution, except that what leaves the account the salary comes into - its transfers out and the subscriptions paid from it - is taken off the left over of that month, spec 019 S-31), the subscription charges (payments; each with the plan and the amount in force on its own date, so a plan change or cancellation dated after a charge leaves that charge as it was), the one-off spending rounds (spendingRounds; by their date here - countsIn names the month that counts each, which for a card bill may be the one before, see list_spendings) and the plan changes dated in that period, and the plan events of that month name (an event with a range, also one into a later year such as 2026-11~2027-02, is listed in every month of it, with its from and to months); plus the check items and the holidays from the first month's first date to the last month's last date (only the holiday sets the user has on).",
      inputSchema: z.object({
        from: month.optional().describe('first month, YYYY-MM; default this month'),
        months: z
          .number()
          .int()
          .min(1)
          .max(12)
          .optional()
          .describe('how many months, 1 to 12; default 3'),
      }),
      annotations: READ_ONLY,
    },
    guarded('get_schedule', async ({ from, months }) => {
      const d = await data()
      const today = () => dayOf(d)
      return json(schedule(d, from ?? thisMonth(d, today()), months ?? 3))
    }),
  )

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
        "What the bell of the app lists now, worked out from the data (nothing is pushed or mailed): proposals waiting for the user's confirmation, goal cards and maturity cards (group pending; maturities: Savings items whose maturity month is this month or past and that still send, with accounts listing each one; a maturity the user answered \"keep sending\" in the app is left out, as the app does), subscription charges and one-off spending rounds from today to three days on (group pay, with date and dday), and this month's remainder short (this month = the month of the user's month basis that holds today), a calendar year's limit used 90% or more, or a buffer short (group budget). Each has an id, its kind, its numbers, the app page, a sentence (message) and read: whether the user has read it in the app (the same on every device). You cannot mark one read.",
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

  if (key) registerWrite(server, uid, key)
  return server
}
