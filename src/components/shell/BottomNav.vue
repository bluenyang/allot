<script setup lang="ts">
// 휴대폰 아래 막대 (board .mnav): 현황 · 흐름 · 일정 · AI 제안 (its count as a badge) · 더보기. Phone only; fixed at the
// bottom (`frame`: in place, for the gallery).
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import Icon from '../ui/Icon.vue'
import { BUDGET } from './menu'
import { t } from '../../i18n'

const props = defineProps<{ page: string; pending: number; moreOpen: boolean; frame?: boolean }>()
defineEmits<{ more: [] }>()
const items = computed(() => [
  { id: 'home', to: '/', icon: 'm-home' as const, label: t('shell.tabs.home'), on: props.page === 'home', badge: 0 },
  { id: 'flow', to: '/flow', icon: 'm-flow' as const, label: t('shell.tabs.budget'), on: BUDGET.includes(props.page), badge: 0 },
  { id: 'events', to: '/events', icon: 'm-events' as const, label: t('shell.tabs.events'), on: props.page === 'events', badge: 0 },
  { id: 'pending', to: '/pending', icon: 'm-pending' as const, label: t('shell.tabs.pending'), on: props.page === 'pending', badge: props.pending },
])
</script>

<template>
  <nav class="mnav" :aria-label="t('shell.menu')" :style="{ ...(frame ? { position: 'static', flex: 'none', alignSelf: 'stretch' } : { position: 'fixed', left: 0, right: 0, bottom: 0 }), zIndex: 30, gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '2px', padding: '6px 6px', background: 'var(--card)', borderTop: '1px solid var(--line)' }">
    <RouterLink v-for="b in items" :key="b.id" :class="['mi', { on: b.on }]" :to="b.to" :aria-current="b.on ? 'page' : undefined">
      <Icon :name="b.icon" />{{ b.label }}<span v-if="b.badge" class="b num">{{ b.badge }}</span>
    </RouterLink>
    <button class="mi" type="button" aria-haspopup="dialog" :aria-expanded="moreOpen ? 'true' : 'false'" style="border:0;background:transparent;font:inherit;cursor:pointer" @click="$emit('more')"><Icon name="m-more" />{{ t('shell.tabs.more') }}</button>
  </nav>
</template>
