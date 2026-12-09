<script setup lang="ts">
import Button from '../../../../components/ui/Button.vue'
import Card from '../../../../components/ui/Card.vue'
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import MoneyInput from '../../../../components/ui/MoneyInput.vue'
import OpenLink from '../../../../components/ui/OpenLink.vue'
// 분배 설정 — net pay, the round unit of the subscription transfer (the stored unit is always an option), the account the
// salary comes into (in the hint's place: the targets it would unlink), 저장 / 되돌리기, and the note that sends to 설정 ›
// 일반. Edited as a copy and saved with a button (saveSettings).
import { t } from '../../../../i18n'
import { useFlowSettings } from '../useFlowSettings'

const {
  setMsg,
  resetSettings,
  submitSettings,
  netPay,
  payAccount,
  payAccountOpts,
  payUnlinks,
  roundOpts,
  round,
} = useFlowSettings()
</script>

<template>
  <Card
    :title="t('payroll.settings')"
    :help="t('payroll.settingsNote')"
    data-testid="pay-settings"
  >
    <template #actions
      ><OpenLink
        to="/settings/general"
        :name="t('shell.pages.settings')"
    /></template>
    <div
      data-sec
      class="group/sec flex flex-col gap-2 gap-4! border-b border-b-pale px-3.5 py-2.5 [border-bottom:0]!"
    >
      <Field
        v-slot="{ id }"
        :label="t('payroll.netPay')"
        :hint="t('payroll.netPayHint')"
        ><MoneyInput
          :id="id"
          v-model="netPay"
          data-testid="st-pay"
      /></Field>
      <Field
        v-slot="{ id, lid }"
        :label="t('payroll.subRound')"
        :hint="t('payroll.subRoundHint')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="round"
          :options="roundOpts"
          :title="t('payroll.subRound')"
          full
          :labelledby="lid"
          data-testid="st-round"
        />
      </Field>
      <!-- S-30: the targets it would unlink go in the hint's place, so nothing below moves more than a line -->
      <Field
        v-slot="{ id, lid }"
        :label="t('payroll.payAccount')"
        as-button
        :hint="
          payUnlinks.length
            ? t('payroll.payAccountUnlinks', {
                names: payUnlinks.map((n) => `'${n}'`).join(', '),
              })
            : t('payroll.payAccountHint')
        "
        :hint-tone="payUnlinks.length ? 'text-warn-ink' : undefined"
      >
        <Dropdown
          :id="id"
          v-model="payAccount"
          :options="payAccountOpts"
          :title="t('payroll.payAccount')"
          full
          :labelledby="lid"
          data-testid="st-payacc"
        />
      </Field>
    </div>
    <div
      class="flex items-center gap-2 rounded-[0_0_var(--r-card)_var(--r-card)] bg-hover px-4 py-3"
    >
      <span
        class="min-w-0 grow text-12 text-ink-3"
        role="status"
        data-testid="settings-msg"
        >{{ setMsg }}</span
      >
      <Button
        sm
        @click="resetSettings"
        >{{ t('payroll.resetSettings') }}</Button
      >
      <Button
        sm
        kind="pri"
        data-testid="save-settings"
        @click="submitSettings"
        >{{ t('payroll.saveSettings') }}</Button
      >
    </div>
  </Card>
</template>
