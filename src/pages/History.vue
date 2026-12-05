<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import Button from '../components/ui/Button.vue'
import ChangeTable from '../components/ui/ChangeTable.vue'
import Chips from '../components/ui/Chips.vue'
import DateField from '../components/ui/DateField.vue'
import Dialog from '../components/ui/Dialog.vue'
import DiffLine from '../components/ui/DiffLine.vue'
import Dropdown from '../components/ui/Dropdown.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import IconButton from '../components/ui/IconButton.vue'
import Note from '../components/ui/Note.vue'
import PageHead from '../components/ui/PageHead.vue'
import Pill from '../components/ui/Pill.vue'
import SearchField from '../components/ui/SearchField.vue'
import Seg from '../components/ui/Seg.vue'
import { lang, t, type MessageKey } from '../i18n'
import { ApiError, api } from '../lib/api'
import { DEFAULT_TIMEZONE, isTimeZone, ymd } from '../lib/calc'
import {
  AREA_IDS,
  AMOUNT_FIELDS,
  areasOf,
  changePair,
  inArea,
  matchesQuery,
  type AreaId,
} from '../lib/change-view'
import { downloadCsv, type CsvCell } from '../lib/csv'
import { fmtDate } from '../lib/display'
// 변경 내역 (spec 005 S-3, spec 010 S-9, spec 013 S-18/S-22; spec 022 R-4: the design canvas's layout). One save = one change
// set, newest first: 언제 (the day with its weekday and the time, in the user's time zone) · 무엇 (what was done and to
// what, its area) · 바뀐 것 (the one before → after when there is one; else how much changed) · 누가 · 되돌리기, with a
// button that opens every changed field before and after. Filters: the area chips (the design's), a search over names
// and amounts, who (전체 / 직접 / AI 키), the item kind and the period; the period goes to the server (`since`/`until`), the
// others and the search work on the sets loaded so far (더 보기 loads more), and so does the CSV.
// A set is reverted like a commit, after the confirm dialog: the opposite change is saved as a new set (a revert can be
// reverted again). The server refuses when a row changed since (409) or a rule would break (400); the dialog shows the
// reason and stays open. On a phone: one card per set.
import { vEll } from '../lib/ell'
import { weekdayShort } from '../lib/format'
import { byActor, type ActorFilter } from '../lib/history-actor'
import {
  dayIn,
  PERIOD_KINDS,
  periodBounds,
  periodQuery,
  type PeriodKind,
} from '../lib/history-period'
import { localToday } from '../lib/now'
import { fieldName, incomeOf, tableName, worded } from '../lib/proposals'
import { loadState, store, subName } from '../lib/store'
import { showToast } from '../lib/toast'

