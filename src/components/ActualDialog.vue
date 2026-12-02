<script setup lang="ts">
// 실제 금액 넣기 (spec 020 R-3; canvas `ACT_DLG`, w4a "Dialog"): one dialog for every line that is 예상 until what was
// really paid or received is written down — a subscription's month, a lump-sum spending, a round, an income (the
// salary too: 현황's "월급 받은 금액" is this dialog). Fields: 실제 금액 (the expected amount until changed), 날짜 (optional:
// the day the money really moved, per the statement or receipt; shown only), 출처 (영수증 / 직접 입력 / 에이전트) and a memo;
// "예상보다 ±₩…" under the amount; a box with what saving changes (the month's left over before → after, or the money
// that stays in the account it leaves, whose transfer stays the same, D-3, Q-7); '예상으로 되돌리기' once something is written
// ("아직 안 들어옴" for the salary; an income's one receipt among several is removed alone). An income writes an
// `income_receipt` (several a month add up, D-2); the others an `actual_amount` (one per key: a second save changes it, D-1).
// The API decides what is valid; its message is shown. Nothing is limited here that the server takes (Q-2).
import { computed, ref, watch } from 'vue'
import { t } from '../i18n'
import EditSheet from './EditSheet.vue'
import MoneyInput from './MoneyInput.vue'
import Select from './Select.vue'
import DateField from './ui/DateField.vue'
import { deleteItem, saveItem, store } from '../lib/store'
import { effectOf, expectedOf, otherReceipts, recordOf, SOURCES, type ActualOf } from '../lib/actuals'
import { accName } from '../lib/flow-look'
import { fmtMoney } from '../lib/display'
import { monthLong } from '../lib/format'
import type { ActualSource } from '../data/types'

const props = defineProps<{
  of: ActualOf
  /** the line's name (a subscription, a spending, an income; '월급' for the salary) */
  name: string
  /** when it is due, as a line ("매달 25일", "11/14 결제"); left out = none */
  when?: string
}>()
const emit = defineEmits<{ close: [] }>()

const x = props.of
const salary = x.kind === 'income' && x.itemId === null
const record = x.kind === 'income' ? x.receipt : recordOf(x) ?? null
const others = x.kind === 'income' ? otherReceipts(x).reduce((a, r) => a + r.amount, 0) : 0
const expected = expectedOf(x)
const monthName = (ym: string) => monthLong(Number(ym.slice(5, 7)))
// what the line is of: a month (a subscription, an income) or a round ('3회차'; a lump sum: none)
const what = x.kind === 'round' ? (x.spending.how === 'lump' ? '' : t('actual.round', { n: x.round.no })) : monthName(x.ym)
const title = what ? t('actual.title', { name: props.name, what }) : t('actual.titlePlain', { name: props.name })
const desc = expected ? [t('actual.desc', { amount: fmtMoney(expected) }), props.when].filter(Boolean).join(' · ') : t('actual.descNone')

// the form: an income's new receipt next to others starts at what is still missing, else at the expected amount
const start = record ? record.amount : others ? Math.max(0, expected - others) : expected
const amount = ref<number | ''>(start)
const date = ref<string>(record?.date ?? '')
const source = ref<ActualSource>(record?.source ?? 'manual')
const note = ref<string>(record?.note ?? '')
const memoOpen = ref(!!note.value)
const error = ref('')
const busy = ref(false)
const srcOpts = computed(() => SOURCES.map((s) => ({ value: s, label: t(`actual.src.${s}`) })))

/** more received is good; more paid is not */
const good = (d: number) => (x.kind === 'income' ? d > 0 : d < 0)
const signed = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '±') + fmtMoney(Math.abs(n))
/** this amount with the month's other receipts, less the expected amount */
const diff = computed(() => (typeof amount.value === 'number' ? others + amount.value - expected : null))
const vsText = computed(() => (diff.value === null ? '' : diff.value === 0 ? t('actual.same') : t('actual.vs', { amount: signed(diff.value) })))

// what saving changes (recomputed as the amount is typed): before = what the store counts now
const effect = computed(() => effectOf(x, typeof amount.value === 'number' ? amount.value : record ? record.amount : null))
const effectLine = computed(() => {
  const e = effect.value
  if (e.kind === 'left') return t('actual.leftLine', { month: monthName(e.ym), before: fmtMoney(e.before), after: fmtMoney(e.after) })
  const name = e.accountId ? accName(e.accountId) : t('actual.noAccount')
  if (e.before !== null && e.after !== null) return t('actual.accountLine', { name, before: fmtMoney(e.before), after: fmtMoney(e.after) })
  return t('actual.accountDiff', { name, amount: signed(-e.diff) })
})
const effectNote = computed(() => (effect.value.kind === 'account' ? t('actual.accountNote') : t('actual.leftNote')))
const effectTone = computed(() => {
  const e = effect.value
  const d = e.kind === 'left' ? e.after - e.before : -e.diff
  return d > 0 ? 'plus' : d < 0 ? 'minus' : ''
})

