<script setup lang="ts">
import { targetsOf, transfersOf } from '@allot/core/accounts'
import {
  chipOf,
  chipValue,
  fromChoice,
  fromOf,
  percentOfRatio,
  ratioAmount,
  ratioOfPercent,
  type Chip,
  type ChipPick,
  type FromChoice,
} from '@allot/core/budget-page'
import {
  ACCOUNT_USES,
  addYm,
  groupAt,
  groupOf,
  phaseNumbers,
  splitOf,
  ymLabel,
} from '@allot/core/calc'
import type { Account, AccountUse, BudgetGroup } from '@allot/core/data/types'
// 통장 추가·수정 — the one account dialog (spec 023 R-2, D-3): the money flow's AccountEditor and the Savings / Investment
// BudgetItemEditor merged, every field of both kept. The whole stored row goes back, so a field the dialog does not show
// for the chosen kind keeps its value.
// Step 1 기본 정보: 종류 (use: 생활·구독·저축·투자·기타 — the one value every screen reads, R-1), name*, icon (none = the
// default of its kind), for 저축·투자 the product kind (chips; 기타 → free text; pressing the chosen chip again chooses none;
// ISA / 연금저축 / IRP fill an empty annual limit), bank, last 4 digits, the one-line memo (the old 역할 free text, Q-1),
// money in / out as free text, and for a saved account the targets it receives (read only).
// Step 2 돈: for 저축·투자 the monthly amount (amount split; required) or the share in % (ratio split), the phase amounts
// (amount split), 금리 · 기간 (chips; 직접 입력) · 만기 후 (저축); for every account the buffer (empty = 0), goal and yearly
// limit (empty = none); for 저축·투자 언제부터; memo. The split is the menu's (set on its page), not the item's.
// An account that leaves 저축·투자 drops its monthly amount, ratio and phase amounts (the API keeps them for items only,
// as it did) — the dialog says so first. A stopped account (stopFrom) can be sent to again (다시 보내기). The API decides
// what is valid and its message is shown; delete asks first and says what goes with the account.
import { computed, ref, watch } from 'vue'

import { t, type MessageKey } from '../../i18n'
import { wonText } from '../../lib/format'
import { accountDefault, knownIcon } from '../../lib/icon-pick'
import { thisYm } from '../../lib/month'
import { store } from '../../lib/store'
import { useEditor } from '../../lib/useEditor'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import type { IconName } from '../ui/icons'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import Seg from '../ui/Seg.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'

const props = defineProps<{
  initial: Account | null
  /** the kind a new account starts with (the Savings / Investment page's 상품 추가 passes its menu) */
  use?: AccountUse
  /** the step it opens on (1 = the first) */
  startStep?: number
  /** the menu's total of the month the page shows (ratio split); left out = this month's */
  total?: number
}>()
const emit = defineEmits<{ close: [] }>()

const now = thisYm()
const startUse: AccountUse = props.initial?.use ?? props.use ?? 'other'
const startGroup = groupOf({ use: startUse })
const blank = (): Account => ({
  id: '',
  name: '',
  role: '',
  inflow: '',
  outflow: '',
  bank: '',
  last4: '',
  kind: '',
  rate: '',
  term: '',
  buffer: 0,
  goal: null,
  annualLimit: null,
  use: startUse,
  amount: (startGroup && splitOf(startGroup, store.settings) === 'amount' ? '' : 0) as number,
  ratio: null,
  from: startGroup ? addYm(now, 1) : null,
  stopFrom: null,
  goalAck: null,
  note: '',
  amounts: {},
  afterMaturity: '',
  icon: null,
})
const step = ref(props.startStep ?? 1)
const group = computed<BudgetGroup | null>(() => groupOf(edit.value))
const mode = computed(() => (group.value ? splitOf(group.value, store.settings) : 'amount'))
function validate(x: Account) {
  if (!x.name.trim()) {
    step.value = 1
    return t('payroll.needAccountName')
  }
  if (group.value && mode.value === 'amount' && typeof x.amount !== 'number') {
    step.value = 2
    return t('budget.editor.needAmount')
  }
  return null
}
const ed = useEditor('accounts', blank, validate)
const edit = ed.item
ed.open(props.initial ?? undefined)
if (edit.value) {
  edit.value.note ??= ''
  edit.value.amounts ??= {}
  edit.value.afterMaturity ??= ''
  edit.value.use ??= startUse
}
watch(edit, (v) => {
  if (!v) emit('close')
})
const isNew = !props.initial
const title = props.initial
  ? startGroup
    ? t(startGroup === 'saving' ? 'budget.editor.editSaving' : 'budget.editor.editInvest', {
        name: props.initial.name,
      })
    : t('accounts.editor.editTitle')
  : startGroup
    ? t(startGroup === 'saving' ? 'budget.editor.addSaving' : 'budget.editor.addInvest')
    : t('accounts.editor.addTitle')
