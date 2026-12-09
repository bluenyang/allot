<script setup lang="ts">
import { computed } from 'vue'

import Button from '../../../components/ui/Button.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import Note from '../../../components/ui/Note.vue'
import ProposalCard from '../../../components/ui/ProposalCard.vue'
import TextButton from '../../../components/ui/TextButton.vue'
import { t } from '../../../i18n'
import {
  canUndo,
  decide,
  listFor,
  proposals,
  proposalTitle,
  shown,
  summary,
  undo,
  when,
} from '../../../lib/proposals'
import { cardMeta, diffRows } from '../proposalRows'

const cards = computed(() => listFor('waiting'))
</script>

<template>
  <section
    :aria-label="t('dashboard.tabAi')"
    class="flex flex-col gap-3"
  >
    <p class="m-0 flex items-center text-13 font-semibold text-ink-2">
      {{ t('shell.pendingN', { n: cards.length }) }}<HelpButton :text="t('dashboard.aiIntro')" />
    </p>
    <Note
      v-if="proposals.error"
      warn
      >{{ proposals.error }}
      <TextButton @click="proposals.error = ''">{{ t('common.close') }}</TextButton></Note
    >
    <div
      v-if="proposals.loaded && !cards.length"
      data-card
      class="group/card rounded-card border border-line bg-card"
    >
      <EmptyState
        big
        icon="sparkles"
        :title="t('pending.none')"
        :hint="t('pending.noneHint')"
      />
    </div>
    <ProposalCard
      v-for="p in cards"
      :key="p.id"
      :data-proposal="p.id"
      icon="sparkles"
      tone="rest"
      :title="proposalTitle(p)"
      :sub="cardMeta(p)"
      :state="shown(p).label"
      :label="summary(p)"
    >
      <div
        v-if="p.status === 'pending'"
        class="overflow-x-auto"
      >
        <table class="w-full border-collapse text-14">
          <tbody>
            <tr
              v-for="(d, i) in diffRows(p)"
              :key="i"
            >
              <td
                class="border-b border-b-pale px-2.5 py-2 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ d.k }}
              </td>
              <template v-if="d.to"
                ><td
                  class="r border-b border-b-pale px-2.5 py-2 text-right align-middle text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ d.from }}
                </td>
                <td
                  class="border-b border-b-pale px-2.5 py-2 align-middle text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                  aria-hidden="true"
                >
                  →
                </td>
                <td
                  class="r border-b border-b-pale px-2.5 py-2 text-right align-middle font-bold tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                >
                  {{ d.to }}
                </td></template
              >
              <td
                class="border-b border-b-pale px-2.5 py-2 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                v-else
                colspan="3"
              />
            </tr>
          </tbody>
        </table>
      </div>
      <template #foot>
        <template v-if="p.status === 'pending'">
          <span class="[flex:1_1_200px] text-12 text-ink-3"
            >{{ t('pending.expires', { at: when(p.expiresAt) })
            }}<template v-if="p.confirm === 'chat'"> · {{ t('pending.inChat') }}</template></span
          >
          <Note
            v-if="!p.keyUsable"
            warn
            class="[flex:1_1_100%]!"
            >{{ p.source === 'oauth' ? t('pending.appGone') : t('pending.keyGone') }}</Note
          >
          <Button
            sm
            kind="ghost"
            to="/pending"
            >{{ t('dashboard.detailsLink') }}</Button
          >
          <Button
            sm
            kind="bad"
            :disabled="!!proposals.busy"
            @click="decide(p, 'reject')"
            >{{ t('pending.rejectBtn') }}</Button
          >
          <Button
            sm
            kind="pri"
            icon="check"
            :disabled="!!proposals.busy || !p.keyUsable"
            @click="decide(p, 'apply')"
            >{{ t('pending.confirmBtn') }}</Button
          >
        </template>
        <template v-else>
          <span class="[flex:1_1_200px] text-12 text-ink-3">{{
            proposals.decided[p.id] === 'reverted'
              ? t('pending.noteReverted')
              : t('pending.noteAfter')
          }}</span>
          <Button
            v-if="canUndo(p)"
            sm
            icon="undo"
            :disabled="!!proposals.busy"
            @click="undo(p.id)"
            >{{ t('pending.undo') }}</Button
          >
        </template>
      </template>
    </ProposalCard>
  </section>
</template>
