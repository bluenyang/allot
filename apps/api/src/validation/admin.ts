import { z } from 'zod'

import { type MsgKey } from '../messages'

// ── Admin (spec 006 S-3) ──
const ruleList = (item: z.ZodString) => z.array(item).max(200)
const domain = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?=.{1,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/, 'domainFormat')

/** PUT /api/admin/providers/:id — only the fields sent change; clientSecret null removes it. */
export const providerUpdate = z
  .object({
    enabled: z.boolean().optional(),
    signup: z.enum(['closed', 'approval', 'rules']).optional(),
    rules: z
      .object({
        emails: ruleList(z.string().trim().toLowerCase().email('emailFormat').max(254)).optional(),
        groups: ruleList(z.string().trim().min(1).max(200)).optional(),
        orgs: ruleList(
          z
            .string()
            .trim()
            .regex(/^[A-Za-z0-9-]{1,39}$/, 'orgFormat'),
        ).optional(),
        domains: ruleList(domain).optional(),
      })
      .strict()
      .optional(),
    options: z
      .object({
        name: z.string().trim().min(1).max(40).optional(),
        clientId: z.string().trim().min(1).max(500).optional(),
        discoveryUrl: z.string().trim().url('urlFormat').max(2000).optional(),
        scopes: z
          .array(z.string().regex(/^[\x21-\x7e]{1,100}$/, 'scopeFormat'))
          .min(1)
          .max(20)
          .optional(),
        groupsClaim: z.string().trim().min(1).max(100).optional(),
      })
      .strict()
      .optional(),
    clientSecret: z.union([z.string().min(1).max(2000), z.null()]).optional(),
  })
  .strict()

/** POST /api/admin/users/:id/role */
export const userRole = z.object({ role: z.enum(['admin', 'user']) }).strict()

/** POST /api/admin/users/:id/ban */
export const userBan = z.object({ reason: z.string().trim().max(200).optional() }).strict()

/** DELETE /api/admin/users/:id — the user's email, typed again. */
export const userDelete = z.object({ confirmEmail: z.string().trim().min(1).max(254) }).strict()

// ── API keys (spec 008 S-1, S-3) ──
/**
 * POST /api/keys — expiresInDays: absent = 90 days, null = no expiry (only while the server allows it).
 * `write` adds the write scope (spec 009 S-5); `confirm` says where its proposals are confirmed
 * (default 'ui') and belongs to a write key only. Neither can be changed after the key is made.
 */
export const keyCreate = z
  .object({
    name: z.string().trim().min(1, 'keyNameReq').max(32, 'keyNameMax'),
    expiresInDays: z
      .number()
      .int('keyDaysInt')
      .min(1, 'keyDaysMin')
      .max(365, 'keyDaysMax')
      .nullable()
      .optional(),
    write: z.boolean().optional(),
    confirm: z.enum(['ui', 'chat']).optional(),
  })
  .strict()
  .refine((k) => k.confirm === undefined || k.write === true, {
    message: 'keyConfirmNeedsWrite',
    path: ['confirm'],
  })

/** PUT /api/admin/api-keys */
export const keyPolicy = z.object({ noExpiry: z.boolean() }).strict()
/** spec 016 S-5: a new password; its minimum is the admin's policy, checked by the auth hook (server/password-policy.ts). */
export const newPassword = z
  .object({ newPassword: z.string().min(1, 'invalidInput').max(1024, 'invalidInput') })
  .strict()

/** spec 016 S-8: a mark is a notice id or `accountId@YYYY-MM`, 1–200 characters; one request adds and drops at most 500. */
const markKey = z.string().min(1, 'invalidInput').max(200, 'invalidInput')
const markList = z.array(markKey).max(500, 'invalidInput')
export const noticeMarks = z
  .object({
    read: z.object({ add: markList.optional(), drop: markList.optional() }).strict().optional(),
    maturityKept: z.object({ add: markList.optional() }).strict().optional(),
  })
  .strict()
  .refine(
    (b) =>
      (b.read?.add?.length ?? 0) +
        (b.read?.drop?.length ?? 0) +
        (b.maturityKept?.add?.length ?? 0) <=
      500,
    'invalidInput',
  )

/** spec 015 S-10: the external app connection (OAuth) switch. */
export const oauthSwitch = z.object({ enabled: z.boolean() }).strict()

// ── Password policy and API key management (spec 013 rc.3 W-20: S-24, S-25, S-26) ──
const wholeIn = (lo: number, hi: number, msg: MsgKey) =>
  z.number(msg).int(msg).min(lo, msg).max(hi, msg)

/** PUT /api/admin/password-policy — the whole policy (S-26: minimum 8..128, attempts 3..20, minutes 1..1440). */
export const passwordPolicy = z
  .object({
    minLength: wholeIn(8, 128, 'pwMinLengthRange'),
    lockout: z
      .object({
        enabled: z.boolean(),
        attempts: wholeIn(3, 20, 'pwAttemptsRange'),
        minutes: wholeIn(1, 1440, 'pwMinutesRange'),
      })
      .strict(),
  })
  .strict()

/**
 * PATCH /api/keys/:id — any of: `name` (the key name rule), `write` (true: read + write proposals, false: read only),
 * `confirm` (for a write key, as at create), `extendDays` (the expiry becomes now + that many days; null = no expiry,
 * only while the server allows it). `write: false` with `confirm` is refused like at create.
 */
export const keyUpdate = z
  .object({
    name: z.string().trim().min(1, 'keyNameReq').max(32, 'keyNameMax').optional(),
    write: z.boolean().optional(),
    confirm: z.enum(['ui', 'chat']).optional(),
    extendDays: z
      .number()
      .int('keyExtendInt')
      .min(1, 'keyExtendRange')
      .max(365, 'keyExtendRange')
      .nullable()
      .optional(),
  })
  .strict()
  .refine((k) => Object.keys(k).length > 0, { message: 'nothingToChange' })
  .refine((k) => k.confirm === undefined || k.write !== false, {
    message: 'keyConfirmNeedsWrite',
    path: ['confirm'],
  })
