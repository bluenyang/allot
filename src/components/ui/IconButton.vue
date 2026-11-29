<script setup lang="ts">
// Icon-only button (spec 019 S-3, kit `.ib`): aria-label = the drawn tooltip's text (never `title`);
// two cues only — a round background on hover and the colour. Variants: sm (32px), pri, danger, on.
import Icon from '../Icon.vue'
import { vTip } from '../../lib/tooltip'

withDefaults(defineProps<{ icon: string; label: string; size?: 'md' | 'sm'; variant?: 'plain' | 'pri' | 'danger' | 'on'; pressed?: boolean; expanded?: boolean; disabled?: boolean; type?: 'button' | 'submit' }>(), { size: 'md', variant: 'plain', type: 'button', pressed: undefined, expanded: undefined })
defineEmits<{ click: [e: MouseEvent] }>()
</script>

<template>
  <button v-tip="label" class="ib" :class="[size === 'sm' && 'sm', variant !== 'plain' && variant]" :type="type" :aria-label="label" :aria-pressed="pressed" :aria-expanded="expanded" :disabled="disabled" @click="$emit('click', $event)">
    <Icon :name="icon" :size="size === 'sm' ? 17 : 18" />
  </button>
</template>

<style scoped>
.ib{display:inline-grid;place-items:center;flex:none;width:36px;height:36px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--subtle);cursor:pointer;transition:background-color .12s ease,color .12s ease}
.ib:hover{background:var(--ib-hover);color:var(--text)}
.ib:active{background:var(--ib-active)}
.ib[aria-expanded="true"],.ib[aria-pressed="true"]{background:var(--primary-soft);color:var(--primary-text)}
.ib:focus-visible{outline:2px solid var(--primary-text);outline-offset:2px;border-radius:50%}
.ib:disabled{opacity:.45;cursor:default;background:transparent}
.ib.sm{width:32px;height:32px}
.ib.pri{color:var(--primary-text)}
.ib.pri:hover{background:var(--primary-soft);color:var(--primary-hover)}
.ib.danger:hover{background:var(--warn-soft);color:var(--warn-text)}
.ib.on{background:var(--primary);color:var(--primary-ink)}
.ib.on:hover{background:var(--primary-hover);color:var(--primary-ink)}
</style>

<style>
/* in a big dialog the icon button is 40px (kit `.dlg .ib`); unscoped: a scoped `:global(.dlg) .ib` compiles to `.dlg` alone */
.dlg .ib:not(.sm){width:40px;height:40px}
</style>
