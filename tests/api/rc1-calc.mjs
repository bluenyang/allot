// API check for spec 018 (0.1.10-rc.1, V-5). W-1: the weekend and holiday rule of each date. W-2: a card's usage period.
// W-3: what a month is (the settings' monthBasis, monthBasisCardId, monthNaming). W-4: the basis applied to the MCP answers.
// W-5: the month a spending round counts in and the transfers to the paying accounts. W-6: a charge uses the plan of its date. W-7: how a subscription is paid.
//   bash scripts/test-server/disposable.sh rc1-api node tests/api/rc1-calc.mjs   (it writes to the database directly)
// A is ADMIN_EMAIL. U is made here and deleted at the end; every row below is U's.
//   shifts    a settings body with the old dayShift alone sets the three rules; a rule the body names wins, each on its
//             own; a body without any keeps the saved ones; no answer has dayShift and the column is gone; an unknown
//             value is refused (400) and leaves the row; a schedule item's shift is saved, kept when left out, 'none' for
//             a new one, and the settings' dayShift does not touch it
//   mcp       get_schedule and get_overview give each date its rule; propose_changes takes the old dayShift, the three
//             keys and a schedule item's shift, and refuses an unknown value
//   revert    a settings change logged in the 0.1.9 shape (dayShift in the logged rows) is still reverted, and still
//             refused when a rule changed after it (A-2)
//   usage     a card's usageFrom (spec 018 S-2): a card in the 0.1.9 shape has none; it is saved and read back (1 and 31
//             as they are), kept by a body that leaves it out, cleared by null; 0, 32, 1.5, a string → 400 and the row
//             stays; list_accounts carries it; propose_changes sets it, keeps it when left out and refuses 32; a change
//             of it is reverted, and a card change logged before the column existed still reverts and leaves it
//   basis     the settings' three month keys (spec 018 S-3, S-12): calendar / no card / auto until a body names them;
//             saved and read back; kept by a body that leaves them out, each on its own; an unknown value, a card id that
//             does not exist and another user's card id are refused (400) and leave the row; deleting the basis card
//             puts the basis back to calendar in the same change set, and reverting the delete brings both back; a card
//             kept under another basis is only let go; a card's insert is not reverted while it is the basis card;
//             a proposal deletes the basis card the same way; an account whose basis is a card can be deleted
//   month     the basis applied (spec 018 S-3, S-10, W-4), with the pay basis: the MCP tools' default month is the name of
//             the period that holds today, each monthly answer carries period { from, to }, the pay date of the month is
//             the period's first day, a one-off income dated on the period's first day counts in that month and one dated
//             the day before in the month before; a proposal's preview starts with that month; the server instructions
//             say what a month is inside their first 512 characters; back on the calendar basis the answers are the
//             calendar month's
//   outgo     the month a round counts in and the paying accounts (spec 018 S-5, S-6, S-10, W-5): with pay day 25 a card
//             bill of 14 March and one of 25 March (a pay date) count in February, one of 26 March in March; a buffer
//             refill and a subscription-account round count by their own dates (list_spendings countsIn, its month filter
//             and totals); get_overview's distribution.payouts names per paying account the subscription transfer, the
//             card rounds and the refills, and their card and refill parts add up to the month's one-off spendings;
//             get_overview lists the rounds a month counts, get_schedule the rounds dated in it; get_allocation carries
//             this month's payouts; list_accounts' projection brings the card money into the paying account with the
//             month's transfer and takes the bills out on their dates, and takes a subscription-account round out of
//             the subscriptions target's account; with the pay basis a card bill counts in the period that holds it
//   plans     every charge uses the plan in force on its own date (spec 018 S-7, W-6): a plan change and a cancellation
//             dated after a month's charge leave that charge as it was (get_schedule and get_overview payments: the old
//             plan and amount, the cancelled one still charged), a change dated on the charge date applies to it, and
//             the month after has the new plan and no charge of the cancelled one; the month's subscription transfer
//             stays by month (the new plan, without the cancelled one); list_subscriptions keeps the month's plan in
//             the row and adds nextCharge when the next charge is another plan or amount, or when a row cancelled later
//             this month is still charged before that date
//   pay       how a subscription is paid (spec 018 S-8, S-12, W-7): a subscription in the 0.1.9 shape has no card and no
//             account; either is saved and read back, kept by a body that leaves the keys out, cleared by null; a card
//             without a paying account may be linked; a card with an account, an id that does not exist, another
//             user's id and an empty id are refused (400) and leave the row; a change logged before the columns existed
//             still reverts; deleting the card or the account unlinks the subscription in the same change set and the
//             revert brings both back; the insert of a card or an account is not reverted while a subscription is paid
//             with it (409), and is once it is unlinked; propose_changes sets, keeps and refuses the same way;
//             list_subscriptions carries cardId, card, accountId and account, and list_accounts' projection takes the
//             charges out of the account (its own on the charge date, its card's on the bill date after); an account with
//             subscriptions paid with its card and from its account can be deleted by the admin
// Exit 0 only if every check passed.

import { threw, disarm, cleanupStep, failures } from './lib/check.mjs'
import { basis } from './rc1-calc/basis.mjs'
import { sql, made, A } from './rc1-calc/context.mjs'
import { month } from './rc1-calc/month.mjs'
import { outgo } from './rc1-calc/outgo.mjs'
import { pay } from './rc1-calc/pay.mjs'
import { plans } from './rc1-calc/plans.mjs'
import { revertUsage } from './rc1-calc/revert-usage.mjs'
import { shiftsMcp } from './rc1-calc/shifts-mcp.mjs'

let mainErr = null
try {
  const S = {}
  await shiftsMcp(S)
  await revertUsage(S)
  await basis(S)
  await month(S)
  await outgo(S)
  await plans(S)
  await pay(S)
} catch (e) {
  mainErr = e
  threw(e)
} finally {
  disarm()
  for (const u of made) {
    await cleanupStep(`delete ${u.email.split('@')[0]}`, async () => {
      const r = await A('DELETE', `/api/admin/users/${u.id}`, { confirmEmail: u.email })
      return r.status === 200 || r.status === 204 ? undefined : r.status
    })
  }
  await sql.end()
}
console.log(failures() ? `FAILED ${failures()} check(s)` : 'ALL PASSED')
process.exit(failures() || mainErr ? 1 : 0)
