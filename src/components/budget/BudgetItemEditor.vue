<script setup lang="ts">
// 저축 상품 · 투자 계좌 추가·수정 (spec 013 S-3, S-4, S-5, S-15; spec 022 R-4, R-5: master's BudgetItemEditor in the kit's
// large dialog, every field kept). An item of the Savings or Investment menu is a bank account row with `group` set, so
// this editor writes the whole account row — the fields it does not show (role, inflow, outflow, buffer, goal ack, stop
// month, icon, …) go back as stored; a new item gets role '', inflow '' and outflow ''. Step 1: 종류 (chips; 기타 → free
// text; pressing the chosen chip again chooses none; ISA / 연금저축 / IRP fill an empty annual limit), 이름, 은행,
// 계좌 끝 4자리 (the API says why it refuses other text). Step 2: amount split → 매달 보낼 금액 and 구간별 금액 (optional);
// ratio split → the share of the total in % (stored as percent / 100); Savings: 금리, 기간 (chips; 직접 입력), 만기 후,
// 목표 금액; Investment: 연 납입 한도; both: 언제부터, 메모. The split is the menu's (set on the page), not the item's.
// Delete asks first (the API deletes the account's balance records and phase amounts too, and the store reloads).
import { computed, ref, watch } from 'vue'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'
import { t, type MessageKey } from '../../i18n'
import { useEditor } from '../../lib/useEditor'
import { store } from '../../lib/store'
import { transfersOf } from '../../lib/accounts'
import { addYm, groupAt, phaseNumbers } from '../../lib/calc'
import { chipOf, chipValue, fromChoice, fromOf, percentOfRatio, ratioAmount, ratioOfPercent, type Chip, type ChipPick, type FromChoice } from '../../lib/budget-page'
import { wonText } from '../../lib/format'
import type { Account, BudgetGroup, SplitMode } from '../../data/types'
import { thisYm } from '../../lib/month'

const props = defineProps<{
  group: BudgetGroup; initial: Account | null; mode: SplitMode; /** the month's total of the menu (ratio split) */ total: number
  /** the step it opens on (1 = the first) */
  startStep?: number
}>()
const emit = defineEmits<{ close: [] }>()

const now = thisYm()
const saving = props.group === 'saving'
const KIND_IDS = saving ? ['fixed', 'free', 'parking', 'deposit', 'other'] : ['isa', 'pension', 'irp', 'cma', 'stock', 'other']
/** The annual limits a kind chip fills in when the field is empty (S-5; the user can change them). */
const LIMITS: Record<string, number> = { isa: 20_000_000, pension: 6_000_000, irp: 9_000_000 }
const kinds: Chip[] = KIND_IDS.map((id) => ({ id, label: t(`budget.kinds.${props.group}.${id}` as MessageKey) }))
const otherKind = kinds.find((k) => k.id === 'other')!.label
const TERM_IDS = ['m6', 'm12', 'm24', 'none', 'other'] as const
const terms: Chip[] = TERM_IDS.map((id) => ({ id, label: t(`budget.terms.${id}` as MessageKey) }))
const cat = t(`budget.${props.group}.cat` as MessageKey)

const blank = (): Account => ({
  id: '', name: '', role: '', inflow: '', outflow: '', bank: '', last4: '', kind: '', rate: '', term: '', buffer: 0, goal: null, annualLimit: null,
  group: props.group, amount: (props.mode === 'amount' ? '' : 0) as number, ratio: null, from: addYm(now, 1), stopFrom: null, goalAck: null, note: '', amounts: {},
  afterMaturity: '',
})
const step = ref(props.startStep ?? 1)
function validate(x: Account) {
  if (!x.name.trim()) { step.value = 1; return t('budget.editor.needName') }
  if (props.mode === 'amount' && typeof x.amount !== 'number') { step.value = 2; return t('budget.editor.needAmount') }
  return null
}
const ed = useEditor('accounts', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) {
  edit.value.note ??= ''
  edit.value.amounts ??= {}
  if (saving) edit.value.afterMaturity ??= ''
  edit.value.group = props.group
}
watch(edit, (v) => { if (!v) emit('close') })
const isNew = !props.initial
const title = props.initial
  ? t(saving ? 'budget.editor.editSaving' : 'budget.editor.editInvest', { name: props.initial.name })
  : t(saving ? 'budget.editor.addSaving' : 'budget.editor.addInvest')
const steps = computed(() => [t(saving ? 'budget.editor.stepProduct' : 'budget.editor.stepAccount'), t('budget.editor.stepPay')])

