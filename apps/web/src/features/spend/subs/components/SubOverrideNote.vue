<script setup lang="ts">
import { ymLabel } from '@allot/core/calc'
import type { PlanChange } from '@allot/core/data/types'

import Button from '../../../../components/ui/Button.vue'
import Note from '../../../../components/ui/Note.vue'
import { t } from '../../../../i18n'
import type { Overridden } from '../useSubPlan'

defineProps<{ overridden: Overridden; ym: string }>()
const emit = defineEmits<{ editChange: [c: PlanChange] }>()
</script>

<template>
  <Note
    warn
    data-testid="override-note"
  >
    <b>{{ t('subscriptions.overrideLabel') }}</b> ·
    <i18n-t
      keypath="subscriptions.overrideIntro"
      tag="span"
      ><template #base><b>{{ t('subscriptions.base') }}</b></template
      ><template #ym>{{ ymLabel(ym) }}</template></i18n-t
    >
    <template
      v-for="(f, i) in overridden.fields"
      :key="f.k"
      >{{ i ? ', ' : ' ' }}{{ t('subscriptions.overrideField', { label: f.label, base: f.base }) }}
      <b>{{ f.now }}</b></template
    >.
    {{ t('subscriptions.overrideOutro') }}
    <span class="mt-1.5 flex flex-wrap items-center gap-2.5"
      ><Button
        v-for="c in overridden.changes"
        :key="c.id"
        sm
        @click="emit('editChange', c)"
        >{{ t('subscriptions.editChangeOf', { date: c.effective ?? '' }) }}</Button
      ></span
    >
  </Note>
</template>
