// GET /api/docs — the API documentation (spec 013 S-21): one page the server makes, for a signed-in user (it sits behind
// the session check in app.ts like every other /api route). It lists the REST routes the app really has (read from the
// Hono app, so a route nobody described shows up as missing in the unit test), the shape of their request bodies (the
// same zod schemas the routes validate with, as JSON Schema) and the MCP tools a write key sees, with their names,
// descriptions and input schemas (taken from the MCP server's own tools/list). Plain HTML with inline CSS, no script.
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/server'
import { z } from 'zod'

import { buildMcpServer } from './mcp/tools'
import { RESOURCES, singleSchema, type ListName } from './ops'
import * as v from './validation'

export interface RouteInfo {
  method: string
  path: string
}
export interface ToolDoc {
  name: string
  title?: string
  description?: string
  inputSchema?: unknown
  annotations?: { readOnlyHint?: boolean }
}

/** What each route that is not a data resource does, by "METHOD path". */
const ROUTES: Record<string, string> = {
  'GET /api/auth/*':
    'Better Auth: sign-in, sign-out, the session (password sign-up is closed; accounts are made by an admin).',
  'POST /api/auth/*':
    'Better Auth: sign-in, sign-out, the session (password sign-up is closed; accounts are made by an admin).',
  'GET /api/auth-methods':
    'The sign-in methods the login screen offers (ids and names); no session needed.',
  'ALL /api/mcp':
    'The MCP endpoint (Streamable HTTP, JSON responses): Authorization: Bearer <API key>, no session. Its tools are listed below.',
  'GET /api/me': 'The signed-in user (name, email, role).',
  'GET /api/password-policy': 'The minimum length of a new password ({ minLength }).',
  'POST /api/app-login/ticket': 'A one-time sign-in link for a listed app URL ({ returnTo }).',
  'GET /api/docs': 'This page.',
  'POST /api/currencies/refresh':
    'Refresh your automatic exchange rates now (spec 013 S-23); answers { settings, currencies, off }. A code the rate service cannot give keeps its rate and shows why.',
  'GET /api/keys':
    'Your API keys (for MCP): name, scope, expiry, last use, requests in the last minute; never the key itself.',
  'POST /api/keys': 'Create an API key; the key is shown once in the answer.',
  'DELETE /api/keys/:id': 'Delete an API key.',
  'PATCH /api/keys/:id':
    'Change an API key: { name?, write?, confirm?: "ui" | "chat", extendDays? } — rename it, switch read and write-proposal scope, move where its proposals are confirmed, or extend its expiry within the server policy.',
  'GET /api/admin/providers': 'Admin: the sign-in providers and their settings.',
  'PUT /api/admin/providers/:id': 'Admin: change a sign-in provider.',
  'GET /api/admin/api-keys': 'Admin: the API key policy.',
  'PUT /api/admin/api-keys': 'Admin: change the API key policy.',
  'GET /api/skills':
    'The skills this server offers for download, one ZIP each (for claude.ai: Customize › Skills).',
  'GET /api/skills/:file':
    'One skill as a ZIP (`<name>.zip`); 404 for a name that is not one of the listed skills.',
  'POST /api/account/password':
    "Add a password to an account that signs in with OIDC, GitHub or Google only: needs password sign-in on, a session signed in within a day, and the admin's minimum length. Remove it by unlinking the password login.",
  'GET /api/notices/marks':
    "The bell's marks of this account: notice ids read, and maturity cards answered 계속 보내기 (spec 016), oldest first.",
  'POST /api/notices/marks':
    'Add read marks (and drop those of notices no longer listed) or kept maturities; answers the marks. At most 500 a request, 2000 of each kind are kept.',
  'GET /api/oauth-apps/request':
    'The consent screen: which app asks to connect, where it goes back and which permissions it asked for (q is the signed authorization request).',
  'GET /api/oauth-apps': 'Your connected apps (OAuth): name, permission, when connected, last use.',
  'DELETE /api/oauth-apps/:clientId':
    'Disconnect an app: its consent and tokens go, and its next MCP call is refused.',
  'GET /api/admin/oauth':
    'Admin: the external app connection (OAuth) switch: on or off, where the value comes from, whether this server can carry it.',
  'PUT /api/admin/oauth':
    'Admin: turn external app connections on or off; off refuses every OAuth token at once.',
  'POST /api/admin/users/:id/role': "Admin: change a user's role.",
  'POST /api/admin/users/:id/ban': 'Admin: ban a user (signs them out everywhere).',
  'DELETE /api/admin/users/:id':
    'Admin: delete a user and all their data (confirmed with their email).',
  'GET /api/admin/password-policy':
    'Admin: the password policy (minimum length, lockout) and whether one is stored.',
  'PUT /api/admin/password-policy': 'Admin: change the password policy.',
  'GET /api/admin/login-locks':
    'Admin: the emails locked now after failed sign-ins, with until when.',
  'DELETE /api/admin/login-locks/:email': 'Admin: unlock an email.',
  'GET /api/state':
    'Everything the app shows (settings, lists in insertion order) and the number of pending proposals.',
  'GET /api/proposals':
    'AI proposals, newest first, with their previews: ?status=pending|applied|rejected|expired|stale|handled&limit=&before=&beforeId=.',
  'GET /api/proposals/:id': 'One AI proposal.',
  'POST /api/proposals/:id/apply': 'Confirm an AI proposal: it is applied as one change set.',
  'POST /api/proposals/:id/reject': 'Reject an AI proposal.',
  'GET /api/changes':
    'The change history, newest first: ?limit=&before=&beforeId= (the next page) and ?since=&until= (a period, ISO times).',
  'GET /api/changes/:id': 'One change set with its row changes.',
  'POST /api/changes/:id/revert': 'Revert a change set: the opposite change, as a new set.',
  'POST /api/batch':
    'Several changes of targets, regular transfers and phases as one change set (spec 019): { ops: [{ resource, action create|update|delete, id?, data? }] }, 1 to 500, applied in order, all or none; "$new:<n>" in an id, a field ending in Id or a key of amounts names the row change n created. Answers { rows }.',
}

