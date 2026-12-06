<script setup lang="ts">
import { vTip } from '../../lib/tooltip'
// 예상 / 확인됨 표시 (board .mk): 64px wide so 예상 ↔ 확인됨 never moves what is beside it. The tooltip says it in
// words. `focusable` when it stands alone (a panel row, a table): then it is an image with that name; inside a row's
// button the button carries the name.
import Icon from './Icon.vue'
import type { MarkView } from './mark'

defineProps<{ mark: MarkView; focusable?: boolean }>()
// The body of the mark by state: estimate (dashed), actual (a check, green), off / none (a dash, small).
const BODY = {
  est: 'border border-dashed border-neutral px-1.75 text-ink-3',
  ok: 'p-0 text-income-ink',
  off: 'px-0.5 font-medium text-off',
  none: 'px-0.5 font-medium text-off',
}
</script>

<template>
  <span
    v-tip="mark.tip"
    data-testid="mark"
    :data-mark="mark.cls"
    class="inline-flex h-5.5 w-16 flex-none cursor-default items-center rounded-[7px] text-12 leading-none font-semibold whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    :tabindex="focusable ? 0 : undefined"
    :role="focusable ? 'img' : undefined"
    :aria-label="focusable ? mark.aria : undefined"
  >
    <span :class="['inline-flex h-5 items-center gap-0.75 rounded-[10px]', BODY[mark.cls]]"
      ><Icon
        name="check"
        :class="[
          'size-3.75 stroke-[2.6] text-income',
          mark.cls === 'ok' ? 'inline-block' : 'hidden',
        ]"
      /><span>{{ mark.label }}</span></span
    >
  </span>
</template>
