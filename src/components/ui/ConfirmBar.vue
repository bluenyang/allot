<script setup lang="ts">
// 확인 막대 (spec 022 D-3, the design's "이달 빠짐" card): what a month's amounts come to, as one bar of two parts — the
// amounts confirmed (확인됨, filled in the meaning colour) and the ones still at their expected amount (아직 예상, pale
// with a dashed edge, as the kit draws 예상 everywhere). Each part's tooltip on hover or Tab; the legend under it names
// both with their amounts. An empty month draws a pale track.
import { computed } from 'vue'

import { vTip } from '../../lib/tooltip'
import { won } from './num'
import { mark, soft, type Tone } from './tone'

const props = defineProps<{
  confirmed: number
  expected: number
  label: string
  confirmedLabel: string
  expectedLabel: string
  tone?: Tone
}>()
const tone = computed<Tone>(() => props.tone ?? 'spend')
const ok = computed(() => Math.max(0, props.confirmed))
const est = computed(() => Math.max(0, props.expected))
const okTip = computed(() => `${props.confirmedLabel} ${won(props.confirmed)}`)
const estTip = computed(() => `${props.expectedLabel} ${won(props.expected)}`)
</script>

<template>
  <div class="cbar">
    <div
      class="cbtrack"
      role="group"
      :aria-label="label"
    >
      <span
        v-if="ok > 0"
        v-tip="okTip"
        class="cbseg"
        tabindex="0"
        role="img"
        :aria-label="okTip"
        :style="{ flex: `${ok} 1 0`, background: mark(tone) }"
      />
      <span
        v-if="est > 0"
        v-tip="estTip"
        class="cbseg est"
        tabindex="0"
        role="img"
        :aria-label="estTip"
        :style="{ flex: `${est} 1 0`, background: soft(tone), borderColor: mark(tone) }"
      />
      <span
        v-if="ok <= 0 && est <= 0"
        class="cbseg none"
      />
    </div>
    <div class="cblegend">
      <span
        ><i
          class="cbsw"
          :style="{ background: mark(tone) }"
        />{{ confirmedLabel }} <b class="num">{{ won(confirmed) }}</b></span
      >
      <span
        ><i
          class="cbsw est"
          :style="{ background: soft(tone), borderColor: mark(tone) }"
        />{{ expectedLabel }} <b class="num">{{ won(expected) }}</b></span
      >
    </div>
  </div>
</template>