/** The request body of the routes that are not data resources. */
const BODIES: Record<string, z.ZodType> = {
  'POST /api/keys': v.keyCreate,
  'POST /api/batch': v.batch,
  'PATCH /api/keys/:id': v.keyUpdate,
  'PUT /api/admin/api-keys': v.keyPolicy,
  'PUT /api/admin/oauth': v.oauthSwitch,
  'POST /api/notices/marks': v.noticeMarks,
  'POST /api/account/password': v.newPassword,
  'PUT /api/admin/password-policy': v.passwordPolicy,
  'PUT /api/admin/providers/:id': v.providerUpdate,
  'POST /api/admin/users/:id/role': v.userRole,
  'POST /api/admin/users/:id/ban': v.userBan,
  'DELETE /api/admin/users/:id': v.userDelete,
}

/** What a data resource holds, where its name alone does not say it; added to its create line. */
const RESOURCE_NOTES: Partial<Record<ListName, string>> = {
  subscriptions:
    "How it is paid (spec 018 S-8), each optional: cardId (one of your cards) or accountId (one of your accounts), or null. Left out keeps the saved value; never both with a value in one body (400); naming one with a value and leaving the other out clears the other. The balance projection then takes each charge out: of the account on the charge date, or of the card's paying account on the card's bill date for it — only the charges that leave after the account's last balance record, and none earlier than one billing cycle before nextDate. Each charge uses the plan in force on its own date (S-7).",
  'plan-changes':
    'A scheduled plan change (spec 018 S-7): subId, effective (YYYY-MM-DD, or null = no date yet), to (the plan fields that change), note. A charge dated on effective or later uses it; the monthly cost and the transfer use it from the month whose period holds that date.',
  cards:
    "Cards (spec 013 S-13): name, last4, accountId (the account its bill is paid from) or null, billingDay 1..31 or null (= the settings billingDay), note, and usageFrom (spec 018 S-2; optional, left out keeps the saved value): 1..31 or null, the first day of the card's usage period — a purchase is billed on the first billing day after the period that holds it ends; null = on the billing day of the month after the purchase. Deleting a card unlinks the spendings and the subscriptions paid with it (their cardId becomes null) and, when it is the month basis card of the settings, clears monthBasisCardId and puts a card month basis back to calendar; it is refused while a buffer use is paid through the card.",
  schedules:
    "Your own monthly dates (spec 013 S-22): name, day 1..31, accountId or null, direction in or out, note; no amount. shift (spec 018 S-1; optional): this date's own weekend and holiday rule — before, none or after; left out keeps the saved value (none for a new date).",
  incomes:
    'Regular incomes besides the salary (spec 014 S-2): name, cycle monthly or yearly, month 1..12 (yearly only), day 1..31, amount (expected, whole KRW), accountId or null, note. The salary is the settings netPay on payDay. Deleting one deletes its money-received rows.',
  'income-receipts':
    'Money received for an income in a month (spec 014 S-3): itemId (null = the salary), ym, amount, date or null, note. Several in one month add up; with none the month counts the expected amount. source (spec 020 D-2; optional): receipt, manual or agent — who wrote it down; left out = manual for a new one, the saved one on an update.',
  actuals:
    "What was really paid, in place of the expected amount (spec 020 D-1): subject sub (subId and ym = the month whose period holds the charge date), spend (a lump-sum spending: spendingId) or round (spendingId and roundNo of another spending); amount (whole KRW, 0 or more), date (YYYY-MM-DD or null; any date, shown only), source (optional: receipt, manual or agent; left out = manual for a new one, the saved one on an update), note. The fields of another subject are not stored. One per key: a create for a key that has one changes that one (answered with its id), an update moved onto another one's key changes that one and deletes its own. The subscription, spending or round must be yours (else 400). A round paid by card or from the salary counts its actual in the left over, and so does a subscription charged from the account the salary comes into (settings payAccountId: straight from it or with a card it pays; no transfer fills it); any other subscription charge and a round paid from the subscription account only in the balance of the account it leaves (the transfer sends the expected amount). Deleted with its subscription or spending.",
  'income-extras':
    'Money that came in once (spec 014 S-4): date, name, amount, note; it counts in the month whose period holds its date (spec 018 S-3).',
  transfers:
    "Regular transfers between two of your accounts (spec 019 S-8, S-9): name (1..60 characters), fromAccountId and toAccountId (two different accounts of yours), amount (whole KRW, 1 or more), day 1..31 (past a month's end = its last day), fromYm (YYYY-MM, the first month), stopYm (YYYY-MM after fromYm = the first month without it, or null = no end), shift (optional: before, none or after on a weekend or holiday; left out keeps the saved value, none for a new one), note (up to 500 characters). The balance projection takes the amount out of the first account and puts it into the second on that date; a transfer whose account is stopped (stopFrom) moves nothing from that month on. Deleting either account deletes its transfers. icon (spec 019 S-24; optional, left out keeps the saved value): a kit icon name of 1..40 characters, or null = the icon of the account it goes to. A transfer out of the account the salary comes into (settings.payAccountId) is taken off that month's left over (spec 019 S-31), and so are the subscriptions paid from that account; no target sends them. A transfer into an account that an 'outgo' target sends to lowers that target's amount by it, never below 0 (the money is there already); a transfer out of an account that an 'outgo' target sends to (to any account but the pay account) raises that target by the amount, and so lowers the left over; any other transfer changes neither the left over nor the distribution.",
  'outgo-cards':
    "Outgo cards of the money flow (spec 019 S-35): kind regular (subscriptions, living items), general (spendings, credit cards) or deposit (a savings deposit or installment account: depositAccountId, shown with what goes into it that month); name (1..60 characters); icon (optional); exactly one of sourceAccountId (one of your accounts) and sourceIncome ('salary' or one of your incomes) — the card it hangs off; items: a list of { type: subscription | living | spending | card, id } (left out of an update keeps the saved items; a deposit card keeps none). One item is in one outgo card only, and an item with its own paying account (a subscription's card or account, a card's paying account, a card spending's card) only in a card attached to that account (an income card counts as the account the salary comes into): both 400. A living item, or a subscription with no way of paying, in a card leaves from the card's source. Deleting the item's row takes it out; deleting an account or an income deletes the cards attached to it. color (spec 027 R-3; optional, left out = none, as icon): the tag colour the money flow map gives its card — rose, plum, sky, lime, yellow, olive, brown or slate, or null = none; any other value is refused (400).",
  accounts:
    'Bank accounts (spec 013 S-5). icon (spec 019 S-19; optional, left out keeps the saved value): a kit icon name of 1..40 characters, or null = the default of its kind; a name the screens do not know is drawn as the default. color (spec 027 R-3; optional, left out keeps the saved value): the tag colour the money flow map gives its card — rose, plum, sky, lime, yellow, olive, brown or slate, or null = none; any other value is refused (400).',
  targets:
    "Allocation targets (spec 013 S-3; spec 019 S-25, S-26): name, kind, note, accountId. accountId is required (spec 019 S-34): the account the target sends to — a body without one, or with null, is refused with 400 unless an update leaves it out and the saved target has one (left out keeps the saved value); an older target may still read null until you pick one. The kind is the label (living, subscriptions, saving, invest; fixed = other; the remainder target shows as other); living, subscriptions and remainder at most once each; saving, invest and fixed any number (a saving or invest target on an item account sends that account's items). accountId is never the account the salary comes into (settings.payAccountId; spec 019 S-30): such a body is refused with 400, and saving the settings with a pay account that targets point to unlinks them in the same change set. amountMode (optional): how the amount is found — 'amount' = the phase's amount, 'outgo' = what leaves its account that month (the subscriptions paid from it or with a card it pays — at the month's share with the round-up and the currency buffer —, the card spendings and refills through its cards, its regular transfers out, and for the living target's account the living items; the first 'outgo' target of an account sends all of it, a second gets nothing; a subscription with no way of paying said, or paid from an account no 'outgo' target sends to, goes with the subscriptions target), 'remainder' = the left over (saved as kind remainder). Left out: the saved mode while the kind stays, else the kind's old meaning (living and subscriptions 'outgo', remainder 'remainder', the others 'amount'). Savings and Investment take their items' sum whatever the mode. icon (spec 019 S-19; optional): a kit icon name of 1..40 characters, or null. fromYm and stopYm (spec 019 S-16; optional, left out keeps the saved values, null = no bound): a living, subscriptions or fixed target sends from fromYm until the month before stopYm. sendsCardBills and sendsTransfers are still accepted and ignored (spec 019 S-23 up to W-18; 'outgo' sends what leaves the account).",
  currencies:
    'Foreign currencies other than KRW and USD (spec 013 S-23): code, rate, buffer 0..100, auto; one in use by a subscription, plan change or spending cannot be deleted or renamed. The USD rate is in the settings (fxRate, fxBuffer, fxAuto).',
}

