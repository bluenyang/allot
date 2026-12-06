<script setup lang="ts">
import { t } from '../../i18n'
import { copyText } from '../../lib/clipboard'
import { showToast } from '../../lib/toast'
// 복사 줄 (board .cprow): a value in mono on a pale box, and a copy icon button. After copying: the toast says so.
import IconButton from './IconButton.vue'

/** `what`: the thing copied, for the toast ("MCP 주소"). */
const props = defineProps<{ value: string; label: string; what: string }>()
async function copy() {
  if (await copyText(props.value)) showToast(t('kit.copied', { what: props.what }))
}
</script>

<template>
  <div class="flex items-center gap-2">
    <code
      class="block min-w-0 flex-1 rounded-[9px] border border-line bg-hover px-3 py-2.25 font-mono text-12.5 break-all whitespace-pre-wrap text-ink"
      >{{ value }}</code
    ><IconButton
      icon="copy"
      :label="label"
      @click="copy"
    />
  </div>
</template>
