import { addYm, monthCtx, monthDatesIn, needsHolidays, ymd, ymOf, ymOfDate } from '@allot/core/calc'
import type { DayShift, ScheduleItem, Settings } from '@allot/core/data/types'
import { scheduleItemsOf } from '@allot/core/schedule-items'
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { holidayList } from '../../lib/holidays-lazy'
import { monthChange } from '../../lib/month'
import { localToday } from '../../lib/now'
import { saveItem, saveSettings, status, store } from '../../lib/store'
import { g } from './text'
import type { MonthAsk } from './useMonthBasis'

const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
export const md = (s: string) => {
  const x = new Date(`${s}T00:00:00`)
  return `${x.getMonth() + 1}/${x.getDate()}(${t(`common.weekday.${WD[x.getDay()]!}` as MessageKey)})`
}
export const SCHEDS = [
  { id: 'payDay', shift: 'payShift', slot: 'pay', name: 'payDay', use: 'payUse', ids: 'g-pay' },
  {
    id: 'transferDay',
    shift: 'transferShift',
    slot: 'transfer',
    name: 'transferDay',
    use: 'transferUse',
    ids: 'g-xfer',
  },
  {
    id: 'billingDay',
    shift: 'billingShift',
    slot: 'billing',
    name: 'billingDay',
    use: 'billingUse',
    ids: 'g-bill',
  },
] as const

export type ScheduleSlot = (typeof SCHEDS)[number]
export type ScheduleShifted = ReturnType<typeof monthDatesIn>
type ItemOn = ReturnType<typeof scheduleItemsOf>[number]
export type OwnScheduleRow = { item: ItemOn['item']; at: ItemOn['at'] | null }

