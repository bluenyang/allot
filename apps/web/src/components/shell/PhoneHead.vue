<script setup lang="ts">
// 휴대폰 머리 (spec 022 R-3): the screen name and the three theme icons. The screen's own line and month button sit just
// under it in the screen's PageHead. Phone only.
import { t } from '../../i18n'
import IconButton from '../ui/IconButton.vue'
import ThemeSwitch from '../ui/ThemeSwitch.vue'
import NoticeBell from './NoticeBell.vue'

defineProps<{ title: string }>()
defineEmits<{ search: []; notices: [] }>()
const theme = defineModel<'light' | 'dark' | 'system'>('theme', { required: true })
</script>

<template>
  <div class="hidden items-center gap-2.5 bg-page px-4 pt-3.5 pb-2.5 max-[760px]:flex">
    <h1
      class="m-0 grow text-22! leading-[1.2] font-bold tracking-[-0.02em] group-data-phone/phone:text-20!"
    >
      {{ title }}
    </h1>
    <slot /><IconButton
      icon="search"
      aria-haspopup="dialog"
      :label="t('shell.searchOpen')"
      :tip="t('shell.search')"
      @click="$emit('search')"
    /><NoticeBell @click="$emit('notices')" /><ThemeSwitch
      v-model="theme"
      compact
    />
  </div>
</template>