const SINGLE_PATHS = {
  '/api/settings': 'settings',
  '/api/living': 'living',
  '/api/preferences': 'preferences',
} as const
/** What a single record holds, where its body alone does not say it; added to its line. */
const SINGLE_NOTES: Partial<Record<(typeof SINGLE_PATHS)[keyof typeof SINGLE_PATHS], string>> = {
  settings:
    "Since spec 018, each optional (left out keeps the saved value): payShift, transferShift and billingShift — what the pay day, the transfer day and the card billing day each do on a weekend or holiday: before, none or after (S-1). dayShift, the one rule of the bodies up to 0.1.9, is still taken: it sets each of the three rules the body leaves out or sends back as it is saved; no answer has it any more. monthBasis (calendar, card or pay), monthBasisCardId (the id of one of your cards, or null) and monthNaming (auto, start or end): what a month is — the calendar month, that card's usage period, or one actual pay date to the day before the next — and which calendar month such a period is named after (S-3). Since spec 019, payAccountId (optional, left out keeps the saved value): the id of one of your accounts the salary comes into, or null = the unnamed pay account; the balance projection then puts every income the distribution splits into it — the salary on the pay day, the other incomes on their own dates (what was received, else expected) — and takes the distribution out on the transfer day. Deleting that account sets it back to null. Since spec 029, balanceStaleDays (optional, left out keeps the saved value; default 35): a whole number of days, 0 or more — an account whose last balance record is that many days old or older gets a notice, and 0 turns off both balance-record notices (that one and the one the day after a card's billing day).",
}