/** 기준 일정: the draft of the three days and the rows' rules; `onAsk` takes a change that is asked first. */
export function useScheduleDraft(onAsk: (a: MonthAsk) => void) {
  type Sched = Pick<
    Settings,
    'payDay' | 'transferDay' | 'billingDay' | 'payShift' | 'transferShift' | 'billingShift'
  >
  const fromStore = (): Sched => {
    const { payDay, transferDay, billingDay, payShift, transferShift, billingShift } =
      store.settings
    return { payDay, transferDay, billingDay, payShift, transferShift, billingShift }
  }
  const d = ref<Sched>(fromStore())
  /** The saved values the draft started from: an edit is a difference from these, not from the store (review 1 R6). */
  const base = ref<Sched>(fromStore())
  const smsg = ref('')
  const busy = ref(false)
  /** The rule picked on a row of the user's own dates and not saved yet (spec 018 S-1), by item id. */
  const own = ref<Record<string, DayShift>>({})
  const ownShift = (item: ScheduleItem): DayShift => own.value[item.id] ?? item.shift ?? 'none'
  function setOwn(id: string, v: DayShift) {
    const saved = store.schedules.find((x) => x.id === id)?.shift ?? 'none'
    if (v === saved) delete own.value[id]
    else own.value[id] = v
  }
  const ownChanged = computed(() =>
    store.schedules.filter(
      (x) => own.value[x.id] !== undefined && own.value[x.id] !== (x.shift ?? 'none'),
    ),
  )
  const daysDirty = computed(() => JSON.stringify(d.value) !== JSON.stringify(base.value))
  const dirty = computed(() => daysDirty.value || ownChanged.value.length > 0)
  // The saved values changed elsewhere (a revert in 변경 내역, another tab): follow them unless the user has edited the draft.
  watch(
    () => JSON.stringify(fromStore()),
    () => {
      if (!daysDirty.value) d.value = fromStore()
      base.value = fromStore()
    },
  )
  // A row's rule that is saved now (in the sheet, by a revert) or whose row is gone is no edit any more.
  watch(
    () => store.schedules.map((x) => `${x.id}:${x.shift ?? 'none'}`).join(),
    () => {
      for (const id of Object.keys(own.value)) {
        const item = store.schedules.find((x) => x.id === id)
        if (!item || (item.shift ?? 'none') === own.value[id]) delete own.value[id]
      }
    },
  )
  const problem = computed(() => {
    const days = [d.value.payDay, d.value.transferDay, d.value.billingDay]
    return days.some((x) => !Number.isInteger(x) || x < 1 || x > 31) ? g('badDays') : ''
  })
  function save() {
    if (problem.value) return (smsg.value = problem.value)
    // Under a pay basis the pay day and its rule are what a month is: such a save is asked first (spec 018 S-4).
    const change = daysDirty.value ? monthChange({ settings: d.value }) : null
    if (change) return onAsk({ ...change, run: write })
    return write()
  }
  async function write() {
    busy.value = true
    smsg.value = ''
    try {
      if (daysDirty.value) {
        await saveSettings({ ...d.value })
        d.value = fromStore()
        base.value = fromStore()
      }
      for (const item of ownChanged.value) {
        await saveItem('schedules', { ...item, shift: own.value[item.id]! })
        delete own.value[item.id]
      }
      smsg.value = g('saved')
    } catch (e) {
      smsg.value = (e as Error).message || status.error
    } finally {
      busy.value = false
    }
  }
  function cancel() {
    d.value = fromStore()
    base.value = fromStore()
    own.value = {}
    smsg.value = ''
  }
  const SHIFTS = computed(() =>
    (['before', 'none', 'after'] as const).map((id) => ({ id, label: g(`shiftShort.${id}`) })),
  )
  const now = localToday()
  const ym = ymOf(now)
  const todayStr = ymd(now)
  const aroundMonth = computed(() =>
    holidayList(store.holidaySets, `${addYm(ym, -2)}-01`, `${addYm(ym, 3)}-01`),
  )
  const drafted = computed<Settings>(() => ({ ...store.settings, ...d.value }))
  function previewOff(need: boolean): ReadonlySet<string> | null {
    if (!need) return new Set()
    const list = aroundMonth.value
    return list ? new Set(list.map((h) => h.date)) : null
  }
  const shifted = computed(() => {
    const off = previewOff(needsHolidays(d.value))
    if (!off) return null
    const ctx = monthCtx(drafted.value, store.cards, off)
    return monthDatesIn(ymOfDate(todayStr, ctx), drafted.value, ctx)
  })
  const shiftFor = (name: string) => g('shiftFor', { name })
  const itemEdit = ref<{ item: ScheduleItem | null } | null>(null)
  /** The editor starts from the row as it shows: with the rule picked on the row, saved or not. */
  const openItem = (item: ScheduleItem | null) => {
    itemEdit.value = { item: item && { ...item, shift: ownShift(item) } }
  }
  const accountName = (id: string | null) =>
    id ? (store.accounts.find((a) => a.id === id)?.name ?? '—') : t('schedule.noAccount')
  const ownItems = computed(() => {
    const items = store.schedules.map((item) => ({ ...item, shift: ownShift(item) }))
    const based =
      monthCtx(drafted.value, store.cards, new Set()).basis !== 'calendar' && needsHolidays(d.value)
    const off = previewOff(needsHolidays({}, items) || based)
    if (!off) return items.map((item) => ({ item, at: null }))
    const ctx = monthCtx(drafted.value, store.cards, off)
    return scheduleItemsOf(items, ymOfDate(todayStr, ctx), ctx)
  })
  const dayModel = (k: 'payDay' | 'transferDay' | 'billingDay') =>
    computed({
      get: () => d.value[k],
      set: (v: number) => {
        d.value[k] = v
      },
    })
  const shiftModel = (k: 'payShift' | 'transferShift' | 'billingShift') =>
    computed<DayShift>({
      get: () => d.value[k],
      set: (v) => {
        d.value[k] = v
      },
    })
  const days = {
    payDay: dayModel('payDay'),
    transferDay: dayModel('transferDay'),
    billingDay: dayModel('billingDay'),
  }
  const shifts = {
    payShift: shiftModel('payShift'),
    transferShift: shiftModel('transferShift'),
    billingShift: shiftModel('billingShift'),
  }
  return {
    smsg,
    busy,
    dirty,
    setOwn,
    save,
    cancel,
    SHIFTS,
    shifted,
    shiftFor,
    itemEdit,
    openItem,
    accountName,
    ownItems,
    days,
    shifts,
  }
}