const revertLabel = computed(() => (x.kind === 'income' && others ? t('actual.removeOne') : salary ? t('actual.notYet') : t('actual.revert')))

watch(amount, () => { error.value = '' })
async function run(fn: () => Promise<unknown>) {
  busy.value = true
  error.value = ''
  try {
    await fn()
    emit('close')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
function save() {
  if (typeof amount.value !== 'number') return (error.value = t('actual.needAmount'))
  const body = { amount: amount.value, date: date.value || null, source: source.value, note: note.value }
  if (x.kind === 'income') {
    const r = x.receipt
    return run(() => saveItem('incomeReceipts', { ...(r ?? { id: '', itemId: x.itemId, ym: x.ym }), ...body }))
  }
  const rec = recordOf(x)
  if (rec) return run(() => saveItem('actuals', { ...rec, ...body }))
  const key = x.kind === 'sub' ? { subject: 'sub' as const, subId: x.sub.id, ym: x.ym }
    : x.spending.how === 'lump' ? { subject: 'spend' as const, spendingId: x.spending.id }
    : { subject: 'round' as const, spendingId: x.spending.id, roundNo: x.round.no }
  return run(() => saveItem('actuals', { id: '', ...key, ...body }))
}
function revert() {
  const id = record?.id
  if (!id) return
  return run(() => deleteItem(x.kind === 'income' ? 'incomeReceipts' : 'actuals', id))
}
</script>

<template>
  <EditSheet :title="title" :desc="desc" :error="error" :busy="busy" :hint="t('income.foot')" @save="save" @cancel="emit('close')">
    <div class="g2">
      <div class="field">
        <label for="act-amount">{{ t('actual.amount') }}<span class="star" aria-hidden="true">*</span></label>
        <MoneyInput id="act-amount" v-model="amount" aria-describedby="act-vs" />
        <span id="act-vs" class="hint vs" :class="diff ? (good(diff) ? 'plus' : 'minus') : ''" data-testid="actual-vs">{{ vsText }}<template v-if="others"> · {{ t('actual.others', { amount: fmtMoney(others) }) }}</template></span>
      </div>
      <div class="field">
        <label for="act-date">{{ t('actual.date') }} <span class="opt">{{ t('common.optional') }}</span></label>
        <DateField id="act-date" v-model="date" clearable :aria-label="t('actual.date')" />
        <span class="hint">{{ t('actual.dateHint') }}</span>
      </div>
    </div>
    <div class="field">
      <label for="act-source">{{ t('actual.source') }}</label>
      <Select id="act-source" v-model="source" :options="srcOpts" />
      <span class="hint">{{ t('actual.sourceHint') }}</span>
    </div>
    <div class="ebox" data-testid="actual-effect" :data-kind="effect.kind">
      <span class="el"><b>{{ t('actual.effect') }}</b><small class="hint">{{ effectNote }}</small></span>
      <b class="num ev" :class="effectTone">{{ effectLine }}</b>
    </div>
    <div v-if="memoOpen" class="field">
      <label for="act-note">{{ t('actual.note') }} <span class="opt">{{ t('common.optional') }}</span></label>
      <textarea id="act-note" v-model="note" class="in" rows="2"></textarea>
    </div>
    <div v-else class="field">
      <button class="memo-add" type="button" @click="memoOpen = true">+ {{ t('actual.note') }} <span class="opt">{{ t('common.optional') }}</span></button>
    </div>
    <template v-if="record" #after>
      <div class="rv">
        <span class="hint">{{ t('actual.revertHint') }}</span>
        <button class="btn sm" type="button" :disabled="busy" data-testid="actual-revert" @click="revert">{{ revertLabel }}</button>
      </div>
    </template>
  </EditSheet>
</template>

<style scoped src="./budget-editor.css"></style>
<style scoped>
.vs{min-height:18px}
.ebox{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 12px;padding:12px 14px;border-radius:var(--r-card);background:var(--primary-tint);border:1px solid var(--primary-line)}
.el{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 200px}
.el b{font-size:12px;font-weight:600;color:var(--text-2)}
.ev{font-size:15px;font-weight:700;white-space:nowrap}
.plus{color:var(--primary-text)}
.minus{color:var(--neg-text)}
.rv{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:4px;border-top:1px solid var(--divider);padding:12px 0 0}
.rv .hint{flex:1;min-width:0}
</style>
