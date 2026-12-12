import { todayIn } from '@allot/core/calc'
import type { McpServer } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { asUser } from '../../db/scope'
import { readState } from '../../state'
import { guarded } from '../safe'
import {
  accountList,
  allocation,
  budget,
  incomeView,
  overview,
  planChangeList,
  schedule,
  spendingList,
  subscriptionList,
  thisMonth,
  type Data,
} from '../views'
import { month, MONTH, READ_ONLY, json } from './shared'

export function registerOverviewTools(server: McpServer, uid: string) {
  const data = () => asUser(uid, (q) => readState(q, uid)) as Promise<Data>
  /** "Today" in the user's time zone (spec 013 S-22). */
  const dayOf = (d: Data) => todayIn(d.preferences?.timezone)

  server.registerTool(
    'get_overview',
    {
      title: 'Overview of a month',
      description:
        MONTH +
        " The month at a glance (default: this month), with period = the dates it stands for: the pay, transfer and card-billing dates of that month - each is the occurrence of its day in that period, then moved by its own weekend and holiday rule, so a moved date can lie a day or two outside the period (each with date, nominal = the set day, shift = that date's own weekend and holiday rule - before, none or after - and shifted = which way it moved this month, or null), the subscription transfer calculation, how the salary is distributed over the allocation targets (without a remainder target, what is left stays in the pay account as unallocatedKrw; a month adjustment replaces a target's phase amount that month; distribution.payouts = what goes that month to each account a card or the subscriptions are paid from: subscriptionsKrw, cardKrw, refillKrw and totalKrw, see get_allocation), the remainder split, the month adjustments (monthAdjusts: target, amount and the planned amount it replaces), the subscription charges (payments; each at the plan in force on its own date, see list_subscriptions) and the scheduled plan changes dated in that period, the one-off spending rounds the month counts (spendingRounds, kept apart from the charges: the rounds its transfer and remainder take - a card bill counts in the month of the pay before it, so its date may lie after the period; list_spendings has the rule), the settings (net pay, pay days, exchange rate; monthBasis, monthBasisCardId and monthNaming = which calendar month a card or pay period is named after: start, end, or auto = start when its first day is the 15th or earlier, else end; payShift, transferShift and billingShift are the three rules - settings.dayShift, the one rule of earlier versions, is gone), what comes in that month (income: expectedKrw, totalKrw = what counts, diffKrw; the lines are in get_income) and the month's left over (leftOverKrw, the remainder after the distribution; negative = short). Expected and actual (spec 020): each payment and spending round also has expectedKrw, actualKrw (what was really paid, written down with propose_changes resource actuals; null while it is expected), diffKrw (actual minus expected, 0 while expected), confirmed and, once written down, actual (id, source, date, note); a paid round with nothing written down is confirmed at its amount. actuals: what they move - leftOverKrw (the left over's change from the actuals and the money received, already in leftOverKrw), accounts (actual minus expected by the account it leaves: subscription charges and rounds paid from the subscription account, which the transfer does not follow; a subscription charged from the pay account, which no transfer fills, moves the left over instead), and how many lines are confirmed and still expected. moneyFlow (spec 021, the 자금 흐름 screen): the same month as cards - incomes (each into its account; one that comes into another account goes on to the pay account, where every income is split), accounts (kind = what it is for, from the targets that send to it: pay, living, subs, saving, invest or other; in and out lines with the card at the other end; leftKrw = in minus out, for the pay account the left over), outgoCards (every outgo item in exactly one: a credit card's charges, spendings and refills in that card's bill on its paying account, dated its billing day; an item the user put in another outgo card is listed there under moved with countedIn = the card it is in) and outgoNeeded (each 지출 연동 target's amount as lines: its outgo cards, transfers, the currency margin fx and the round-up). Display only: the amounts are the distribution's.",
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
        "Every one-off spending (a purchase paid at once, in card installments or in rounds the user splits) with its rounds. A buffer use (how buffer) is one card payment and refills: cardPayment (date = its card's bill date for the day it was bought, amountKrw = what leaves the paying account's buffer then), cardId, refillFrom, and its rounds are the refills of the buffer (the money the distribution sends back into that account), not card installments. Per spending: the amount and currency, the KRW principal (a foreign currency converted with the rate and buffer saved with it), the fee, how and payBy (card, salary or subs account), `state` (planned, billing = bought but the card is not billed yet, paid, cancelled), `progress` (rounds paid, left and merged by an early payoff, and the next round to pay) and every round with its date, KRW amount, state and countsIn (the month whose remainder or transfer takes it; null for a round that counts nowhere: merged, or left on a cancelled spending). Rounds paid from salary or card come off a month's remainder; those paid from the subscription account add to its transfer (get_overview shows both). The month a round counts in: a card bill (a round of a lump sum or an installment paid by card) counts in the month of the pay before the bill - the pay whose actual date (the pay day moved by payShift) is the last one before the bill's date; it is paid with that pay, and the month is that pay's own (the month it is named for, also when the weekend rule dates it in the neighbouring month; with a pay month basis the month that starts on it); a bill dated on a pay date counts with the pay before - so with pay day 25 and calendar months a bill of 14 December comes off November's remainder; every other round (a buffer refill, a split, a round paid from the salary or the subscription account) counts in the month whose period holds its date. Each round also has expectedKrw (its amount), actualKrw (what was really paid, written down with propose_changes resource actuals: subject spend for a lump sum, round for any other; null while expected), diffKrw, confirmed (a paid round with nothing written down is confirmed at its amount) and actual (id, source, date, note) once written down; a round paid by card or from the salary counts its actual in the left over, one paid from the subscription account only in that account. The bought and round dates of a foreign-currency spending are in the user's time zone. Optional filters: `status` (active = not cancelled and not fully paid, done = fully paid, cancelled; default all) and `month` (YYYY-MM: only spendings with a round that counts in that month, plus that month's totals and its period). " +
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
        " The budget menus of a month (default: this month; from months, stop months, phases and month adjustments are month names and are compared as names), worked out as the Living, Savings and Investment pages do. living: every living item (name, kind, payMethod, its monthly amount, from, code, phase amounts) with what it costs that month (0 before its from month; a phase amount replaces the monthly amount in that phase) and their sum (what a 지출 연동 living target sends, less the items in an outgo card on another account). saving and invest: how the menu splits (mode amount: each item sends its monthly amount, or its share of that month's adjustment; mode ratio: the phase amount of the menu target is split by the item ratios, rounded to 1,000 KRW), the target (id, name, accountId), the total, every item (an account of that use: accountId, name, kind, bank, last4, amount, phase amounts, ratio, what it sends that month, from, stopFrom, goal, annualLimit; nothing before from or from stopFrom on), the sum of the items, what the target gets (targetKrw) and the ratio sum (1 = 100%; what a ratio sum under 100% leaves stays in the remainder), and the month adjustment of the target (adjustment: an amount split spreads it over the items in proportion to their amounts; a ratio split's items share it as that month's total). targets: what every allocation target gets that month; the remainder; monthAdjusts: that month's adjustments with the planned amount each replaces; and maturity: the savings maturity schedule (Savings items that have a from month and whose term reads N months, also in Korean, or YYYY-MM followed by the Korean word for until: maturityMonth, months paid in, expectedKrw, before tax and without interest = with basis projection (the account has a balance record) the projected balance at the end of the month before the maturity month, else with basis amount what the pay split sends the item from its from month up to the month before maturity (its monthly or phase amounts, month adjustments, stop month and the ratio split followed; 0 when the pay split has no Savings target), afterMaturity, state past, due or upcoming relative to the month).",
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
}
