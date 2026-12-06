<script setup lang="ts">
// 휴대폰 아래 막대 (spec 022 R-3): 현황 · 자금 흐름 · 일정 · AI 제안 · 더보기. AI 제안 has no feature yet: it shows, cannot be
// pressed and carries 준비 중 (Q-2). 대기 중인 변경 is reached from 더보기, so its count rides on 더보기. Phone only; fixed at
// the bottom (`frame`: in place, for the gallery). A page reached from 더보기 lights 더보기.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'

import { t } from '../../i18n'
import Icon from '../ui/Icon.vue'
import { TABS } from './menu'

const props = defineProps<{
  page: string
  pending: number
  moreOpen: boolean
  frame?: boolean
}>()
defineEmits<{ more: [] }>()
/** 더보기 is lit on every page that has no entry of its own in the bar. */
const moreOn = computed(() => !TABS.includes(props.page))
const items = computed(() => [
  {
    id: 'home',
    to: '/',
    icon: 'm-home' as const,
    label: t('shell.tabs.home'),
    on: props.page === 'home',
  },
  {
    id: 'flow',
    to: '/flow',
    icon: 'm-flow' as const,
    label: t('shell.tabs.budget'),
    on: props.page === 'flow',
  },
  {
    id: 'events',
    to: '/events',
    icon: 'm-events' as const,
    label: t('shell.tabs.events'),
    on: props.page === 'events',
  },
])
const moreLabel = computed(() =>
  props.pending
    ? `${t('shell.tabs.more')} · ${t('shell.pendingN', { n: props.pending })}`
    : t('shell.tabs.more'),
)
</script>

<template>
  <nav
    data-nav="bottom"
    class="hidden max-[760px]:grid max-[760px]:h-auto max-[760px]:self-end"
    :aria-label="t('shell.menu')"
    :style="{
      ...(frame
        ? { position: 'static', flex: 'none', alignSelf: 'stretch' }
        : { position: 'fixed', left: 0, right: 0, bottom: 0 }),
      zIndex: 30,
      gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
      gap: '2px',
      padding: '6px 6px 14px',
      background: 'var(--card)',
      borderTop: '1px solid var(--line)',
    }"
  >
    <RouterLink
      class="relative flex flex-col items-center gap-0.5 rounded-[7px] px-0 py-1.5 text-11 font-semibold text-ink-3 no-underline max-[760px]:min-h-12 max-[760px]:justify-center [.dsys_.is-phone_&]:min-h-12 [.dsys_.is-phone_&]:justify-center"
      v-for="b in items"
      :key="b.id"
      :class="[{ 'on bg-nav-on text-brand!': b.on }]"
      :to="b.to"
      :aria-current="b.on ? 'page' : undefined"
    >
      <Icon :name="b.icon" />{{ b.label }}
    </RouterLink>
    <span
      class="relative flex cursor-default flex-col items-center gap-0.5 rounded-[7px] px-0 py-1.5 text-11 font-semibold text-off no-underline opacity-70 max-[760px]:min-h-12 max-[760px]:justify-center [.dsys_.is-phone_&]:min-h-12 [.dsys_.is-phone_&]:justify-center"
      aria-disabled="true"
      :aria-label="`${t('shell.tabs.pending')} · ${t('shell.soon')}`"
      ><Icon name="m-assistant" />{{ t('shell.tabs.pending')
      }}<span
        class="text-9 leading-[1] font-semibold"
        aria-hidden="true"
        >{{ t('shell.soon') }}</span
      ></span
    >
    <button
      class="relative flex cursor-pointer flex-col items-center gap-0.5 rounded-[7px] border-0 bg-transparent px-0 py-1.5 font-[inherit] text-11 font-semibold text-ink-3 no-underline max-[760px]:min-h-12 max-[760px]:justify-center [.dsys_.is-phone_&]:min-h-12 [.dsys_.is-phone_&]:justify-center"
      :class="[{ 'on bg-nav-on! text-brand!': moreOn }]"
      type="button"
      aria-haspopup="dialog"
      :aria-expanded="moreOpen ? 'true' : 'false'"
      :aria-label="moreLabel"
      @click="$emit('more')"
    >
      <Icon name="m-more" />{{ t('shell.tabs.more')
      }}<span
        v-if="pending"
        class="absolute top-0.25 right-[calc(50%_-_20px)] grid h-4 min-w-4 place-items-center rounded-[8px] bg-warn px-1 py-0 text-10 text-on-warn tabular-nums"
        aria-hidden="true"
        >{{ pending }}</span
      >
    </button>
  </nav>
</template>
