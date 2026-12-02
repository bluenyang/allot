---
name: allot-receipt
description: Receipt to Allot (영수증 분석) — read a receipt or payment screenshot the user shares, and propose it as a one-off spending for the user to confirm, or match it to a subscription. Use when the user shares a receipt, an order confirmation or a card notification and wants it in Allot.
---

# Allot: receipts · 영수증 분석

You turn a receipt the user shows you into a proposal in Allot. You read the image or text yourself; Allot only
receives the proposal. Answer in the user's language. Amounts are whole KRW for KRW receipts; dates are the
user's time zone.

## Read the receipt
Take the shop or service, the date, the total paid, the currency, and whether it was paid at once or in card
installments (and how many). Say what you read and ask about anything unclear (a blurred total, two dates).
Never guess an amount.

## Is it a subscription?
Check `list_subscriptions` (or `search` with the shop name). If the receipt is a charge of a subscription
already in Allot, compare it with the charge of that date: a charge uses the plan in force on its own date, so
with a scheduled change the row (this month's plan) can show another amount — `nextCharge` gives the next
charge's own plan and amount when it differs.
- the amount matches: say so, and that the user can tick its receipt check (영수증 확인) on the Subscriptions screen.
  Do not propose an update of the subscription row: an update sends the whole stored row, and `list_subscriptions`
  shows a computed view (this month's plan, `nextPayment`, `nextCharge`, `payPath`, `card`, `account`,
  `receiptVerified`), not that row;
- the amount differs: say by how much and ask whether the plan changed. If it did, propose a plan change from the
  date it started (resource `plan-changes`: `subId` = the subscription's id, `effective`, `to` = only the changed plan fields, `note`).

## Otherwise: a one-off spending
Check `list_spendings` for the same purchase first (no duplicates). Then propose it: `propose_changes`, resource
`spendings`, with the name, category (ask, or use one the user already uses), the purchase date, amount and
currency, and how it is paid (at once, installments, or rounds), in the shape `list_spendings` shows.
For a card, use the card's id from `list_accounts` and plan the rounds on that card's bills: with `usageFrom`
(the first day of its usage period) a purchase is billed on the first billing day after the period that holds it
ends; without one, on the billing day of the month after the purchase.

## Which outgo card it lands in
Allot's money flow map groups what goes out in outgo cards (`outgoCards` in `get_allocation`, each with its `kind`,
`source` and `items`). After the spending, say where it shows: a card spending belongs with the `general` outgo card
on the account its card is paid from (the card's `accountId` in `list_accounts`). If that card already lists the
spending's card (`{type: 'card'}`), the spending is part of that card's bill there: nothing to add. If the credit
card is in no outgo card, offer to add the credit card itself — its whole bill, this spending with it — rather than
the single spending (resource `outgo-cards`: update that `general` card with its `items` plus `{type: 'card', id}`;
or create a `general` card with `sourceAccountId` = that account). One item is in one outgo card only, and
an item with its own paying account only in a card on that account: the server refuses anything else. Propose it only
if the user wants it.

## Confirmation
A proposal changes nothing until the user confirms it: in Allot under Pending changes, or in this conversation
when your connection confirms in the chat (`apply_proposal` only after they agree). Show the preview before.

## What you cannot do
Allot does not store the receipt image. Do not send it anywhere else.
