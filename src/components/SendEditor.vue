<script setup lang="ts">
// 새로 보내기 (spec 019 S-15; canvas NextFlow '새로 보내기'): money sent every month from any account card of 돈의 흐름.
// From the pay account (급여 통장, or the account the salary comes into) it is an allocation target: a fixed target to the
// account it goes to, in the mode 고정 금액 (its amount goes into the phase of the month looked at, in one change set
// with the target: `saveBatch`) or 나가는 만큼 (S-15: what leaves that account). From any other account it is a regular
// transfer (spec 019 S-8: amount, day, start and stop month, the weekend rule). The API decides what is valid; the lines
// here only say what is missing before a request. Fields keep the ids of the transfer editor (tr-*).
import { computed, ref, watch } from 'vue'
import { t } from '../i18n'
import EditSheet from './EditSheet.vue'
import MoneyInput from './MoneyInput.vue'
import MonthField from './ui/MonthField.vue'
import Seg from './Seg.vue'
import Select from './Select.vue'
import { saveBatch, saveItem, store } from '../lib/store'
import { phaseAt, phaseNumbers } from '../lib/calc'
import { newTargetOps } from '../lib/send-change'
import { startsInPast } from '../lib/month'
import type { AllocationTarget, DayShift, TargetAmountMode } from '../data/types'

const props = defineProps<{ fromId?: string; ym: string; payName: string }>()
const emit = defineEmits<{ close: [] }>()

const payAcc = computed(() => (store.accounts.some((a) => a.id === store.settings.payAccountId) ? store.settings.payAccountId! : null))
/** 'pay' = the pay account; else an account id */
const from = ref(props.fromId && props.fromId !== payAcc.value ? props.fromId : 'pay')
const to = ref('')
const name = ref('')
const how = ref<'amount' | 'outgo'>('amount')
const amount = ref<number | ''>('')
const day = ref(store.settings.transferDay)
const fromYm = ref(props.ym)
const stop = ref('')
const shift = ref<DayShift>('none')
const note = ref('')
const error = ref('')
const busy = ref(false)

const isPay = computed(() => from.value === 'pay')
const fromOpts = computed(() => [{ value: 'pay', label: props.payName }, ...store.accounts.filter((a) => a.id !== payAcc.value).map((a) => ({ value: a.id, label: a.name }))])
const toOpts = computed(() => [{ value: '', label: t('flow.send.pick') }, ...store.accounts.filter((a) => a.id !== (isPay.value ? payAcc.value : from.value)).map((a) => ({ value: a.id, label: a.name }))])
watch(from, () => { if (to.value && !toOpts.value.some((o) => o.value === to.value)) to.value = '' })
// the name follows the account it goes to until the user types one
let autoName = ''
watch(to, (id) => {
  const n = store.accounts.find((a) => a.id === id)?.name ?? ''
  if (!name.value.trim() || name.value === autoName) name.value = n
  autoName = n
})
const phase = computed(() => phaseAt(store.phases, props.ym))
const phaseLabel = computed(() => (phase.value ? t('flow.phaseChip', { n: phaseNumbers(store.phases)[phase.value.id] ?? 0, name: phase.value.name }) : ''))
const HOWS = computed(() => (['amount', 'outgo'] as const).map((id) => ({ id, label: t(`flow.mode.${id}`) })))
const SHIFTS = computed(() => (['before', 'none', 'after'] as const).map((id) => ({ id, label: t(`settings.general.shiftShort.${id}`) })))
const dayOpts = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: t('transfers.dayOf', { n: i + 1 }) }))
/** rc2-10 item 11: from the pay account it starts in the month looked at, from another account in its start month — a past one is said */
const pastWarn = computed(() => (startsInPast(isPay.value ? props.ym : fromYm.value) ? t('flow.pastWarn') : ''))
const stopModel = computed({ get: () => stop.value, set: (v: string) => { stop.value = v || '' } })

function problem(): string | null {
  if (!to.value) return t('flow.send.needTo')
  if (!name.value.trim()) return t('transfers.needName')
  if (isPay.value) return null
  if (from.value === to.value) return t('transfers.sameAccount')
  if (typeof amount.value !== 'number' || !(amount.value >= 1)) return t('transfers.needAmount')
  if (!fromYm.value) return t('transfers.needFrom')
  if (stop.value && stop.value <= fromYm.value) return t('transfers.stopEarly')
  return null
}

