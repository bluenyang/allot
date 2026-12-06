<script setup lang="ts">
import type { AllocationTarget } from '@allot/core/data/types'

import Button from '../../../../components/ui/Button.vue'
import PanelSection from '../../../../components/ui/PanelSection.vue'
import { t } from '../../../../i18n'
import { useFlow } from '../flowKey'

defineProps<{
  pickedUnlinked: AllocationTarget
}>()
const { pickFor, editTarget } = useFlow()
</script>

<template>
  <PanelSection :title="t('flow.unlinkedText')">
    <span class="text-12 text-ink-3">{{ t('flow.link.noneOff') }}</span>
  </PanelSection>
  <div class="flex flex-wrap items-center gap-2 border-b border-b-pale px-4 py-3.5">
    <Button
      sm
      kind="pri"
      @click="pickFor = pickedUnlinked.id"
      >{{ t('flow.pickAccount') }}</Button
    >
    <Button
      sm
      icon="pencil"
      @click="editTarget(pickedUnlinked.id)"
      >{{ t('flow.edit') }}</Button
    >
  </div>
</template>
