<script setup lang="ts">
// 휴대폰 아래 막대 (board .mnav): 현황 · 흐름 · 일정 · AI 제안 (its count as a badge) · 더보기. Phone only; fixed at the
// bottom (`frame`: in place, for the gallery). Each page lights its own entry; a page reached from the 더보기 sheet
// (수입, 생활, 지출, 저축, 투자, 변경 내역, 설정 …) lights 더보기.
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import Icon from '../ui/Icon.vue'
import { TABS } from './menu'
import { t } from '../../i18n'

const props = defineProps<{ page: string; pending: number; moreOpen: boolean; frame?: boolean }>()
defineEmits<{ more: [] }>()
/** 더보기 is lit on every page that has no entry of its own in the bar. */
const moreOn = computed(() => !TABS.includes(props.page))
const items = computed(() => [
  { id: 'home', to: '/', icon: 'm-home' as const, label: t('shell.tabs.home'), on: props.page === 'home', badge: 0 },
  { id: 'flow', to: '/flow', icon: 'm-flow' as const, label: t('shell.tabs.budget'), on: props.page === 'flow', badge: 0 },
  { id: 'events', to: '/events', icon: 'm-events' as const, label: t('shell.tabs.events'), on: props.page === 'events', badge: 0 },
  { id: 'pending', to: '/pending', icon: 'm-pending' as const, label: t('shell.tabs.pending'), on: props.page === 'pending', badge: props.pending },
])
</script>

<template>
  <nav class="mnav" :aria-label="t('shell.menu')" :style="{ ...(frame ? { position: 'static', flex: 'none', alignSelf: 'stretch' } : { position: 'fixed', left: 0, right: 0, bottom: 0 }), zIndex: 30, gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '2px', padding: '6px 6px', background: 'var(--card)', borderTop: '1px solid var(--line)' }">
    <RouterLink v-for="b in items" :key="b.id" :class="['mi', { on: b.on }]" :to="b.to" :aria-current="b.on ? 'page' : undefined">
      <Icon :name="b.icon" />{{ b.label }}<span v-if="b.badge" class="b num">{{ b.badge }}</span>
    </RouterLink>
    <button :class="['mi', { on: moreOn }]" type="button" aria-haspopup="dialog" :aria-expanded="moreOpen ? 'true' : 'false'" @click="$emit('more')"><Icon name="m-more" />{{ t('shell.tabs.more') }}</button>
  </nav>
</template>
