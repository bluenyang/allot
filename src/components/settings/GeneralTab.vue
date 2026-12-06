<script setup lang="ts">
import { DEFAULT_TIMEZONE, monthCtx, upcomingPayments, ymOf, type MonthCtx } from '@allot/core/calc'
import type {
  ForeignCurrency,
  MonthBasis,
  MonthNaming,
  Preferences,
  Settings,
} from '@allot/core/data/types'
// 설정 › 일반 (spec 010 S-11, spec 022 R-4: the design's cards). Every section of the screen before, each its own card:
// 화면 (language with "browser", time zone), 표시 형식 (date, unit, negative, with the live preview of the coming
// payments), 통화 (KRW fixed, USD and the listed currencies with rate, buffer, auto or manual, uses; 지금 갱신, add,
// edit, delete), 기준 일정 (ScheduleCard), 달의 기준 (basis, card, naming, this month's line; a pick is asked first) and
// 공휴일 (HolidayCard). Display choices save the moment they are made (one after the other, the session noted when the
// save starts, spec 010 A-20/A-21).
import { computed, ref } from 'vue'

import { applyPreference, lang, t, te, type Lang, type MessageKey } from '../../i18n'
import { api } from '../../lib/api'
import { currencyUses, rateNum } from '../../lib/currency'
import { dateText, money, moneyClass } from '../../lib/format'
import { monthLine } from '../../lib/month'
import { localToday } from '../../lib/now'
import { inPreferencesQueue } from '../../lib/preferences-queue'
import { runSteps } from '../../lib/session-guard'
import {
  pricedSettings,
  saveSettings,
  savePreferences,
  sessionScope,
  status,
  store,
} from '../../lib/store'
import { supportedZones, zoneOptions } from '../../lib/timezones'
import { showToast } from '../../lib/toast'
import Button from '../ui/Button.vue'
import Combobox from '../ui/Combobox.vue'
import Dropdown from '../ui/Dropdown.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconButton from '../ui/IconButton.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import FxDialog, { type FxRow } from './FxDialog.vue'
import HolidayCard from './HolidayCard.vue'
import MonthAskDialog from './MonthAskDialog.vue'
import ScheduleCard from './ScheduleCard.vue'

const g = (k: string, vars?: Record<string, string | number>) =>
  t(`settings.general.${k}` as MessageKey, vars)
const c = (k: string, vars?: Record<string, string | number>) =>
  t(`currency.${k}` as MessageKey, vars)

// ── 화면: language and time zone save at once ──
/** The saves of this screen go one after the other, with the theme's too (src/lib/preferences-queue.ts): a pick made while one is on its way waits, then is merged onto what the server last answered (spec 010 A-21). */
function saveNow(patch: Partial<Preferences>, after?: () => void, done = g('themeApplied')) {
  const scope = sessionScope()
  const run = async () => {
    try {
      const ran = await runSteps(scope, [
        () => savePreferences({ ...store.preferences, ...patch }), // read now, after the earlier save has finished
        async () => {
          after?.()
        },
      ])
      if (ran) showToast(done)
    } catch (e) {
      if (scope.alive()) showToast((e as Error).message, { error: true })
    }
  }
  return inPreferencesQueue(run)
}
type LangChoice = 'browser' | 'ko' | 'en'
const langChoice = computed<LangChoice>({
  get: () => store.preferences.language ?? 'browser',
  set: (v) => {
    const next = v === 'ko' || v === 'en' ? (v as Lang) : null
    void saveNow({ language: next }, () => applyPreference(next), g('languageSaved'))
  },
})
const LANGS = computed(
  () =>
    [
      ['browser', g('languageBrowser')],
      ['ko', g('langKo')],
      ['en', g('langEn')],
    ] as const,
)
const tz = computed<string>({
  get: () => store.preferences.timezone ?? DEFAULT_TIMEZONE,
  set: (v) => {
    void saveNow({ timezone: v }, undefined, t('schedule.tzSaved'))
  },
})
const tzOptions = computed(() =>
  zoneOptions(store.preferences.timezone, supportedZones()).map((o) => [o.value, o.label] as const),
)

