<script setup lang="ts">
import { computed } from 'vue'

import Button from '../../../components/ui/Button.vue'
import ReadValue from '../../../components/ui/ReadValue.vue'
import { t } from '../../../i18n'
import { extendChoices } from '../../../lib/key-extend'
import type { KeyItem } from '../../../lib/keys'
import { dateOf } from '../keyText'

// 만료 연장 30 · 90 · 365 days, each with the date it gives and marked when it ends sooner; 없음 while the server allows it
const props = defineProps<{
  k: KeyItem
  busy: boolean
  noExpiry: boolean
  changing: 'name' | 'scope' | 'extend' | null
}>()
const emit = defineEmits<{ start: []; extend: [days: number | null] }>()

const EXTEND = [30, 90, 365]
const extendOpts = computed(() => extendChoices(EXTEND, props.k.expiresAt ?? null))
</script>

<template>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('settingsAi.expiry') }}</span
    >
    <div
      data-setline
      class="flex items-center gap-2"
    >
      <ReadValue>{{
        t('settingsAi.expiresNow', { date: k.expiresAt ? dateOf(k.expiresAt) : t('common.none') })
      }}</ReadValue
      ><Button
        sm
        :disabled="busy"
        :aria-expanded="changing === 'extend' ? 'true' : 'false'"
        @click="emit('start')"
        >{{ t('settingsAi.extend') }}</Button
      >
    </div>
    <template v-if="changing === 'extend'">
      <div
        data-setline
        class="flex flex-wrap items-center gap-2"
      >
        <Button
          v-for="o in extendOpts"
          :key="o.days"
          sm
          :disabled="busy"
          @click="emit('extend', o.days)"
          >{{ t('security.extendTo', { n: o.days, date: dateOf(o.at) })
          }}<span
            v-if="o.shorter"
            class="text-warn-ink"
          >
            · {{ t('security.extendShorter') }}</span
          ></Button
        >
        <Button
          v-if="noExpiry"
          sm
          :disabled="busy"
          @click="emit('extend', null)"
          >{{ t('security.extendNone') }}</Button
        >
      </div>
      <span class="m-0 text-13 leading-[1.45] text-ink-3">{{ t('security.extendHint') }}</span
      ><span
        v-if="!noExpiry"
        class="m-0 text-13 leading-[1.45] text-ink-3"
        >{{ t('settingsAi.noExpiryOff') }}</span
      >
    </template>
  </div>
</template>
