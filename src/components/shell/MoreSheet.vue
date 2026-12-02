<script setup lang="ts">
// 더보기 (board 휴대폰: 더보기): a sheet from the bottom — the budget screens as tiles, then 변경 내역, 명세서 분석, AI 어시스턴트, 설정, 관리 and
// sign-out (in the warning ink). The backdrop and Esc close it; focus goes in and back to the 더보기 button.
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import Icon from '../ui/Icon.vue'
import { ICON, pageName, pathOf } from './menu'
import { t } from '../../i18n'

defineProps<{ admin: boolean }>()
const emit = defineEmits<{ close: []; logout: [] }>()
const sheet = ref<HTMLElement | null>(null)
const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); emit('close') } }
onMounted(async () => { document.addEventListener('keydown', key); await nextTick(); sheet.value?.querySelector<HTMLElement>('a')?.focus() })
onBeforeUnmount(() => document.removeEventListener('keydown', key))
const LINK = 'display:flex;align-items:center;gap:14px;min-height:52px;padding:0 16px;border-radius:8px;color:var(--ink);text-decoration:none;font-weight:600'
const TILE = 'display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px 4px;border-radius:8px;color:var(--ink);text-decoration:none;font-size:13px;font-weight:600'
</script>

<template>
  <div style="position:fixed;inset:0;z-index:70;background:var(--scrim);display:flex;flex-direction:column;justify-content:flex-end" @click.self="emit('close')">
    <section ref="sheet" role="dialog" aria-modal="true" :aria-label="t('shell.more')" style="position:sticky;bottom:0;background:var(--card);border:1px solid var(--line-2);border-bottom:0;border-radius:10px 10px 0 0;box-shadow:0 16px 40px var(--sh-18);padding:8px 8px 16px">
      <div aria-hidden="true" style="width:40px;height:4px;border-radius:2px;background:var(--line-2);margin:4px auto 10px" />
      <div style="padding:4px 8px 10px;margin-bottom:6px;border-bottom:1px solid var(--line)">
        <p class="hint" style="margin:0 8px 6px;font-size:12px;font-weight:600">{{ t('shell.groupBudget') }}</p>
        <div style="display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px">
          <RouterLink v-for="id in ['income', 'living', 'spend', 'saving', 'invest']" :key="id" :to="pathOf(id)" :style="TILE" @click="emit('close')">
            <span style="width:40px;height:40px;border-radius:8px;background:var(--brand-bg);color:var(--brand);display:grid;place-items:center"><Icon :name="ICON[id]!" :size="20" /></span>{{ pageName(id) }}</RouterLink>
        </div>
      </div>
      <RouterLink v-for="id in ['history', 'statements', 'assistant', 'settings', ...(admin ? ['admin'] : [])]" :key="id" :to="pathOf(id)" :style="LINK" @click="emit('close')">{{ pageName(id) }}</RouterLink>
      <button type="button" :style="`${LINK};width:100%;margin-top:6px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;color:var(--warn-ink);font:inherit;font-weight:600;cursor:pointer`" @click="emit('logout')">{{ t('shell.logout') }}</button>
    </section>
  </div>
</template>
