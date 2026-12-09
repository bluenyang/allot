<script setup lang="ts">
import { computed } from 'vue'

import Button from '../../../components/ui/Button.vue'
import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import Note from '../../../components/ui/Note.vue'
import SettingsRow from '../../../components/ui/SettingsRow.vue'
import Switch from '../../../components/ui/Switch.vue'
import { lang, t } from '../../../i18n'
import type { Lock, PwPolicy } from '../admin'

defineProps<{
  pwPolicy: { policy: PwPolicy; stored: boolean } | null
  locks: readonly Lock[]
  busy: boolean
}>()
const emit = defineEmits<{ unlock: [lock: Lock] }>()
const pwDraft = defineModel<PwPolicy | null>({ required: true })
const lockout = computed({
  get: () => pwDraft.value?.lockout.enabled ?? false,
  set: (v: boolean) => {
    if (pwDraft.value) pwDraft.value.lockout.enabled = v
  },
})
const fmtAt = (at: string) =>
  new Date(at).toLocaleString(lang.value === 'en' ? 'en-US' : 'ko-KR', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
</script>

<template>
  <span class="text-13 text-ink-3">{{ t('admin.pwOffNote') }}</span>
  <template v-if="pwDraft">
    <b>{{ t('admin.pwPolicyTitle') }}</b>
    <Note v-if="pwPolicy && !pwPolicy.stored">{{ t('security.defaultNote') }}</Note>
    <Field
      class="gap-2!"
      v-slot="{ id }"
      :label="t('security.minLength')"
      :hint="t('security.minLengthHint')"
      ><input
        :id="id"
        v-model.number="pwDraft.minLength"
        class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
        type="number"
        inputmode="numeric"
        min="8"
        max="128"
        step="1"
        data-testid="pp-min"
    /></Field>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('security.signupRule') }}<HelpButton :text="t('security.signupRuleHint')"
      /></span>
    </div>
    <SettingsRow
      class="px-0! py-3!"
      :title="t('security.lockout')"
      :desc="t('security.lockoutHint')"
      ><Switch
        v-model="lockout"
        :label="t('security.lockout')"
    /></SettingsRow>
    <div
      v-if="pwDraft.lockout.enabled"
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-3.5 max-[760px]:grid-cols-[1fr]"
    >
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('security.attempts')"
        :hint="t('security.attemptsHint')"
        ><input
          :id="id"
          v-model.number="pwDraft.lockout.attempts"
          class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
          type="number"
          inputmode="numeric"
          min="3"
          max="20"
          step="1"
      /></Field>
      <Field
        class="gap-2!"
        v-slot="{ id }"
        :label="t('security.minutes')"
        :hint="t('security.minutesHint')"
        ><input
          :id="id"
          v-model.number="pwDraft.lockout.minutes"
          class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink tabular-nums"
          type="number"
          inputmode="numeric"
          min="1"
          max="1440"
          step="1"
      /></Field>
    </div>
    <div
      data-testid="field"
      data-fld
      class="group/fld flex min-w-0 flex-col gap-2"
    >
      <span
        data-testid="field-label"
        class="m-0 block text-13 font-semibold text-label"
        >{{ t('security.locks') }}</span
      >
      <ul
        v-if="locks.length"
        class="m-0 flex list-none flex-col p-0"
      >
        <li
          class="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-t-line px-0 py-3"
          v-for="l in locks"
          :key="l.email"
        >
          <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
            ><b
              class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
              >{{ l.email }}</b
            ><small class="text-12 wrap-anywhere text-ink-3">{{
              t('security.lockedUntil', { date: fmtAt(l.until) })
            }}</small></span
          >
          <Button
            sm
            icon="unlock"
            :disabled="busy"
            :aria-label="t('security.unlockLabel', { email: l.email })"
            @click="emit('unlock', l)"
            >{{ t('security.unlock') }}</Button
          >
        </li>
      </ul>
      <span
        v-else
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('security.locksNone') }}</span
      >
    </div>
  </template>
</template>
