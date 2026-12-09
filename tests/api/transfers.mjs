// API check for spec 019 (0.1.10-rc.2, V-4): W-7 regular transfers between two accounts, W-8 the account the salary
// comes into. Fake data only.
//   bash scripts/test-server/disposable.sh rc2-w7-api node tests/api/transfers.mjs   (it reads the database directly)
// A is ADMIN_EMAIL. U and V are made here and deleted at the end; every row below is U's unless it says V.
//   table     account_transfer has row-level security on and forced
//   crud      a transfer is created, read back in /api/state, updated (shift left out keeps the saved rule) and deleted;
//             a body without the stopYm key: no end on a create, the saved stop month kept on an update (review rc2-r2
//             F-4, rc2-f1 N-1); null clears it
//   refused   S-9's limits, each 400 and nothing saved: amount 0 and 1.5, day 0 and 32, the same account twice, another
//             user's account, an account that does not exist, a stop month on or before the start month, no start month,
//             an empty name and one of 61 characters, a memo of 501; the limits themselves pass (1 won, day 1 and 31,
//             a 60-character name, a 500-character memo)
//   delete    deleting an account deletes the transfers that leave or reach it and puts the salary's account back to
//             none, in the same change set; reverting that set brings all of them back; reverting an account's insert
//             after a transfer and the salary's account named it is not refused: both go with it (A-2, A-3); reverting an
//             account's delete after the other account of one of its transfers is gone is not refused: the account comes
//             back without that transfer, logged in the revert's set (review rc2-r2 F-2)
//   settings  payAccountId: none for a new account; one of U's accounts is saved and read back; a body without the key
//             (the shape before rc.2) keeps it; another user's account and an id that does not exist are refused (400);
//             null clears it
//   W-11/13   an account's and a target's icon (kept when left out, a name outside the kit kept, '' and 41 characters
//             refused, null clears), a target's amountMode (amount for a new one, kept when left out, other values
//             refused), POST /api/batch: a new target with its phase amount in one set, a target that becomes a regular
//             transfer in one set that one revert takes back (with its phase amount), all or none, and what it refuses
//   W-17      a regular transfer's icon (S-24): none for a new one, saved, kept when left out, a name outside the kit
//             kept, '' and 41 characters refused, null clears (a target's also-send choices of S-23: tests/api/w18.mjs)
//   mcp       list_accounts lists each account's transfers and its projection moves them; get_schedule dates them;
//             get_allocation names the pay account; propose_changes creates a transfer (applied) and refuses the same
//             account twice
// Exit 0 only if every check passed.

import { threw, disarm, cleanupStep, failures } from './lib/check.mjs'
import { sql, made, A } from './transfers/context.mjs'
import { crudMcp } from './transfers/crud-mcp.mjs'
import { deleteIcons } from './transfers/delete-icons.mjs'
import { setRevert } from './transfers/set-revert.mjs'

let mainErr = null
try {
  const S = {}
  await crudMcp(S)
  await deleteIcons(S)
  await setRevert(S)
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
