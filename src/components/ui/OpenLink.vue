<script setup lang="ts">
// 다른 화면 열기 (spec 023 R-7): every link to another screen ('~에서 보기', '~에서 관리', '구독 전체', …) is this one
// button — the ↗ icon, its name and drawn tooltip '<name> 열기'. `wide`: the words 전체보기 before the icon (the user's
// fallback, 2026-12-05, when the icon alone does not read as a link on a screen).
import { RouterLink, type RouteLocationRaw } from 'vue-router'
import Icon from './Icon.vue'
import { vTip } from '../../lib/tooltip'
import { t } from '../../i18n'

const props = defineProps<{ to: RouteLocationRaw; /** the screen or list it opens, e.g. '구독' */ name: string; wide?: boolean; testid?: string }>()
const label = t('kit.openOf', { name: props.name })
</script>

<template>
  <RouterLink v-tip="label" :to="to" :class="['olink', { wide }]" :aria-label="label" :data-testid="testid">
    <span v-if="wide">{{ t('kit.seeAll') }}</span><Icon name="go" :size="16" />
  </RouterLink>
</template>
