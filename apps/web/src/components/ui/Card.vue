<script setup lang="ts">
// 카드 (board .card/.ch): a white box with a 6px corner and a line; its head has the title (15 · 600), an optional line
// under it and actions on the right. `help` (spec 023 R-6): the card's explanation as the ? tooltip after the title,
// never a sentence in the card. `settings`: the settings card (.scard) whose rows are SettingsRow.
import HelpButton from './HelpButton.vue'

defineProps<{
  title?: string
  desc?: string
  help?: string
  settings?: boolean
  label?: string
}>()
</script>

<template>
  <section
    :class="[
      // `card` / `scard` stay as hooks: kit rules of page content inside a card (.scard > h2, .card .ptabs.sub, …)
      'card rounded-card border border-line bg-card',
      settings &&
        'scard ' + 'flex min-w-0 flex-col gap-2 overflow-visible px-4 py-3.5 max-[760px]:p-3',
    ]"
    :data-testid="settings ? 'settings-card' : undefined"
    :aria-label="label ?? title"
  >
    <div
      v-if="title"
      :class="[
        'flex items-center justify-between gap-3 border-b border-line',
        settings ? 'px-4.5 py-3.5' : 'px-3.5 py-2.5',
      ]"
    >
      <div class="min-w-0 flex-1">
        <h2 class="m-0 text-15 font-bold">
          {{ title
          }}<HelpButton
            v-if="help"
            :text="help"
          />
        </h2>
        <p
          v-if="desc"
          class="m-0 mt-0.5 text-12 font-normal text-ink-3"
        >
          {{ desc }}
        </p>
      </div>
      <slot name="actions" />
    </div>
    <slot />
  </section>
</template>