const steps = computed(() => [t('accounts.editor.stepBasic'), t('accounts.editor.stepMoney')])
const isPay = computed(() => !!edit.value?.id && edit.value.id === store.settings.payAccountId)

// ---------- 종류 (R-1) ----------
const uses = computed<Chip[]>(() =>
  ACCOUNT_USES.map((id) => ({ id, label: t(`mf.kind.${id}` as MessageKey) })),
)
const useModel = computed({
  get: () => edit.value?.use ?? 'other',
  set: (v: string) => {
    edit.value!.use = v as AccountUse
  },
})
/** a saved item that leaves the menu loses its monthly amount, ratio and phase amounts (said before the save) */
const leaves = computed(() => !!props.initial && !!groupOf(props.initial) && !group.value)

// text fields the stored row may lack (an account saved before the field existed): shown empty, written only when typed
const text = (k: 'bank' | 'last4' | 'rate' | 'note' | 'afterMaturity' | 'role') =>
  computed({
    get: () => edit.value?.[k] ?? '',
    set: (v: string) => {
      edit.value![k] = v
    },
  })
const bank = text('bank')
const last4 = text('last4')
const rate = text('rate')
const note = text('note')
const after = text('afterMaturity')
const memo = text('role')

// S-19: null = the default of its kind; a stored name the picker does not know is kept until another is picked (S-22)
const fallback = computed(() => accountDefault(edit.value ?? {}))
const iconDef = computed(() => !knownIcon(edit.value?.icon))
const icon = computed({
  get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value,
  set: (v: IconName) => {
    edit.value!.icon = v
  },
})
const receives = computed(() => (edit.value?.id ? targetsOf(store.targets, edit.value.id) : []))

// ---------- the product kind of a Savings / Investment item (spec 013 S-5) ----------
const KIND_IDS: Record<BudgetGroup, string[]> = {
  saving: ['fixed', 'free', 'parking', 'deposit', 'other'],
  invest: ['isa', 'pension', 'irp', 'cma', 'stock', 'other'],
}
/** The annual limits a kind chip fills in when the field is empty (S-5; the user can change them). */
const LIMITS: Record<string, number> = { isa: 20_000_000, pension: 6_000_000, irp: 9_000_000 }
const kindsOf = (g: BudgetGroup): Chip[] =>
  KIND_IDS[g].map((id) => ({ id, label: t(`budget.kinds.${g}.${id}` as MessageKey) }))
