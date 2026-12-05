<script setup lang="ts">
// 설정 › 일반 › 기준 일정 (spec 010 S-11, spec 018 S-1/S-4, spec 013 S-22; spec 022: a card of the design). The pay,
// transfer and billing days (1–31) each with its weekend and holiday rule and this month's date, then the user's own
// monthly dates (their rule on the row, 고치기 opens ScheduleItemEditor, 추가). Edited as a copy: 저장 sends the three days
// and the rows whose rule changed, 취소 drops them. Under a pay basis a change of the days is asked first (`ask`).
import { computed, ref, watch } from 'vue'

import type { DayShift, ScheduleItem, Settings } from '../../data/types'
import { t, type MessageKey } from '../../i18n'
import { addYm, monthCtx, monthDatesIn, needsHolidays, ymd, ymOf, ymOfDate } from '../../lib/calc'
import { holidayList } from '../../lib/holidays-lazy'
import { monthChange } from '../../lib/month'
import { localToday } from '../../lib/now'
import { scheduleItemsOf } from '../../lib/schedule-items'
import { saveItem, saveSettings, status, store } from '../../lib/store'
import Button from '../ui/Button.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import Pill from '../ui/Pill.vue'
import Seg from '../ui/Seg.vue'
import ScheduleItemEditor from './ScheduleItemEditor.vue'

const emit = defineEmits<{
  ask: [a: { before: string; after: string; run: () => Promise<unknown> }]
}>()
const g = (k: string, vars?: Record<string, string | number>) =>
  t(`settings.general.${k}` as MessageKey, vars)

type Sched = Pick<
  Settings,
  'payDay' | 'transferDay' | 'billingDay' | 'payShift' | 'transferShift' | 'billingShift'
