import { incomeNextYm } from '@allot/core/calc'
import type { IncomeExtra, IncomeItem } from '@allot/core/data/types'
import { computed, ref, watch, type ComputedRef, type Ref } from 'vue'

import { markOf, type Actual, type MarkView } from '../../components/ui/mark'
import { t, type MessageKey } from '../../i18n'
import { fmtMoney } from '../../lib/display'
import { incomeLedger, isWritten, monthLines, type LedgerLine } from '../../lib/income-page'
import { dayOfYm, monthDatesOf } from '../../lib/month'
import { store } from '../../lib/store'
import { cycleText, itemOf, mdd, ymText } from './format'

export interface Row {
  key: string
  ym: string
  date: string
  name: string
  note: string
  accountId: string | null
  expected: string
  got: string
  mark: MarkView
  open: boolean
  line?: LedgerLine
  extra?: IncomeExtra
  current: boolean
}

/** A once-only income is in: 확인됨, its tooltip says what it is. */
const extraMark = (x: IncomeExtra): MarkView => ({
  ...markOf(x.amount, { amt: x.amount }, { name: x.name, income: true }),
  tip: t('income.extraMark'),
  aria: `${x.name} ${t('income.extraMark')}`,
})

/** The regular lines: the salary's name and rule, and how a ledger line reads as a row. */
export function useIncomeLines() {
  const salaryName = computed(() => t('income.salary'))
  const shiftText = computed(() =>
    t(`income.aside.shift.${store.settings.payShift ?? 'none'}` as MessageKey),
  )
  const salaryRule = computed(
    () => `${t('income.monthly', { day: store.settings.payDay })} · ${shiftText.value}`,
  )
  const lineDate = (l: LedgerLine) =>
    l.itemId === null ? monthDatesOf(l.ym).pay.date : (l.date ?? dayOfYm(l.ym, l.day))
  const lineName = (l: LedgerLine) => (l.itemId === null ? salaryName.value : (l.name ?? ''))
  const lineAccount = (l: LedgerLine) =>
    l.itemId === null ? store.settings.payAccountId || null : (itemOf(l.itemId)?.accountId ?? null)
  const lineWhen = (l: LedgerLine) => {
    const it = l.itemId ? itemOf(l.itemId) : null
    return l.itemId === null
      ? t('income.monthly', { day: store.settings.payDay })
      : it
        ? cycleText(it)
        : ''
  }
  function lineMark(l: LedgerLine, name: string): MarkView {
    const last = l.receipts.at(-1)
    const act: Actual | null =
      l.received === null
        ? null
        : {
            amt: l.received,
            date: l.got ?? '',
            src: last?.source ?? 'manual',
            memo: l.receipts.length === 1 ? (last?.note ?? '') : '',
          }
    return markOf(l.expected, act, { name, income: true })
  }
  /** A regular line as a row of the table (and of 정기 수입). */
  function lineRow(l: LedgerLine, current: boolean): Row {
    const name = lineName(l)
    const memo =
      l.receipts.length === 1
        ? (l.receipts[0]!.note ?? '')
        : l.receipts.length > 1
          ? t('income.receiptsN', { n: l.receipts.length })
          : ''
    const note = [
      lineWhen(l) || t('income.noteRegular'),
      current ? t('income.noteThisMonth') : '',
      l.got ? t('dashboard.home.gotOn', { date: mdd(l.got) }) : '',
      memo,
    ]
      .filter(Boolean)
      .join(' · ')
    return {
      key: `${l.ym}:${l.key}`,
      ym: l.ym,
      date: lineDate(l),
      name,
      note,
      accountId: lineAccount(l),
      expected: fmtMoney(l.expected),
      got: l.received === null ? '—' : fmtMoney(l.received),
      mark: lineMark(l, name),
      open: l.received === null,
      line: l,
      current,
    }
  }
  return { salaryName, salaryRule, lineName, lineWhen, lineRow }
}

type Lines = ReturnType<typeof useIncomeLines>
interface RowsInput {
  ym: Ref<string>
  income: ComputedRef<Parameters<typeof incomeNextYm>[0]>
}

/** The 받은 돈 table's rows and the 정기 수입 list, for the month shown. */
export function useIncomeRows(head: RowsInput, lines: Lines) {
  const { ym, income } = head
  const { salaryName, salaryRule, lineRow } = lines
  /** How many months the 받은 돈 table shows: six, and six more each time 더 보기 is pressed (back to six on another month). */
  const ledgerMonths = ref(6)
  watch(ym, () => {
    ledgerMonths.value = 6
  })
  const ledger = computed(() => incomeLedger(store, ym.value, ledgerMonths.value))
  const rows = computed<Row[]>(() =>
    ledger.value.flatMap((m) => {
      const current = m.ym === ym.value
      const lineRows = m.lines.map((l) => lineRow(l, current))
      const extras = m.extras.map((x): Row => ({
        key: `${m.ym}:x:${x.id}`,
        ym: m.ym,
        date: x.date,
        name: x.name,
        note: `${t('income.extraPill')} · ${t('income.once')}`,
        accountId: null,
        expected: '—',
        got: fmtMoney(x.amount),
        mark: extraMark(x),
        open: false,
        extra: x,
        current,
      }))
      return [...lineRows, ...extras].sort((a, b) =>
        a.date < b.date ? 1 : a.date > b.date ? -1 : 0,
      )
    }),
  )
  const monthRows = computed(() => rows.value.filter((r) => r.current && r.line))
  /** The month's lines that expect ₩0 and have nothing written: not in the table, but their 정기 수입 row takes an actual amount. */
  const zeroRows = computed(() =>
    monthLines(store, ym.value)
      .filter((l) => !isWritten(l))
      .map((l) => lineRow(l, true)),
  )
  const regularRow = (itemId: string | null) =>
    monthRows.value.find((r) => r.line!.itemId === itemId) ??
    zeroRows.value.find((r) => r.line!.itemId === itemId)
  /** a line's name in its buttons: the month's own lines by name, an earlier month's with its date */
  const rowName = (r: Row) => (r.current ? r.name : `${r.name} ${mdd(r.date)}`)

  // A yearly income's next month is the one that counts it: the month shown when its date lies in this month's period,
  // else the month incomeAt's `later` names (spec 018 S-4, review 6 finding 3).
  const nextYm = (i: IncomeItem) => incomeNextYm(income.value, i.id, ym.value) ?? ym.value
  const regular = computed(() => [
    {
      id: null as string | null,
      name: salaryName.value,
      rule: salaryRule.value,
      accountId: store.settings.payAccountId || null,
      amount: store.settings.netPay,
      row: regularRow(null),
    },
    ...store.incomes.map((i) => ({
      id: i.id as string | null,
      name: i.name,
      accountId: i.accountId,
      rule: [cycleText(i), i.cycle === 'yearly' ? t('income.next', { ym: ymText(nextYm(i)) }) : '']
        .filter(Boolean)
        .join(' · '),
      amount: i.amount,
      row: regularRow(i.id),
    })),
  ])
  return { ledgerMonths, rows, monthRows, zeroRows, rowName, regular }
}
