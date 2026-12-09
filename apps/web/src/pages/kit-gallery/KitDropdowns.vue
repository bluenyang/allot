<script setup lang="ts">
import { ref } from 'vue'

import Card from '../../components/ui/Card.vue'
import Combobox from '../../components/ui/Combobox.vue'
import Dropdown from '../../components/ui/Dropdown.vue'
import Field from '../../components/ui/Field.vue'
import { DD_UNIT } from './data/kit-dropdowns'
import { DD_PAY, DD_ACCT } from './data/shared'
import { ddPay, ddAcct } from './state'

const ddUnit = ref<'1' | '5' | '10'>('1')
const tz = ref('Asia/Seoul')
const TZ = (() => {
  let z: string[] = []
  try {
    z = Intl.supportedValuesOf('timeZone')
  } catch {
    z = []
  }
  if (!z.length)
    z = ['Asia/Seoul', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'America/Los_Angeles']
  if (!z.includes('UTC')) z = ['UTC', ...z]
  const at = new Date(Date.UTC(2026, 10, 18, 3))
  const off = (tzn: string) => {
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: tzn, timeZoneName: 'shortOffset' })
        .formatToParts(at)
        .find((x) => x.type === 'timeZoneName')
      return p ? p.value.replace('GMT', 'UTC').replace(/^UTC$/, 'UTC+0') : ''
    } catch {
      return ''
    }
  }
  const KO: Record<string, string> = {
    'Asia/Seoul': '서울 한국',
    'Asia/Tokyo': '도쿄 일본',
    'Europe/London': '런던 영국',
    'America/New_York': '뉴욕 미국 동부',
    'America/Los_Angeles': '로스앤젤레스 미국 서부',
    UTC: '협정 세계시',
  }
  return z.map((x) => [x, `${x.replace(/_/g, ' ')} (${off(x) || 'UTC+0'})`, KO[x] ?? ''] as const)
})()
</script>

<template>
  <Card
    title="고르기 칸 (dropdown)"
    desc="native select 대신. 목록은 화면 위에 떠서 다른 칸을 밀지 않아요. 고른 항목 = 체크."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">기본 (거르기)</span
        ><Dropdown
          v-model="ddPay"
          :options="DD_PAY"
          title="결제 수단"
        /><span class="text-12 text-ink-3">이름 + 값, 목록 위 도구 줄에</span>
      </div>
      <div class="flex flex-wrap items-center items-start! gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">입력칸 모양 (full)</span>
        <div class="max-w-90 min-w-0 flex-1">
          <Field
            v-slot="{ id, lid }"
            label="받는 통장"
            as-button
            ><Dropdown
              :id="id"
              v-model="ddAcct"
              :options="DD_ACCT"
              title="받는 통장"
              full
              :labelledby="lid"
          /></Field>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">작게 (sm)</span
        ><span
          >합계를
          <Dropdown
            v-model="ddUnit"
            :options="DD_UNIT"
            title="올림 단위"
            sm
          />
          단위로 올려요</span
        >
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        키보드: 칸에서 Enter·Space·↓·↑ = 펼침. 목록에서 ↓·↑·Home·End = 옮김, Enter·Space = 고름,
        Esc·Tab = 닫고 칸으로. 밖을 누르거나 굴리면 닫힘. aria: 칸 aria-haspopup=listbox ·
        aria-expanded, 목록 role=listbox, 항목 role=option · aria-selected.
      </p>
    </div>
  </Card>
  <Card
    title="찾아 고르는 칸 (combobox)"
    desc="항목이 많을 때 (시간대 400여 개, 매달 날 31개). 찾기 칸에 초점, 목록은 aria-activedescendant로 따라감."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div class="flex flex-wrap items-center gap-2.5">
        <span class="min-w-30 text-12 font-semibold text-ink-3">시간대</span
        ><Combobox
          v-model="tz"
          :options="TZ"
          title="시간대"
          width="280px"
        />
      </div>
      <p class="m-0 text-12 leading-[1.5] text-ink-3">
        찾기 칸에서 ↓·↑·PageDown·PageUp = 옮김, Enter = 고름, Esc = 닫고 칸으로, Tab = 닫음. 맞는 게
        없으면 "맞는 항목이 없어요", 아래에 개수.
      </p>
    </div>
  </Card>
</template>
