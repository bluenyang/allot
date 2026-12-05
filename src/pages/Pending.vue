<script setup lang="ts">
import { computed, onActivated, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'

import {
  applyText,
  areaText,
  deltaInk,
  effectOf,
  pairOf,
} from '../components/pending/proposal-words'
import ProposalDetail from '../components/pending/ProposalDetail.vue'
import Button from '../components/ui/Button.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import Icon from '../components/ui/Icon.vue'
import Note from '../components/ui/Note.vue'
import OpenLink from '../components/ui/OpenLink.vue'
import PageHead from '../components/ui/PageHead.vue'
import Pill from '../components/ui/Pill.vue'
import ProposalCard from '../components/ui/ProposalCard.vue'
import Tabs from '../components/ui/Tabs.vue'
import type { Account } from '../data/types'
import { t } from '../i18n'
import { ApiError } from '../lib/api'
import { fmtMoney } from '../lib/display'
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
import { goalCards, goalCount, keepMaturity, maturityCards } from '../lib/goals'
import {
  canUndo,
  decide,
  listFor,
  loadProposals,
  moreProposals,
  proposalTitle,
  proposals,
  shown,
  summary,
  undo,
  when,
  type Proposal,
} from '../lib/proposals'
import { saveItem } from '../lib/store'
import { showToast } from '../lib/toast'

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

// ---------- a proposal's card ----------
const STATE_TONE = { acc: 'brand', ok: 'in', mute: 'none' } as const
const stateTone = (p: Proposal) =>
  p.status === 'stale' ? 'warn' : (STATE_TONE[shown(p).cls as keyof typeof STATE_TONE] ?? 'none')
const chipOf = (p: Proposal) => ({
  label: p.keyName,
  icon: p.source === 'oauth' ? ('link' as const) : ('key' as const),
  tone: 'brand' as const,
})
const metaOf = (p: Proposal) =>
  [
    t(p.source === 'oauth' ? 'pending.srcApp' : 'pending.srcKey'),
    areaText(p.preview.rows),
    when(p.createdAt),
  ]
    .filter(Boolean)
    .join(' · ')
/** Under the title: what it changes in words when the title is the AI's note, and how much changes when there is no one pair. */
const subOf = (p: Proposal) =>
  [p.note?.trim() ? summary(p) : '', pairOf(p.preview.rows).count ?? '']
    .filter(Boolean)
    .join(' · ') || undefined
/** A note for a handled card, by how it ended. */
function handledNote(p: Proposal): string {
  if (proposals.decided[p.id] === 'reverted') return t('pending.noteReverted')
  if (p.status === 'applied')
    return t('pending.noteApplied', { at: when(p.decidedAt ?? p.createdAt) })
  if (p.status === 'rejected')
    return t('pending.noteRejected', { at: when(p.decidedAt ?? p.createdAt) })
  if (p.status === 'expired') return t('pending.noteExpired', { at: when(p.expiresAt) })
  return t('pending.status.stale')
}

// ---------- goal and maturity cards ----------
const router = useRouter()
const goalBusy = ref('')
const goalError = reactive<Record<string, string>>({})
const ymText = (ym: string) => `${ym.slice(0, 4)}. ${ym.slice(5, 7)}`
const sMoney = (n: number) => `${n < 0 ? '−' : ''}${fmtMoney(Math.abs(n))}`
const goalBody = (a: Account, month: string) =>
  t(a.name.endsWith(t('goals.suffix')) ? 'goals.bodyNamed' : 'goals.body', {
    name: a.name,
    goal: fmtMoney(a.goal ?? 0),
    ym: month,
  })
async function decideGoal(a: Account, patch: Partial<Account>, done: () => void) {
  goalBusy.value = a.id
  goalError[a.id] = ''
  try {
    await saveItem('accounts', { ...(JSON.parse(JSON.stringify(a)) as Account), ...patch })
    done()
  } catch (e) {
    goalError[a.id] = e instanceof ApiError ? e.message : t('pending.failed')
  } finally {
    goalBusy.value = ''
  }
}
const stopGoal = (a: Account, stopFrom: string) =>
  decideGoal(a, { stopFrom }, () =>
    showToast(t('goals.stopped', { name: a.name, ym: ymText(stopFrom) }), {
      actionLabel: t('goals.toHistory'),
      onAction: () => {
        void router.push('/history')
      },
    }),
  )
const keepGoal = (a: Account) =>
  decideGoal(a, { goalAck: a.goal ?? null }, () => showToast(t('goals.kept', { name: a.name })))
/** 계속 보내기 on a maturity card: nothing goes to the server (spec 013 S-15). */
function keepMat(a: Account, month: string) {
  keepMaturity(a.id, month)
  showToast(t('goals.maturityKept', { name: a.name }))
}
</script>

<template>
  <main
    class="pending mx-auto my-0 flex w-full max-w-420 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    data-testid="pending"
  >
    <PageHead
      :title="t('pending.title')"
      :desc="t('pending.headDesc')"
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
      class="flex flex-wrap items-start gap-5 max-[760px]:gap-4 [&:has(>_.fpanel)]:grid [&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.fpanel)]:grid-cols-[minmax(0,_1fr)] [&:has(>_.paside)]:grid [&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)_minmax(340px,_32%)] max-[1180px]:[&:has(>_.paside)]:grid-cols-[minmax(0,_1fr)]"
    >
      <section
        class="flex min-w-0 [flex:999_1_520px] flex-col gap-5 max-[760px]:gap-4"
        :aria-label="t('pending.title')"
        style="gap: 12px"
      >
        <p
          class="pnote flex items-start gap-2.5 rounded-card border border-line bg-card px-4 py-3 text-13 leading-[1.5] text-ink-3"
          style="margin: 0"
        >
          <Icon name="clock" /><span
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

        <ProposalCard
          v-for="g in goals"
          :key="`${g.kind}-${g.alert.account.id}`"
          :data-goal="g.kind === 'goal' ? g.alert.account.id : undefined"
          :data-maturity="g.kind === 'maturity' ? g.alert.account.id : undefined"
          :label="`${t(g.kind === 'goal' ? 'goals.title' : 'goals.maturityTitle')} · ${g.alert.account.name}`"
          :chip="{
            label: t(g.kind === 'goal' ? 'pending.goalChip' : 'pending.maturityChip'),
            icon: g.kind === 'goal' ? 'target' : 'calendar',
            tone: 'none',
          }"
          :meta="g.alert.account.name"
          :state="t('goals.waiting')"
          state-tone="brand"
          :title="`${t(g.kind === 'goal' ? 'goals.title' : 'goals.maturityTitle')} · ${g.alert.account.name}`"
          :sub="
            g.kind === 'goal'
              ? goalBody(g.alert.account, g.alert.month)
              : t('goals.maturityBody', { name: g.alert.account.name, ym: ymText(g.alert.month) })
          "
          :diff="{ from: fmtMoney(g.preview.send.before), to: fmtMoney(g.preview.send.after) }"
          :apply="`${t('goals.changes', { ym: ymText(g.preview.month) })} · ${t('goals.send', { name: g.alert.account.name })}`"
          :effect="{
            text: `${t('goals.remainder', { ym: ymText(g.preview.month) })} ${sMoney(g.preview.remainder.before)} → ${sMoney(g.preview.remainder.after)}`,
            color: deltaInk(g.preview.remainder.after - g.preview.remainder.before),
          }"
        >
          <template #foot>
            <span
              class="pfn [.pc2-f_&]:flex [.pc2-f_&]:[flex:1_1_220px] [.pc2-f_&]:flex-col [.pc2-f_&]:gap-0.5 [.pc2-f_&]:text-12 [.pc2-f_&]:text-ink-3"
              ><span>{{
                t(g.kind === 'goal' ? 'goals.hint' : 'goals.maturityHint', {
                  ym: ymText(g.preview.month),
                })
              }}</span>
              <span
                v-if="goalError[g.alert.account.id]"
                class="warn [.pc2-f_.pfn_&]:text-warn-ink"
                role="alert"
                >{{ goalError[g.alert.account.id] }}</span
              ></span
            >
            <Button
              sm
              :disabled="!!goalBusy"
              @click="
                g.kind === 'goal'
                  ? keepGoal(g.alert.account)
                  : keepMat(g.alert.account, g.alert.month)
              "
              >{{ t('goals.keep') }}</Button
            >
            <Button
              sm
              kind="pri"
              :disabled="!!goalBusy"
              @click="stopGoal(g.alert.account, g.alert.stopFrom)"
              >{{ t('goals.stop') }}</Button
            >
          </template>
        </ProposalCard>

        <EmptyState
          v-if="proposals.loaded && !list.length && !goals.length"
          class="card rounded-card border border-line bg-card"
          :title="filter === 'waiting' ? t('pending.none') : t('pending.noneHandled')"
          :hint="t('pending.noneHint')"
        />

        <ProposalCard
          v-for="p in list"
          :key="p.id"
          :data-proposal="p.id"
          :label="summary(p)"
          :chip="chipOf(p)"
          :meta="metaOf(p)"
          :state="shown(p).label"
          :state-tone="stateTone(p)"
          :title="proposalTitle(p)"
          :sub="subOf(p)"
          :diff="pairOf(p.preview.rows).diff"
          :apply="applyText(p.preview.rows)"
          :effect="effectOf(p)"
          pickable
          :picked="sel?.id === p.id"
          :dim="p.status !== 'pending'"
          @pick="pick(p)"
        >
          <template
            v-if="p.revertOf"
            #chips
            ><Pill>{{ t('history.revertOf') }}</Pill></template
          >
          <div
            v-if="phone && sel?.id === p.id"
            class="flex flex-col gap-3 rounded-[10px] bg-soft p-3"
          >
            <ProposalDetail :p="p" />
          </div>
          <template #foot>
            <template v-if="p.status === 'pending'">
              <span
                class="pfn [.pc2-f_&]:flex [.pc2-f_&]:[flex:1_1_220px] [.pc2-f_&]:flex-col [.pc2-f_&]:gap-0.5 [.pc2-f_&]:text-12 [.pc2-f_&]:text-ink-3"
                ><span
                  >{{ t('pending.expires', { at: when(p.expiresAt) })
                  }}<template v-if="p.confirm === 'chat'">
                    · {{ t('pending.inChat') }}</template
                  ></span
                >
                <span
                  v-if="!p.keyUsable"
                  class="warn [.pc2-f_.pfn_&]:text-warn-ink"
                  role="note"
                  >{{ p.source === 'oauth' ? t('pending.appGone') : t('pending.keyGone') }}</span
                ></span
              >
              <Button
                sm
                :disabled="!!proposals.busy"
                @click="decide(p, 'reject')"
                >{{ t('pending.no') }}</Button
              >
              <Button
                sm
                kind="pri"
                icon="check"
                :disabled="!!proposals.busy || !p.keyUsable"
                @click="decide(p, 'apply')"
                >{{ t('pending.ok') }}</Button
              >
            </template>
            <template v-else>
              <span
                class="pfn [.pc2-f_&]:flex [.pc2-f_&]:[flex:1_1_220px] [.pc2-f_&]:flex-col [.pc2-f_&]:gap-0.5 [.pc2-f_&]:text-12 [.pc2-f_&]:text-ink-3"
                :style="{
                  color:
                    p.status === 'applied' && proposals.decided[p.id] !== 'reverted'
                      ? 'var(--in-ink)'
                      : undefined,
                  fontWeight: 600,
                  fontSize: '13px',
                }"
                >{{ handledNote(p) }}</span
              >
              <Button
                v-if="canUndo(p)"
                sm
                icon="undo"
                :disabled="!!proposals.busy"
                @click="undo(p.id)"
                >{{ t('pending.undo') }}</Button
              >
              <OpenLink
                v-if="p.status === 'applied'"
                to="/history"
                :name="t('shell.pages.history')"
              />
            </template>
          </template>
        </ProposalCard>

        <div
          v-if="proposals.moreHandled && filter !== 'waiting'"
          style="display: flex; justify-content: center"
        >
          <Button @click="moreProposals()">{{ t('history.more') }}</Button>
        </div>
      </section>

      <aside
        v-if="!phone"
        class="paside flex min-w-0 [flex:0_0_340px] flex-col gap-4"
        :aria-label="t('pending.asideTitle')"
        data-testid="pending-aside"
      >
        <section
          class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
        >
          <span class="text-12 text-ink-3">{{ t('pending.asideTitle') }}</span>
          <template v-if="sel">
            <h2
              class="m-0 [display:-webkit-box] min-w-0 overflow-hidden text-15 font-bold wrap-anywhere break-keep whitespace-normal [-webkit-box-orient:vertical] [-webkit-line-clamp:2] [line-clamp:2]"
              v-ell="2"
              style="font-size: 18px"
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