interface Change {
  id: number
  tableName: string
  rowKey: Record<string, string>
  op: 'insert' | 'update' | 'delete'
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
interface ChangeSet {
  id: string
  at: string
  /** system: the server's daily rate refresh (spec 013 S-23) */
  actorKind: 'user' | 'api_key' | 'system' | 'oauth_app'
  /** The AI key's name when an AI key made the set (spec 009). */
  actorLabel: string | null
  method: string
  path: string
  revertOf: string | null
  revertedBy: string | null
  changes: Change[]
}

const OP = { insert: 'insert', update: 'update', delete: 'delete' } as const
/** What the opposite change was, for a set that reverts another. */
const WAS = { insert: 'delete', delete: 'insert', update: 'update' } as const
const HIDDEN = new Set(['userId', 'seq', 'id'])
const today = ymd(localToday())

const sets = ref<ChangeSet[]>([])
const open = ref<Set<string>>(new Set())
const busy = ref(false)
const more = ref(true)
const error = ref('')
const PAGE = 30

// phone: one card per set (the design's MHistory)
const phoneMq = window.matchMedia('(max-width: 760px)')
const phone = ref(phoneMq.matches)
const onMq = () => {
  phone.value = phoneMq.matches
}
phoneMq.addEventListener('change', onMq)
onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

// ---------- period (server side) ----------
const period = ref<PeriodKind>('all')
const pFrom = ref('')
const pTo = ref('')
const periodOpts = computed(() =>
  PERIOD_KINDS.map((id) => [id, t(`history.periodOpt.${id}` as MessageKey)] as const),
)
watch([period, pFrom, pTo], () => {
  void load()
})

// Only the answer to the latest request is shown (a period changed twice quickly answers out of order).
let seq = 0
async function load(reset = true) {
  const mine = ++seq
  busy.value = true
  error.value = ''
  try {
    const last = sets.value.at(-1)
    const before =
      !reset && last
        ? `&before=${encodeURIComponent(last.at)}&beforeId=${encodeURIComponent(last.id)}`
        : ''
    const range = periodQuery(
      periodBounds(period.value, new Date(), pFrom.value, pTo.value, store.preferences.timezone),
    )
    const page = await api<ChangeSet[]>('GET', `/api/changes?limit=${PAGE}${range}${before}`)
    if (mine !== seq) return
    sets.value = reset ? page : [...sets.value, ...page]
    more.value = page.length === PAGE
  } catch (e) {
    if (mine === seq) error.value = e instanceof ApiError ? e.message : t('history.loadFailed')
  } finally {
    if (mine === seq) busy.value = false
  }
}
onMounted(() => load())
onActivated(() => load())

// ---------- names ----------
const locale = () => (lang.value === 'en' ? 'en-US' : 'ko-KR')
const zone = () => {
  const tz = store.preferences.timezone
  return tz && isTimeZone(tz) ? tz : DEFAULT_TIMEZONE
}
const timeOf = (at: string) =>
  new Date(at).toLocaleTimeString(locale(), { timeStyle: 'short', timeZone: zone() })
/** The day `YYYY-MM-DD` in the user's zone as a local midnight Date, for the date and weekday words. */
const dayDate = (at: string) => {
  const [y, m, d] = dayIn(new Date(at), store.preferences.timezone).split('-').map(Number)
  return new Date(y!, m! - 1, d!)
}
const dayOf = (at: string) => {
  const d = dayDate(at)
  return `${fmtDate(d)} (${weekdayShort(d)})`
}
/** A row's name in the loaded history (a deleted subscription, income, card or account), else null. */
const nameIn = (table: string, id: string) => {
  for (const set of sets.value)
    for (const ch of set.changes) {
      const r = ch.tableName === table && ch.rowKey.id === id ? (ch.after ?? ch.before) : null
      if (typeof r?.name === 'string') return r.name
    }
  return null
}
/** A subscription's name, also when it has been deleted since (taken from the loaded history). */
const subLabel = (id: string) =>
  store.subscriptions.some((x) => x.id === id)
    ? subName(id)
    : (nameIn('subscription', id) ?? t('history.deletedSub'))
const targetName = (id: string) => store.targets.find((x) => x.id === id)?.name ?? id
const phaseName = (id: string) => {
  const p = store.phases.find((x) => x.id === id)
  return p ? `${p.label} ${p.name}` : id
}
/** The income a money-received row is for: a deleted one by its name in the loaded history (review 4 F-1). */
const incomeLabel = (id: unknown) =>
  typeof id === 'string' && !store.incomes.some((x) => x.id === id)
    ? (nameIn('income_item', id) ?? incomeOf(id))
    : incomeOf(id)
const label = (c: Change) => {
  const r = c.after ?? c.before ?? {}
  if (c.tableName === 'plan_change' && typeof r.subId === 'string') return subLabel(r.subId)
  if (c.tableName === 'phase_amount')
    return `${phaseName(String(r.phaseId))} · ${targetName(String(r.targetId))}`
  // a month adjustment: its target and month (spec 013 S-14, review rc2-1 F-3)
  if (c.tableName === 'month_adjust') return `${targetName(String(r.targetId))} · ${String(r.ym)}`
  // money received (spec 014 S-3): the income it is for and its month (review 3 F-1)
  if (c.tableName === 'income_receipt') return `${incomeLabel(r.itemId)} · ${String(r.ym)}`
  const name = r.name ?? r.text ?? r.title ?? r.label ?? r.note
  return typeof name === 'string' && name ? name : Object.values(c.rowKey).join(' · ')
}
const opWord = (c: Change) => `${tableName(c.tableName)} ${t(`history.op.${OP[c.op]}`)}`
// Single-row tables (settings, preferences) have no name: no trailing separator (spec 007 V-9 b).
const title = (c: Change) => {
  const l = label(c)
  return `${opWord(c)}${l ? ` · ${l}` : ''}`
}
/** The row's two parts: what was done, and to what. A revert names the change it undoes. */
const parts = (s: ChangeSet) => {
  const first = s.changes[0]
  if (!first) return { op: t('history.noChange'), target: '' }
  const op = s.revertOf
    ? t('history.revertOp', {
        op: `${tableName(first.tableName)} ${t(`history.op.${WAS[first.op]}`)}`,
      })
    : opWord(first)
  const l = label(first)
  return {
    op,
    target: s.changes.length > 1 ? t('history.andMore', { head: l, n: s.changes.length - 1 }) : l,
  }
}
const summary = (s: ChangeSet) => {
  const p = parts(s)
  return p.target ? `${p.op} · ${p.target}` : p.op
}
/** Fields that differ (update), or every visible field (insert / delete). */
const fields = (c: Change) => {
  const keys = new Set(
    [...Object.keys(c.before ?? {}), ...Object.keys(c.after ?? {})].filter((k) => !HIDDEN.has(k)),
  )
  return [...keys]
    .map((k) => ({ k, b: c.before?.[k], a: c.after?.[k] }))
    .filter((f) => c.op !== 'update' || JSON.stringify(f.b) !== JSON.stringify(f.a))
}
const show = (v: unknown) =>
  v === null || v === undefined || v === ''
    ? '—'
    : typeof v === 'object'
      ? JSON.stringify(v)
      : String(v)
/** A card's or an account's name, also when it has been deleted since (taken from the loaded history); else its id. */
const linkName = (table: 'card' | 'bank_account', id: string) =>
  (table === 'card' ? store.cards : store.accounts).find((x) => x.id === id)?.name ??
  nameIn(table, id) ??
  id
/**
 * A field's value: an allocation target by its name (a month adjustment's or a phase amount's target; review rc2-1 F-3),
 * a card or an account by its name (spec 018 S-8), else as stored.
 */
const valueOf = (k: string, v: unknown, table?: string) =>
  table === 'income_receipt' && k === 'itemId'
    ? incomeLabel(v) // the income's name; null = the salary (review 3 F-1)
    : k === 'targetId' && typeof v === 'string'
      ? targetName(v)
      : k === 'amountMode' && (v === 'amount' || v === 'outgo' || v === 'remainder')
        ? t(`flow.mode.${v}`)
        : (k === 'sendsCardBills' || k === 'sendsTransfers') && typeof v === 'boolean'
          ? t(v ? 'flow.along.yes' : 'flow.along.no')
          : (k === 'cardId' || k === 'monthBasisCardId') && typeof v === 'string' && v
            ? linkName('card', v)
            : (k === 'accountId' || k === 'fromAccountId' || k === 'toAccountId') &&
                typeof v === 'string' &&
                v
              ? linkName('bank_account', v)
              : show(v)
/** A money field reads with its sign (the line's from → to); other fields as the detail shows them. */
const lineValue = (k: string, v: unknown, row: Record<string, unknown> | null, table: string) =>
  (AMOUNT_FIELDS as readonly string[]).includes(k) && typeof v === 'number'
    ? worded(k, v, row, table)
    : valueOf(k, v, table)
const isAi = (s: ChangeSet) => s.actorKind === 'api_key' || s.actorKind === 'oauth_app'
const actorOf = (s: ChangeSet) =>
  isAi(s)
    ? s.actorLabel
      ? t('history.byKey', { key: s.actorLabel })
      : t('history.aiOnly')
    : s.actorKind === 'system'
      ? t('currency.system')
      : t('history.you')

/** The area under 무엇: the first area the set touches, "지출 외 1곳" when it touches several. */
const areaOf = (s: ChangeSet) => {
  const a = areasOf(s.changes.map((c) => c.tableName))
  if (!a.length) return ''
  const first = t(`history.area.${a[0]!}`)
  return a.length > 1 ? t('pending.areaMany', { area: first, n: a.length - 1 }) : first
}
/** 바뀐 것: the one before → after, or how much changed. */
const lineOf = (s: ChangeSet): { diff?: { from: string; to: string }; text?: string } => {
  const p = changePair(s.changes, HIDDEN)
  const c = s.changes[0]
  if (!p || !c) return {}
  if (p.kind === 'pair')
    return {
      diff: {
        from: lineValue(p.field, p.b, c.before, c.tableName),
        to: lineValue(p.field, p.a, c.after, c.tableName),
      },
    }
  if (p.kind === 'insert')
    return {
      diff: {
        from: t('history.none'),
        to: p.field ? lineValue(p.field, p.a, c.after, c.tableName) : t('history.added'),
      },
    }
  if (p.kind === 'delete')
    return {
      diff: {
        from: p.field ? lineValue(p.field, p.b, c.before, c.tableName) : t('history.none'),
        to: t('history.removed'),
      },
    }
  return { text: t(p.kind === 'fields' ? 'history.fieldsN' : 'history.rowsN', { n: p.n }) }
}
const detailRows = (c: Change) =>
  fields(c).map((f) => ({
    k: f.k,
    label: fieldName(f.k, c.tableName),
    b: c.op === 'insert' ? '—' : valueOf(f.k, f.b, c.tableName),
    a: c.op === 'delete' ? '—' : valueOf(f.k, f.a, c.tableName),
  }))
const head = computed(
  () => [t('history.colField'), t('history.colBefore'), t('history.colAfter')] as const,
)

// ---------- filters (on the loaded sets) ----------
const area = ref<AreaId | 'all'>('all')
const areaItems = computed(() => [
  { id: 'all' as const, label: t('history.area.all') },
  ...AREA_IDS.map((id) => ({ id, label: t(`history.area.${id}`) })),
])
const query = ref('')
const actor = ref<ActorFilter>('all')
const kind = ref('')
const KIND_IDS = [
  'subscription',
  'plan_change',
  'living',
  'living_item',
  'living_phase_amount',
  'allocation_target',
  'phase',
  'phase_amount',
  'remainder_split',
  'bank_account',
  'account_phase_amount',
  'account_balance',
  'card',
  'debt',
  'plan_event',
  'check_item',
  'settings',
  'preference',
  'holiday_set',
  'spending',
  'spending_round',
  'actual_amount',
  'month_adjust',
  'foreign_currency',
  'schedule_item',
  'income_item',
  'income_receipt',
  'income_extra',
  'account_transfer',
  'outgo_card',
  'outgo_card_item',
]
/** The remainder split's rows are named after what the remainder target is, not a fixed word (spec 010 S-9). */
const kindOpts = computed(() => [
  ['', t('history.kindAll')] as const,
  ...KIND_IDS.map(
    (id) => [id, id === 'remainder_split' ? t('history.kindRemainder') : tableName(id)] as const,
  ),
])
/** The words a set is searched by: what and to what, who, its area, and every value before and after. */
const words = (s: ChangeSet) => [
  summary(s),
  actorOf(s),
  areaOf(s),
  ...s.changes.flatMap((c) =>
    fields(c).flatMap((f) => [
      valueOf(f.k, f.b, c.tableName),
      valueOf(f.k, f.a, c.tableName),
      lineValue(f.k, f.b, c.before, c.tableName),
      lineValue(f.k, f.a, c.after, c.tableName),
    ]),
  ),
]
const filtered = computed(() =>
  sets.value.filter(
    (s) =>
      (!kind.value || s.changes.some((c) => c.tableName === kind.value)) &&
      inArea(
        s.changes.map((c) => c.tableName),
        area.value,
      ) &&
      matchesQuery(words(s), query.value),
  ),
)
const actorOpts = computed(() => [
  {
    id: 'all' as const,
    label: t('history.actorAll'),
    count: byActor(filtered.value, 'all').length,
  },
  { id: 'me' as const, label: t('history.actorMe'), count: byActor(filtered.value, 'me').length },
  { id: 'ai' as const, label: t('history.actorAi'), count: byActor(filtered.value, 'ai').length },
])
const shown = computed(() => byActor(filtered.value, actor.value))

const toggle = (id: string) => {
  const n = new Set(open.value)
  if (!n.delete(id)) n.add(id)
  open.value = n
}

// ---------- CSV: what is shown (loaded and filtered), one line per changed field ----------
function exportCsv() {
  const H = (k: string) => t(`history.csvCol.${k}` as MessageKey)
  const out: CsvCell[][] = [
    [
      H('date'),
      H('time'),
      H('who'),
      H('area'),
      H('what'),
      H('table'),
      H('op'),
      H('field'),
      H('before'),
      H('after'),
      H('reverted'),
    ],
  ]
  for (const s of shown.value) {
    const d = dayIn(new Date(s.at), store.preferences.timezone)
    for (const c of s.changes) {
      const fs = fields(c)
      for (const f of fs.length ? fs : [{ k: '', b: undefined, a: undefined }]) {
        out.push([
          d,
          timeOf(s.at),
          actorOf(s),
          areaOf(s),
          summary(s),
          tableName(c.tableName),
          t(`history.op.${c.op}`),
          f.k ? fieldName(f.k, c.tableName) : '',
          f.k && c.op !== 'insert' ? valueOf(f.k, f.b, c.tableName) : '',
          f.k && c.op !== 'delete' ? valueOf(f.k, f.a, c.tableName) : '',
          s.revertedBy ? t('history.yes') : '',
        ])
      }
    }
  }
  downloadCsv(`${t('history.csvName')}-${today}.csv`, out)
}

// ---------- revert ----------
const ask = ref<ChangeSet | null>(null)
const askError = ref('')
const effect = (s: ChangeSet) => {
  if (s.revertOf) return t('history.effectRevert')
  if (s.changes.length > 1) return t('history.effectMany', { n: s.changes.length })
  const c = s.changes[0]
  const target = c ? label(c) || tableName(c.tableName) : ''
  return t(
    c?.op === 'insert'
      ? 'history.effectInsert'
      : c?.op === 'delete'
        ? 'history.effectDelete'
        : 'history.effectUpdate',
    { target },
  )
}
function openAsk(s: ChangeSet) {
  ask.value = s
  askError.value = ''
}
async function revert() {
  const s = ask.value
  if (!s) return
  busy.value = true
  askError.value = ''
  try {
    await api('POST', `/api/changes/${s.id}/revert`)
    ask.value = null
    showToast(t('history.revertedToast', { summary: summary(s) }))
    await loadState() // the screens show what the server holds now
    await load()
  } catch (e) {
    askError.value = e instanceof ApiError ? e.message : t('history.revertFailed')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main
    class="history mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="history"
  >
    <PageHead
      :title="t('history.title')"
      :desc="t('history.headDesc')"
      :csv="{ label: t('history.csv'), testid: 'history-csv' }"
      :secondary="{ label: t('history.pendingLink'), to: '/pending' }"
      @csv="exportCsv"
    />
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}
      <Button
        sm
        kind="ghost"
        @click="error = ''"
        >{{ t('common.close') }}</Button
      ></Note
    >

    <div class="hbar flex flex-wrap items-center justify-between gap-2.5">
      <Chips
        v-model="area"
        :items="areaItems"
        :label="t('history.areaLabel')"
        :class="{
          'hchips max-[760px]:-mx-4 max-[760px]:my-0 max-[760px]:flex-nowrap max-[760px]:overflow-x-auto max-[760px]:px-4 max-[760px]:pt-0 max-[760px]:pb-0.5':
            phone,
        }"
      />
      <SearchField
        v-model="query"
        :label="t('history.search')"
        :placeholder="t('history.searchPh')"
      />
    </div>
    <div class="hbar2 flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <Seg
        v-model="actor"
        :items="actorOpts"
        :label="t('history.actorFilter')"
      />
      <Dropdown
        v-model="kind"
        :options="kindOpts"
        :title="t('history.kindFilter')"
      />
      <Dropdown
        v-model="period"
        :options="periodOpts"
        :title="t('history.period')"
      />
      <span
        v-if="period === 'custom'"
        class="hbar2 flex flex-wrap items-center gap-x-2.5 gap-y-2"
      >
        <span
          role="group"
          aria-labelledby="h-from"
          ><span
            id="h-from"
            class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
            >{{ t('history.periodFrom') }}</span
          ><DateField
            v-model="pFrom"
            :today="today"
            clearable
            labelledby="h-from"
        /></span>
        <span
          aria-hidden="true"
          class="text-12 text-ink-3"
          >~</span
        >
        <span
          role="group"
          aria-labelledby="h-to"
          ><span
            id="h-to"
            class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
            >{{ t('history.periodTo') }}</span
          ><DateField
            v-model="pTo"
            :today="today"
            clearable
            labelledby="h-to"
        /></span>
      </span>
      <span class="ml-auto text-12 text-ink-3"
        >{{ t('history.count', { n: shown.length })
        }}<HelpButton :text="`${t('history.desc')}\n${t('history.loadedHint')}`"
      /></span>
    </div>

