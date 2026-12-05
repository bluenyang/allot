<script setup lang="ts">
// 더보기 (spec 022 R-3): a sheet from the bottom with the other menu entries one per line, in the design's order (수입 …
// 관리), 대기 중인 변경 with its count, 명세서 분석 greyed with 준비 중, then sign-out (in the warning ink). The backdrop and Esc
// close it; focus goes in and back to the 더보기 button.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { t } from '../../i18n'
import Count from '../ui/Count.vue'
import Icon from '../ui/Icon.vue'
import { ICON, MORE, SOON, morePathOf, pageName } from './menu'

const props = defineProps<{ admin: boolean; pending?: number }>()
const emit = defineEmits<{ close: []; logout: [] }>()
const ids = computed(() => MORE.filter((id) => id !== 'admin' || props.admin))
const sheet = ref<HTMLElement | null>(null)
const key = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && !e.defaultPrevented) {
    e.preventDefault()
    emit('close')
  }
}
onMounted(async () => {
  document.addEventListener('keydown', key)
  await nextTick()
  sheet.value?.querySelector<HTMLElement>('a')?.focus()
})
onBeforeUnmount(() => document.removeEventListener('keydown', key))
const LINK =
  'display:flex;align-items:center;gap:14px;min-height:50px;padding:0 14px;border-radius:10px;color:var(--ink);text-decoration:none;font-weight:600;font-size:15px'
</script>

<template>
  <div
    style="
      position: fixed;
      inset: 0;
      z-index: 70;
      background: var(--scrim);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
    "
    @click.self="emit('close')"
  >
    <section
      ref="sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="t('shell.more')"
      style="
        position: sticky;
        bottom: 0;
        max-height: 85vh;
        overflow-y: auto;
        background: var(--card);
        border: 1px solid var(--line);
        border-bottom: 0;
        border-radius: var(--r-dlg) var(--r-dlg) 0 0;
        box-shadow: 0 -12px 40px var(--sh-18);
        padding: 8px 10px 18px;
      "
    >
      <div
        aria-hidden="true"
        style="
          width: 40px;
          height: 4px;
          border-radius: 2px;
          background: var(--line-2);
          margin: 4px auto 10px;
        "
      />
      <template
        v-for="id in ids"
        :key="id"
      >
        <span
          v-if="SOON.includes(id)"
          :style="`${LINK};color:var(--ink-3)`"
          aria-disabled="true"
          ><Icon
            :name="ICON[id]!"
            :size="20"
          /><span style="flex-grow: 1">{{ pageName(id) }}</span
          ><span
            class="soonb"
            style="
              font-size: 11px;
              font-weight: 600;
              padding: 1px 8px;
              border-radius: 999px;
              background: var(--soft);
            "
            >{{ t('shell.soon') }}</span
          ></span
        >
        <RouterLink
          v-else
          :to="morePathOf(id)"
          :style="LINK"
          @click="emit('close')"
          ><Icon
            :name="ICON[id]!"
            :size="20" /><span style="flex-grow: 1">{{ pageName(id) }}</span
          ><Count
            v-if="id === 'pending' && pending"
            :n="pending"
            warn
        /></RouterLink>
      </template>
      <button
        type="button"
        :style="`${LINK};width:100%;margin-top:6px;border:0;border-top:1px solid var(--line);border-radius:0;background:transparent;color:var(--warn-ink);font:inherit;font-weight:600;cursor:pointer`"
        @click="emit('logout')"
      >
        <Icon
          name="logout"
          :size="20"
        />{{ t('shell.logout') }}
      </button>
    </section>
  </div>
</template>
