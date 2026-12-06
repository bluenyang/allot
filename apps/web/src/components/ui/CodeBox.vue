<script setup lang="ts">
import { t } from '../../i18n'
import { copyText } from '../../lib/clipboard'
import { showToast } from '../../lib/toast'
// 여러 줄 코드 상자 (spec 022 D-3, the design's "앱에 넣을 설정"): text in mono on the soft ground, kept as written
// (lines wrap, long words break), with a copy icon button in its top right corner. After copying the toast says so;
// a copy the browser refused says that instead. The one-line value with copy is CopyRow.
import IconButton from './IconButton.vue'

/** `label`: the copy button's name; `what`: the thing copied, for the toast; `failed`: what to say when it could not copy. */
const props = defineProps<{ value: string; label: string; what: string; failed?: string }>()
async function copy() {
  if (await copyText(props.value)) showToast(t('kit.copied', { what: props.what }))
  else if (props.failed) showToast(props.failed, { error: true })
}
</script>

<template>
  <div class="relative">
    <pre
      class="m-0 rounded-[10px] bg-soft py-3.5 pr-13 pl-4 font-mono text-13 leading-[1.55] wrap-anywhere whitespace-pre-wrap text-ink"
      >{{ value }}</pre>
    <IconButton
      class="absolute top-2 right-2 border! border-line! bg-card! hover:bg-card! hover:text-ink"
      icon="copy"
      sm
      :label="label"
      @click="copy"
    />
  </div>
</template>
