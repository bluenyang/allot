<script setup lang="ts">
// Shown when a page's code could not be downloaded (offline, or an older tab after a new version
// replaced the files). Reloading fetches the current files (spec 010 A-25, spec 012 S-4).
import { t } from '../i18n'
import Button from './ui/Button.vue'
const reload = () => location.reload()
</script>

<template>
  <section
    class="scard page-load-error flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    role="alert"
    style="display: flex; flex-direction: column; align-items: flex-start; gap: 12px"
  >
    <p style="margin: 0">{{ t('common.pageLoadFailed') }}</p>
    <Button
      kind="pri"
      @click="reload"
      >{{ t('common.reload') }}</Button
    >
  </section>
</template>