const kinds = computed(() => (group.value ? kindsOf(group.value) : []))
const otherKind = computed(() => kinds.value.find((k) => k.id === 'other')?.label ?? '')
const kindPick = ref<ChipPick>({ id: null, text: '' })
const limitFilled = ref('')
function pickKind(id: string) {
  kindPick.value = { id, text: kindPick.value.text }
  const x = edit.value!
  if (
    group.value === 'invest' &&
    LIMITS[id] !== undefined &&
    (x.annualLimit === null || x.annualLimit === undefined)
  ) {
    x.annualLimit = LIMITS[id]!
    limitFilled.value = kinds.value.find((k) => k.id === id)!.label
  }
}
/** the chips of the menu the account is in now: the stored kind read against them; a new item starts on the first chip */
function readKind(g: BudgetGroup | null) {
  if (!g) return
  const stored = edit.value?.kind ?? ''
  if (stored) kindPick.value = chipOf(stored, kindsOf(g), 'other')
  else if (isNew) {
    kindPick.value = { id: null, text: kindPick.value.text }
    pickKind(kindsOf(g)[0]!.id)
  } else kindPick.value = { id: null, text: '' }
}
readKind(group.value)
watch(group, (g) => readKind(g))
/** the typed text is kept for a later 기타; pressing the chosen chip again chooses none (an empty kind, as the API takes) */
const clearKind = () => {
  kindPick.value = { id: null, text: kindPick.value.text }
}
const kindModel = computed({
  get: () => kindPick.value.id ?? '',
  set: (id: string) => pickKind(id),
})
const kindText = computed({
  get: () => kindPick.value.text,
  set: (v: string) => {
    kindPick.value = { id: kindPick.value.id, text: v }
  },
})
const cat = computed(() => (group.value ? t(`budget.${group.value}.cat` as MessageKey) : ''))

function next() {
  if (!edit.value!.name.trim()) {
    ed.error.value = t('payroll.needAccountName')
    return
  }
  ed.error.value = ''
  step.value = 2
}

// ---------- step 2 ----------
const amount = computed({
  get: () => (typeof edit.value!.amount === 'number' ? edit.value!.amount : null),
  set: (v: number | null) => {
    edit.value!.amount = (v ?? '') as number
  },
})
const buffer = computed({
  get: () => edit.value?.buffer ?? null,
  set: (v: number | null) => {
    edit.value!.buffer = v as number
  },
})
const goal = computed({
  get: () => edit.value?.goal ?? null,
  set: (v: number | null) => {
    edit.value!.goal = v
  },
})
const limit = computed({
  get: () => edit.value?.annualLimit ?? null,
  set: (v: number | null) => {
    edit.value!.annualLimit = v
    limitFilled.value = ''
  },
})
const pct = ref<number | null>(((p) => (p === '' ? null : p))(percentOfRatio(props.initial?.ratio)))
const month = computed(() =>
  group.value
    ? groupAt(group.value, store.accounts, store.phases, store.targets, store.settings, now)
    : null,
)
const total = computed(() => props.total ?? month.value?.total ?? 0)
const monthlyOfPct = computed(() => ratioAmount(total.value, ratioOfPercent(pct.value)))
const others = computed(() =>
  (month.value?.rows ?? [])
    .filter((r) => r.account.id !== edit.value?.id)
    .reduce((a, r) => a + r.amount, 0),
)

const TERM_IDS = ['m6', 'm12', 'm24', 'none', 'other'] as const
const terms: Chip[] = TERM_IDS.map((id) => ({
  id,
  label: t(`budget.terms.${id}` as MessageKey),
}))
const termPick = ref<ChipPick>(
  isNew ? { id: 'm12', text: '' } : chipOf(props.initial!.term, terms, 'other'),
)
const termModel = computed({
  get: () => termPick.value.id ?? '',
  set: (id: string) => {
    termPick.value = { id, text: termPick.value.text }
  },
})
const termText = computed({
  get: () => termPick.value.text,
  set: (v: string) => {
    termPick.value = { id: termPick.value.id, text: v }
  },
})

