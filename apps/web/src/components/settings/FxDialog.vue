<script setup lang="ts">
import type { FxRow } from '../../features/settings/fx'
// 통화 추가·수정 (spec 013 S-23, A-35, A-39; spec 022: the kit's large dialog). USD (row id null) keeps its rate in the
// settings (fxRate, fxBuffer, fxAuto); a listed code saves its row (code, rate, buffer, auto). A listed code can be
// deleted (asked first). The API checks the code (S-26) and a rename of a code in use (A-35); its message is shown.
import { c, g } from '../../features/settings/text'
import { useFxEditor } from '../../features/settings/useFxEditor'
import { t } from '../../i18n'
import { COMMON_CODES, normalCode } from '../../lib/currency'
import Button from '../ui/Button.vue'
import DangerBox from '../ui/DangerBox.vue'
import Dialog from '../ui/Dialog.vue'
import Field from '../ui/Field.vue'
import Note from '../ui/Note.vue'
import Seg from '../ui/Seg.vue'

const props = defineProps<{ row: FxRow | null }>()
const emit = defineEmits<{ close: [] }>()
const { f, isNew, isUsd, code, error, busy, askDel, mode, MODES, curName, foot, save, remove } =
  useFxEditor(props.row, () => emit('close'))
</script>

<template>
  <Dialog
    :title="isNew ? c('addTitle') : g('fxEditTitle', { code: f.code })"
    :hint="g('fxEditDesc')"
    :width="560"
    data-testid="fx-dialog"
    @close="emit('close')"
  >
    <Field
      class="gap-2!"
      v-if="!isUsd"
      v-slot="{ id }"
      :label="c('code')"
      req
      :hint="c('codeHint')"
    >
      <input
        :id="id"
        v-model="f.code"
        class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 font-['IBM_Plex_Mono',_monospace] text-15 text-ink"
        list="fx-codes"
        autocomplete="off"
        placeholder="EUR"
        data-testid="fx-code"
        @blur="f.code = normalCode(f.code)"
      />
      <datalist id="fx-codes">
        <option
          v-for="k in COMMON_CODES"
          :key="k"
          :value="k"
        >
          {{ curName(k) }}
        </option>
      </datalist>
    </Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        id="fx-mode"
        class="m-0 block text-13 font-semibold text-label"
        >{{ g('fxMode') }}</span
      ><Seg
        class="flex! w-full!"
        v-model="mode"
        :items="MODES"
        labelledby="fx-mode"
      />
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
        f.auto
          ? isUsd
            ? c('autoHint')
            : `${c('autoHint')} ${c('autoUnknownHint')}`
          : g('fxManualHint')
      }}</span>
    </div>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="c('rateLabel', { code })"
      :hint="c('rateHint', { code })"
    >
      <input
        :id="id"
        v-model.number="f.fxRate"
        class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
        type="number"
        step="any"
        min="0"
        data-testid="fx-rate"
      />
    </Field>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="g('buffer')"
      :hint="g('fxNote')"
    >
      <input
        :id="id"
        v-model.number="f.fxBuffer"
        class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
        type="number"
        step="any"
        min="0"
        max="100"
        data-testid="fx-buffer"
      />
    </Field>
    <DangerBox
      v-if="!isNew && !isUsd"
      :title="t('common.delete')"
      :text="c('deleteHint')"
    >
      <Button
        sm
        kind="bad"
        icon="trash"
        :disabled="busy"
        @click="askDel = true"
        >{{ t('common.delete') }}</Button
      >
    </DangerBox>
    <Note
      v-if="error"
      warn
      role="alert"
      >{{ error }}</Note
    >
    <template #foot>
      <span class="grow text-13 text-ink-3">{{ foot }}</span>
      <Button
        sm
        kind="ghost"
        @click="emit('close')"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        data-testid="fx-save"
        @click="save"
        >{{ t('common.save') }}</Button
      >
    </template>
  </Dialog>
  <Dialog
    v-if="askDel"
    :title="t('common.deleteAsk', { name: f.code })"
    :width="480"
    @close="askDel = false"
  >
    <Note>{{ t('common.deleteAskNote') }}</Note>
    <template #foot>
      <span class="grow" />
      <Button
        sm
        kind="ghost"
        @click="askDel = false"
        >{{ t('common.cancel') }}</Button
      >
      <Button
        sm
        kind="danger"
        :disabled="busy"
        @click="remove"
        >{{ t('common.delete') }}</Button
      >
    </template>
  </Dialog>
</template>
