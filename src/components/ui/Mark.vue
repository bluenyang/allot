<script setup lang="ts">
import { vTip } from '../../lib/tooltip'
// 예상 / 확인됨 표시 (board .mk): 64px wide so 예상 ↔ 확인됨 never moves what is beside it. The tooltip says it in
// words. `focusable` when it stands alone (a panel row, a table): then it is an image with that name; inside a row's
// button the button carries the name.
import Icon from './Icon.vue'
import type { MarkView } from './mark'

defineProps<{ mark: MarkView; focusable?: boolean }>()
</script>

<template>
  <span
    v-tip="mark.tip"
    :class="['mk', mark.cls]"
    :tabindex="focusable ? 0 : undefined"
    :role="focusable ? 'img' : undefined"
    :aria-label="focusable ? mark.aria : undefined"
  >
    <span class="mkb"
      ><Icon
        name="check"
        class="mkc"
      /><span>{{ mark.label }}</span></span
    >
  </span>
</template>
