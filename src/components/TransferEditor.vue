<script setup lang="ts">
// 정기 이체 추가·수정 (spec 019 S-8, S-9, W-7): money moved every month from one of the user's accounts to another —
// name, the account it leaves and the one it goes to, amount, day (1–31; a month without it uses its last day), first
// month, stop month (empty = no end), its own weekend and holiday rule, note. EditSheet + useEditor; the API decides
// what is valid (S-9) and its message is shown; the lines below only say what is missing before a request. Opened from
// 월급 분배's accounts tab and an account's sheet (`fromId` / `toId` pick an account for a new one); the Money flow
// screen (W-9) reuses it. Its icon (spec 019 S-24, the S-19 rule): the kit's picker; none = the receiving account's.
import { computed, watch } from 'vue'
import { t } from '../i18n'
import EditSheet from './EditSheet.vue'
import MoneyInput from './MoneyInput.vue'
import MonthField from './ui/MonthField.vue'
import Seg from './Seg.vue'
import Select from './Select.vue'
import IconPicker from './ui/IconPicker.vue'
import { useEditor } from '../lib/useEditor'
import { store } from '../lib/store'
import { startsInPast, thisYm } from '../lib/month'
import { transferDefault } from '../lib/icon-pick'
import type { AccountTransfer } from '../data/types'

const props = defineProps<{ initial: AccountTransfer | null; fromId?: string; toId?: string }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): AccountTransfer => ({
  id: '', name: '', fromAccountId: props.fromId ?? '', toAccountId: props.toId ?? '', amount: '' as unknown as number,
  day: store.settings.transferDay, fromYm: thisYm(), stopYm: null, shift: 'none', note: '',
})
const check = (x: AccountTransfer) =>
  !x.name.trim() ? t('transfers.needName')
  : !x.fromAccountId || !x.toAccountId ? t('transfers.needAccounts')
  : x.fromAccountId === x.toAccountId ? t('transfers.sameAccount')
  : typeof x.amount !== 'number' || !(x.amount >= 1) ? t('transfers.needAmount')
  : !x.fromYm ? t('transfers.needFrom')
  : x.stopYm && x.stopYm <= x.fromYm ? t('transfers.stopEarly')
  : null
const { item: edit, error, busy, open, close, save, remove } = useEditor('transfers', blank, check)
open(props.initial ?? undefined)
watch(edit, (v) => { if (!v) emit('close') })
const title = props.initial ? t('transfers.editTitle') : t('transfers.addTitle')

const accountOpts = computed(() => [{ value: '', label: t('transfers.pick') }, ...store.accounts.map((a) => ({ value: a.id, label: a.name }))])
const dayOpts = Array.from({ length: 31 }, (_, i) => ({ value: i + 1, label: t('transfers.dayOf', { n: i + 1 }) }))
const SHIFTS = computed(() => (['before', 'none', 'after'] as const).map((id) => ({ id, label: t(`settings.general.shiftShort.${id}`) })))
const amount = computed({
  get: () => edit.value!.amount as number | '',
  set: (v) => { edit.value!.amount = v as number },
})
// '' in the month field is "no end" (null)
const stop = computed({
  get: () => edit.value?.stopYm ?? '',
  set: (v: string) => { edit.value!.stopYm = v || null },
})
const note = computed({
  get: () => edit.value?.note ?? '',
  set: (v: string) => { edit.value!.note = v },
})
// S-24: null = the default, the icon of the account it goes to (a transfer opened without the key keeps it absent until a pick)
const iconModel = computed({
  get: () => edit.value?.icon ?? null,
  set: (v: string | null) => { edit.value!.icon = v },
})
/**
 * rc2-10 item 11: a transfer saved with a start month before this month changes the past months' numbers — said in the
 * footer before saving (never refused). For an edit, only when something that moves money changed.
 */
