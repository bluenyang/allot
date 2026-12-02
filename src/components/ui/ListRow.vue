<script setup lang="ts">
// List row (spec 019 S-6, kit `.ir`): an icon tile in the meaning's colours, the name small and grey, a second
// line that wraps (never cut), and the amount large on the right. The row is a button (`aria-pressed` when
// chosen); actions (receipt, pencil) go in the `actions` slot as their own icon buttons. `off` greys a cancelled row.
import Icon from '../Icon.vue'
import { ink, soft, type Tone } from './tone'

defineProps<{ name: string; amount: string; tone: Tone; icon: string; sub?: string; amountSub?: string; on?: boolean; off?: boolean }>()
defineEmits<{ pick: [] }>()
</script>

<template>
  <div class="ir" :class="{ on, off }">
    <button class="irb" type="button" :aria-pressed="on ? 'true' : 'false'" @click="$emit('pick')">
      <span class="tile" :style="{ background: soft(tone), color: ink(tone) }" aria-hidden="true"><Icon :name="icon" :size="20" /></span>
      <span class="irt"><span class="nn">{{ name }}</span><small v-if="sub">{{ sub }}</small><slot name="info" /></span>
      <span class="ira"><b class="na num">{{ amount }}</b><small v-if="amountSub">{{ amountSub }}</small></span>
    </button>
    <slot name="actions" />
  </div>
</template>

<style>
.ir{display:flex;align-items:center;gap:6px;padding:0 12px 0 0;border-bottom:1px solid var(--divider);background:var(--surface)}
.ir:hover{background:var(--surface-2)}
.ir.on{background:var(--primary-tint);box-shadow:inset 3px 0 0 var(--primary-text)}
.ir.off .na,.ir.off .nn{color:var(--off)}
.irb{flex:1;min-width:0;display:flex;align-items:center;gap:12px;min-height:66px;padding:10px 4px 10px 16px;border:0;background:transparent;color:var(--text);text-align:left;font-size:14px;cursor:pointer}
.ir .tile{flex:none;width:36px;height:36px;border-radius:8px;display:grid;place-items:center}
.irt{flex:1 1 140px;min-width:0;display:flex;flex-direction:column;gap:2px}
.irt .nn{font-size:14px;font-weight:600;color:var(--muted);letter-spacing:-.01em;overflow-wrap:anywhere}
.irt small{font-size:12px;color:var(--subtle);white-space:normal;overflow-wrap:anywhere}
.ira{flex:0 0 auto;min-width:112px;display:flex;flex-direction:column;align-items:flex-end;gap:1px}
.ira .na{font-size:20px;font-weight:800;color:var(--text);letter-spacing:-.02em;line-height:1.2;white-space:nowrap}
.ira small{font-size:12px;color:var(--subtle);white-space:nowrap;font-variant-numeric:tabular-nums}
@media (max-width:760px){.ira{min-width:0}.ira .na{font-size:16px}}
</style>