async function save() {
  error.value = problem() ?? ''
  if (error.value) return
  busy.value = true
  try {
    if (isPay.value) {
      // the target sends from the month looked at: the months before keep their numbers (rc2-7c, review rc2-r4 F-2)
      const ops = newTargetOps(store.phases, { name: name.value.trim(), accountId: to.value, amountMode: how.value, amount: typeof amount.value === 'number' ? amount.value : 0, note: note.value }, props.ym)
      if (ops.length > 1) await saveBatch(ops)
      else await saveItem('targets', { id: '', ...(ops[0]!.data as Omit<AllocationTarget, 'id'>) })
    } else {
      await saveItem('transfers', {
        id: '', name: name.value.trim(), fromAccountId: from.value, toAccountId: to.value, amount: amount.value as number, day: day.value,
        fromYm: fromYm.value, stopYm: stop.value || null, shift: shift.value, note: note.value,
      })
    }
    emit('close')
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <EditSheet :title="t('flow.send.title')" :desc="t('flow.send.desc')" :error="error" :busy="busy" :warn="pastWarn" :save-label="t('flow.send.add')" @save="save" @cancel="emit('close')">
    <div class="g2">
      <div class="field">
        <label for="tr-from">{{ t('flow.send.from') }} <span class="star" aria-hidden="true">*</span></label>
        <Select id="tr-from" v-model="from" :options="fromOpts" />
      </div>
      <div class="field">
        <label for="tr-to">{{ t('flow.send.to') }} <span class="star" aria-hidden="true">*</span></label>
        <Select id="tr-to" v-model="to" :options="toOpts" />
      </div>
    </div>
    <div class="field">
      <label for="tr-name">{{ t('flow.send.name') }} <span class="star" aria-hidden="true">*</span></label>
      <input id="tr-name" v-model="name" class="in" autocomplete="off" maxlength="60" :placeholder="t('flow.send.namePh')">
    </div>
    <template v-if="isPay">
      <div class="field">
        <span id="sd-how" class="lbl">{{ t('flow.send.how') }}</span>
        <Seg :options="HOWS" :model-value="how" labelledby="sd-how" data-testid="send-how" @update:model-value="how = $event" />
      </div>
      <div v-if="how === 'amount' && phase" class="field">
        <label for="tr-amount" class="sr">{{ t('transfers.amount') }}</label>
        <MoneyInput id="tr-amount" v-model="amount" />
        <span class="hint">{{ t('flow.send.fixedHint', { phase: phaseLabel }) }}</span>
      </div>
      <p v-else-if="how === 'amount'" class="hint" data-testid="send-no-phase">{{ t('flow.send.noPhaseHint') }}</p>
      <p v-else class="hint" data-testid="send-outgo-hint">{{ t('flow.send.outgoHint') }}</p>
      <p class="hint">{{ t('flow.send.payDay', { n: store.settings.transferDay }) }}</p>
    </template>
    <template v-else>
      <!-- S-20: amount alone, then the day and its weekend rule on one row, the start and stop months on one row -->
      <div class="field">
        <label for="tr-amount">{{ t('transfers.amount') }} <span class="star" aria-hidden="true">*</span></label>
        <MoneyInput id="tr-amount" v-model="amount" />
      </div>
      <div class="g2">
        <div class="field">
          <label for="tr-day">{{ t('transfers.day') }}</label>
          <Select id="tr-day" v-model="day" :options="dayOpts" />
        </div>
        <div class="field">
          <span id="sd-shift" class="lbl">{{ t('settings.general.shiftLabel') }}</span>
          <Seg :options="SHIFTS" :model-value="shift" labelledby="sd-shift" @update:model-value="shift = $event" />
        </div>
      </div>
      <div class="g2">
        <div class="field">
          <label for="tr-fromym">{{ t('transfers.fromYm') }} <span class="star" aria-hidden="true">*</span></label>
          <MonthField id="tr-fromym" v-model="fromYm" :aria-label="t('transfers.fromYm')" />
        </div>
        <div class="field">
          <label for="tr-stopym">{{ t('transfers.stopYm') }} <span class="opt">{{ t('common.optional') }}</span></label>
          <MonthField id="tr-stopym" v-model="stopModel" clearable :min="fromYm || undefined" :aria-label="t('transfers.stopYm')" />
        </div>
      </div>
      <p class="hint">{{ t('transfers.dayHint') }} {{ t('transfers.stopHint') }}</p>
    </template>
    <div class="field">
      <label for="tr-note">{{ t('transfers.note') }} <span class="opt">{{ t('common.optional') }}</span></label>
      <input id="tr-note" v-model="note" class="in" autocomplete="off" maxlength="500">
    </div>
  </EditSheet>
</template>

<style scoped>
.opt{font-weight:400;color:var(--subtle)}
.lbl{display:block;font-size:13px;font-weight:600;color:var(--text-2)}
.hint{font-size:12px;color:var(--subtle);margin:0}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
</style>
