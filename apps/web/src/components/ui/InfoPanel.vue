<script setup lang="ts">
// 정보 상자 (board 목록 · 상자 > .fpanel, 360px): on the right of a screen, it only shows the details of the chosen row
// (no forms: editing is the row's pencil → a big dialog). Title, sections, and a foot line with a link.
// The design's "고른 카드 내역" head (spec 022 R-4, 자금 흐름): with `amount`, the head shows a small `kind` line, the
// title larger, the amount in `amountColor` and a `sub` line; the actions (고치기) stay on its right. `help`: what the box
// is, as the ? tooltip after the title, never a sentence in the box.
import HelpButton from './HelpButton.vue'

defineProps<{
  title: string
  label?: string
  kind?: string
  amount?: string
  amountColor?: string
  sub?: string
  help?: string
}>()
</script>

<template>
  <aside
    data-testid="fpanel"
    data-fpanel
    data-card
    class="group/card group/fpanel flex min-w-0 flex-[0_1_360px] flex-col rounded-card border border-line bg-panel text-14 data-fbox:flex-[1_1_280px] max-[760px]:order-1 max-[760px]:flex-[1_1_100%] max-[760px]:data-sheet:fixed max-[760px]:data-sheet:right-0 max-[760px]:data-sheet:bottom-0 max-[760px]:data-sheet:left-0 max-[760px]:data-sheet:z-66 max-[760px]:data-sheet:max-h-[85vh] max-[760px]:data-sheet:overflow-y-auto max-[760px]:data-sheet:rounded-t-[12px] max-[760px]:data-sheet:rounded-b-none max-[760px]:data-sheet:border-b-0 max-[760px]:data-sheet:border-line-2 max-[760px]:data-sheet:shadow-[0_16px_40px_var(--sh-18)]"
    :aria-label="label ?? title"
  >
    <div
      v-if="amount !== undefined"
      class="flex flex-col gap-1 border-b border-line pt-4 pr-3 pb-3 pl-4"
    >
      <!-- the kind beside the actions; the name, the amount and its line below on the box's whole width, so a wide
           action row never squeezes them -->
      <div class="flex min-h-8 items-start justify-between gap-2.5">
        <small class="flex min-w-0 flex-1 items-center self-center text-12 text-ink-3"
          >{{ kind
          }}<HelpButton
            v-if="help"
            class="-my-1.5"
            :text="help"
        /></small>
        <slot name="actions" />
      </div>
      <h2 class="m-0 text-19 font-bold wrap-anywhere break-keep">{{ title }}</h2>
      <b
        class="text-22 font-bold whitespace-nowrap tabular-nums"
        :class="amountColor ?? 'text-ink'"
        >{{ amount }}</b
      >
      <small
        v-if="sub"
        class="text-12 text-ink-3"
        >{{ sub }}</small
      >
    </div>
    <div
      v-else
      class="flex items-start gap-2.5 border-b border-line pt-3.5 pr-3 pb-3 pl-4"
    >
      <h2 class="m-0 grow py-1 text-16">
        {{ title
        }}<HelpButton
          v-if="help"
          :text="help"
        />
      </h2>
      <slot name="actions" />
    </div>
    <slot />
    <div
      v-if="$slots.foot"
      class="flex flex-wrap items-center gap-2 rounded-b-card bg-hover px-4 py-3"
    >
      <slot name="foot" />
    </div>
  </aside>
</template>
