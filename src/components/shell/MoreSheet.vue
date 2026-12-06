<script setup lang="ts">
// 더보기 (spec 022 R-3): a sheet from the bottom with the other menu entries one per line, in the design's order (수입 …
// 관리), 대기 중인 변경 with its count, 명세서 분석 greyed with 준비 중, then sign-out (in the warning ink). The backdrop and Esc
// close it; focus goes in and back to the 더보기 button.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'

import { t } from '../../i18n'
import Count from '../ui/Count.vue'
import Icon from '../ui/Icon.vue'
import { API_DOCS, ICON, MORE, SOON, morePathOf, pageName } from './menu'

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
  'flex min-h-12.5 items-center gap-3.5 rounded-[10px] px-3.5 py-0 text-15 font-semibold text-ink no-underline'
</script>

<template>
  <div
    class="fixed inset-0 z-70 flex flex-col justify-end bg-scrim"
    @click.self="emit('close')"
  >
    <section
      ref="sheet"
      role="dialog"
      aria-modal="true"
      :aria-label="t('shell.more')"
      class="sticky bottom-0 max-h-[85vh] overflow-y-auto rounded-[var(--r-dlg)_var(--r-dlg)_0_0] border border-line bg-card px-2.5 pt-2 pb-4.5 shadow-[0_-12px_40px_var(--sh-18)] [border-bottom:0]"
    >
      <div
        aria-hidden="true"
        class="mx-auto mt-1 mb-2.5 h-1 w-10 rounded-[2px] bg-line-2"
      />
      <template
        v-for="id in ids"
        :key="id"
      >
        <span
          v-if="SOON.includes(id)"
          :class="[LINK, 'text-ink-3!']"
          aria-disabled="true"
          ><Icon
            :name="ICON[id]!"
            :size="20"
          /><span class="grow">{{ pageName(id) }}</span
          ><span class="rounded-full bg-soft px-2 py-0.25 text-11 font-semibold">{{
            t('shell.soon')
          }}</span></span
        >
        <RouterLink
          v-else
          :to="morePathOf(id)"
          :class="LINK"
          @click="emit('close')"
          ><Icon
            :name="ICON[id]!"
            :size="20" /><span class="grow">{{ pageName(id) }}</span
          ><Count
            v-if="id === 'pending' && pending"
            :n="pending"
            warn
        /></RouterLink>
      </template>
      <a
        :class="LINK"
        :href="API_DOCS"
        target="_blank"
        rel="noopener"
        @click="emit('close')"
        ><Icon
          name="book"
          :size="20"
        /><span class="grow">{{ t('shell.apiDocs') }}</span></a
      >
      <button
        type="button"
        :class="[
          LINK,
          'mt-1.5 w-full cursor-pointer rounded-none border-0 border-t border-t-line bg-transparent text-warn-ink!',
        ]"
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