/** The data resource of a path (`/api/<resource>` or `/api/<resource>/:id`), if it is one. */
function resourceOf(path: string): { name: ListName; item: boolean } | null {
  const m = /^\/api\/([a-z-]+)(\/:id)?$/.exec(path)
  return m && Object.hasOwn(RESOURCES, m[1]!) ? { name: m[1] as ListName, item: !!m[2] } : null
}

/** One line for a route; null when nobody described it. */
export function describeRoute(r: RouteInfo): string | null {
  const key = `${r.method} ${r.path}`
  if (ROUTES[key]) return ROUTES[key]
  if (r.method === 'PUT' && r.path in SINGLE_PATHS) {
    const name = SINGLE_PATHS[r.path as keyof typeof SINGLE_PATHS]
    return `Replace the ${name} record (the whole record; body below).${SINGLE_NOTES[name] ? ` ${SINGLE_NOTES[name]}` : ''}`
  }
  const res = resourceOf(r.path)
  if (!res) return null
  if (r.method === 'POST' && !res.item)
    return `Create a ${res.name} row; the server assigns the id and answers with the row (body below).${RESOURCE_NOTES[res.name] ? ` ${RESOURCE_NOTES[res.name]}` : ''}`
  if (r.method === 'PUT' && res.item)
    return `Replace a ${res.name} row (the whole row; body below).`
  if (r.method === 'DELETE' && res.item) return `Delete a ${res.name} row.`
  return null
}

