<script setup lang="ts">
// 통장 추가·수정 (spec 013 S-5, S-7, S-11; spec 019 S-19; 0.1.10 rebuild in the kit's large dialog with two steps).
// Step 1 기본 정보: name*, icon (none = the default of its kind), bank, last 4 digits, role (the chips only fill the free
// text; any text already stored stays as it is), money in / out as free text, and for a saved account the targets it
// receives (read only). Step 2 돈: buffer (empty = 0), goal and yearly limit (empty = none), memo. The whole stored row
// goes back, so the fields this editor does not show (group, amount, ratio, from, kind, rate, term, goalAck, amounts)
// keep their values. A stopped account (stopFrom) can be sent to again here (다시 보내기). The API decides what is valid
// (the last 4 digits, amounts) and its message is shown; delete asks first and says how many regular transfers go with it.
import { computed, ref, watch } from 'vue'
import Button from '../ui/Button.vue'
import Chips from '../ui/Chips.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import HelpButton from '../ui/HelpButton.vue'
import IconPicker from '../ui/IconPicker.vue'
import MoneyInput from '../ui/MoneyInput.vue'
import Note from '../ui/Note.vue'
import ReadValue from '../ui/ReadValue.vue'
import TextArea from '../ui/TextArea.vue'
import TextInput from '../ui/TextInput.vue'
import type { IconName } from '../ui/icons'
import { t } from '../../i18n'
import { accountDefault, knownIcon } from '../../lib/icon-pick'
import { targetsOf, transfersOf } from '../../lib/accounts'
import { ymLabel } from '../../lib/calc'
import { useEditor } from '../../lib/useEditor'
import { store } from '../../lib/store'
import type { Account } from '../../data/types'

const props = defineProps<{ initial: Account | null }>()
const emit = defineEmits<{ close: [] }>()

const blank = (): Account => ({ id: '', name: '', role: '', inflow: '', outflow: '', bank: '', last4: '', buffer: 0, goal: null, annualLimit: null, note: '', icon: null })
/** the step shown, 1-based (the kit's Dialog) */
const step = ref(1)
const ed = useEditor('accounts', blank, (a) => {
  if (!a.name.trim()) { step.value = 1; return t('payroll.needAccountName') }
  return null
})
const edit = ed.item
ed.open(props.initial ?? undefined)
watch(edit, (v) => { if (!v) emit('close') })
const isNew = !props.initial
const title = props.initial ? t('accounts.editor.editTitle') : t('accounts.editor.addTitle')
const steps = computed(() => [t('accounts.editor.stepBasic'), t('accounts.editor.stepMoney')])

// text fields the stored row may lack (an account saved before the field existed): shown empty, written only when typed
const text = (k: 'bank' | 'last4' | 'note') => computed({ get: () => edit.value?.[k] ?? '', set: (v: string) => { edit.value![k] = v } })
const bank = text('bank')
const last4 = text('last4')
const note = text('note')

/** The role chips (S-5): they fill the free-text role; the stored words of 0.1.6 (저축·투자) are kept as typed. */
const ROLE_KEYS = ['roleIn', 'roleFixed', 'roleLiving', 'roleSaving', 'roleInvest', 'roleEtc'] as const
const roleChips = computed(() => ROLE_KEYS.map((k) => ({ id: t(`payroll.${k}`), label: t(`payroll.${k}`) })))
const role = computed({ get: () => edit.value?.role ?? '', set: (v: string) => { edit.value!.role = v } })

// S-19: null = the default of its kind; a stored name the picker does not know is kept until another is picked (S-22)
const fallback = computed(() => accountDefault(edit.value ?? {}))
const iconDef = computed(() => !knownIcon(edit.value?.icon))
const icon = computed({ get: (): IconName => knownIcon(edit.value?.icon) ?? fallback.value, set: (v: IconName) => { edit.value!.icon = v } })

const receives = computed(() => (edit.value?.id ? targetsOf(store.targets, edit.value.id) : []))

// Amounts: an emptied buffer is 0 (its default, set on save); an emptied goal or limit is none (null).
const buffer = computed({ get: () => edit.value?.buffer ?? null, set: (v: number | null) => { edit.value!.buffer = v as number } })
const goal = computed({ get: () => edit.value?.goal ?? null, set: (v: number | null) => { edit.value!.goal = v } })
const annualLimit = computed({ get: () => edit.value?.annualLimit ?? null, set: (v: number | null) => { edit.value!.annualLimit = v } })