const keptFrom = props.initial ? (props.initial.from ?? null) : null
const fromSel = ref<FromChoice>(props.initial ? fromChoice(props.initial.from, now) : 'next')
const fromOpts = computed(() => [
  ...(props.initial && fromChoice(keptFrom, now) === 'kept'
    ? [
        {
          id: 'kept' as FromChoice,
          label: keptFrom
            ? t('budget.editor.fromKept', { ym: keptFrom })
            : t('budget.editor.fromStart'),
        },
      ]
    : []),
  { id: 'now' as FromChoice, label: t('budget.editor.fromNow') },
  { id: 'next' as FromChoice, label: t('budget.editor.fromNext') },
])

const numbers = computed(() => phaseNumbers(store.phases))
const phaseList = computed(() =>
  [...store.phases].sort((a, b) => (numbers.value[a.id] ?? 0) - (numbers.value[b.id] ?? 0)),
)
const phaseValue = (id: string) => edit.value!.amounts?.[id] ?? null
function setPhase(id: string, v: number | null) {
  const a = (edit.value!.amounts ??= {})
  if (v === null) delete a[id]
  else a[id] = v
}

function save() {
  const x = edit.value
  if (!x) return
  if (x.buffer === null || x.buffer === undefined) x.buffer = 0
  const g = group.value
  if (g) {
    x.kind = chipValue(kindPick.value, kinds.value, 'other', otherKind.value)
    if (g === 'saving') x.term = chipValue(termPick.value, terms, 'other', '')
    x.from = fromOf(fromSel.value, keptFrom, now)
    // the split decides which of the two the menu reads; the other is sent back as stored
    if (mode.value === 'ratio') x.ratio = ratioOfPercent(pct.value)
    if (typeof x.amount !== 'number' && mode.value === 'ratio') x.amount = 0
  } else {
    // only a Savings / Investment item carries these (the API's rule since spec 013 S-9)
    x.amount = 0
    x.ratio = null
    x.amounts = {}
  }
  void ed.save()
}
/** 다시 보내기 (S-7): clear the stop month and save. */
function resume() {
  if (!edit.value) return
  edit.value.stopFrom = null
  save()
}