// ── 표시 형식: a choice saves ──
const DATES = [
  { id: 'iso' as const, label: '2026-11-14' },
  { id: 'dot' as const, label: '2026. 11. 14.' },
  { id: 'us' as const, label: '11/14/2026' },
]
const unitName = (id: string) => g(`units.${id}`)
const UNITS = computed(() =>
  (['won', 'thousand', 'man'] as const).map((id) => ({ id, label: unitName(id) })),
)
const NEGS = computed(() => [
  { id: 'minus' as const, label: '−15,000' },
  { id: 'paren' as const, label: '(15,000)' },
  { id: 'red' as const, label: g('red') },
])
const pickFormat = (patch: Partial<Preferences>) => saveNow(patch, undefined, g('formatSaved'))
const dateFormat = computed({
  get: () => store.preferences.dateFormat,
  set: (v: Preferences['dateFormat']) => {
    void pickFormat({ dateFormat: v })
  },
})
const amountUnit = computed({
  get: () => store.preferences.amountUnit,
  set: (v: Preferences['amountUnit']) => {
    void pickFormat({ amountUnit: v })
  },
})
const negative = computed({
  get: () => store.preferences.negative,
  set: (v: Preferences['negative']) => {
    void pickFormat({ negative: v })
  },
})
const fmt = computed(() => ({
  amountUnit: store.preferences.amountUnit,
  negative: store.preferences.negative,
  dateFormat: store.preferences.dateFormat,
}))
// the next 31 days from today, under the name of today's calendar month: dates, not a month of the month basis
const now = localToday()
const preview = computed(() =>
  upcomingPayments(store.subscriptions, store.planChanges, pricedSettings(), now, 31).slice(0, 4),
)
const previewTotal = computed(() => preview.value.reduce((a, p) => a + p.krw, 0))
const monthName = computed(() =>
  new Date(2000, Number(ymOf(now).slice(5)) - 1, 1).toLocaleString(
    lang.value === 'en' ? 'en-US' : 'ko-KR',
    { month: 'long' },
  ),
)

// ── 통화 (spec 013 S-23, A-35, A-39) ──
const fxRows = computed<FxRow[]>(() => [
  {
    id: null,
    code: 'USD',
    rate: store.settings.fxRate,
    buffer: store.settings.fxBuffer,
    auto: !!store.settings.fxAuto,
    autoAt: store.settings.fxAutoAt,
    autoError: store.settings.fxAutoError,
  },
  ...store.currencies.map((x) => ({
    id: x.id,
    code: x.code,
    rate: x.rate,
    buffer: x.buffer,
    auto: x.auto,
    autoAt: x.autoAt,
    autoError: x.autoError,
  })),
])
function curName(code: string) {
  try {
    return (
      new Intl.DisplayNames([lang.value === 'en' ? 'en' : 'ko'], { type: 'currency' }).of(code) ??
      code
    )
  } catch {
    return code
  }
}
function usesText(code: string) {
  const u = currencyUses(code, store.subscriptions, store.planChanges, store.spendings)
  if (!u.subs && !u.spendings) return g('fxNoUses')
  if (!u.spendings) return c('usesSubs', { n: u.subs })
  if (!u.subs) return c('usesSpendings', { n: u.spendings })
  return c('uses', u)
}
const atText = (iso: string) =>
  new Date(iso).toLocaleString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: store.preferences.timezone || undefined,
  })
function whyText(e: string) {
  const http = /^http_(\d+)$/.exec(e)
  if (http) return c('why.http', { status: http[1]! })
  return te(`currency.why.${e}`) ? c(`why.${e}`) : e
}
function modeText(r: FxRow) {
  if (!r.auto) return c('manual')
  if (r.autoError) return c('autoFailed')
  return r.autoAt ? c('autoAt', { at: atText(r.autoAt) }) : c('autoNever')
}
const rateText = (r: FxRow) => c('rate', { rate: rateNum(r.rate), code: r.code })
const fxOpen = ref<{ row: FxRow | null } | null>(null)
const anyAuto = computed(() => fxRows.value.some((r) => r.auto))
const refreshing = ref(false)
// "지금 갱신": the signed-in user's automatic rates now (POST /api/currencies/refresh); the store takes the answer.
async function refreshFx() {
  const scope = sessionScope()
  refreshing.value = true
  try {
    const r = await api<{ settings: Settings; currencies: ForeignCurrency[]; off: boolean }>(
      'POST',
      '/api/currencies/refresh',
    )
    scope.ifCurrent(() => {
      store.settings = r.settings
      store.currencies = r.currencies
      showToast(r.off ? c('refreshOff') : c('refreshed'), r.off ? { error: true } : undefined)
    })
  } catch (e) {
    if (scope.alive()) showToast((e as Error).message || status.error, { error: true })
  } finally {
    refreshing.value = false
  }
}

