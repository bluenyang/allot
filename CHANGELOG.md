# Changelog

What each release changed for the user, newest first. Images are `ghcr.io/bluenyang/allot:<version>`; a version with a
hyphen (rc, fix) is a prerelease and does not move `latest`. Migrations run when the server starts: back up the
database before an upgrade that names one.

## 0.2.0-fix.1 — 2026-12-11

Fixes for 0.2.0 and each account's balance on 흐름. Migration 0070 drops the rule that a balance record is 0 or more:
back up first. 0.2.0 still runs on that database; it only refuses to save a balance record below zero.

- **The amount field is back** in the spending, subscription and plan-change editors (지출 추가 · 수정, 구독 추가 ·
  수정, 플랜 전환 예약): the currency choice beside it had taken the whole row and left the amount field about 20px
  wide. Each currency choice keeps its label on one line.
- **A balance record may be below zero** (an overdraft): on the account's sheet, in the API (`/api/balances`,
  −2,147,483,647 to 2,147,483,647; the money put in at once stays 0 or more) and in the MCP tools.
- **흐름's account cards** read 들어옴 · 이체 · 나감 with their meaning's dot, then 남음 and 잔액 — the balance at the
  month's end, from the last balance record (from 0 without one), the same as the account's forecast. A month that
  takes more than it brings says 주의 beside 남음; a balance below zero says 경고 beside 잔액, in red. The 모자람 line
  above the card's name is gone, and the card keeps its plain look. On a phone, an account's head card shows 경고
  before its amount (the pay account's also 주의).
- **The picked account's box**: the month-end balance shows a balance below zero as it is, and the pay account's box
  shows it too, under 이달 여유 (which no longer ends in 모자람).

## 0.2.0 — 2026-12-09

Worked on as 0.1.10 and released as 0.2.0 for the size of the change: everything in 0.1.10-rc.1 and rc.2 below, and
what follows. Migrations 0065–0069; 0069 drops the accounts' `group` column after 0067–0068 move it into `use`: back
up first; going back to an earlier version needs that backup.

- **Expected and confirmed amounts**: each subscription charge, one-off spending and round of an installment, a split
  payment or a buffer use can take its actual amount, date, source and memo; an income takes its received amount as
  before. The screens mark each amount 예상 or 확인됨 with the difference; clearing it makes it expected again. API
  `actuals`; the MCP read tools give expected, actual and difference, `propose_changes` takes `actuals`.
- **A charge from abroad**: the spending and subscription editors and the MCP tools say its date goes in as the day in
  your time zone.
- **One use per account** (생활 · 구독 · 저축 · 투자 · 기타) that every screen reads, set in one account dialog
  from 흐름, Savings or Investment. The API takes `use`; `group` is still accepted.
- **Every screen on the new design**: 현황, 수입, 흐름, 생활 · 저축 · 투자, 지출, 일정, 대기 중인 변경, 변경 내역,
  설정, 관리, sign-in and the OAuth consent screen. Number tiles with a small chart; card titles are nouns and their
  explanations are the ? help; one 전체보기 link to another screen; CSV on the pages that list money.
- **A fixed header** with search, notices and the account menu; the sidebar keeps the menus and shows a workspace
  switcher that is not active yet.
- **흐름's map**: an account card reads 들어옴 · 이체 · 나감 · 남음 with its own icon; a spending card reads 빠짐,
  its items, 예상 or 확인됨, the days left and its date; the map shows when more columns are past its edge.
- **The month's bar** on 현황 and 흐름: 지출 · 저축 · 여유 by what is left in each account — 저축 in the saving and investing
  accounts and what a saving or investing target keeps in the pay account, 여유 in the others; a month that is short is
  drawn past 들어옴. 저축 has a colour of its own; warnings are orange, deleting stays red.
- 현황's 예정 tab is gone: subscriptions are under 지출 › 구독 (the side box 결제 예정 opens it) and dates under 일정.
- Words: the target modes read 여유 전액 and 지출 연동 on the screens, in the API's messages, the MCP tools and the
  spending-plan skill; 확인할 것 is 확인 항목; 올해 넣은 돈 counts the whole year as its rows do.
- For developers: a pnpm monorepo (`packages/core`, `apps/web`, `apps/api`), Tailwind CSS 4, oxlint and oxfmt.

## 0.1.10-rc.2 — 2026-12-02

The new design's foundation, 현황 and 돈의 흐름 redrawn, and the allocation reshaped. Migrations 0050–0064 rewrite and
delete allocation targets: back up first; going back to rc.1 needs that backup.

- **돈의 흐름** (`/flow`, replaces 월급 분배): a map of income cards, allotment cards (one per account the targets send
  to) and outgo cards (groups of what leaves an account: 정기지출, 일반지출, 예적금), with every date from your data.
  The info box shows the chosen card; every editor opens as a big dialog from there. `/pay` redirects to it.
- **A target is a label and one amount mode**: 생활·구독·저축·투자·기타 for colour and group; the amount is 고정,
  나가는 만큼 (what leaves its account that month) or 여유 전부. Savings and Investment targets may be any number.
- **Regular transfers** between two accounts (amount, day, first and stop month, holiday rule, icon) in projections,
  the calendar, the history, the API (`/api/transfers`) and MCP.
- **The salary's account** (분배 설정): incomes come into it and what leaves it (its transfers, subscriptions, card
  bills, living items) comes off the left over without a target.