// ---------- delete ----------
const askDel = ref(false)
const delTransfers = computed(() =>
  props.initial ? transfersOf(store.transfers, props.initial.id).length : 0,
)
const delAmount = computed(
  () => month.value?.rows.find((r) => r.account.id === props.initial?.id)?.amount ?? 0,
)
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog
    v-if="edit"
    :title="title"
    :hint="t('accounts.editor.desc')"
    :width="680"
    :steps="steps"
    :step="step"
    data-testid="account-dialog"
    @close="ed.close"
  >
    <Note
      v-if="edit.stopFrom"
      warn
      data-testid="account-stopped"
    >
      {{ t('accounts.editor.stoppedText', { ym: ymLabel(edit.stopFrom) }) }}
      <Button
        sm
        :disabled="ed.busy.value"
        class="ml-2!"
        @click="resume"
        >{{ t('accounts.editor.resume') }}</Button
      >
    </Note>

    <template v-if="step === 1">
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="ac-use-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('accounts.editor.use')
          }}<span
            class="text-warn-ink"
            aria-hidden="true"
            >*</span
          >
          <HelpButton
            :text="
              group
                ? `${t('accounts.editor.useTip')}\n${t('accounts.editor.useItem')}`
                : t('accounts.editor.useTip')
            "
          />
        </span>
        <Chips
          v-model="useModel"
          :items="uses"
          labelledby="ac-use-l"
          data-testid="ac-use"
        />
        <span
          v-if="isPay"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('accounts.editor.usePay') }}</span
        >
      </div>
      <Note
        v-if="leaves"
        warn
        data-testid="ac-leaves"
        >{{
          t('accounts.editor.leaveItem', {
            cat: t(`budget.${groupOf(props.initial)}.cat` as MessageKey),
          })
        }}</Note
      >
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('payroll.account')"
        req
      >
        <TextInput
          :id="id"
          v-model="edit.name"
          autocomplete="off"
          :placeholder="
            group
              ? t(group === 'saving' ? 'budget.editor.namePhSaving' : 'budget.editor.namePhInvest')
              : undefined
          "
          data-testid="ac-name"
        />
      </Field>
      <Field
        class="gap-2!"
        :label="t('kit.icon')"
        as-button
      >
        <IconPicker
          v-model="icon"
          :def="iconDef"
          can-def
          :note="t('fa.acc.iconNote')"
          @def="edit.icon = null"
        />
      </Field>
      <div
        data-testid="field"
        v-if="group"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="bi-kind-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{
            t(group === 'saving' ? 'budget.editor.kindSaving' : 'budget.editor.kindInvest')
          }}</span
        >
        <Chips
          :key="group"
          v-model="kindModel"
          :items="kinds"
          labelledby="bi-kind-l"
          clearable
          data-testid="bi-kind"
          @clear="clearKind"
        />
        <TextInput
          v-if="kindPick.id === 'other'"
          v-model="kindText"
          autocomplete="off"
          :placeholder="t('budget.editor.kindOther')"
          data-testid="bi-kind-other"
          :aria-label="t('budget.editor.kindOther')"
        />
        <span
          v-if="limitFilled"
          class="m-0 text-13 leading-[1.45] text-ink-3"
          >{{ t('budget.editor.limitFilled', { kind: limitFilled }) }}</span
        >
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
          <Field
            class="gap-2!"
            v-slot="{ id }"
            :label="t(group === 'invest' ? 'budget.editor.bankInvest' : 'accounts.editor.bank')"
            opt
          >
            <TextInput
              :id="id"
              v-model="bank"
              autocomplete="off"
              :placeholder="
                group
                  ? t(group === 'saving' ? 'budget.editor.bankPh' : 'budget.editor.bankPhInvest')
                  : undefined
              "
              data-testid="ac-bank"
            />
          </Field>
          <Field
            class="gap-2!"
            v-slot="{ id }"
            :label="t('accounts.editor.last4')"
            opt
          >
            <TextInput
              :id="id"
              v-model="last4"
              inputmode="numeric"
              autocomplete="off"
              :placeholder="t('accounts.editor.last4Ph')"
              data-testid="ac-last4"
            />
          </Field>
        </div>
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
          t('accounts.editor.bankHint')
        }}</span>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.editor.memo')"
        opt
        :hint="t('accounts.editor.memoHint')"
      >
        <TextInput
          :id="id"
          v-model="memo"
          autocomplete="off"
          data-testid="ac-role"
        />
      </Field>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('payroll.inflow')"
          opt
        >
          <TextInput
            :id="id"
            v-model="edit.inflow"
            autocomplete="off"
            data-testid="ac-in"
          />
        </Field>
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('payroll.outflow')"
          opt
        >
          <TextInput
            :id="id"
            v-model="edit.outflow"
            autocomplete="off"
            data-testid="ac-out"
          />
        </Field>
      </div>
      <Field
        class="gap-2!"
        v-if="edit.id"
        :label="t('accounts.editor.receives')"
        :hint="t('accounts.editor.receivesHint')"
        as-button
      >
        <ReadValue
          >{{
            receives.length
              ? receives.map((x) => x.name).join(', ')
              : t('accounts.editor.receivesNone')
          }}
        </ReadValue>
      </Field>
    </template>

    <template v-else>
      <template v-if="group">
        <div
          data-testid="field"
          v-if="mode === 'amount'"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            ><label for="bi-amount">{{ t('budget.editor.amountGroup') }}</label
            ><span
              class="text-warn-ink"
              aria-hidden="true"
              >*</span
            >
            <HelpButton
              :text="t('budget.editor.amountTipGroup', { others: wonText(others), cat })"
            />
          </span>
          <MoneyInput
            id="bi-amount"
            v-model="amount"
            data-testid="bi-amount"
          />
          <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
            t('budget.v.splitIsAmount', { cat })
          }}</span>
        </div>
        <div
          data-testid="field"
          v-else
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            ><label for="bi-pct">{{ t('budget.editor.ratio', { cat }) }}</label
            ><span
              class="text-warn-ink"
              aria-hidden="true"
              >*</span
            >
            <HelpButton :text="t('budget.editor.ratioTip', { cat, total: wonText(total) })" />
          </span>
          <MoneyInput
            id="bi-pct"
            v-model="pct"
            decimal
            prefix=""
            suffix="%"
            describedby="bi-pct-h"
            data-testid="bi-pct"
          />
          <span
            id="bi-pct-h"
            class="m-0 text-13 leading-[1.45] text-ink-3 tabular-nums"
            >{{ t('budget.editor.ratioMonthly', { amount: wonText(monthlyOfPct) }) }} ·
            {{ t('budget.v.splitIsRatio', { cat }) }}</span
          >
        </div>
        <div
          data-testid="field"
          v-if="mode === 'amount' && phaseList.length"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('budget.editor.phases') }}
            <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
          >
          <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
            t('budget.editor.phasesHint')
          }}</span>
          <div
            class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]"
          >
            <Field
              class="gap-2!"
              v-for="p in phaseList"
              :key="p.id"
              v-slot="{ id }"
              :label="t('budget.editor.phaseLabel', { n: numbers[p.id] ?? 0, name: p.name })"
              :hint="
                p.to
                  ? t('budget.editor.phaseRange', { from: p.from, to: p.to })
                  : t('budget.editor.phaseOpen', { from: p.from })
              "
            >
              <MoneyInput
                :id="id"
                :model-value="phaseValue(p.id)"
                :data-testid="`bi-ph-${p.id}`"
                @update:model-value="setPhase(p.id, $event)"
              />
            </Field>
          </div>
        </div>
        <template v-if="group === 'saving'">
          <div
            data-testid="field"
            class="fld flex min-w-0 flex-col gap-2"
          >
            <span
              data-testid="field-label"
              class="m-0 block text-13 font-semibold text-label"
              ><label for="bi-rate">{{ t('budget.editor.rate') }}</label> <span
                class="font-medium text-ink-3"
                >{{ t('kit.optional') }}</span
              >
              <HelpButton :text="t('budget.editor.rateTip')" />
            </span>
            <TextInput
              id="bi-rate"
              v-model="rate"
              autocomplete="off"
              :placeholder="t('budget.editor.ratePh')"
              data-testid="bi-rate"
            />
          </div>
          <div
            data-testid="field"
            class="fld flex min-w-0 flex-col gap-2"
          >
            <span
              data-testid="field-label"
              id="bi-term-l"
              class="m-0 block text-13 font-semibold text-label"
              >{{ t('budget.editor.term') }}
              <span class="font-medium text-ink-3">{{ t('kit.optional') }}</span></span
            >
            <Chips
              v-model="termModel"
              :items="terms"
              labelledby="bi-term-l"
              data-testid="bi-term"
            />
            <TextInput
              v-if="termPick.id === 'other'"
              v-model="termText"
              autocomplete="off"
              :placeholder="t('budget.editor.termPh')"
              :aria-label="t('budget.editor.termOther')"
              data-testid="bi-term-other"
            />
          </div>
          <Field
            class="gap-2!"
            v-slot="{ id, hid }"
            :label="t('budget.editor.afterMaturity')"
            opt
            :hint="t('budget.editor.afterMaturityHint')"
          >
            <TextInput
              :id="id"
              v-model="after"
              autocomplete="off"
              :placeholder="t('budget.editor.afterMaturityPh')"
              :describedby="hid"
              data-testid="bi-after"
            />
          </Field>
        </template>
      </template>
      <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
        <div
          data-testid="field"
          class="fld flex min-w-0 flex-col gap-2"
        >
          <span
            data-testid="field-label"
            class="m-0 block text-13 font-semibold text-label"
            >{{ t('accounts.editor.buffer') }}
            <HelpButton :text="t('accounts.editor.bufferTip')" />
          </span>
          <MoneyInput
            v-model="buffer"
            :label="t('accounts.editor.buffer')"
            data-testid="ac-buffer"
          />
          <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
            t('accounts.editor.bufferHint')
          }}</span>
        </div>
        <Field
          class="gap-2!"
          v-slot="{ id }"
          :label="t('accounts.editor.goal')"
          opt
          :hint="t('accounts.editor.goalHint')"
        >
          <MoneyInput
            :id="id"
            v-model="goal"
            data-testid="ac-goal"
          />
        </Field>
      </div>
      <div
        data-testid="field"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-13 font-semibold text-label"
          ><label for="ac-limit">{{ t('accounts.editor.annualLimit') }}</label> <span
            class="font-medium text-ink-3"
            >{{ t('kit.optional') }}</span
          >
          <HelpButton :text="t('budget.editor.limitTip')" />
        </span>
        <MoneyInput
          id="ac-limit"
          v-model="limit"
          data-testid="ac-limit"
        />
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
          limitFilled
            ? t('budget.editor.limitFilled', { kind: limitFilled })
            : t('accounts.editor.limitHint')
        }}</span>
      </div>
      <div
        data-testid="field"
        v-if="group"
        class="fld flex min-w-0 flex-col gap-2"
      >
        <span
          data-testid="field-label"
          id="bi-from-l"
          class="m-0 block text-13 font-semibold text-label"
          >{{ t('budget.editor.from') }}</span
        >
        <Seg
          class="flex! w-full!"
          v-model="fromSel"
          :items="fromOpts"
          labelledby="bi-from-l"
          data-testid="bi-from"
        />
        <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('budget.v.fromHint') }}</span>
      </div>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('accounts.editor.note')"
        opt
        ><TextArea
          :id="id"
          v-model="note"
          :placeholder="group ? t('budget.editor.notePh') : undefined"
          data-testid="ac-note"
      /></Field>
    </template>

    <DangerBox
      v-if="!isNew"
      :title="t('fa.acc.deleteHead')"
      :text="startGroup ? t('budget.editor.deleteGroupText') : t('fa.acc.deleteText')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        data-testid="ac-delete"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="ed.error.value"
      warn
      role="alert"
      >{{ ed.error.value }}</Note
    >
    <template #foot>
      <Button
        v-if="step > 1"
        sm
        icon="chev-l"
        @click="step = 1"
        >{{ t('common.back') }}</Button
      >
      <span class="grow text-13 text-ink-3">{{ t('common.stepOf', { n: step, total: 2 }) }}</span>
      <Button
        sm
        kind="ghost"
        @click="ed.close"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        v-if="step < 2"
        sm
        kind="pri"
        icon-end="chev-r"
        data-testid="ac-next"
        @click="next"
        >{{ t('common.next') }}</Button
      >
      <Button
        v-else
        sm
        kind="pri"
        :disabled="ed.busy.value"
        data-testid="ac-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>

  <Dialog
    v-if="askDel && edit && props.initial"
    :title="t('common.deleteAsk', { name: props.initial.name })"
    :width="480"
    @close="askDel = false"
  >
    <Note v-if="startGroup">{{
      splitOf(startGroup, store.settings) === 'ratio'
        ? t('budget.editor.deleteBodyRatio', {
            amount: wonText(delAmount),
          })
        : t('budget.editor.deleteBodyAmount', {
            amount: wonText(delAmount),
            cat: t(`budget.${startGroup}.cat` as MessageKey),
          })
    }}</Note>
    <Note v-if="startGroup">{{ t('budget.editor.deleteBodyRecords') }}</Note>
    <Note
      v-if="delTransfers"
      data-testid="delete-note"
      >{{ t('transfers.deleteNote', { n: delTransfers }) }}</Note
    >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('fa.keep') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="ed.busy.value"
        data-testid="ac-delete-yes"
        @click="confirmDelete"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
