<script setup lang="ts">
// The page every route shows while its screen is rebuilt from the design system board (0.1.10 UI rebuild).
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { t, type MessageKey } from '../i18n'

defineProps<{ sub?: string }>()
const route = useRoute()
const title = computed(() => t(`shell.pages.${route.meta.page ?? 'home'}` as MessageKey))
</script>

<template>
  <div class="main">
    <div class="phead"><h1>{{ title }}</h1></div>
    <p class="note2">{{ t('shell.rebuilding') }}</p>
  </div>
</template>