// text fields a stored row may lack: shown empty, written only when typed
const text = (k: 'bank' | 'last4' | 'rate' | 'note' | 'afterMaturity') => computed({ get: () => edit.value?.[k] ?? '', set: (v: string) => { edit.value![k] = v } })
const bank = text('bank')
const last4 = text('last4')
const rate = text('rate')
const note = text('note')
const after = text('afterMaturity')

// ---------- step 1 ----------
// a new Investment item starts with no chip and presses the first one below (which fills its limit); pressing a chosen chip clears it
const kindPick = ref<ChipPick>(isNew ? { id: saving ? kinds[0]!.id : null, text: '' } : chipOf(props.initial!.kind, kinds, 'other'))
const limitFilled = ref('')
function pickKind(id: string) {
  kindPick.value = { id, text: kindPick.value.text }
  const x = edit.value!
  if (!saving && LIMITS[id] !== undefined && (x.annualLimit === null || x.annualLimit === undefined)) {
    x.annualLimit = LIMITS[id]!
    limitFilled.value = kinds.find((k) => k.id === id)!.label
  }
}
/** the typed text is kept for a later 기타; pressing the chosen chip again chooses none (an empty kind, as the API takes) */
const clearKind = () => { kindPick.value = { id: null, text: kindPick.value.text } }
if (isNew && !saving) pickKind(kinds[0]!.id)
const kindModel = computed({ get: () => kindPick.value.id ?? '', set: (id: string) => pickKind(id) })
const kindText = computed({ get: () => kindPick.value.text, set: (v: string) => { kindPick.value = { id: kindPick.value.id, text: v } } })
function next() {
  if (!edit.value!.name.trim()) { ed.error.value = t('budget.editor.needName'); return }
  ed.error.value = ''
  step.value = 2
}

// ---------- step 2 ----------
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => { edit.value!.amount = (v ?? '') as number },
})
const goal = computed({ get: () => edit.value!.goal ?? null, set: (v: number | null) => { edit.value!.goal = v } })
const limit = computed({ get: () => edit.value!.annualLimit ?? null, set: (v: number | null) => { edit.value!.annualLimit = v; limitFilled.value = '' } })
const pct = ref<number | null>(((p) => (p === '' ? null : p))(percentOfRatio(props.initial?.ratio)))
const monthlyOfPct = computed(() => ratioAmount(props.total, ratioOfPercent(pct.value)))
const month = computed(() => groupAt(props.group, store.accounts, store.phases, store.targets, store.settings, now))
const others = computed(() => month.value.rows.filter((r) => r.account.id !== edit.value?.id).reduce((a, r) => a + r.amount, 0))

const termPick = ref<ChipPick>(isNew ? { id: 'm12', text: '' } : chipOf(props.initial!.term, terms, 'other'))
const termModel = computed({ get: () => termPick.value.id ?? '', set: (id: string) => { termPick.value = { id, text: termPick.value.text } } })
const termText = computed({ get: () => termPick.value.text, set: (v: string) => { termPick.value = { id: termPick.value.id, text: v } } })

const keptFrom = props.initial ? (props.initial.from ?? null) : null
const fromSel = ref<FromChoice>(props.initial ? fromChoice(props.initial.from, now) : 'next')
const fromOpts = computed(() => [
  ...(props.initial && fromChoice(keptFrom, now) === 'kept' ? [{ id: 'kept' as FromChoice, label: keptFrom ? t('budget.editor.fromKept', { ym: keptFrom }) : t('budget.editor.fromStart') }] : []),
  { id: 'now' as FromChoice, label: t('budget.editor.fromNow') },
  { id: 'next' as FromChoice, label: t('budget.editor.fromNext') },
])

const numbers = computed(() => phaseNumbers(store.phases))
const phaseList = computed(() => [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)))
const phaseValue = (id: string) => edit.value!.amounts?.[id] ?? null
function setPhase(id: string, v: number | null) {
  const a = (edit.value!.amounts ??= {})
  if (v === null) delete a[id]
  else a[id] = v
}

function save() {
  const x = edit.value
  if (!x) return
  x.group = props.group
  x.kind = chipValue(kindPick.value, kinds, 'other', otherKind)
  if (saving) x.term = chipValue(termPick.value, terms, 'other', '')
  x.from = fromOf(fromSel.value, keptFrom, now)
  // the split decides which of the two the menu reads; the other is sent back as stored
  if (props.mode === 'ratio') x.ratio = ratioOfPercent(pct.value)
  void ed.save()
}

