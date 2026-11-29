<script setup lang="ts">
// 예상 / 확인됨 marker (spec 019 S-6, kit `.mk`; shape only in rc.2 — storing an actual amount is rc.3): a 64px
// slot so nothing moves when the state changes. est = a dashed pill "예상", ok = a check and "확인됨", off = "취소",
// none = "—". `tip` explains it (drawn tooltip); the whole text is the image's name.
import { computed } from 'vue'
import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from '../Icon.vue'

const props = defineProps<{ state: 'est' | 'ok' | 'off' | 'none'; tip?: string; name?: string }>()
const label = computed(() => (props.state === 'none' ? '—' : t(`ui.mark.${props.state}`)))
const aria = computed(() => [props.name, props.state === 'none' ? t('ui.mark.noneLong') : label.value, props.tip].filter(Boolean).join(', '))
</script>

<template>
  <span v-tip="tip" class="mk" :class="state" role="img" :aria-label="aria" :tabindex="tip ? 0 : undefined">
    <span class="mkb"><Icon v-if="state === 'ok'" name="k-check" class="mkc" />{{ label }}</span>
  </span>
</template>

<style>
.mk{flex:none;display:inline-flex;align-items:center;width:64px;height:22px;font-size:12px;font-weight:600;line-height:1;white-space:nowrap;cursor:default;border-radius:4px}
.mk:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px}
.mkb{display:inline-flex;align-items:center;gap:3px;height:20px;padding:0 7px;border-radius:10px;color:var(--subtle)}
.mk.est .mkb{border:1px dashed var(--none)}
.mk.ok .mkb{padding:0;color:var(--in-text)}
.mk.off .mkb,.mk.none .mkb{padding:0 2px;color:var(--off);font-weight:500}
.mk .mkc{width:15px;height:15px;color:var(--in);stroke-width:2.6}
</style>
