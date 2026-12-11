<script setup lang="ts">
import type { TagColor } from '@allot/core/data/types'
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import CheckList from '../../components/ui/CheckList.vue'
import ColorPicker from '../../components/ui/ColorPicker.vue'
import Dropdown from '../../components/ui/Dropdown.vue'
import Field from '../../components/ui/Field.vue'
import IconPicker from '../../components/ui/IconPicker.vue'
import { type IconName } from '../../components/ui/icons'
import MoneyInput from '../../components/ui/MoneyInput.vue'
import TagColorPicker from '../../components/ui/TagColorPicker.vue'
import { ACC, DD_OFF, CKL } from './data/kit-pickers-more'
import { PRI } from './data/shared'
import { ico } from './state'

const hex = ref('#14705A')
// 6a: a dropdown option that cannot be chosen, an icon picker that may be at its default, a percent field with decimals
const ddOff = ref<'living' | 'hub' | 'save' | 'none'>('living')
const icoDef = ref<IconName | null>(null)
const pctV = ref<number | null>(33.33)
// 6b: 체크 목록 — ticked ids; a row with `why` cannot be ticked
const ckl = ref<readonly string[]>(['music', 'cloud'])
const tag = ref<TagColor | null>('sky')
</script>

<template>
  <Card
    title="색 고르기 · 아이콘 고르기"
    desc="색: 프리셋 + HEX (맞는 값이면 바로 적용). 아이콘: 지금 아이콘 + 바꾸기 → 39개 격자 (radiogroup)."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">색 고르기</span
        ><ColorPicker
          v-model="hex"
          :presets="[...PRI, ...ACC]"
        /><span
          class="inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
          :style="{ background: hex, color: '#FFFFFF' }"
          >미리보기</span
        ><span class="text-12 text-ink-3">테마 색에만 (뜻 색은 고르지 않음)</span>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">이름표 색</span
        ><TagColorPicker
          v-model="tag"
          label="이름표 색"
        /><span class="text-12 text-ink-3">통장 · 지출 카드의 흐름도 카드에만 (뜻 색이 아님)</span>
      </div>
      <div class="max-w-140">
        <Field
          label="아이콘"
          as-button
          ><IconPicker
            v-model="ico"
            tone="living"
        /></Field>
      </div>
    </div>
  </Card>
  <!-- 6a -->
  <section aria-label="못 고르는 항목 · 기본 아이콘 · 퍼센트 칸">
    <Card
      title="못 고르는 항목 · 기본 아이콘 · 퍼센트 칸"
      desc="고르기 칸 off: 목록에 보이지만 고를 수 없는 항목 (흐리게, 이유는 항목 글에). 아이콘 def · can-def: 값이 비면 종류의 기본 아이콘, 격자 끝에 기본 아이콘으로. 금액 칸 prefix · suffix · decimal: 단위를 바꾼 소수 칸."
    >
      <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
        <div class="flex flex-wrap items-center items-start! gap-2.5">
          <span class="min-w-30 text-12 font-semibold text-ink-3">못 고르는 항목 (off)</span>
          <div class="max-w-90 min-w-0 flex-1">
            <Field
              v-slot="{ id, lid }"
              label="연결 통장"
              req
              as-button
              ><Dropdown
                :id="id"
                v-model="ddOff"
                :options="DD_OFF"
                :off="['none', 'hub']"
                title="연결 통장"
                full
                :labelledby="lid"
            /></Field>
          </div>
        </div>
        <div class="max-w-140">
          <Field
            label="아이콘 (기본 있음)"
            as-button
            ><IconPicker
              :model-value="icoDef ?? 'wallet'"
              :def="icoDef === null"
              can-def
              @update:model-value="icoDef = $event"
              @def="icoDef = null"
          /></Field>
        </div>
        <div class="flex flex-wrap items-center items-start! gap-2.5">
          <span class="min-w-30 text-12 font-semibold text-ink-3">퍼센트 칸</span>
          <div class="max-w-60 min-w-0 flex-1">
            <Field
              v-slot="{ id }"
              label="비율 %"
              ><MoneyInput
                :id="id"
                v-model="pctV"
                decimal
                prefix=""
                suffix="%"
            /></Field>
          </div>
        </div>
      </div>
    </Card>
  </section>
  <!-- 6b -->
  <section aria-label="체크 목록">
    <Card
      title="체크 목록"
      desc="여러 개를 고를 때 (지출 카드의 항목). 고를 수 없는 줄은 흐리게, 왜인지는 경고 글자로. 고른 줄 = 초록 테두리 + 체크."
    >
      <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
        <div class="flex flex-wrap items-center items-start! gap-2.5">
          <span
            id="ckl-l"
            class="min-w-30 text-12 font-semibold text-ink-3"
            >구독</span
          >
          <div class="max-w-120 min-w-0 flex-1">
            <CheckList
              v-model="ckl"
              :items="CKL"
              labelledby="ckl-l"
            />
          </div>
        </div>
        <p class="m-0 text-12 leading-[1.5] text-ink-3">
          상태: 안 고름 · 고름 · 고를 수 없음 (안 고름) · 고를 수 없음 (이미 고름: 그대로 남고
          여기서 바뀌지 않음). 고른 것: {{ ckl.join(', ') || '없음' }}. aria: 묶음 role=group, 줄
          role=checkbox · aria-checked, 고를 수 없는 줄 aria-disabled.
        </p>
      </div>
    </Card>
  </section>
</template>
