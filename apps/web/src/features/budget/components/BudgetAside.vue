<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import MiniBars from '../../../components/ui/MiniBars.vue'
import { t } from '../../../i18n'
import type { ViewDetail } from '../viewTypes'

// The aside of the chosen item of the budget screen: its chart, three lines and its 고치기 button (BudgetView.vue).
defineProps<{ detail: ViewDetail | null; selected: string | null; empty: string }>()
const emit = defineEmits<{ edit: [id: string] }>()
</script>

<template>
  <aside
    data-paside
    class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
    :aria-label="t('budget.v.asideLabel')"
  >
    <section
      v-if="detail"
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 gap-3.5! overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
      data-testid="budget-detail"
    >
      <div class="flex flex-col gap-0.75">
        <span class="text-12 text-12! text-ink-3">{{ detail.kicker }}</span>
        <h2 class="m-0 text-18 font-bold wrap-anywhere">
          {{ detail.name }}
        </h2>
        <span
          v-if="detail.line"
          class="text-12 text-ink-3"
          >{{ detail.line }}</span
        >
      </div>
      <MiniBars
        v-if="detail.bars.length"
        :bars="detail.bars"
        :label="detail.chartLabel"
        width="100%"
        current="out"
        soft="out"
        :goal="detail.goal"
        :height="130"
        :legend="detail.legend"
      />
      <p
        v-else
        class="m-0 text-12 text-ink-3"
      >
        {{ detail.noChart }}
      </p>
      <dl
        class="m-0 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-2 rounded-[10px] p-0 text-13 [background:none]"
      >
        <template
          v-for="r in detail.rows"
          :key="r.k"
          ><dt class="text-ink-3">{{ r.k }}</dt>
          <dd
            class="m-0 text-right wrap-anywhere text-ink"
            :class="{ 'font-bold': r.strong }"
          >
            {{ r.v }}
          </dd></template
        >
      </dl>
      <Button
        kind="pri"
        icon="pencil"
        data-testid="budget-detail-edit"
        @click="emit('edit', selected!)"
        >{{ detail.editLabel }}</Button
      >
    </section>
    <section
      v-else
      data-scard
      class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    >
      <EmptyState :title="empty" />
    </section>
  </aside>
</template>