>
const fromStore = (): Sched => {
  const { payDay, transferDay, billingDay, payShift, transferShift, billingShift } = store.settings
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
  if (change) return emit('ask', { ...change, run: write })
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
const WD = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const md = (s: string) => {
  const x = new Date(`${s}T00:00:00`)
  return `${x.getMonth() + 1}/${x.getDate()}(${t(`common.weekday.${WD[x.getDay()]!}` as MessageKey)})`
}
const SCHEDS = [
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
</script>

<template>
  <form
    class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    :aria-label="g('scheduleForm')"
    novalidate
    data-testid="set-schedule"
    @submit.prevent="save"
  >
    <div
      data-testid="sch"
      class="sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ g('schedule') }}<HelpButton :text="g('scheduleDesc')" />
      </h2>
      <Button
        sm
        icon="plus"
        data-testid="sched-add"
        @click="openItem(null)"
        >{{ t('settings.d22.addSchedule') }}</Button
      >
    </div>
    <ul class="setsched m-0 list-none p-0">
      <li
        class="flex flex-col gap-2.5 border-t border-t-line px-0 py-3.5"
        v-for="s in SCHEDS"
        :key="s.id"
      >
        <div class="ss1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <b class="text-14 font-semibold wrap-anywhere">{{ g(s.name) }}</b
          ><small class="min-w-0 grow text-12 text-ink-3">{{ g(s.use) }}</small>
          <span
            v-if="shifted"
            class="thism text-12 text-ink-3"
            >{{ g('thisMonth') }}
            <b
              class="text-13 text-ink tabular-nums"
              :class="{ 'text-brand!': shifted[s.slot].shifted }"
              >{{ md(shifted[s.slot].date) }}</b
            ><template v-if="shifted[s.slot].unresolved"> {{ g('noBizDay') }}</template
            ><template v-else-if="shifted[s.slot].shifted">
              · {{ g(shifted[s.slot].shifted === 'before' ? 'moveBefore' : 'moveAfter') }}</template
            ></span
          >
          <span
            v-else
            class="thism text-12 text-ink-3"
            >{{ g('loadingHolidays') }}</span
          >
        </div>
        <div class="flex flex-wrap items-center gap-2.5 text-13 text-ink-2">
          <span>{{ g('monthly') }}</span>
          <span
            class="dayin flex h-10 w-24 items-center rounded-[10px] border border-line bg-field pr-2.5 focus-within:border-brand focus-within:shadow-[0_0_0_3px_var(--brand-bg)]"
            ><input
              class="h-full min-w-0 flex-1 border-0 bg-transparent pt-0 pr-1.5 pb-0 pl-2.5 text-right text-ink tabular-nums outline-none"
              :id="s.ids"
              v-model.number="days[s.id].value"
              type="number"
              min="1"
              max="31"
              :aria-label="g(s.name)"
            /><span class="text-13 text-ink-3">{{ g('dayUnit') }}</span></span
          >
          <span
            class="shift ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 max-[760px]:ml-0"
            ><span>{{ g('shiftLabel') }}</span
            ><Seg
              v-model="shifts[s.shift].value"
              :items="SHIFTS"
              :label="shiftFor(g(s.name))"
          /></span>
        </div>
      </li>
      <li
        v-for="x in ownItems"
        :key="x.item.id"
        class="own flex flex-row flex-wrap items-center justify-between gap-2.5 border-t border-t-line px-0 py-3.5"
        :data-dir="x.item.direction"
      >
        <div class="ss1 flex min-w-0 [flex:1_1_240px] flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <b class="text-14 font-semibold wrap-anywhere">{{ x.item.name }}</b
          ><Pill :tone="x.item.direction === 'in' ? 'in' : 'spend'">{{
            t(`schedule.kind.${x.item.direction}`)
          }}</Pill>
          <small class="min-w-0 grow text-12 text-ink-3"
            >{{ t('schedule.monthlyN', { n: x.item.day }) }} · {{ accountName(x.item.accountId)
            }}<template v-if="x.item.note"> · {{ x.item.note }}</template></small
          >
          <span
            v-if="x.at"
            class="thism text-12 text-ink-3"
            >{{ g('thisMonth') }}
            <b
              class="text-13 text-ink tabular-nums"
              :class="{ 'text-brand!': x.at.shifted }"
              >{{ md(x.at.date) }}</b
            ><template v-if="x.at.unresolved"> {{ g('noBizDay') }}</template
            ><template v-else-if="x.at.shifted">
              · {{ g(x.at.shifted === 'before' ? 'moveBefore' : 'moveAfter') }}</template
            ></span
          >
          <span
            v-else
            class="thism text-12 text-ink-3"
            >{{ g('loadingHolidays') }}</span
          >
        </div>
        <div class="flex flex-wrap items-center gap-2.5 text-13 text-ink-2">
          <span
            class="shift ml-auto flex flex-wrap items-center gap-x-2.5 gap-y-1.5 max-[760px]:ml-0"
            ><span>{{ g('shiftLabel') }}</span
            ><Seg
              :model-value="x.item.shift ?? 'none'"
              :items="SHIFTS"
              :label="shiftFor(x.item.name)"
              @update:model-value="setOwn(x.item.id, $event)"
          /></span>
          <IconButton
            icon="pencil"
            :label="t('schedule.editLabel', { name: x.item.name })"
            @click="openItem(x.item)"
          />
        </div>
      </li>
    </ul>
    <div class="flex flex-wrap items-center gap-2 border-t border-t-line pt-3">
      <span class="min-w-0 grow text-12 text-ink-3">{{ g('logged') }}</span
      ><span
        v-if="smsg"
        class="text-12 text-ink-3"
        :class="{ 'text-warn-ink!': smsg !== g('saved') }"
        role="status"
        >{{ smsg }}</span
      >
      <Button
        sm
        kind="ghost"
        :disabled="!dirty"
        @click="cancel"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        type="submit"
        :disabled="busy || !dirty"
        data-testid="sched-save"
        >{{ t('common.save') }}</Button
      >
    </div>
  </form>
  <!-- outside the form: Enter in the editor's fields must not send the days -->
  <ScheduleItemEditor
    v-if="itemEdit"
    :initial="itemEdit.item"
    @close="itemEdit = null"
  />
</template>