function next() {
  if (!edit.value!.name.trim()) { ed.error.value = t('payroll.needAccountName'); return }
  ed.error.value = ''
  step.value = 2
}
function save() {
  const a = edit.value
  if (!a) return
  if (a.buffer === null || a.buffer === undefined) a.buffer = 0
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
// the delete question says how many regular transfers go with the account (spec 019 S-9)
const xferN = computed(() => (props.initial ? transfersOf(store.transfers, props.initial.id).length : 0))
async function confirmDelete() {
  askDel.value = false
  await ed.remove()
}
</script>

<template>
  <Dialog v-if="edit" :title="title" :hint="t('accounts.editor.desc')" :width="680" :steps="steps" :step="step" @close="ed.close">
    <Note v-if="edit.stopFrom" warn data-testid="account-stopped">
      {{ t('accounts.editor.stoppedText', { ym: ymLabel(edit.stopFrom) }) }}
      <Button sm :disabled="ed.busy.value" style="margin-left:8px" @click="resume">{{ t('accounts.editor.resume') }}</Button>
    </Note>

    <template v-if="step === 1">
      <Field v-slot="{ id }" :label="t('payroll.account')" req><TextInput :id="id" v-model="edit.name" autocomplete="off" data-testid="ac-name" /></Field>
      <Field :label="t('kit.icon')" as-button>
        <IconPicker v-model="icon" :def="iconDef" can-def :note="t('fa.acc.iconNote')" @def="edit.icon = null" />
      </Field>
      <div class="fld">
        <div class="g2">
          <Field v-slot="{ id }" :label="t('accounts.editor.bank')" opt><TextInput :id="id" v-model="bank" autocomplete="off" data-testid="ac-bank" /></Field>
          <Field v-slot="{ id }" :label="t('accounts.editor.last4')" opt><TextInput :id="id" v-model="last4" inputmode="numeric" autocomplete="off" :placeholder="t('accounts.editor.last4Ph')" data-testid="ac-last4" /></Field>
        </div>
        <span class="hint">{{ t('accounts.editor.bankHint') }}</span>
      </div>
      <Field v-slot="{ id }" :label="t('payroll.role')" opt :hint="t('payroll.roleHint')">
        <Chips v-model="role" :items="roleChips" :label="t('payroll.roleQuick')" />
        <TextInput :id="id" v-model="role" autocomplete="off" data-testid="ac-role" />
      </Field>
      <div class="g2">
        <Field v-slot="{ id }" :label="t('payroll.inflow')" opt><TextInput :id="id" v-model="edit.inflow" autocomplete="off" data-testid="ac-in" /></Field>
        <Field v-slot="{ id }" :label="t('payroll.outflow')" opt><TextInput :id="id" v-model="edit.outflow" autocomplete="off" data-testid="ac-out" /></Field>
      </div>
      <Field v-if="edit.id" :label="t('accounts.editor.receives')" :hint="t('accounts.editor.receivesHint')" as-button>
        <ReadValue>{{ receives.length ? receives.map((x) => x.name).join(', ') : t('accounts.editor.receivesNone') }}</ReadValue>
      </Field>
    </template>

    <template v-else>
      <div class="g2">
        <div class="fld">
          <span class="lbl">{{ t('accounts.editor.buffer') }} <HelpButton :text="t('accounts.editor.bufferTip')" /></span>
          <MoneyInput v-model="buffer" :label="t('accounts.editor.buffer')" data-testid="ac-buffer" />
          <span class="hint">{{ t('accounts.editor.bufferHint') }}</span>
        </div>
        <Field v-slot="{ id }" :label="t('accounts.editor.goal')" opt :hint="t('accounts.editor.goalHint')"><MoneyInput :id="id" v-model="goal" data-testid="ac-goal" /></Field>
      </div>
      <Field v-slot="{ id }" :label="t('accounts.editor.annualLimit')" opt :hint="t('accounts.editor.limitHint')"><MoneyInput :id="id" v-model="annualLimit" data-testid="ac-limit" /></Field>
      <Field v-slot="{ id }" :label="t('accounts.editor.note')" opt><TextArea :id="id" v-model="note" data-testid="ac-note" /></Field>
    </template>

    <DangerBox v-if="!isNew" :title="t('fa.acc.deleteHead')" :text="t('fa.acc.deleteText')">
      <Button sm kind="bad" icon="trash" @click="askDel = true">{{ t('common.delete') }}</Button>
    </DangerBox>
    <Note v-if="ed.error.value" warn role="alert">{{ ed.error.value }}</Note>
    <template #foot>
      <Button v-if="step > 1" sm icon="chev-l" @click="step = 1">{{ t('common.back') }}</Button>
      <span class="hint" style="flex-grow:1">{{ t('common.stepOf', { n: step, total: 2 }) }}</span>
      <Button sm kind="ghost" @click="ed.close">{{ t('common.cancel') }}</Button>
      <Button v-if="step < 2" sm kind="pri" icon-end="chev-r" @click="next">{{ t('common.next') }}</Button>
      <Button v-else sm kind="pri" :disabled="ed.busy.value" @click="save">{{ t('common.save') }}</Button>
    </template>
  </Dialog>

  <Dialog v-if="askDel && edit && props.initial" :title="t('common.deleteAsk', { name: props.initial.name })" :width="480" @close="askDel = false">
    <Note v-if="xferN" data-testid="delete-note">{{ t('transfers.deleteNote', { n: xferN }) }}</Note>
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span style="flex-grow:1" />
      <Button sm kind="ghost" @click="askDel = false">{{ t('fa.keep') }}</Button>
      <Button sm kind="danger" :disabled="ed.busy.value" @click="confirmDelete">{{ t('common.delete') }}</Button>
    </template>
  </Dialog>
</template>
