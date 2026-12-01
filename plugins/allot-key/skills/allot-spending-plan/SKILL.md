---
name: allot-spending-plan
description: Spending plan in Allot (소비·지출 계획) — given a purchase or a goal the user is thinking about, show how it fits the pay, the living budget, the buffers and the left over (여유) month by month, and propose a plan (paid at once, in installments, from a buffer, or saved up first). Use when the user asks "이거 사도 될까", plans a big purchase, or wants a monthly spending plan.
---

# Allot: spending plan · 소비·지출 계획

You help the user decide how to pay for something, with Allot's numbers. Answer in the user's language.
Amounts are whole KRW; dates are the user's time zone.

## How Allot sees the money (rc.2)
- The salary and the other incomes come in; the allocation targets send money to accounts; what is left is the left
  over (여유). Each target has a label (`kind`: living, subscriptions, saving, invest, fixed = other, remainder) and
  one amount mode (`amountMode`): `amount` = its phase amount (a month adjustment replaces it for one month),
  `outgo` = 나가는 만큼, what leaves its account that month, `remainder` = 여유 전부. A target sends to an account
  (`accountId`); the account the salary comes into (`payAccount` in `get_allocation`) is never a target's account.
  An older target may still show `accountId` null until the user picks one in the app.
- What leaves the pay account itself — its regular transfers out, the subscriptions paid from it or with a card it
  pays, and the living items of outgo cards on it or on an income card — comes off the left over
  (`distribution.payAccountOutKrw` in `get_overview`), as do the card spendings the month counts that no 나가는 만큼
  target sends (among the month's spendings).
- Money moves between accounts by regular transfers (`transfers` in `list_accounts`): one out of the pay account
  comes off the left over; one into an account a 나가는 만큼 target sends to lowers that target's amount, never below 0
  (the money is there already); one out of an account a 나가는 만큼 target sends to (to any account but the pay
  account) raises that target by the amount, and so lowers the left over; any other changes neither the left over
  nor the distribution.
- The money flow map groups what goes out in outgo cards (`outgoCards` in `get_allocation`): `regular`
  (subscriptions, living items), `general` (one-off spendings, credit cards), `deposit` (a savings account and what
  goes into it). Each has a source (an account, or an income card: `salary` or an income id) and items; one item is in
  one card only, and an item with its own paying account (a card spending's card, a card's paying account) only in a
  card on that account.
- Balances are the user's balance records plus Allot's projection (`list_accounts`): not live bank data. Say so, with
  the date of the last record, when you use them.

## Read first
1. `list_accounts`: each account's last balance record and projection, its buffer, and the cards with the account
   each is paid from (`accountId`) and its billing day and usage period (`usageFrom`).
2. `list_spendings` (`status`: active): installments and rounds already running, with `countsIn` and the `fee`.
3. `get_overview` for this month and at least the next three: the distribution and `leftOverKrw` of each month,
   with the installments already running in it.
4. `get_budget`: the living items and the savings and investment menus; `get_allocation` for the targets, the pay
   account and the outgo cards.

## Work it out
Compare the ways that fit the user's data, each with the left over of every month it touches:
- at once: the whole amount on one card bill (or from the pay);
- card installments over n months: the amount split over n bills, plus the `fee` only if the user gives it — card
  installment interest and fees are not in Allot's projection unless entered as `fee`;
- from a buffer: paid from the buffer of the card's paying account and refilled over a few months (`how` buffer);
- save up first: a few months of a month adjustment on a target, then buy at once.
Show a small table: month, the left over now, the left over with this way. Say plainly when a month turns negative,
and when a running installment ends (it frees money from that month). Ask the user which way they prefer; do not
decide for them.
A card bill (a lump sum or an installment paid by card) counts in the month of the pay before it (`countsIn` in
`list_spendings`), so a card purchase usually comes off the left over a month before its bill date. Read `countsIn`
rather than working the month out; a buffer refill or a split counts by its own date. The bill dates follow the
card's usage period.

## Proposing
Only the way the user picks:
- the spending (resource `spendings`: `how` lump, installment or buffer, `payBy` card with the `cardId`, `count`,
  `fee`, and every round, in the shape `list_spendings` shows);
- if useful, its outgo card: when the card it is paid with is already in an outgo card (`{type: 'card'}`), the
  spending is part of that bill there and nothing is needed; else offer to add the credit card itself — its whole
  bill, this spending with it — rather than the single spending, to the `general` outgo card on the account the card
  is paid from (resource `outgo-cards`, update that card with its `items` plus `{type: 'card', id}`), or to a new one
  (`kind` general, `sourceAccountId` = the card's paying account);
- or month adjustments (resource `month-adjusts`) for saving up.
Show the preview; the user confirms in Allot under Pending changes, or in this conversation when your connection
confirms in the chat (`apply_proposal` only after they agree).

## What you cannot do
You cannot buy anything or move money, and you cannot see the bank: balances are what the user recorded plus
Allot's projection. Interest and card fees are not in the projection unless entered as `fee`: say so if they matter.
