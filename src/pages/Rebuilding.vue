<script setup lang="ts">
// 준비 중 (0.1.10 UI rebuild): the page of a menu entry whose screen is not rebuilt from the design system yet, or whose
// feature the app does not have (명세서 분석, AI 어시스턴트) — the kit's screen head: the name and one line.
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import PageHead from '../components/ui/PageHead.vue'
import { t, type MessageKey } from '../i18n'

defineProps<{ sub?: string }>()
const route = useRoute()
const title = computed(() => t(`shell.pages.${route.meta.page ?? 'home'}` as MessageKey))
</script>

<template>
  <main class="main" data-testid="preparing">
    <PageHead :title="title" :desc="t('shell.rebuilding')" />
  </main>
</template>
