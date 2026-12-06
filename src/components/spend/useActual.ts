// The 지출 page's actual-amount dialog (spec 020 R-3; spec 022 R-4): which line it is open for, the mark of a line (예상 /
// 확인됨 with what is written), what saving an amount changes (`effectOf`) and the save and revert — the same flow as the
// overview's (src/pages/Home.vue `saveAct`): a written row is changed in place, a new one is written with the line's key.
import { ref } from 'vue'

import { t } from '../../i18n'
import { effectOf, expectedOf, recordOf, type ActualOf } from '../../lib/actuals'
import { fmtMoney } from '../../lib/display'
import { accName } from '../../lib/flow-look'
import { monthLong } from '../../lib/format'
import { deleteItem, saveItem } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { signed } from '../home/useHome'
import { markOf, type Actual, type MarkView } from '../ui/mark'

export interface ActOpen {
  of: Exclude<ActualOf, { kind: 'income' }>
  name: string
  when?: string
}

/** The written amount of a line in the kit's words. */
export function actualOf(x: Exclude<ActualOf, { kind: 'income' }>): Actual | null {
  const r = recordOf(x)
  return r ? { amt: r.amount, date: r.date ?? '', src: r.source, memo: r.note ?? '' } : null
}
/** The 예상 / 확인됨 mark of a line, with what is written for it (a round marked 냄 is confirmed at its amount). */
export function markFor(
  x: Exclude<ActualOf, { kind: 'income' }>,
  name: string,
  opts: { off?: boolean; offLabel?: string; offTip?: string } = {},
): MarkView {
  const a = actualOf(x)
  const paid = x.kind === 'round' && x.round.state === 'paid'
  return markOf(expectedOf(x), a ?? (paid ? { amt: x.round.amount, src: 'manual' } : null), {
    name,
    ...opts,
  })
}

export function useActual() {
  const act = ref<ActOpen | null>(null)
  const open = (of: ActOpen['of'], name: string, when?: string) => {
    act.value = { of, name, when }
  }
  const monthName = (m: string) => monthLong(Number(m.slice(5, 7)))
  function effectLine(amt: number) {
    if (!act.value) return null
    const e = effectOf(act.value.of, amt)
    if (e.kind === 'left') {
      const d = e.after - e.before
      return {
        k: t('actual.effect'),
        v: t('actual.leftLine', {
          month: monthName(e.ym),
          before: fmtMoney(e.before),
          after: fmtMoney(e.after),
        }),
        sub: t('actual.leftNote'),
        fg: d > 0 ? 'text-income-ink' : d < 0 ? 'text-warn-ink' : undefined,
      }
    }
    const name = e.accountId ? accName(e.accountId) : t('actual.noAccount')
    const v =
      e.before !== null && e.after !== null
        ? t('actual.accountLine', { name, before: fmtMoney(e.before), after: fmtMoney(e.after) })
        : t('actual.accountDiff', { name, amount: signed(-e.diff) })
    return {
      k: t('actual.effect'),
      v,
      sub: t('actual.accountNote'),
      fg: -e.diff > 0 ? 'text-income-ink' : -e.diff < 0 ? 'text-warn-ink' : undefined,
    }
  }
  /** A save or revert is on its way: the dialog's buttons are off, so a second click does not write twice. */
  const busy = ref(false)
  async function run(fn: () => Promise<unknown>) {
    if (busy.value) return
    busy.value = true
    try {
      await fn()
      act.value = null
    } catch (e) {
      showToast((e as Error).message, { error: true })
    } finally {
      busy.value = false
    }
  }
  function save(a: Actual) {
    const x = act.value?.of
    if (!x) return
    const body = {
      amount: a.amt,
      date: a.date || null,
      source: a.src ?? 'manual',
      note: a.memo ?? '',
    }
    const rec = recordOf(x)
    if (rec) return run(() => saveItem('actuals', { ...rec, ...body }))
    const key =
      x.kind === 'sub'
        ? { subject: 'sub' as const, subId: x.sub.id, ym: x.ym }
        : x.spending.how === 'lump'
          ? { subject: 'spend' as const, spendingId: x.spending.id }
          : { subject: 'round' as const, spendingId: x.spending.id, roundNo: x.round.no }
    return run(() => saveItem('actuals', { id: '', ...key, ...body }))
  }
  function clear() {
    const x = act.value?.of
    if (!x) return
    const id = recordOf(x)?.id
    if (id) return run(() => deleteItem('actuals', id))
  }
  return { act, busy, open, effectLine, save, clear }
}
