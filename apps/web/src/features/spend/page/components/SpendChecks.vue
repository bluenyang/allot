<script setup lang="ts">
import Icon from '../../../../components/ui/Icon.vue'
import { t } from '../../../../i18n'
import { vEll } from '../../../../lib/ell'
import type { SpendCheck } from '../../../../lib/spend-checks'

defineProps<{
  checks: SpendCheck[]
  checkText: (c: SpendCheck) => { title: string; sub: string }
}>()
defineEmits<{ open: [c: SpendCheck] }>()
</script>

<template>
  <section
    data-scard
    class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="spend-checks"
  >
    <h2 class="m-0 text-15 font-bold">
      {{ t('spending.d22.checks') }}
      <span
        v-if="checks.length"
        class="text-13 font-semibold text-warn-ink tabular-nums"
        >{{ checks.length }}</span
      >
    </h2>
    <button
      class="flex w-full cursor-pointer items-start gap-2.5 rounded-[10px] border-0 bg-soft px-3 py-2.5 text-left text-ink hover:shadow-[inset_0_0_0_1px_var(--line-2)]"
      v-for="c in checks"
      :key="c.key"
      type="button"
      :class="{ 'bg-warn-soft!': c.kind === 'diff' }"
      :data-warn="c.kind === 'diff' || undefined"
      :data-check="c.kind"
      @click="$emit('open', c)"
    >
      <Icon
        class="mt-0.5 text-ink-3 [[data-warn]>&]:text-warn-ink"
        :name="c.kind === 'diff' ? 'alert' : 'receipt'"
        :size="16"
      /><span
        data-testid="nm"
        data-nm
        class="group/nm flex min-w-0 flex-col gap-0.5 text-13 leading-[1.5]"
        ><b
          class="block max-w-full min-w-0 overflow-hidden font-semibold text-ellipsis whitespace-nowrap"
          v-ell
          >{{ checkText(c).title }}</b
        ><small
          class="block max-w-full min-w-0 overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
          v-ell
          >{{ checkText(c).sub }}</small
        ></span
      >
    </button>
    <span
      v-if="!checks.length"
      class="text-12 text-ink-3"
      >{{ t('spending.d22.noChecks') }}</span
    >
  </section>
</template>
