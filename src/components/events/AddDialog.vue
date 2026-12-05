<script setup lang="ts">
// 일정 추가 (spec 022 R-4, the design's 일정 추가 dialog; plan 1 step 6): one dialog, first the kind — the design's four
// meanings (들어옴 · 보냄 · 빠짐 · 메모) as a segment, then what the app holds of that meaning, each with its repeat in its
// line. Choosing one opens that thing's own editor (the page opens it; nothing new is stored: the app has no dated item
// with an amount and a yearly repeat, so 들어옴 once = money that came in once, monthly or yearly = a regular income, and so
// on). Spending and subscriptions are edited on 지출: those two go there with `?add`, as the old add links did.
import { computed, ref } from 'vue'

import { t, type MessageKey } from '../../i18n'
import Dialog from '../ui/Dialog.vue'
import Icon from '../ui/Icon.vue'
import Seg from '../ui/Seg.vue'

export type AddKind =
  | 'extra'
  | 'income'
  | 'transfer'
  | 'split'
  | 'spend'
  | 'sub'
  | 'schedule'
  | 'plan'
  | 'debt'
type Group = 'in' | 'send' | 'spend' | 'memo'
const GROUPS: Record<Group, AddKind[]> = {
  in: ['extra', 'income'],
  send: ['transfer', 'split'],
  spend: ['spend', 'sub'],
  memo: ['schedule', 'plan', 'debt'],
}
/** the kinds that leave this screen */
const AWAY: ReadonlySet<AddKind> = new Set<AddKind>(['split', 'spend', 'sub'])

const props = defineProps<{
  /** the day chosen, shown as the date new ones start on */ dateText: string
  start?: Group
}>()
const emit = defineEmits<{ close: []; pick: [kind: AddKind] }>()
const group = ref<Group>(props.start ?? 'in')
const groups = computed(() =>
  (['in', 'send', 'spend', 'memo'] as const).map((id) => ({
    id,
    label: t(`timeline.v.kinds.${id}`),
  })),
)
const v = (k: string) => t(`timeline.v.pick.${k}` as MessageKey)
const rows = computed(() =>
  GROUPS[group.value].map((k) => ({
    k,
    name: v(k),
    desc: v(`${k}Desc`),
    away: AWAY.has(k),
  })),
)
</script>

<template>
  <Dialog
    :title="t('timeline.v.add')"
    :hint="`${t('timeline.v.addHint')} ${t('timeline.v.addDate', { date: dateText })}`"
    :width="560"
    @close="emit('close')"
  >
    <Seg
      v-model="group"
      :items="groups"
      :label="t('timeline.category')"
      data-testid="add-group"
    />
    <div
      class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2 max-[760px]:grid-cols-[minmax(0,_1fr)]"
      role="list"
    >
      <button
        v-for="r in rows"
        :key="r.k"
        type="button"
        class="fillc flex w-full items-center justify-between gap-2.5 rounded-[10px] border border-line bg-card px-3 py-2.75 text-left text-ink no-underline hover:border-brand"
        role="listitem"
        :data-kind="r.k"
        @click="emit('pick', r.k)"
      >
        <span
          data-testid="nm"
          class="nm flex flex-col gap-0.5"
          ><b class="text-14 font-semibold">{{ r.name }}</b
          ><small class="text-12 text-ink-3">{{ r.desc }}</small></span
        >
        <Icon
          :name="r.away ? 'ext' : 'chev-r'"
          :size="16"
        /><span
          v-if="r.away"
          class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
          >{{ t('timeline.v.goes') }}</span
        >
      </button>
    </div>
  </Dialog>
</template>