    <!-- desktop: the design's table -->
    <section
      v-if="!phone"
      class="scard flex min-w-0 flex-col gap-2 overflow-hidden rounded-card border border-line bg-card p-0"
    >
      <div
        class="grid grid-cols-[130px_minmax(0,_1.6fr)_minmax(0,_1.5fr)_140px_170px] items-center gap-3 px-5 py-3 text-12 font-semibold text-ink-3"
        aria-hidden="true"
      >
        <span>{{ t('history.col.when') }}</span><span>{{ t('history.col.what') }}</span
        ><span>{{ t('history.col.diff') }}</span><span>{{ t('history.col.who') }}</span
        ><span></span>
      </div>
      <ul
        class="hlist m-0 list-none p-0"
        :aria-label="t('history.listLabel')"
      >
        <li
          class="border-t border-t-line"
          v-for="s in shown"
          :key="s.id"
          :class="{ 'bg-brand-soft': s.revertOf }"
          :data-set="s.id"
        >
          <div
            class="grid grid-cols-[130px_minmax(0,_1.6fr)_minmax(0,_1.5fr)_140px_170px] items-center gap-3 px-5 py-3 text-14"
          >
            <span class="hwhen flex min-w-0 flex-col gap-0.5"
              ><span class="tabular-nums">{{ dayOf(s.at) }}</span
              ><small class="text-12 text-ink-3 tabular-nums">{{ timeOf(s.at) }}</small></span
            >
            <span class="hwhat flex min-w-0 flex-col gap-0.5">
              <span
                class="hrow flex flex-wrap items-center gap-2.5"
                style="gap: 6px; flex-wrap: nowrap"
                ><span
                  class="block max-w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap"
                  v-ell
                  ><span class="text-13 text-ink-3">{{ parts(s).op }}</span
                  ><template v-if="parts(s).target">
                    ·
                    <b
                      class="font-semibold"
                      :class="{ 'text-ink-3 [text-decoration:line-through]': !!s.revertedBy }"
                      >{{ parts(s).target }}</b
                    ></template
                  ></span
                >
                <Pill v-if="s.revertedBy">{{ t('history.revertOf') }}</Pill></span
              >
              <small class="text-12 text-ink-3">{{ areaOf(s) }}</small>
            </span>
            <span
              ><DiffLine
                v-if="lineOf(s).diff"
                :from="lineOf(s).diff!.from"
                :to="lineOf(s).diff!.to"
              /><span
                v-else
                class="text-12 text-ink-3"
                >{{ lineOf(s).text }}</span
              ></span
            >
            <span><Pill :tone="isAi(s) ? 'brand' : 'none'">{{ actorOf(s) }}</Pill></span>
            <span class="flex items-center justify-end gap-1">
              <IconButton
                icon="chev-d"
                sm
                :label="t('history.openLabel', { title: summary(s) })"
                :expanded="open.has(s.id) ? 'true' : 'false'"
                @click="toggle(s.id)"
              />
              <span
                v-if="s.revertedBy"
                class="text-12 text-ink-3"
                >{{ t('history.revertedHint') }}</span
              >
              <IconButton
                v-else
                icon="undo"
                sm
                :label="t('history.revertBtn')"
                :disabled="busy"
                @click="openAsk(s)"
              />
            </span>
          </div>
          <div
            v-if="open.has(s.id)"
            class="hdet flex flex-col gap-2.5 pt-0 pr-5 pb-3.5 pl-40.5 max-[760px]:p-0"
          >
            <template
              v-for="c in s.changes"
              :key="c.id"
            >
              <b
                class="text-13"
                v-if="s.changes.length > 1"
                >{{ title(c) }}</b
              >
              <ChangeTable
                :head="head"
                :rows="detailRows(c)"
                :label="title(c)"
              />
            </template>
            <span
              v-if="s.revertOf"
              class="text-12 text-ink-3"
              >{{ t('history.revertNote') }}</span
            >
          </div>
        </li>
      </ul>
      <EmptyState
        v-if="!sets.length && !busy"
        :title="period === 'all' ? t('history.empty') : t('history.emptyPeriod')"
      />
      <EmptyState
        v-else-if="sets.length && !shown.length && more"
        data-more
        :title="t('history.emptyLoaded')"
        :hint="t('history.emptyLoadedHint')"
      />
      <EmptyState
        v-else-if="sets.length && !shown.length"
        :title="t('history.emptyFiltered')"
        :hint="t('history.emptyFilteredHint')"
      />
      <div
        v-if="more && sets.length"
        class="flex justify-center border-t border-t-line p-3"
      >
        <Button
          sm
          :disabled="busy"
          @click="load(false)"
          >{{ t('history.more') }}</Button
        >
      </div>
    </section>

