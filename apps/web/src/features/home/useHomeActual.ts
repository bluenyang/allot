import { ymd } from '@allot/core/calc'
import { ref } from 'vue'

import { markOf, type Actual, type MarkView } from '../../components/ui/mark'
import { t } from '../../i18n'
import { effectOf, expectedOf, recordOf, type ActualOf } from '../../lib/actuals'
import { fmtMoney } from '../../lib/display'
import { accName } from '../../lib/flow-look'
import { monthLong } from '../../lib/format'
import type { DuePay } from '../../lib/home-lists'
import { deleteItem, saveItem, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { payName, payOf } from './homePays'
import { signed } from './homeUi'
import type { HomeBase } from './useHomeBase'

export interface ActOpen {
  of: ActualOf
  name: string
  when?: string
}

/** The actual-amount dialog (spec 020 R-3, R-5): what is open, the marks of the lines, and saving or clearing an amount. */
export function useHomeActual(base: HomeBase, md: (s: string) => string) {
  const { router, ym } = base
  const act = ref<ActOpen | null>(null)
  /** The written amount of a line in the kit's words (an income: its one receipt). */
  function actualOf(x: ActualOf): Actual | null {
    const r = x.kind === 'income' ? x.receipt : (recordOf(x) ?? null)
    return r ? { amt: r.amount, date: r.date ?? '', src: r.source, memo: r.note ?? '' } : null
  }
  /** The 예상 / 확인됨 mark of a line, with what is written for it. */
  const markFor = (x: ActualOf, name: string): MarkView =>
    markOf(expectedOf(x), actualOf(x), { name, income: x.kind === 'income' })
  // a buffer use's card payment takes no actual amount (spec 027 R-1): its expected amount only
  const payMark = (p: DuePay) => {
    const of = payOf(p)
    return of ? markFor(of, payName(p)) : markOf(p.krw, null, { name: payName(p), income: false })
  }
  const openPay = (p: DuePay) => {
    const of = payOf(p)
    if (of) act.value = { of, name: payName(p), when: md(ymd(p.date)) }
  }
  // 월급 받은 금액 (spec 020 R-5): the month's one receipt is changed in it, a new one written when there is none; with
  // several the income page's list holds them (it is where one of them is changed or another added)
  function openIncome(itemId: string | null, name: string, whenText?: string) {
    const rs = store.incomeReceipts.filter((r) => r.itemId === itemId && r.ym === ym.value)
    if (rs.length > 1) return void router.push('/income')
    act.value = {
      of: { kind: 'income', itemId, ym: ym.value, receipt: rs[0] ?? null },
      name,
      when: whenText,
    }
  }
  const openSalary = () =>
    openIncome(
      null,
      t('dashboard.home.salary'),
      t('dashboard.home.monthlyOn', { day: store.settings.payDay }),
    )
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
  /** A save or revert of an actual is on its way: the dialog's buttons are off, so a second click records no second receipt. */
  const actBusy = ref(false)
  async function runAct(fn: () => Promise<unknown>) {
    if (actBusy.value) return
    actBusy.value = true
    try {
      await fn()
      act.value = null
    } catch (e) {
      showToast((e as Error).message, { error: true })
    } finally {
      actBusy.value = false
    }
  }
  function saveAct(a: Actual) {
    const x = act.value?.of
    if (!x) return
    const body = {
      amount: a.amt,
      date: a.date || null,
      source: a.src ?? 'manual',
      note: a.memo ?? '',
    }
    if (x.kind === 'income')
      return runAct(() =>
        saveItem('incomeReceipts', {
          ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }),
          ...body,
        }),
      )
    const rec = recordOf(x)
    if (rec) return runAct(() => saveItem('actuals', { ...rec, ...body }))
    const key =
      x.kind === 'sub'
        ? { subject: 'sub' as const, subId: x.sub.id, ym: x.ym }
        : x.spending.how === 'lump'
          ? { subject: 'spend' as const, spendingId: x.spending.id }
          : { subject: 'round' as const, spendingId: x.spending.id, roundNo: x.round.no }
    return runAct(() => saveItem('actuals', { id: '', ...key, ...body }))
  }
  function clearAct() {
    const x = act.value?.of
    if (!x) return
    const id = (x.kind === 'income' ? x.receipt : recordOf(x))?.id
    if (id) return runAct(() => deleteItem(x.kind === 'income' ? 'incomeReceipts' : 'actuals', id))
  }
  return {
    act,
    actualOf,
    markFor,
    payMark,
    openPay,
    openIncome,
    openSalary,
    effectLine,
    actBusy,
    saveAct,
    clearAct,
  }
}
