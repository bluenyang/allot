# Roadmap

What each version brings. Only what the user has settled is listed; ideas stay in each developer's
`.loctx/ROADMAP.local.md`. Why and how a version's work is done is in its spec (`.agents/spec/`), what
changed in a release is in [`CHANGELOG.md`](../CHANGELOG.md).

**Now:** 0.2.0 is the latest stable release (2026-12-09), with 0.2.0-fix.1 (2026-12-11) on top. 0.2.1 is next.

## Direction

- Self-hosted, for one person or a small circle with accounts made by the admin. It holds personal
  financial data, so security comes before features.
- An AI agent can read and change the data over MCP; every change is a change set that can be reverted.
- One image serves the app and the API. Each user's rows are kept apart by the app and by PostgreSQL
  row-level security; secrets are encrypted with per-user keys.

## Released

| Release | What it brought |
|---|---|
| 0.1.0 released 2026-11-11 | PostgreSQL storage, sign-in, every item editable, Docker dev server, the name Allot, allocation as data, the release image |
| 0.1.1 released 2026-11-12 | Security foundation: rows per user, row-level security, change sets with revert, HTTPS in the production example |
| 0.1.2 released 2026-11-16 | Sign-in with OIDC, GitHub, Google and password (each on or off), sign-up rules, admin menu; first redesign, weekend and holiday rules, schedule calendar |
| 0.1.3 released 2026-11-17 | MCP read tools with API keys; UI language |
| 0.1.4 released 2026-11-21 | MCP write tools with preview and revert; redesign of every screen and a design system |
| 0.1.5 released 2026-11-22 | One-off spending: lump sum, split payment, installments, in KRW or USD; the Spending menu |
| 0.1.6 released 2026-11-23 | Routing with history URLs; old addresses keep working |
| 0.1.7 released 2026-11-23 | Living, Savings and Investment screens; accounts with balances, targets, limits and buffers; paying from a buffer; search, notifications, CSV export and the other "coming soon" features (0.1.7-fix.1 released 2026-11-24) |
| 0.1.8 released 2026-11-25 | At-a-glance screens; incomes as a list with expected and actual amounts |
| 0.1.9 released 2026-11-26 | AI connection: MCP over OAuth at `/mcp`, plugins and skills for Claude, ChatGPT and Gemini, the in-app connection guide; notice marks kept on the account; adding a password to an external sign-in |
| 0.2.0 released 2026-12-09 | Worked on as 0.1.10 (rc.1 2026-11-27, rc.2 2026-12-02); released as 0.2.0 for the size of the change (the user, 2026-12-09). A weekend and holiday rule per date, a card's usage period, the month's basis, the month a card bill counts in, the plan in force on the charge date, a subscription's way of paying; Money flow (income, allotment and outgo) with regular transfers and the salary's account; expected and confirmed amounts with Spending and Income; dates of charges from abroad in the user's time zone; every screen rebuilt on the new design with Tailwind, one use per account, a fixed header for search, notices and the account, and a disabled workspace switcher in the sidebar; lint and format; the code split into a pnpm monorepo (0.2.0-fix.1 released 2026-12-11: the amount field beside the currency choice; spec 026 — a balance record below zero, Money flow's account cards with their balance at the month's end and 주의 / 경고 instead of the 모자람 line) |

## Planned

| Version | Scope |
|---|---|
| 0.2.1 | What 0.1.10's rc.3 to rc.5 had planned and 0.2.0 left out: a buffer purchase read as one payment and its refills; whether a card-paying account will cover its next bill (both spec 027); a tag colour per account and outgo card on Money flow (eight colours that are not meaning colours, the card only — spec 027); a proposal's preview ids kept when it is applied; a proposal goes stale only when a row it changes or deletes changed (the user, 2026-12-11); a notice when an account's balance record is older than a set number of days (35 by default, 0 turns it off, in Settings' 알림) and the day after a card bill leaves its paying account (spec 029); a temporary password changed at the next sign-in; email patterns in the sign-up rule; on Money flow, link or add an account from a card that has none — the unset pay account, a card with no paying account (spec 027); the documents |
| 0.2.2 | The left over is the month's income less its spending and what is sent to saving accounts, one figure on every screen; an income stays in the account it comes into and the distribution splits the pay account's money; a one-off spending paid straight from an account (lump sum only); a one-off transfer on a date, opened from the home screen's 'take from savings'; the month's money taken from saving accounts shown under the left over; the 여유 전액 amount mode removed, its targets kept as fixed targets of 0 (spec 028) |
| 0.3.0 | Transactions: file import and card statements from Gmail, matched against expected payments; the actual salary drives the month. Statement analysis and the in-app AI assistant on the user's own LLM key. Workspaces |
| 0.4.0 | Payslip deductions, take-home pay from gross pay, month-end close |
| 0.5.0 | Mobile app (Capacitor): payment notifications on Android; on iOS what Shortcuts and the share sheet allow |

## Later

Year-end tax estimate, passkey sign-in, wider column encryption, finding automatic payments, rules for what
is left over (fill a buffer first, this month only), an export dialog, holiday sets from a file or an
address, a call log for API keys and connected apps.

## Not planned

A full household ledger. Licensed financial data services (MyData, open banking): they need a licence or a
business registration.