const MONEY_KEYS = ['fromAccountId', 'toAccountId', 'amount', 'day', 'fromYm', 'stopYm', 'shift'] as const
const pastWarn = computed(() => {
  const x = edit.value
  if (!x || !startsInPast(x.fromYm)) return ''
  const o = props.initial
  const v = (r: AccountTransfer, k: (typeof MONEY_KEYS)[number]) => (k === 'shift' ? r.shift ?? 'none' : r[k] ?? null)
  return !o || MONEY_KEYS.some((k) => v(x, k) !== v(o, k)) ? t('flow.pastWarn') : ''
})
const iconFallback = computed(() => transferDefault(store.accounts.find((a) => a.id === edit.value?.toAccountId)))
</script>

<template>
  <EditSheet
    v-if="edit" :title="title" :desc="t('transfers.desc')" :error="error" :busy="busy" :warn="pastWarn"
    :can-delete="!!edit.id" :delete-name="edit.name" @save="save" @cancel="close" @delete="remove"
  >
    <p v-if="store.accounts.length < 2" class="hint" data-testid="tr-no-accounts">{{ t('transfers.noAccounts') }}</p>
    <!-- S-20: two to a row on a PC — name and icon (S-24), the two accounts, amount and note, the day and its weekend
         rule, the start and stop months (the user: "시작 달과 멈춤 달을 한 줄로, 날짜와 주말·공휴일을 한 줄로") -->
    <div class="g2">
      <div class="field">
        <label for="tr-name">{{ t('transfers.name') }} <span class="star" aria-hidden="true">*</span></label>
        <input id="tr-name" v-model="edit.name" class="in" autocomplete="off" maxlength="60" :placeholder="t('transfers.namePh')">
      </div>
      <IconPicker id="tr-icon" v-model="iconModel" :fallback="iconFallback" />
    </div>
    <div class="g2">
      <div class="field">
        <label for="tr-from">{{ t('transfers.from') }} <span class="star" aria-hidden="true">*</span></label>
        <Select id="tr-from" v-model="edit.fromAccountId" :options="accountOpts" />
      </div>
      <div class="field">
        <label for="tr-to">{{ t('transfers.to') }} <span class="star" aria-hidden="true">*</span></label>
        <Select id="tr-to" v-model="edit.toAccountId" :options="accountOpts" />
      </div>
    </div>
    <div class="g2">
      <div class="field">
        <label for="tr-amount">{{ t('transfers.amount') }} <span class="star" aria-hidden="true">*</span></label>
        <MoneyInput id="tr-amount" v-model="amount" />
      </div>
      <div class="field">
        <label for="tr-note">{{ t('transfers.note') }} <span class="opt">{{ t('common.optional') }}</span></label>
        <input id="tr-note" v-model="note" class="in" autocomplete="off" maxlength="500">
      </div>
    </div>
    <div class="g2">
      <div class="field">
        <label for="tr-day">{{ t('transfers.day') }}</label>
        <Select id="tr-day" v-model="edit.day" :options="dayOpts" />
      </div>
      <div class="field">
        <span id="tr-shift" class="lbl">{{ t('settings.general.shiftLabel') }}</span>
        <Seg :options="SHIFTS" :model-value="edit.shift ?? 'none'" labelledby="tr-shift" @update:model-value="edit.shift = $event" />
      </div>
    </div>
    <span class="hint">{{ t('transfers.dayHint') }}</span>
    <div class="g2">
      <div class="field">
        <label for="tr-fromym">{{ t('transfers.fromYm') }} <span class="star" aria-hidden="true">*</span></label>
        <MonthField id="tr-fromym" v-model="edit.fromYm" :aria-label="t('transfers.fromYm')" />
      </div>
      <div class="field">
        <label for="tr-stopym">{{ t('transfers.stopYm') }} <span class="opt">{{ t('common.optional') }}</span></label>
        <MonthField id="tr-stopym" v-model="stop" clearable :min="edit.fromYm || undefined" :aria-label="t('transfers.stopYm')" />
      </div>
    </div>
    <span class="hint">{{ t('transfers.stopHint') }}</span>
  </EditSheet>
</template>

<style scoped>
.opt{font-weight:400;color:var(--subtle)}
.lbl{display:block;font-size:12px;font-weight:600;color:var(--text-2)}
.hint{font-size:12px;color:var(--subtle);margin:0}
</style>