// ── 달의 기준 (spec 018 S-3, S-4): a pick is asked first (the month names stay, their dates change), then saved ──
const BASES = computed(() =>
  (['calendar', 'card', 'pay'] as const).map((id) => ({ id, label: g(`monthBases.${id}`) })),
)
const NAMINGS = computed(() =>
  (['auto', 'start', 'end'] as const).map((id) => ({ id, label: g(`monthNamings.${id}`) })),
)
const mbBasis = computed<MonthBasis>({
  get: () => store.settings.monthBasis ?? 'calendar',
  set: (v) => pickBasis(v),
})
const mbNaming = computed<MonthNaming>({
  get: () => store.settings.monthNaming ?? 'auto',
  set: (v) => askMonth({ monthNaming: v }),
})
const mbCard = computed(
  () => store.cards.find((x) => x.id === store.settings.monthBasisCardId) ?? null,
)
const mbCardId = computed<string>({
  get: () => mbCard.value?.id ?? '',
  set: (id) => askMonth({ monthBasisCardId: id || null }),
})
const mbCardOpts = computed(() => [
  ['', g('monthCardNone')] as const,
  ...store.cards.map(
    (x) =>
      [
        x.id,
        `${x.name}${x.last4 ? ` ${x.last4}` : ''} · ${x.usageFrom ? g('monthCardFrom', { n: x.usageFrom }) : g('monthCardNoUsage')}`,
      ] as const,
  ),
])
const mbCardNote = computed(() =>
  !store.cards.length
    ? g('monthNoCards')
    : !mbCard.value
      ? g('monthPickCard')
      : mbCard.value.usageFrom == null
        ? g('monthCardEqual')
        : '',
)
const basisWith = (s: Settings): MonthCtx => monthCtx(s, store.cards, store.off ?? new Set())
const mbNow = computed(() => monthLine(basisWith(store.settings)))
const mbAuto = computed(() => {
  const ctx = basisWith({ ...store.settings, monthNaming: 'auto' })
  return ctx.basis === 'calendar'
    ? ''
    : g('monthNamingAuto', { day: ctx.day, which: g(`monthNamings.${ctx.naming}`) })
})
const mbAsk = ref<{ before: string; after: string; run: () => Promise<unknown> } | null>(null)
function askMonth(patch: Partial<Settings>) {
  mbAsk.value = {
    before: mbNow.value,
    after: monthLine(basisWith({ ...store.settings, ...patch })),
    run: async () => {
      const scope = sessionScope()
      try {
        await saveSettings(patch)
        if (scope.alive()) showToast(g('monthSaved'))
      } catch (e) {
        if (scope.alive()) showToast((e as Error).message || status.error, { error: true })
      }
    },
  }
}
function pickBasis(v: MonthBasis) {
  const patch: Partial<Settings> = { monthBasis: v }
  // a card basis starts with a card: the saved one, else the first card with a usage period, else the first card
  if (v === 'card' && !mbCard.value)
    patch.monthBasisCardId =
      (store.cards.find((x) => x.usageFrom != null) ?? store.cards[0])?.id ?? null
  askMonth(patch)
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="set-display"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ g('sectionDisplay') }}<HelpButton :text="t('settings.d22.displayHint')" />
        </h2>
      </div>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-3.5 max-[760px]:grid-cols-[1fr]">
        <Field
          v-slot="{ id, lid }"
          :label="g('language')"
          :hint="g('languageDesc')"
          as-button
        >
          <Dropdown
            :id="id"
            v-model="langChoice"
            :options="LANGS"
            :title="g('language')"
            full
            :labelledby="lid"
            data-testid="set-lang"
          />
        </Field>
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-1.5"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-12 font-semibold text-label"
            >{{ g('timezone') }}</span
          >
          <Combobox
            v-model="tz"
            :options="tzOptions"
            :title="g('timezone')"
            data-testid="set-tz"
          />
          <span class="text-12 text-ink-3">{{ t('schedule.tzHint') }}</span>
        </div>
      </div>
    </section>

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="set-format"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ g('sectionFormat') }}<HelpButton :text="t('settings.d22.formatHint')" />
        </h2>
      </div>
      <div
        class="grid grid-cols-[minmax(0,_1fr)_minmax(0,_1fr)] items-start gap-4 max-[760px]:grid-cols-[1fr]"
      >
        <div class="flex min-w-0 flex-col gap-3.5">
          <div
            data-testid="field"
            class="fld flex min-w-0 flex-col gap-1.5"
          >
            <span
              data-testid="field-label"
              id="g-date"
              class="m-0 block text-12 font-semibold text-label"
              >{{ g('dateFormat') }}</span
            ><Seg
              v-model="dateFormat"
              class="flex-wrap! font-['IBM_Plex_Mono',_monospace]"
              :items="DATES"
              labelledby="g-date"
            /><span class="text-12 text-ink-3">{{ g('dateFormatDesc') }}</span>
          </div>
          <div
            data-testid="field"
            class="fld flex min-w-0 flex-col gap-1.5"
          >
            <span
              data-testid="field-label"
              id="g-unit"
              class="m-0 block text-12 font-semibold text-label"
              >{{ g('amountUnit') }}</span
            ><Seg
              class="flex-wrap!"
              v-model="amountUnit"
              :items="UNITS"
              labelledby="g-unit"
            /><span class="text-12 text-ink-3">{{ g('amountUnitDesc') }}</span>
          </div>
          <div
            data-testid="field"
            class="fld flex min-w-0 flex-col gap-1.5"
          >
            <span
              data-testid="field-label"
              id="g-neg"
              class="m-0 block text-12 font-semibold text-label"
              >{{ g('negative') }}</span
            ><Seg
              class="flex-wrap!"
              v-model="negative"
              :items="NEGS"
              labelledby="g-neg"
            /><span class="text-12 text-ink-3">{{ g('negativeDesc') }}</span>
          </div>
        </div>
        <div
          class="min-w-0 overflow-hidden rounded-[10px] border border-line"
          role="group"
          :aria-label="g('preview')"
        >
          <div class="flex flex-wrap items-baseline justify-between gap-1.5 px-3.5 pt-3 pb-2">
            <b class="text-13">{{ g('previewTitle2') }}</b
            ><span class="text-12 text-ink-3">{{
              g('previewUnit2', { month: monthName, unit: unitName(store.preferences.amountUnit) })
            }}</span>
          </div>
          <table class="tbl w-full border-collapse text-13">
            <thead>
              <tr>
                <th
                  class="border-b border-b-line px-3.5! py-2! text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  scope="col"
                >
                  {{ g('colDate') }}
                </th>
                <th
                  class="border-b border-b-line px-3.5! py-2! text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  scope="col"
                >
                  {{ g('colWhat') }}
                </th>
                <th
                  scope="col"
                  class="r border-b border-b-line px-3.5! py-2! text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ g('colAmount') }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="p in preview"
                :key="p.sub.id + p.date.getTime()"
              >
                <td
                  class="border-b border-b-pale px-3.5! py-2! align-middle font-['IBM_Plex_Mono',_monospace] text-12 whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ dateText(p.date, fmt) }}
                </td>
                <td
                  class="border-b border-b-pale px-3.5! py-2! align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  <b>{{ p.sub.name }}</b> <small class="text-12 text-ink-3">{{ p.sub.plan }}</small>
                </td>
                <td
                  class="r border-b border-b-pale px-3.5! py-2! text-right align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  :class="moneyClass(-p.krw, fmt)"
                >
                  {{ money(-p.krw, fmt) }}
                </td>
              </tr>
              <tr v-if="!preview.length">
                <td
                  colspan="3"
                  class="border-b border-b-pale px-3.5! py-2! align-middle text-12 text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ g('noPayments') }}
                </td>
              </tr>
              <tr>
                <td
                  class="px-3.5! py-2! align-middle font-bold [border-bottom:0] first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  colspan="2"
                >
                  {{ g('total') }}
                </td>
                <td
                  class="r px-3.5! py-2! text-right align-middle font-bold tabular-nums [border-bottom:0] first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  :class="moneyClass(-previewTotal, fmt)"
                >
                  {{ money(-previewTotal, fmt) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="set-currency"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2 class="m-0 text-15 font-bold">
          {{ g('sectionCurrency')
          }}<HelpButton :text="`${g('sectionCurrencyDesc')}\n${g('fxHint')}`" />
        </h2>
        <span class="flex flex-wrap items-center gap-1.5"
          ><Button
            v-if="anyAuto"
            sm
            kind="ghost"
            icon="refresh"
            :disabled="refreshing"
            @click="refreshFx"
            >{{ refreshing ? c('refreshing') : c('refresh') }}</Button
          >
          <Button
            sm
            icon="plus"
            data-testid="fx-add"
            @click="fxOpen = { row: null }"
            >{{ t('settings.d22.addFx') }}</Button
          ></span
        >
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          id="g-cur"
          class="m-0 block text-12 font-semibold text-label"
          >{{ g('baseCurrency') }}</span
        ><ReadValue aria-labelledby="g-cur">{{ c('baseFixed') }}</ReadValue
        ><span class="text-12 text-ink-3">{{ c('baseNote') }}</span>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-12 font-semibold text-label"
          >{{ g('otherCurrencies') }}</span
        >
        <ul
          class="m-0 flex list-none flex-col p-0"
          :aria-label="g('otherCurrencies')"
        >
          <li
            class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
            v-for="r in fxRows"
            :key="r.id ?? 'USD'"
            :data-fx="r.code"
          >
            <span
              class="inline-flex min-w-11 flex-none justify-center rounded-full bg-brand-soft px-1.75 py-0.5 font-['IBM_Plex_Mono',_monospace] text-12 font-semibold text-brand"
              >{{ r.code }}</span
            >
            <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
              ><b
                class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
                >{{ r.code === 'USD' ? g('usd') : curName(r.code) }}</b
              ><small class="text-12 wrap-anywhere text-ink-3"
                >{{ usesText(r.code) }} · {{ g('fxBuffer', { n: r.buffer }) }}</small
              ></span
            >
            <span
              class="r flex min-w-0 [flex:0_1_auto] flex-col items-end gap-0.5 text-right max-[760px]:items-start max-[760px]:text-left"
              ><b
                class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep tabular-nums"
                >{{ rateText(r) }}</b
              ><small
                class="text-12 wrap-anywhere text-ink-3"
                :class="{ 'text-warn-ink!': r.auto && r.autoError }"
                >{{ modeText(r) }}</small
              ></span
            >
            <IconButton
              icon="pencil"
              :label="c('editLabel', { code: r.code })"
              @click="fxOpen = { row: r }"
            />
            <small
              v-if="r.auto && r.autoError"
              class="[flex-basis:100%] text-12 text-warn-ink"
              role="status"
              >{{ c('autoFailedWhy', { why: whyText(r.autoError) }) }}</small
            >
          </li>
        </ul>
      </div>
    </section>

    <ScheduleCard @ask="(a) => (mbAsk = a)" />

    <section
      class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      aria-labelledby="g-month"
      data-testid="month-basis"
    >
      <div
        data-testid="sch"
        class="sch flex flex-wrap items-baseline justify-between gap-2"
      >
        <h2
          class="m-0 text-15 font-bold"
          id="g-month"
        >
          {{ g('monthBasis') }}<HelpButton :text="g('monthBasisDesc')" />
        </h2>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          id="g-mbasis"
          class="m-0 block text-12 font-semibold text-label"
          >{{ g('monthBasis') }}</span
        ><Seg
          v-model="mbBasis"
          :items="BASES"
          labelledby="g-mbasis"
        /><span class="text-12 text-ink-3">{{ g(`monthBasisHint.${mbBasis}`) }}</span>
      </div>
      <Field
        v-if="mbBasis === 'card'"
        v-slot="{ id, lid }"
        :label="g('monthCard')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="mbCardId"
          :options="mbCardOpts"
          :title="g('monthCard')"
          full
          :labelledby="lid"
          data-testid="month-card"
        />
        <span
          v-if="mbCardNote"
          class="text-12 text-ink-3"
          data-testid="month-card-note"
          >{{ mbCardNote }}</span
        >
      </Field>
      <div
        data-testid="field"
        v-if="mbBasis !== 'calendar'"
        class="fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          id="g-mname"
          class="m-0 block text-12 font-semibold text-label"
          >{{ g('monthNaming') }}</span
        ><Seg
          v-model="mbNaming"
          :items="NAMINGS"
          labelledby="g-mname"
        />
        <span class="text-12 text-ink-3">{{ g('monthNamingHint') }}</span
        ><span
          v-if="mbAuto"
          class="text-12 text-ink-3"
          data-testid="month-naming-auto"
          >{{ mbAuto }}</span
        >
      </div>
      <ReadValue
        class="tabular-nums"
        data-testid="month-preview"
        >{{ g('monthPreview', { month: mbNow }) }}</ReadValue
      >
    </section>

    <HolidayCard />

    <FxDialog
      v-if="fxOpen"
      :row="fxOpen.row"
      @close="fxOpen = null"
    />
    <!-- 달의 기준, and the pay day or its rule under a pay basis: asked before it is saved (spec 018 S-4) -->
    <MonthAskDialog
      v-if="mbAsk"
      :ask="mbAsk"
      @close="mbAsk = null"
    />
  </div>
</template>
