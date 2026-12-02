<script setup lang="ts">
// The one drawn tooltip of the app (spec 019 S-3, kit `.ktip`); state and v-tip in src/lib/tooltip.ts.
// Above its target, below when there is no room, kept 8px inside the viewport; hidden when the target
// is covered by something else (a dialog opened over it) or gone from the page.
import { nextTick, ref, watch } from 'vue'
import { TIP_ID, hideTip, tip } from '../../lib/tooltip'

const el = ref<HTMLElement | null>(null)
const below = ref(false)
const dx = ref(0)
const top = ref(0)

watch(() => [tip.text, tip.x, tip.top], async () => {
  if (!tip.text) return
  below.value = false
  dx.value = 0
  top.value = tip.top
  await nextTick()
  const b = el.value
  const c = tip.target
  if (!b || !c) return
  if (!c.isConnected) { hideTip(); return }
  const cr = c.getBoundingClientRect()
  const hit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + Math.min(cr.height / 2, 10))
  if (hit && !c.contains(hit) && !hit.contains(c) && !b.contains(hit)) { hideTip(); return }
  let r = b.getBoundingClientRect()
  if (r.top < 4) {
    below.value = true
    top.value = tip.bottom
    await nextTick()
    r = b.getBoundingClientRect()
  }
  const vw = document.documentElement.clientWidth
  if (r.left < 8) dx.value = 8 - r.left
  else if (r.right > vw - 8) dx.value = -(r.right - (vw - 8))
}, { flush: 'post' })
</script>

<template>
  <div v-show="tip.text" :id="TIP_ID" ref="el" class="ktip" :class="{ below }" role="tooltip" :style="{ left: tip.x + 'px', top: top + 'px', '--dx': Math.round(dx) + 'px' }">{{ tip.text }}</div>
</template>

<style scoped>
.ktip{position:fixed;z-index:300;max-width:240px;padding:6px 9px;border-radius:6px;background:var(--tip-bg);color:var(--tip-ink);font-size:12px;font-weight:600;line-height:1.4;letter-spacing:0;white-space:pre-line;text-align:left;pointer-events:none;box-shadow:var(--shadow-tip);transform:translate(calc(-50% + var(--dx, 0px)), calc(-100% - 8px));animation:ktipin .12s ease-out .08s both}
.ktip::after{content:"";position:absolute;left:calc(50% - var(--dx, 0px));bottom:-4px;width:8px;height:8px;margin-left:-4px;background:var(--tip-bg);transform:rotate(45deg)}
.ktip.below{transform:translate(calc(-50% + var(--dx, 0px)), 8px)}
.ktip.below::after{bottom:auto;top:-4px}
@keyframes ktipin{from{opacity:0}to{opacity:1}}
</style>