- Icons on accounts, targets and transfers; 현황 redrawn with four numbers (들어옴 − 보냄 − 빠짐 = 여유) and the bar of
  where the money goes; the left over shown as 보내고 남음 and 이 달 지출; 남김 is gone.
- Design: one colour per meaning, the Pretendard font served by the app, drawn tooltips and pickers, big dialogs.
- MCP and skills follow the model (`get_allocation`, `list_accounts`, `get_overview`; `propose_changes` takes
  `transfers` and `outgo-cards`; `POST /api/batch`).
- New limits: every target needs an account and cannot send to the salary's account; an item sits in one outgo card;
  a transfer is ₩1 to ₩2,147,483,647 on a day 1–31 between two different accounts.

## 0.1.10-rc.1 — 2026-11-27

The calculation fixes from real use. Migrations 0044–0049 (the per-date holiday rules replace `day_shift`; a card's
usage period; the month basis; a subscription's card or account). Settle pending AI proposals before upgrading.

- **A weekend and holiday rule per date**: pay day, transfer day, card billing day and each own monthly date move
  earlier, stay or move later on their own (API `payShift`, `transferShift`, `billingShift`, `shift`).
- **A card's usage period** (이용 기간 시작일): what is bought in the period is billed on the first billing day after it.
- **What a month is** (달의 기준): calendar month, a card's usage period, or pay day to pay day, with the month's name
  rule. Every monthly screen and MCP answer (`period`) follows it; the event calendar and the yearly limit do not.
- **A card bill counts in the month of the pay before it**, no longer the month of its billing date.
- **Each subscription charge uses the plan in force on its date**; the list's next payment is the real next charge.
- **How a subscription is paid** (none, a card or an account) and the balance projection that follows it; transfers to
  the paying accounts (대금 계좌 이체) listed per account.
- MCP: `period`, `projectionMonths`, `shift`, `usageFrom`, `payouts`, `countsIn`, `nextCharge`, `cardId` /
  `accountId`.

## 0.1.9 — 2026-11-26

Same code as 0.1.9-rc.3: AI connection, notices on every device, passwords for external sign-ins and the in-app
connection guide. Migrations 0039–0043.

## 0.1.9-rc.3 — 2026-11-26

- **Connect an app** (Settings › AI & integrations): the steps for Claude Code, claude.ai, ChatGPT, Codex, Gemini CLI,
  Antigravity and a plain API key, with this server's address filled into the commands and copy buttons.
- Skills as ZIP downloads for claude.ai (`GET /api/skills/<name>.zip`); the MCP server states its title and
  description.

## 0.1.9-rc.2 — 2026-11-26

- **Notices on every device**: read marks and the maturity cards answered 계속 보내기 are kept on the account.
- **Add a password** to an account that signs in with OIDC, GitHub or Google only (Settings › Sign-in & security).

## 0.1.9-rc.1 — 2026-11-25

Allot becomes the OAuth authorization server of its own MCP endpoint; the repository is a plugin marketplace.
Licensed under the GNU AGPL v3.0 or later from this version.

- **`/mcp`** at the root takes API keys and OAuth access tokens (`/api/mcp` stays, keys only).
- **OAuth** (off by default; Admin › Login methods or `ALLOT_OAUTH_ENABLED`): discovery, dynamic client registration,
  PKCE S256, 1-hour access tokens, rotating 30-day refresh tokens; needs `BETTER_AUTH_URL` on https.
- **Consent screen** with read / propose (confirm on the screen) / propose (confirm in the chat); **connected apps**
  in Settings › AI with disconnect.
- Plugins `allot` (OAuth) and `allot-key` (API key) for Claude Code, Codex and Antigravity; a Gemini CLI extension;
  seven skills (month start, payday, month end, subscriptions, receipts, spending plan, assets).

## 0.1.8 — 2026-11-25

Same code as 0.1.8-rc.1. Migrations 0037 and 0038.

## 0.1.8-rc.1 — 2026-11-25

- **Income** (`/income`): the salary and regular incomes (monthly or yearly), the money received for each in a month,
  and money that came in once. A month counts what was received, else the expected amount; the difference goes to the
  left over. MCP `get_income`; `propose_changes` takes `incomes`, `income-receipts`, `income-extras`.
- **Home** shows the month's left over first ("what comes in − what goes out = left over"); the money left after
  allocation is called **여유** (Left over) on every screen.

## 0.1.7-fix.1 — 2026-11-24

- Fixed: the rounds table of the 할부 detail showed each round on two lines.

## 0.1.7 — 2026-11-23

Same code as 0.1.7-rc.3: the budget menus, account management and every feature that was "coming soon" except the AI
ones. Migrations 0028–0036.

## 0.1.7-rc.3 — 2026-11-23

- **Time zone** (Settings › General); **own monthly dates** (기준 일정 추가) on the calendar and in MCP `get_schedule`.
- **Currency list** besides KRW and USD; **automatic exchange rates** per currency from the public ECB rates (off by
  default; `ALLOT_FX_URL`, `ALLOT_FX_REFRESH=off`).
- **Password policy** (minimum length, lockout after failed sign-ins) and a password generator.
- **API key management**: rename, change scope, extend expiry, last use and request count.

## 0.1.7-rc.2 — 2026-11-23

- **This month only** (이번 달만 조정) on a target; **savings maturities** with a stop-sending card; **by month** on
  Living and Investment.
- **Search** (⌘K), **notifications** (the bell), **CSV** of spendings and subscriptions, **API docs** (`/api/docs`),
  a change-history period filter, events across a year, the subscription category 기타.
- MCP: `search`, `list_notifications`; `list_changes` takes `since` / `until`.

## 0.1.7-rc.1 — 2026-11-23

- **Living** (`/living`), **Savings** (`/saving`) and **Investment** (`/invest`) menus; items split by amount or
  ratio.
- **Accounts** with balance records and a 12-month projection, **goals**, **yearly limits**, **cards** with a paying
  account and billing day; **buffer use** as the fourth way to pay a card purchase (refilled over 1–60 months).
- MCP `get_budget` and `list_accounts`; `propose_changes` takes living items, accounts, balance records, cards.

## 0.1.6 — 2026-11-23

- **History addresses** replace the hash addresses (`/`, `/pay`, `/spend/<tab>`, `/events`, `/pending`, `/history`,
  `/settings/<tab>`, `/admin`); every old `#…` address opens its new one.

## 0.1.5 — 2026-11-22

Same code as 0.1.5-rc.1. Migrations 0025–0027.

## 0.1.5-rc.1 — 2026-11-22

- **Spending menu** (지출) with the tabs 일반, 할부 and 구독 (the former Subscriptions menu).
- **One-off spending** in KRW or USD: a lump sum, card installments or split payments, saved with its rounds; rounds
  can
  be edited, marked paid, merged by early payoff; a spending can be cancelled and resumed. A round counts in the month
  of its date; from the salary account or a card it comes off the remainder, from the subscription account it joins
  that month's transfer. MCP `list_spendings`; `propose_changes` takes spendings.

## 0.1.4 — 2026-11-21

Same code as 0.1.4-rc.3: MCP write through proposals and the redesign of every screen. Migrations 0023–0024.

## 0.1.4-rc.3 — 2026-11-20

- Segments take their content's width; the app's own date and month pickers replace the browser's; deleting asks in a
  dialog; settings that save at once say so in a toast.

## 0.1.4-rc.2 — 2026-11-20

- **Every screen redesigned** with a design system (`DESIGN.md`) and UI components on Reka UI, light and dark, desktop
  and phone; a grouped, foldable sidebar; "coming soon" entries for features not built yet.
- The remainder target can be deleted or changed; a rounding unit for the subscription transfer; automatic phase
  numbers; subscription search, a 12-month transfer chart, two-step dialogs.
- Fixed: recurring payment dates anchored to the billing day; monthly ↔ yearly switches no longer skip a payment.

## 0.1.4-rc.1 — 2026-11-18

- **MCP write through proposals**: a key with the write scope gets `propose_changes`, `propose_revert`, `get_proposal`
  and `apply_proposal`. Nothing changes until the proposal is confirmed on the **Pending changes** screen or, for a key
  made for it, in the chat. A proposal is refused when the data changed since, when it expired, or when the key lost
  its scope. An applied proposal is one revertible change set "AI · <key name>".

## 0.1.3 — 2026-11-17

Same code as 0.1.3-rc.1. Migrations 0021–0022.

## 0.1.3-rc.1 — 2026-11-16

- **MCP read endpoint** `POST /api/mcp` with six read tools, run as the key's owner under row-level security.
- **API keys** (Settings › AI & integrations): hashed, shown once, with an expiry (1–365 days) and revocation; an
  admin
  switch (or `ALLOT_API_KEY_NO_EXPIRY`) for keys without expiry; abuse limits on the endpoint.
- **Interface language**: Korean and English, chosen in Settings › General or following the browser.

## 0.1.2 — 2026-11-16

Same code as 0.1.2-rc.3: login methods and the admin screen, the first redesign, display settings, holiday rule sets
and the calendar. Migrations 0013–0020. **`ALLOT_MASTER_KEY` is required from this version.**

## 0.1.2-rc.3 — 2026-11-16

- The sidebar edge shows a handle; dragging it no longer tints the page.

## 0.1.2-rc.2 — 2026-11-16

- The sidebar opens wider, resizes by drag or keyboard (200–360px) and folds to icons; the content column is centred.

## 0.1.2-rc.1 — 2026-11-16

- **Login** with generic OIDC, GitHub and Google next to the password, each switched in the admin screen or by env;
  **sign-up policy** per provider (closed, approval, rules); accounts link by provider identity, never by email alone.
- **Admin screen**: accounts (create, approve, roles, ban, password reset, delete) and login methods; the first admin
  from `ADMIN_EMAIL` or `ADMIN_OIDC_SUBJECT`.
- **Envelope encryption** (AES-256-GCM, a data key per user wrapped by `ALLOT_MASTER_KEY`) for external login tokens
  and client secrets; `pnpm keys:rotate`. Bearer sessions and a one-time-token return for a future mobile app.
- **Redesign**: neutral grounds, bundled fonts, a grouped sidebar, editors as dialogs; **settings** per account
  (theme, date and amount formats, pay / transfer / billing days and the weekend rule); **holiday rule sets**
  (iCalendar RRULE, Korean lunar dates); the **일정** calendar.

## 0.1.1 — 2026-11-12

Same code as 0.1.1-rc.1, plus the env-file guard for agents. Migrations 0005–0012 (every row gets an owner; 0006
refuses when the existing data cannot be assigned to one account).

## 0.1.1-rc.1 — 2026-11-11

- **Security foundation**: every row has an owner, PostgreSQL row-level security on every table, each request runs as
  its user; **change history** where every save is a change set that can be reverted; `TRUSTED_ORIGINS`;
  `CHANGE_LOG_RETENTION_DAYS`; the production example routes through Traefik and runs read-only.

## 0.1.0 — 2026-11-11

The first stable release, after the release candidates rc.1–rc.3.

- **Production image** `ghcr.io/bluenyang/allot` (linux/amd64): one Node process serves the front end and the API and
  applies migrations on start; a manual release workflow (version → tag → gates → image → draft Release).
- PostgreSQL storage for every item through the Hono API; sign-in with Better Auth (one account, sign-up closed);
  editors for every item; the Docker development stack; Playwright E2E and an API check.
- **Allocation is data**: allocation targets (living total, subscription transfer, fixed per phase, remainder),
  amounts
  per phase and a remainder split, edited on screen.
- The product is named **Allot**; the palette passes a WCAG contrast check (`tests/contrast.mjs`).
