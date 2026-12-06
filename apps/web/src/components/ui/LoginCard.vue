<script setup lang="ts">
// 로그인 카드 (board 틀 · 화면 부품 > 로그인 카드): the centred card without the sidebar, used by 로그인 and 앱 연결 —
// the brand head (logo, Allot, the tagline), the title, then the content (inputs and buttons 44px). 420px (`wide`: 480).
defineProps<{ title: string; tagline: string; wide?: boolean; titleId?: string }>()
</script>

<template>
  <!-- `lcard` and `lbody` stay as hooks: the kit rules of the login pages' own content (.lcard .lnote, .lcard.consent …, .lbody …) -->
  <section
    class="lcard w-105 max-w-full overflow-hidden rounded-[12px] border border-line bg-card shadow-[0_1px_2px_var(--sh-05),0_12px_32px_var(--sh-12)] max-[760px]:mt-8 max-[760px]:w-full!"
    :aria-labelledby="titleId"
    :style="wide ? { width: '480px' } : undefined"
  >
    <div class="flex items-center gap-2.5 border-b border-line px-6 pt-5 pb-4">
      <span
        class="grid size-8 place-items-center rounded-[9px] bg-brand text-16 font-bold text-on-brand"
        aria-hidden="true"
        >A</span
      ><span
        ><b class="block text-17">Allot</b
        ><small class="text-12 text-ink-3">{{ tagline }}</small></span
      >
    </div>
    <div
      data-lbody
      class="group/lbody flex flex-col gap-4 px-6 pt-5.5 pb-6"
    >
      <h1
        :id="titleId"
        class="m-0 text-20 font-bold tracking-[-0.02em] [.lcard.consent_&]:wrap-anywhere"
      >
        {{ title }}
      </h1>
      <slot />
    </div>
  </section>
</template>
