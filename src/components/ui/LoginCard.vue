<script setup lang="ts">
// 로그인 카드 (board 틀 · 화면 부품 > 로그인 카드): the centred card without the sidebar, used by 로그인 and 앱 연결 —
// the brand head (logo, Allot, the tagline), the title, then the content (inputs and buttons 44px). 420px (`wide`: 480).
defineProps<{ title: string; tagline: string; wide?: boolean; titleId?: string }>()
</script>

<template>
  <section
    class="lcard"
    :aria-labelledby="titleId"
    :style="wide ? { width: '480px' } : undefined"
  >
    <div class="lbrand">
      <span
        class="logo"
        aria-hidden="true"
        >A</span
      ><span><b>Allot</b><small>{{ tagline }}</small></span>
    </div>
    <div class="lbody">
      <h1 :id="titleId">{{ title }}</h1>
      <slot />
    </div>
  </section>
</template>
