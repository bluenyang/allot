<script setup lang="ts">
import { BALANCE_STALE_DAYS } from '@allot/core/calc'
// 설정 › 알림 (spec 029 R-2): the days after an account's last balance record before the bell asks for a new one
// (balanceStaleDays, default 35). 0 turns off both balance-record notices — that one and the one the day after a card's
// billing day (R-1, R-3). A whole number of days, 0 or more; saved through the settings API, the store takes its answer.
import { computed, ref, watch } from 'vue'

import { t } from '../../i18n'
import { saveSettings, sessionScope, store } from '../../lib/store'
import { showToast } from '../../lib/toast'
import Button from '../ui/Button.vue'
import Card from '../ui/Card.vue'
import SettingsRow from '../ui/SettingsRow.vue'
import TextInput from '../ui/TextInput.vue'

const saved = computed(() => store.settings.balanceStaleDays ?? BALANCE_STALE_DAYS)
const days = ref(String(saved.value))
watch(saved, (v) => (days.value = String(v)))
/** the largest value the settings column holds (the server refuses more, as every integer field) */
const INT_MAX = 2_147_483_647
/** the typed days, or null when they are not a whole number from 0 to INT_MAX */
const typed = computed(() => {
  const s = days.value.trim()
  return /^\d+$/.test(s) && Number(s) <= INT_MAX ? Number(s) : null
})
const busy = ref(false)
function save() {
  const n = typed.value
  if (n === null || n === saved.value) return
  const scope = sessionScope()
  busy.value = true
  saveSettings({ balanceStaleDays: n })
    .then(() => {
      if (scope.alive()) showToast(t('settings.notify.saved'))
      return undefined
    })
    .catch((e: Error) => {
      if (scope.alive()) showToast(e.message, { error: true })
    })
    .finally(() => (busy.value = false))
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card
      settings
      :title="t('settings.notify.title')"
      data-testid="set-notify"
    >
      <SettingsRow
        :title="t('settings.notify.stale')"
        :desc="t('settings.notify.staleDesc')"
        title-id="set-stale-days"
      >
        <span class="flex w-28 items-center gap-2"
          ><TextInput
            v-model="days"
            inputmode="numeric"
            :invalid="typed === null"
            describedby="set-stale-days"
            data-testid="set-stale-days"
            aria-labelledby="set-stale-days"
          /><span class="flex-none text-14 text-ink-3">{{
            t('settings.notify.daysUnit')
          }}</span></span
        >
        <Button
          sm
          kind="pri"
          :disabled="busy || typed === null || typed === saved"
          data-testid="set-stale-save"
          @click="save"
          >{{ t('common.save') }}</Button
        >
      </SettingsRow>
      <p
        v-if="typed === null"
        class="m-0 px-4.5 pb-1 text-12 text-warn-ink max-[760px]:px-3.5"
        role="alert"
      >
        {{ t('settings.notify.daysInvalid') }}
      </p>
    </Card>
  </div>
</template>
