import type { IncomeExtra, IncomeItem, IncomeReceipt } from '@allot/core/data/types'
import { computed, ref, type ComputedRef } from 'vue'

import type { Actual } from '../../components/ui/mark'
import type { RowAct } from '../../components/ui/RowActions.vue'
import { t } from '../../i18n'
import { effectOf, type ActualOf } from '../../lib/actuals'
import { fmtMoney } from '../../lib/display'
import { accName } from '../../lib/flow-look'
import { newExtraDate, receiptsOf, type LedgerLine } from '../../lib/income-page'
import { periodOfYm } from '../../lib/month'
import { deleteItem, saveItem, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import { itemOf, monthNameOf, signed } from './format'
import type { useIncomeHead } from './useIncomeHead'
import type { Row, useIncomeLines } from './useIncomeRows'

type Head = ReturnType<typeof useIncomeHead>
type Lines = ReturnType<typeof useIncomeLines>

export interface RcRow {
  itemId: string | null
  name: string
  when: string
  ym: string
}

/** The editors' open state (undefined = closed, null = a new one) and the 실제 금액 dialogs of a line. */
export function useIncomeActions(
  head: Head,
  lines: Lines,
  rowName: (r: Row) => string,
  monthRows: ComputedRef<Row[]>,
  zeroRows: ComputedRef<Row[]>,
) {
  const { ym, thisYm, today } = head
  const { lineName, lineWhen } = lines
  const incEdit = ref<IncomeItem | null | undefined>(undefined)
  const salaryOpen = ref(false)
  const extraEdit = ref<IncomeExtra | null | undefined>(undefined)
  const extraDate = computed(() =>
    newExtraDate(ym.value, thisYm, today, periodOfYm(ym.value).start),
  )
  const editRegular = (id: string | null) => {
    if (id === null) salaryOpen.value = true
    else incEdit.value = itemOf(id) ?? undefined
  }

  // ---------- receipts: none yet → the actual-amount dialog; some → that month's list (several add up, spec 014 S-3) ----------
  const rcList = ref<RcRow | null>(null)
  const act = ref<{ row: RcRow; of: Extract<ActualOf, { kind: 'income' }>; back: boolean } | null>(
    null,
  )
  const listed = computed(() =>
    rcList.value ? receiptsOf(store, rcList.value.itemId, rcList.value.ym) : [],
  )
  const listedSum = computed(() => listed.value.reduce((a, r) => a + r.amount, 0))
  const ofReceipt = (row: RcRow, receipt: IncomeReceipt | null) => ({
    kind: 'income' as const,
    itemId: row.itemId,
    ym: row.ym,
    receipt,
  })
  function openLine(l: LedgerLine) {
    const row = { itemId: l.itemId, name: lineName(l), when: lineWhen(l), ym: l.ym }
    if (receiptsOf(store, l.itemId, l.ym).length) rcList.value = row
    else act.value = { row, of: ofReceipt(row, null), back: false }
  }
  const openRow = (r: Row) => {
    if (r.line) openLine(r.line)
    else if (r.extra) extraEdit.value = r.extra
  }
  /** a table or card row's one icon action (rule 6): 실제 금액 (receipt) while it is open, else 고치기 (pencil) */
  const rowAct = (r: Row): RowAct =>
    r.open
      ? {
          icon: 'receipt',
          label: t('actual.writeName', { name: rowName(r) }),
          tip: t('income.writeActual'),
          kind: 'pri',
          onClick: () => openRow(r),
        }
      : {
          icon: 'pencil',
          label: r.extra
            ? t('income.fixName', { name: r.name })
            : t('actual.fixName', { name: rowName(r) }),
          tip: t('kit.edit'),
          onClick: () => openRow(r),
        }
  /** The head's 실제 금액 넣기: the first line of the month still expected, else the salary's line. */
  function writeFirst() {
    const r =
      monthRows.value.find((x) => x.open && x.line!.expected > 0) ??
      zeroRows.value.find((x) => x.open) ??
      monthRows.value.find((x) => x.line!.itemId === null) ??
      monthRows.value[0]
    if (r?.line) openLine(r.line)
    else salaryOpen.value = true
  }
  function openReceipt(receipt: IncomeReceipt | null) {
    const row = rcList.value!
    rcList.value = null
    act.value = { row, of: ofReceipt(row, receipt), back: true }
  }
  function actClosed() {
    const e = act.value
    act.value = null
    if (e?.back && receiptsOf(store, e.row.itemId, e.row.ym).length) rcList.value = e.row
  }
  const srcText = (r: IncomeReceipt) => t(`actual.src.${r.source ?? 'manual'}`)
  const actOf = (r: IncomeReceipt | null): Actual | null =>
    r ? { amt: r.amount, date: r.date ?? '', src: r.source ?? 'manual', memo: r.note ?? '' } : null
  /** The other amounts written for the same line that month (the dialog adds this one to them). */
  const others = computed(() =>
    act.value
      ? receiptsOf(store, act.value.of.itemId, act.value.of.ym)
          .filter((r) => r.id !== act.value!.of.receipt?.id)
          .reduce((a, r) => a + r.amount, 0)
      : 0,
  )
  function effectLine(amt: number) {
    if (!act.value) return null
    const e = effectOf(act.value.of, amt)
    if (e.kind === 'left') {
      const d = e.after - e.before
      return {
        k: t('actual.effect'),
        v: t('actual.leftLine', {
          month: monthNameOf(e.ym),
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
      actClosed()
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
    return runAct(() =>
      saveItem('incomeReceipts', {
        ...(x.receipt ?? { id: '', itemId: x.itemId, ym: x.ym }),
        ...body,
      }),
    )
  }
  function clearAct() {
    const id = act.value?.of.receipt?.id
    if (id) return runAct(() => deleteItem('incomeReceipts', id))
  }
  return {
    incEdit,
    salaryOpen,
    extraEdit,
    extraDate,
    editRegular,
    rcList,
    act,
    listed,
    listedSum,
    openRow,
    rowAct,
    writeFirst,
    openReceipt,
    actClosed,
    srcText,
    actOf,
    others,
    effectLine,
    actBusy,
    saveAct,
    clearAct,
  }
}
