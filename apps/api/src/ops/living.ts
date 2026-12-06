import { randomUUID } from 'node:crypto'

import { and, eq, isNotNull } from 'drizzle-orm'

import { type Recorder, whereKey } from '../changes'
import type { Db } from '../db/client'
import * as t from '../db/schema'
import { lockFor } from '../db/scope'
import { type OpResult } from './apply'
import { type Row } from './errors'

/** The three coded living items as the old living row (spec 013 S-2): what /api/state answers as `living`. */
export async function livingOf(q: Db, uid: string) {
  const rows = await q
    .select()
    .from(t.livingItem)
    .where(and(eq(t.livingItem.userId, uid), isNotNull(t.livingItem.code)))
  const of = (c: string) => rows.find((r) => r.code === c)?.amount ?? 0
  return { food: of('food'), transit: of('transit'), allowance: of('allowance') }
}

const LIVING_NAMES = {
  ko: { food: '식비', transit: '교통', allowance: '용돈' },
  en: { food: 'Food', transit: 'Transport', allowance: 'Allowance' },
} as const

/**
 * PUT /api/living and the AI resource `living` (spec 013 S-2): the old three values are still accepted and
 * set the amounts of the three coded items; one that was deleted is made again, named in the user's language.
 */
export async function applyLiving(
  q: Db,
  uid: string,
  rec: Recorder,
  input: { food: number; transit: number; allowance: number },
): Promise<OpResult> {
  await lockFor(q, 'living', uid)
  const li = t.livingItem
  const [pref] = await q
    .select({ language: t.preference.language })
    .from(t.preference)
    .where(eq(t.preference.userId, uid))
  const names = LIVING_NAMES[pref?.language === 'en' ? 'en' : 'ko']
  for (const code of ['food', 'transit', 'allowance'] as const) {
    const [old] = await q
      .select()
      .from(li)
      .where(and(eq(li.userId, uid), eq(li.code, code)))
      .for('update')
    if (old) {
      if (old.amount === input[code]) continue
      const [written] = await q
        .update(li)
        .set({ amount: input[code] })
        .where(whereKey(li, uid, { id: old.id }))
        .returning()
      await rec.record(li, { id: old.id }, 'update', old as Row, written as Row)
    } else {
      const [written] = await q
        .insert(li)
        .values({
          userId: uid,
          id: randomUUID(),
          name: names[code],
          kind: names[code],
          amount: input[code],
          code,
        })
        .returning()
      await rec.record(li, { id: written!.id }, 'insert', null, written as Row)
    }
  }
  return { found: true, row: await livingOf(q, uid) }
}