    <!-- phone: one card per set -->
    <template v-else>
      <ul
        class="m-0 flex list-none flex-col gap-2.5 p-0"
        :aria-label="t('history.listLabel')"
      >
        <li
          class="flex flex-col gap-2 rounded-card border border-line bg-card px-3.5 py-3"
          v-for="s in shown"
          :key="s.id"
          :class="['hcard', { 'bg-brand-soft!': s.revertOf }]"
          :data-set="s.id"
        >
          <div class="flex items-start justify-between gap-2.5">
            <span class="hwhat flex min-w-0 flex-col gap-0.5"
              ><b
                class="block max-w-full min-w-0 overflow-hidden text-15 font-semibold text-ellipsis whitespace-nowrap"
                v-ell
                :class="{ 'text-ink-3 [text-decoration:line-through]': !!s.revertedBy }"
                >{{ summary(s) }}</b
              ><small class="text-12 text-ink-3 tabular-nums"
                >{{ dayOf(s.at) }} {{ timeOf(s.at) }} · {{ areaOf(s) }}</small
              ></span
            >
            <Pill :tone="isAi(s) ? 'brand' : 'none'">{{ actorOf(s) }}</Pill>
          </div>
          <div class="flex items-center justify-between gap-2.5">
            <DiffLine
              v-if="lineOf(s).diff"
              :from="lineOf(s).diff!.from"
              :to="lineOf(s).diff!.to"
            /><span
              v-else
              class="text-12 text-ink-3"
              >{{ lineOf(s).text }}</span
            >
            <span class="flex items-center justify-end gap-1">
              <IconButton
                icon="chev-d"
                sm
                :label="t('history.openLabel', { title: summary(s) })"
                :expanded="open.has(s.id) ? 'true' : 'false'"
                @click="toggle(s.id)"
              />
              <span
                v-if="s.revertedBy"
                class="text-12 text-ink-3"
                >{{ t('history.revertedHint') }}</span
              >
              <IconButton
                v-else
                icon="undo"
                sm
                :label="t('history.revertBtn')"
                :disabled="busy"
                @click="openAsk(s)"
              />
            </span>
          </div>
          <div
            v-if="open.has(s.id)"
            class="hdet flex flex-col gap-2.5 pt-0 pr-5 pb-3.5 pl-40.5 max-[760px]:p-0"
          >
            <template
              v-for="c in s.changes"
              :key="c.id"
            >
              <b
                class="text-13"
                v-if="s.changes.length > 1"
                >{{ title(c) }}</b
              >
              <ChangeTable
                :head="head"
                :rows="detailRows(c)"
                :label="title(c)"
              />
            </template>
            <span
              v-if="s.revertOf"
              class="text-12 text-ink-3"
              >{{ t('history.revertNote') }}</span
            >
          </div>
        </li>
      </ul>
      <EmptyState
        v-if="!sets.length && !busy"
        class="card rounded-card border border-line bg-card"
        :title="period === 'all' ? t('history.empty') : t('history.emptyPeriod')"
      />
      <EmptyState
        v-else-if="sets.length && !shown.length && more"
        class="card rounded-card border border-line bg-card"
        data-more
        :title="t('history.emptyLoaded')"
        :hint="t('history.emptyLoadedHint')"
      />
      <EmptyState
        v-else-if="sets.length && !shown.length"
        class="card rounded-card border border-line bg-card"
        :title="t('history.emptyFiltered')"
        :hint="t('history.emptyFilteredHint')"
      />
      <div
        v-if="more && sets.length"
        style="display: flex; justify-content: center"
      >
        <Button
          :disabled="busy"
          @click="load(false)"
          >{{ t('history.more') }}</Button
        >
      </div>
    </template>

    <Dialog
      v-if="ask"
      :title="t('history.askTitle')"
      :hint="t('history.askHint')"
      @close="ask = null"
    >
      <div
        class="kvl m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] bg-soft px-3.5 py-3 text-13"
        style="display: flex; flex-direction: column; gap: 2px"
      >
        <small class="text-13 text-ink-3"
          >{{ actorOf(ask) }} · {{ dayOf(ask.at) }} {{ timeOf(ask.at) }}</small
        >
        <b>{{ summary(ask) }}</b>
      </div>
      <p style="margin: 0; font-size: 14px">{{ effect(ask) }}</p>
      <Note
        v-if="askError"
        warn
        role="alert"
        >{{ askError }}</Note
      >
      <template #foot>
        <span style="flex-grow: 1" />
        <Button
          kind="ghost"
          @click="ask = null"
          >{{ t('common.cancel') }}</Button
        >
        <Button
          kind="pri"
          icon="undo"
          :disabled="busy"
          @click="revert"
          >{{ t('history.revertBtn') }}</Button
        >
      </template>
    </Dialog>
  </main>
</template>
