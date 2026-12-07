<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, ref } from 'vue'

import ProposalDetail from '../components/pending/ProposalDetail.vue'
import Button from '../components/ui/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import Icon from '../components/ui/Icon.vue'
import Note from '../components/ui/Note.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import Tabs from '../components/ui/Tabs.vue'
import GoalCard from '../features/pending/components/GoalCard.vue'
import PendingProposalCard from '../features/pending/components/PendingProposalCard.vue'
import { useGoalActions } from '../features/pending/useGoalActions'
import { t } from '../i18n'
// 대기 중인 변경 (spec 009 S-9, spec 010 S-6, spec 013 S-7/S-15; spec 022 R-4: the design canvas's layout). What an AI key
// or a connected app proposed, one card each: its source (the key's or the app's name), area and time, the title, its
// one before → after when it has one, when it applies and what it does to 여유; 버리기 / 확인 under it. A picked card
// shows everything it changes in the aside (무엇이 바뀌나: every row before and after, the transfer and distribution of
// this and next month, the effect on 여유); on a phone inside the card. Above the proposals, the goal and maturity
// cards (worked out from the state, src/lib/goals.ts) with 계속 보내기 / 멈추기. A decided card stays, with 되돌리기 for an
// applied one; 대기 / 처리함 / 전체 filters, 더 보기 pages the handled ones.
// The design's "모두 확인" is left out: the server marks a proposal stale when anything changed since it was made
// (server/proposals.ts, the whole state's hash), so confirming one makes every other waiting one stale — a batch would
// apply the first and spoil the rest. Each is confirmed on its own card.
import { vEll } from '../lib/ell'
import { goalCards, goalCount, maturityCards } from '../lib/goals'
import {
  listFor,
  loadProposals,
  moreProposals,
  proposalTitle,
  proposals,
  type Proposal,
} from '../lib/proposals'

const filter = ref<'waiting' | 'handled' | 'all'>('waiting')
onMounted(loadProposals)
onActivated(loadProposals)

// phone: no aside; the picked card opens what it changes inside it (the design's MPending)
const phoneMq = window.matchMedia('(max-width: 760px)')
const phone = ref(phoneMq.matches)
const onMq = () => {
  phone.value = phoneMq.matches
}
phoneMq.addEventListener('change', onMq)
onBeforeUnmount(() => phoneMq.removeEventListener('change', onMq))

const list = computed(() => listFor(filter.value))
const goals = computed(() =>
  filter.value === 'handled'
    ? []
    : [
        ...goalCards.value.map((g) => ({ ...g, kind: 'goal' as const })),
        ...maturityCards.value.map((g) => ({ ...g, kind: 'maturity' as const })),
      ],
)
const left = computed(() => proposals.waiting.length + goalCount.value)
const seg = computed(() => [
  { id: 'waiting' as const, label: t('pending.filterWaiting'), count: left.value },
  { id: 'handled' as const, label: t('pending.filterHandled') },
  { id: 'all' as const, label: t('pending.filterAll') },
])

// ---------- the picked card: the aside on a desktop (the first card until one is picked), inside the card on a phone ----------
const picked = ref('')
const sel = computed<Proposal | null>(
  () =>
    list.value.find((p) => p.id === picked.value) ?? (phone.value ? null : (list.value[0] ?? null)),
)
function pick(p: Proposal) {
  picked.value = phone.value && picked.value === p.id ? '' : p.id
}

const { goalBusy, goalError, keep, stop } = useGoalActions()
</script>

<template>
  <main
    class="pending mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="pending"
  >
    <PageHead
      :title="t('pending.title')"
      :help="t('pending.headDesc')"
      :secondary="{ label: t('pending.manageKeys'), to: '/settings/ai' }"
    />
    <Note
      v-if="proposals.error"
      warn
      role="alert"
      >{{ proposals.error }}
      <Button
        sm
        kind="ghost"
        @click="proposals.error = ''"
        >{{ t('common.close') }}</Button
      ></Note
    >

    <div
      class="flex flex-wrap items-start gap-5 has-[>[data-fpanel]]:grid has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] has-[>[data-paside]]:grid has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:has-[>[data-fpanel]]:grid-cols-[minmax(0,_1fr)] max-[1180px]:has-[>[data-paside]]:grid-cols-[minmax(0,_1fr)] max-[760px]:gap-4"
    >
      <section
        class="flex min-w-0 [flex:999_1_520px] flex-col gap-3! gap-5 max-[760px]:gap-4"
        :aria-label="t('pending.title')"
      >
        <p
          class="m-0 flex items-start gap-2.5 rounded-card border border-line bg-card px-4 py-3 text-13 leading-[1.5] text-ink-3"
        >
          <Icon
            class="mt-0.5 h-4 w-4"
            name="clock"
          /><span
            >{{ t('pending.leftLabel') }}
            <b
              class="text-ink tabular-nums"
              data-testid="pending-left"
              >{{ t('pending.leftN', { n: left }) }}</b
            ></span
          ><HelpButton :text="`${t('pending.notice')}\n${t('pending.expiryHint')}`" />
        </p>
        <Tabs
          v-model="filter"
          :items="seg"
          :label="t('pending.filterLabel')"
        />

        <GoalCard
          v-for="g in goals"
          :key="`${g.kind}-${g.alert.account.id}`"
          :g="g"
          :busy="!!goalBusy"
          :error="goalError[g.alert.account.id]"
          @keep="keep(g)"
          @stop="stop(g)"
        />

        <EmptyState
          v-if="proposals.loaded && !list.length && !goals.length"
          data-card
          class="group/card rounded-card border border-line bg-card"
          :title="filter === 'waiting' ? t('pending.none') : t('pending.noneHandled')"
          :hint="t('pending.noneHint')"
        />

        <PendingProposalCard
          v-for="p in list"
          :key="p.id"
          :p="p"
          :picked="sel?.id === p.id"
          :phone="phone"
          @pick="pick(p)"
        />

        <div
          v-if="proposals.moreHandled && filter !== 'waiting'"
          class="flex justify-center"
        >
          <Button @click="moreProposals()">{{ t('history.more') }}</Button>
        </div>
      </section>

      <aside
        v-if="!phone"
        data-paside
        class="flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('pending.asideTitle')"
        data-testid="pending-aside"
      >
        <section
          data-scard
          class="group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <span class="text-12 text-ink-3">{{ t('pending.asideTitle') }}</span>
          <template v-if="sel">
            <h2
              class="m-0 [display:-webkit-box] min-w-0 overflow-hidden text-15 text-18! font-bold wrap-anywhere break-keep whitespace-normal [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]"
              v-ell="2"
            >
              {{ proposalTitle(sel) }}
            </h2>
            <ProposalDetail :p="sel" />
          </template>
          <span
            v-else
            class="text-12 text-ink-3"
            >{{ t('pending.asidePick') }}</span
          >
          <OpenLink
            to="/history"
            :name="t('shell.pages.history')"
          />
        </section>
      </aside>
    </div>
  </main>
</template>
