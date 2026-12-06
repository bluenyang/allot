import type { z } from 'zod'

import type { OwnedTable } from '../db/owned'
import * as t from '../db/schema'
import * as v from '../validation'
import { type Row } from './errors'
import { unlink } from './helpers'
import { type ListResource, type SingleResource } from './resource-types'
import { RESOURCES } from './resources'

const single = <S extends z.ZodType>(
  table: OwnedTable,
  schema: S,
  lockName: string,
  full: (input: z.infer<S>, before: Row | null) => Row,
  o: Pick<SingleResource, 'alsoLocks' | 'afterWrite'> = {},
): SingleResource => ({ kind: 'single', table, schema, lockName, full, ...o }) as SingleResource

export const SINGLES = {
  // A key the body leaves out is not in the row, so its saved value stays; the old `dayShift` fills the three rules
  // (spec 018 S-1), also the ones the body sends back as they are saved (review 1 finding 1).
  // spec 019 S-30 (the user's rule): the account the salary comes into is no target's account — choosing one that targets
  // point to unlinks them in the same change set (one revert takes both back); the save is never refused for it
  settings: single(
    t.settings,
    v.settings,
    'settings',
    (input, before) => v.settingsRow(input, before),
    {
      alsoLocks: ['allocation_target'],
      afterWrite: async (q, rec, uid, written) => {
        const pay = written.payAccountId
        if (typeof pay === 'string')
          await unlink(q, rec, uid, t.allocationTarget, t.allocationTarget.accountId, pay)
      },
    },
  ),
  // A client that does not send the language keeps the saved one (spec 008 S-9).
  preferences: single(t.preference, v.preferences, 'preference', (input, before) => ({
    ...input,
    language:
      input.language === undefined
        ? ((before?.language as 'ko' | 'en' | null | undefined) ?? null)
        : input.language,
  })),
} satisfies Record<string, SingleResource>

/** The old living row, kept as an adapter over the three coded items (spec 013 S-2). */
interface LivingResource {
  kind: 'living'
  schema: typeof v.living
}
const LIVING: LivingResource = { kind: 'living', schema: v.living }

/** The request schema of a one-row record (the living adapter included). */
export const singleSchema = (name: SingleName): z.ZodType =>
  name === 'living' ? LIVING.schema : SINGLES[name].schema

export type ListName = keyof typeof RESOURCES
export type SingleName = keyof typeof SINGLES | 'living'
export const resourceOf = (
  name: string,
): ListResource | SingleResource | LivingResource | undefined =>
  Object.hasOwn(RESOURCES, name)
    ? RESOURCES[name as ListName]
    : name === 'living'
      ? LIVING
      : Object.hasOwn(SINGLES, name)
        ? SINGLES[name as keyof typeof SINGLES]
        : undefined

/** What an AI may change (spec 009 S-2, spec 013 S-10): not debts, holiday sets or display settings. */
export const AI_LISTS = [
  'subscriptions',
  'plan-changes',
  'phases',
  'targets',
  'remainder-split',
  'events',
  'checks',
  'spendings',
  'living-items',
  'accounts',
  'balances',
  'cards',
  'month-adjusts',
  'currencies',
  'schedules',
  'incomes',
  'income-receipts',
  'income-extras',
  'transfers',
  'outgo-cards',
  'actuals',
] as const
export const AI_SINGLES = ['settings', 'living'] as const
export type AiResource = (typeof AI_LISTS)[number] | (typeof AI_SINGLES)[number]
export const AI_RESOURCES: readonly string[] = [...AI_LISTS, ...AI_SINGLES]