/** The body schema of a route, if it takes one. */
export function bodyOf(r: RouteInfo): z.ZodType | null {
  const key = `${r.method} ${r.path}`
  if (BODIES[key]) return BODIES[key]
  if (r.method === 'PUT' && r.path in SINGLE_PATHS)
    return singleSchema(SINGLE_PATHS[r.path as keyof typeof SINGLE_PATHS])
  const res = resourceOf(r.path)
  if (res && ((r.method === 'POST' && !res.item) || (r.method === 'PUT' && res.item)))
    return RESOURCES[res.name].schema
  return null
}

/** The routes worth listing: each method and path once, without the middleware (ALL on a path ending in *). */
export function listedRoutes(all: readonly RouteInfo[]): RouteInfo[] {
  const seen = new Set<string>()
  const out: RouteInfo[] = []
  for (const r of all) {
    if (r.method === 'ALL' && r.path.endsWith('*')) continue
    const key = `${r.method} ${r.path}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ method: r.method, path: r.path })
  }
  return out
}

/** A zod schema as JSON Schema (the input side; what JSON Schema cannot say is left open). */
export const jsonSchema = (s: z.ZodType) =>
  z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' })

let tools: Promise<ToolDoc[]> | null = null
/**
 * The MCP tools of a write key (the read tools and the proposal tools), as tools/list answers them: built once from the
 * same server the endpoint builds, through its own transport, with no database and no key (nothing is called).
 */
export function mcpToolDocs(): Promise<ToolDoc[]> {
  tools ??= (async () => {
    const server = buildMcpServer('docs', { id: 'docs', name: 'docs', confirm: 'ui' })
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    })
    try {
      await server.connect(transport)
      const res = await transport.handleRequest(
        new Request('http://localhost/api/mcp', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json, text/event-stream',
          },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
        }),
      )
      const body = (await res.json()) as { result?: { tools?: ToolDoc[] } }
      return body.result?.tools ?? []
    } finally {
      await server.close().catch(() => undefined)
    }
  })()
  tools.catch(() => {
    tools = null
  }) // a failure is not kept: the next request tries again
  return tools
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!,
  )
const pre = (x: unknown) => `<pre>${esc(JSON.stringify(x, null, 2))}</pre>`

const CSS = `
:root{color-scheme:light dark;--bg:#F9FAF9;--fg:#16201B;--muted:#47534D;--line:#E2E5E3;--card:#FFFFFF;--code:#F1F3F2;--pri:#14705A}
@media (prefers-color-scheme:dark){:root{--bg:#111714;--fg:#E7ECE9;--muted:#A3AEA8;--line:#2A332E;--card:#171E1A;--code:#1D2521;--pri:#3DB591}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1040px;margin:0 auto;padding:24px 16px 48px}
h1{font-size:22px;margin:0 0 4px}h2{font-size:17px;margin:32px 0 8px}h3{font-size:14px;margin:0 0 4px;font-family:ui-monospace,monospace}
p{margin:0 0 8px;color:var(--muted)}
nav a{color:var(--pri);margin-right:16px}
table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--line);border-radius:6px}
th,td{text-align:left;vertical-align:top;padding:8px 10px;border-bottom:1px solid var(--line)}
th{font-size:12px;color:var(--muted);font-weight:600}
td.m{font-family:ui-monospace,monospace;font-weight:600;white-space:nowrap}
td.p{font-family:ui-monospace,monospace;word-break:break-all}
section.tool{background:var(--card);border:1px solid var(--line);border-radius:6px;padding:12px 14px;margin:0 0 10px}
.tag{display:inline-block;font-size:11px;font-weight:600;padding:1px 6px;border-radius:3px;border:1px solid var(--line);color:var(--muted);margin-left:6px;font-family:system-ui,sans-serif}
.desc{white-space:pre-wrap;color:var(--fg)}
details{margin-top:6px}summary{cursor:pointer;color:var(--pri)}
pre{margin:6px 0 0;padding:10px;background:var(--code);border-radius:4px;overflow:auto;font-size:12px;line-height:1.45}
`

/** The page: the routes of `app` (app.routes) and the MCP tools. */
export async function docsPage(all: readonly RouteInfo[]): Promise<string> {
  const routes = listedRoutes(all)
  const toolList = await mcpToolDocs()
  const rows = routes
    .map((r) => {
      const body = bodyOf(r)
      return `<tr><td class="m">${esc(r.method)}</td><td class="p">${esc(r.path)}</td><td>${esc(describeRoute(r) ?? '')}${body ? `<details><summary>Body</summary>${pre(jsonSchema(body))}</details>` : ''}</td></tr>`
    })
    .join('\n')
  const toolHtml = toolList
    .map(
      (x) =>
        `<section class="tool" id="tool-${esc(x.name)}"><h3>${esc(x.name)}<span class="tag">${x.annotations?.readOnlyHint ? 'read' : 'write key'}</span></h3>` +
        `${x.title ? `<p>${esc(x.title)}</p>` : ''}<div class="desc">${esc(x.description ?? '')}</div>` +
        `<details><summary>Input schema</summary>${pre(x.inputSchema ?? {})}</details></section>`,
    )
    .join('\n')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Allot API</title><style>${CSS}</style></head>
<body><main>
<h1>Allot API</h1>
<p>Every route below <code>/api</code> needs a signed-in session (a cookie), except sign-in, the sign-in methods and <code>/api/mcp</code>, which takes an API key. Amounts are whole KRW; dates are ISO (YYYY-MM-DD, months YYYY-MM). Every write is recorded in the change history and can be reverted.</p>
<nav><a href="#rest">REST routes</a><a href="#mcp">MCP tools</a></nav>
<h2 id="rest">REST routes</h2>
<p>A data resource takes the whole row as JSON on create and replace; a field the rules refuse is answered with 400 and the reason.</p>
<table><thead><tr><th>Method</th><th>Path</th><th>What</th></tr></thead><tbody>
${rows}
</tbody></table>
<h2 id="mcp">MCP tools</h2>
<p>Endpoint <code>POST /mcp</code> (spec 015) with <code>Authorization: Bearer &lt;API key&gt;</code>, or an OAuth access token while external app connections are on (discovery at <code>/.well-known/oauth-protected-resource/mcp</code>; the consent screen gives read, propose on the screen, or propose in the chat). <code>POST /api/mcp</code> takes API keys only, as before. A read key or permission sees the read tools; a write one also sees the proposal tools, whose changes wait for the user's confirmation. ${toolList.length} tools.</p>
${toolHtml}
</main></body></html>`
}
