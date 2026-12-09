<script setup lang="ts">
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Seg from '../../../../components/ui/Seg.vue'
import { t } from '../../../../i18n'
import type { useInstList } from '../useInstList'

const props = defineProps<{ list: ReturnType<typeof useInstList> }>()
const { status, statusOpts, how, howOpts } = props.list
</script>

<template>
  <div
    data-ltool
    class="group/ltool flex flex-wrap items-center gap-2 border-b border-b-pale bg-panel px-5 py-2.5 max-[760px]:pr-3.5 max-[760px]:pl-3.5"
  >
    <Seg
      class="max-w-full! overflow-x-auto!"
      v-model="status"
      :items="statusOpts"
      :label="t('spending.inst.byStatus')"
    />
    <Dropdown
      v-model="how"
      :options="howOpts"
      :title="t('spending.inst.howLabel')"
    />
    <span class="grow" />
    <span class="text-12 text-ink-3">{{ t('spending.inst.order') }}</span>
  </div>
</template>
