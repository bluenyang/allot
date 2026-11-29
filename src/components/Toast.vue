<script setup lang="ts">
// A short message at the bottom (spec 010 S-5): tells what happened, never asks. At most one action
// button (e.g. "되돌리기"). An error stays until dismissed (the page decides when to unmount it).
import { t } from '../i18n'

const props = defineProps<{ message: string; actionLabel?: string; error?: boolean; dismissible?: boolean }>()
const emit = defineEmits<{ action: []; dismiss: [] }>()
</script>

<template>
  <div class="toast" :class="{ err: props.error }" :role="props.error ? 'alert' : 'status'" :aria-live="props.error ? 'assertive' : 'polite'">
    <span class="tm">{{ props.message }}</span>
    <button v-if="props.actionLabel" class="ta" type="button" @click="emit('action')">{{ props.actionLabel }}</button>
    <button v-if="props.dismissible || props.error" class="tx" type="button" :aria-label="t('common.dismiss')" @click="emit('dismiss')">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
    </button>
  </div>
</template>

<style scoped>
/* kit toast (spec 019 S-6): a dark band at the bottom, the action in the brand's light green; above the phone bar */
.toast{position:fixed;left:50%;bottom:calc(24px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:90;display:flex;align-items:center;gap:10px;min-width:300px;max-width:min(520px,calc(100vw - 32px));padding:8px 8px 8px 14px;border-radius:10px;background:var(--tip-bg);color:var(--tip-ink);font-size:14px;box-shadow:var(--shadow-toast)}
.toast.err{background:var(--warn-soft);color:var(--warn-text);border:1px solid var(--neg-line)}
.tm{min-width:0;overflow-wrap:anywhere}
.ta{flex:none;height:32px;border:1px solid var(--muted);border-radius:var(--r-ctl);background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;padding:0 10px}
.ta:hover{background:rgba(255,255,255,.08)}
.tx{flex:none;display:grid;place-items:center;width:32px;height:32px;border:0;background:none;color:inherit;opacity:.8;cursor:pointer;border-radius:50%}
.tx:hover{opacity:1;background:rgba(255,255,255,.1)}
.tx svg{width:16px;height:16px}
@media (max-width:760px){.toast{min-width:0;bottom:calc(84px + env(safe-area-inset-bottom,0px))}}
</style>
