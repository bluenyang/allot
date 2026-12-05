<script setup lang="ts">
// 다른 화면 열기 (spec 023 R-7): every link to another screen ('~에서 보기', '~에서 관리', '구독 전체', …) is this one
// button — 전체보기 and the ↗ icon, named and tipped '<name> 열기'. The plan tried the icon alone first; on the screens it
// sat in the same corner and the same size as a card's + and read as one more action, so the words go with it (the
// user's rule, 2026-12-05: "구분이 잘 안 간다고 판단되면 '전체보기↗'로 해"). `bare` keeps the icon alone where a row of
// icon buttons already explains it. Without `to` it is a button (a whole list in another view of the same screen,
// e.g. a tab), drawn the same; both emit `click` (a dialog closes on it).
import { computed } from 'vue'
import { RouterLink, type RouteLocationRaw } from 'vue-router'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'

defineEmits<{ click: [] }>()
const props = defineProps<{
  to?: RouteLocationRaw
  /** the screen or list it opens, e.g. '구독' */ name: string
  bare?: boolean
  testid?: string
}>()
const label = t('kit.openOf', { name: props.name })
const cls = computed(() => [
  'inline-flex h-8 min-w-8 flex-none cursor-pointer items-center justify-center gap-1 rounded-[16px] border-0 bg-transparent py-0 font-[inherit] text-13 font-semibold whitespace-nowrap text-brand no-underline [transition:background-color_0.12s_ease] hover:bg-brand-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand [.capl>.sch_&]:ml-auto [.capl>.sh_&]:ml-auto',
  props.bare ? 'w-8 px-0' : 'px-2',
])
</script>

<template>
  <RouterLink
    v-if="to"
    v-tip="label"
    :to="to"
    :class="cls"
    :aria-label="label"
    :data-testid="testid"
    @click="$emit('click')"
  >
    <span v-if="!bare">{{ t('kit.seeAll') }}</span
    ><Icon
      name="go"
      :size="16"
    />
  </RouterLink>
  <button
    v-else
    v-tip="label"
    type="button"
    :class="cls"
    :aria-label="label"
    :data-testid="testid"
    @click="$emit('click')"
  >
    <span v-if="!bare">{{ t('kit.seeAll') }}</span
    ><Icon
      name="go"
      :size="16"
    />
  </button>
</template>
