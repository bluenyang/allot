<script setup lang="ts">
// KPI tile (spec 019 S-6, kit `.kp`): a round icon in the meaning's pale colour, the name (small) and the amount
// (large, tabular, never cut: when the tile is narrow the text moves under the icon and takes the whole width).
// The amount is in its meaning's ink (kit NextFlow `.kp b`: 들어옴 green, 보냄 blue, 여유 violet); `bad` paints it in the
// warning ink instead. `parts` are the small lines under the amount (여유: 보내고 남음 · 이 달 지출). `op` is the sign
// before the name (현황: − = and '' for 들어옴, kit `.kpb .op`): bold, in the label ink, in a 10px slot so the names line up.
// Put tiles in <KpiRow :n="3|4">.
import Icon from '../Icon.vue'
import { ink, soft, type Tone } from './tone'

defineProps<{ icon: string; label: string; amount: string; tone: Tone; sub?: string; parts?: string[]; bad?: boolean; op?: string }>()
</script>

<template>
  <div class="kp">
    <span class="ki" :style="{ background: soft(tone), color: ink(tone) }" aria-hidden="true"><Icon :name="icon" :size="18" /></span>
    <span class="kt">
      <small><span v-if="op !== undefined" class="op" aria-hidden="true">{{ op }}</span>{{ label }}</small>
      <b class="num" :class="{ bad }" :style="bad ? undefined : { color: ink(tone) }">{{ amount }}</b>
      <small v-if="parts?.length" class="kparts"><span v-for="(p, i) in parts" :key="i">{{ p }}</span></small>
      <small v-else-if="sub" class="ks">{{ sub }}</small>
    </span>
    <slot />
  </div>
</template>

<style>
.kp{position:relative;display:flex;flex-wrap:wrap;align-items:center;gap:10px;row-gap:6px;padding:10px 12px;border-radius:10px;background:var(--surface-2);min-width:0}
.kp .ki{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center}
.kp .kt{flex:1 1 0;min-width:min-content;display:flex;flex-direction:column}
.kp .kt small{font-size:12px;font-weight:600;color:var(--subtle);white-space:normal;overflow-wrap:anywhere}
.kp .kt b{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.25;white-space:nowrap}
.kp .kt b.bad{color:var(--warn-text)}
.kp .op{display:inline-block;min-width:10px;margin-right:4px;font-weight:800;color:var(--text-2)}
.kp .kparts{display:flex;flex-direction:column;font-size:11px!important;line-height:1.35}
.kp .ks{min-height:18px}
@media (max-width:760px){
  .kp{padding:6px 10px}
  .kp .ki{width:30px;height:30px}
  .kp .kt{flex-direction:row;flex-wrap:wrap;justify-content:space-between;align-items:center;column-gap:8px}
  .kp .kt b{font-size:17px}
  .kp .kparts,.kp .ks{flex:1 1 100%;flex-direction:row!important;gap:10px}
}
</style>
