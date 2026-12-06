<script setup lang="ts">
import HelpButton from '../../../components/ui/HelpButton.vue'
import Pill from '../../../components/ui/Pill.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import type { KeyPolicy } from '../../../lib/keys'

defineProps<{ keyPolicy: KeyPolicy | null; busy: boolean }>()
const noExpiry = defineModel<boolean>('noExpiry', { required: true })
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="admin-keys"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ t('admin.noExpiryTitle') }}<HelpButton :text="t('admin.noExpiryNote')" />
      </h2>
      <Pill
        v-if="keyPolicy"
        :tone="keyPolicy.noExpiry ? 'warn' : 'none'"
        >{{ keyPolicy.noExpiry ? t('admin.allowed') : t('admin.notAllowed') }}</Pill
      >
    </div>
    <div
      v-if="keyPolicy"
      class="setsrow flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-0 py-2.5 [.setsub_.setsrow+&]:border-t [.setsub_.setsrow+&]:border-t-line"
    >
      <span class="flex min-w-0 [flex:1_1_180px] flex-col gap-0.5"
        ><b
          class="flex flex-wrap items-center gap-1.5 text-14 font-semibold wrap-anywhere break-keep"
          >{{ t('admin.noExpiryLabel') }}</b
        ><small class="text-12 wrap-anywhere text-ink-3">{{ t('admin.noExpiryDesc') }}</small></span
      >
      <Switch
        v-model="noExpiry"
        :label="t('admin.noExpiryLabel')"
        :disabled="keyPolicy.locked || busy"
      />
    </div>
    <span
      v-if="keyPolicy?.locked"
      class="text-12 text-ink-3"
      >{{ t('admin.envLocked', { env: 'ALLOT_API_KEY_NO_EXPIRY' }) }}</span
    >
  </section>
</template>