// ---------- delete ----------
const askDel = ref(false)
const delTransfers = computed(() => (props.initial ? transfersOf(store.transfers, props.initial.id).length : 0))
const delAmount = computed(() => month.value.rows.find((r) => r.account.id === props.initial?.id)?.amount ?? 0)
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog v-if="edit" :title="title" :hint="t('budget.v.editorDesc', { cat })" :width="680" :steps="steps" :step="step" data-testid="budget-editor" @close="ed.close">
    <Note v-if="edit.stopFrom" warn>{{ t('budget.editor.stoppedNote', { ym: edit.stopFrom }) }}</Note>

    <template v-if="step === 1">
      <div class="fld">
        <span id="bi-kind-l" class="lbl">{{ t(saving ? 'budget.editor.kindSaving' : 'budget.editor.kindInvest') }}</span>
        <Chips v-model="kindModel" :items="kinds" labelledby="bi-kind-l" clearable data-testid="bi-kind" @clear="clearKind" />
        <TextInput v-if="kindPick.id === 'other'" v-model="kindText" autocomplete="off" :placeholder="t('budget.editor.kindOther')" data-testid="bi-kind-other" :aria-label="t('budget.editor.kindOther')" />
        <span v-if="limitFilled" class="hint">{{ t('budget.editor.limitFilled', { kind: limitFilled }) }}</span>
      </div>
      <Field v-slot="{ id }" :label="t('budget.editor.name')" req>
        <TextInput :id="id" v-model="edit.name" autocomplete="off" :placeholder="t(saving ? 'budget.editor.namePhSaving' : 'budget.editor.namePhInvest')" data-testid="bi-name" />
      </Field>
      <div class="g2">
        <Field v-slot="{ id }" :label="t(saving ? 'budget.editor.bank' : 'budget.editor.bankInvest')" opt>
          <TextInput :id="id" v-model="bank" autocomplete="off" :placeholder="t(saving ? 'budget.editor.bankPh' : 'budget.editor.bankPhInvest')" data-testid="bi-bank" />
        </Field>
        <Field v-slot="{ id, hid }" :label="t('budget.editor.last4')" opt :hint="t('budget.editor.last4Hint')">
          <TextInput :id="id" v-model="last4" inputmode="numeric" autocomplete="off" :placeholder="t('budget.editor.last4Ph')" :describedby="hid" data-testid="bi-last4" />
        </Field>
      </div>
    </template>

    <template v-else>
      <div v-if="props.mode === 'amount'" class="fld">
        <span class="lbl"><label for="bi-amount">{{ t('budget.editor.amountGroup') }}</label><span class="req" aria-hidden="true">*</span> <HelpButton :text="t('budget.editor.amountTipGroup', { others: wonText(others), cat })" /></span>
        <MoneyInput id="bi-amount" v-model="amount" data-testid="bi-amount" />
        <span class="hint">{{ t('budget.v.splitIsAmount', { cat }) }}</span>
      </div>
      <div v-else class="fld">
        <span class="lbl"><label for="bi-pct">{{ t('budget.editor.ratio', { cat }) }}</label><span class="req" aria-hidden="true">*</span> <HelpButton :text="t('budget.editor.ratioTip', { cat, total: wonText(props.total) })" /></span>
        <MoneyInput id="bi-pct" v-model="pct" decimal prefix="" suffix="%" describedby="bi-pct-h" data-testid="bi-pct" />
        <span id="bi-pct-h" class="hint num">{{ t('budget.editor.ratioMonthly', { amount: wonText(monthlyOfPct) }) }} · {{ t('budget.v.splitIsRatio', { cat }) }}</span>
      </div>
      <div v-if="props.mode === 'amount' && phaseList.length" class="fld">
        <span class="lbl">{{ t('budget.editor.phases') }} <span class="opt">{{ t('kit.optional') }}</span></span>
        <span class="hint">{{ t('budget.editor.phasesHint') }}</span>
        <div class="g2">
          <Field v-for="p in phaseList" :key="p.id" v-slot="{ id }" :label="t('budget.editor.phaseLabel', { n: numbers[p.id] ?? 0, name: p.name })" :hint="p.to ? t('budget.editor.phaseRange', { from: p.from, to: p.to }) : t('budget.editor.phaseOpen', { from: p.from })">
            <MoneyInput :id="id" :model-value="phaseValue(p.id)" :data-testid="`bi-ph-${p.id}`" @update:model-value="setPhase(p.id, $event)" />
          </Field>
        </div>
      </div>
      <template v-if="saving">
        <div class="g2">
          <div class="fld">
            <span class="lbl"><label for="bi-rate">{{ t('budget.editor.rate') }}</label> <span class="opt">{{ t('kit.optional') }}</span> <HelpButton :text="t('budget.editor.rateTip')" /></span>
            <TextInput id="bi-rate" v-model="rate" autocomplete="off" :placeholder="t('budget.editor.ratePh')" data-testid="bi-rate" />
          </div>
          <div class="fld">
            <span class="lbl"><label for="bi-goal">{{ t('budget.editor.goal') }}</label> <span class="opt">{{ t('kit.optional') }}</span> <HelpButton :text="t('budget.editor.goalTip')" /></span>
            <MoneyInput id="bi-goal" v-model="goal" data-testid="bi-goal" />
            <span class="hint">{{ t('budget.editor.goalPh') }}</span>
          </div>
        </div>
        <div class="fld">
          <span id="bi-term-l" class="lbl">{{ t('budget.editor.term') }} <span class="opt">{{ t('kit.optional') }}</span></span>
          <Chips v-model="termModel" :items="terms" labelledby="bi-term-l" data-testid="bi-term" />
          <TextInput v-if="termPick.id === 'other'" v-model="termText" autocomplete="off" :placeholder="t('budget.editor.termPh')" :aria-label="t('budget.editor.termOther')" data-testid="bi-term-other" />
        </div>
        <Field v-slot="{ id, hid }" :label="t('budget.editor.afterMaturity')" opt :hint="t('budget.editor.afterMaturityHint')">
          <TextInput :id="id" v-model="after" autocomplete="off" :placeholder="t('budget.editor.afterMaturityPh')" :describedby="hid" data-testid="bi-after" />
        </Field>
      </template>
      <div v-else class="fld">
        <span class="lbl"><label for="bi-limit">{{ t('budget.editor.limit') }}</label> <span class="opt">{{ t('kit.optional') }}</span> <HelpButton :text="t('budget.editor.limitTip')" /></span>
        <MoneyInput id="bi-limit" v-model="limit" data-testid="bi-limit" />
        <span v-if="limitFilled" class="hint">{{ t('budget.editor.limitFilled', { kind: limitFilled }) }}</span>
      </div>
      <div class="fld">
        <span id="bi-from-l" class="lbl">{{ t('budget.editor.from') }}</span>
        <Seg v-model="fromSel" :items="fromOpts" labelledby="bi-from-l" data-testid="bi-from" />
        <span class="hint">{{ t('budget.v.fromHint') }}</span>
      </div>
      <Field v-slot="{ id }" :label="t('budget.editor.note')" opt><TextArea :id="id" v-model="note" :placeholder="t('budget.editor.notePh')" data-testid="bi-note" /></Field>
    </template>

    <DangerBox v-if="!isNew" :title="t(saving ? 'budget.editor.deleteSaving' : 'budget.editor.deleteInvest')" :text="t('budget.editor.deleteGroupText')">
      <Button sm kind="bad" icon="trash" data-testid="bi-delete" @click="askDel = true">{{ t('common.delete') }}</Button>
    </DangerBox>
    <Note v-if="ed.error.value" warn role="alert">{{ ed.error.value }}</Note>
    <template #foot>
      <Button v-if="step > 1" sm icon="chev-l" @click="step = 1">{{ t('common.back') }}</Button>
      <span class="hint" style="flex-grow:1">{{ step < 2 ? t('common.stepOf', { n: step, total: 2 }) : t('budget.v.saveNow') }}</span>
      <Button sm kind="ghost" @click="ed.close">{{ t('common.cancel') }}</Button>
      <Button v-if="step < 2" sm kind="pri" icon-end="chev-r" data-testid="bi-next" @click="next">{{ t('common.next') }}</Button>
      <Button v-else sm kind="pri" :disabled="ed.busy.value" data-testid="bi-save" @click="save">{{ t('common.save') }}</Button>
    </template>
  </Dialog>

  <Dialog v-if="askDel && edit && props.initial" :title="t(saving ? 'budget.editor.deleteTitleSaving' : 'budget.editor.deleteTitleInvest', { name: props.initial.name })" :width="480" @close="askDel = false">
    <Note>{{ props.mode === 'ratio' ? t('budget.editor.deleteBodyRatio', { amount: wonText(delAmount) }) : t('budget.editor.deleteBodyAmount', { amount: wonText(delAmount), cat }) }}</Note>
    <Note>{{ t('budget.editor.deleteBodyRecords') }}</Note>
    <Note v-if="delTransfers" data-testid="delete-note">{{ t('transfers.deleteNote', { n: delTransfers }) }}</Note>
    <template #foot>
      <span style="flex-grow:1" />
      <Button sm kind="ghost" @click="askDel = false">{{ t('budget.editor.keep') }}</Button>
      <Button sm kind="danger" :disabled="ed.busy.value" data-testid="bi-delete-yes" @click="confirmDelete">{{ t('common.delete') }}</Button>
    </template>
  </Dialog>
</template>
