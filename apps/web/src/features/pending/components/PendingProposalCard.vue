<script setup lang="ts">
import { applyText, effectOf, pairOf } from '../../../components/pending/proposal-words'
import ProposalDetail from '../../../components/pending/ProposalDetail.vue'
import Button from '../../../components/ui/Button.vue'
import OpenLink from '../../../components/ui/OpenLink.vue'
import Pill from '../../../components/ui/Pill.vue'
import ProposalCard from '../../../components/ui/ProposalCard.vue'
import { t } from '../../../i18n'
import {
  canUndo,
  decide,
  proposalTitle,
  proposals,
  shown,
  summary,
  undo,
  when,
  type Proposal,
} from '../../../lib/proposals'
import { chipOf, handledNote, metaOf, stateTone, subOf } from '../card-words'

// One AI proposal's card: 버리기 / 확인 while it waits, a note and 되돌리기 once decided (spec 009 S-9, spec 022 R-4).
defineProps<{ p: Proposal; picked: boolean; phone: boolean }>()
defineEmits<{ pick: [] }>()
</script>

<template>
  <ProposalCard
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
    :picked="picked"
    :dim="p.status !== 'pending'"
    @pick="$emit('pick')"
  >
    <template
      v-if="p.revertOf"
      #chips
      ><Pill>{{ t('history.revertOf') }}</Pill></template
    >
    <div
      v-if="phone && picked"
      class="flex flex-col gap-3 rounded-[10px] bg-soft p-3"
    >
      <ProposalDetail :p="p" />
    </div>
    <template #foot>
      <template v-if="p.status === 'pending'">
        <span
          data-pfn
          class="group/pfn group-data-pc2-f/pc2-f:flex group-data-pc2-f/pc2-f:[flex:1_1_220px] group-data-pc2-f/pc2-f:flex-col group-data-pc2-f/pc2-f:gap-0.5 group-data-pc2-f/pc2-f:text-12 group-data-pc2-f/pc2-f:text-ink-3"
          ><span
            >{{ t('pending.expires', { at: when(p.expiresAt) })
            }}<template v-if="p.confirm === 'chat'"> · {{ t('pending.inChat') }}</template></span
          >
          <span
            v-if="!p.keyUsable"
            class="warn group-data-pfn/pfn:group-data-pc2-f/pc2-f:text-warn-ink"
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
          :class="
            p.status === 'applied' && proposals.decided[p.id] !== 'reverted'
              ? 'text-income-ink'
              : undefined
          "
          data-pfn
          class="group/pfn group-data-pc2-f/pc2-f:flex group-data-pc2-f/pc2-f:[flex:1_1_220px] group-data-pc2-f/pc2-f:flex-col group-data-pc2-f/pc2-f:gap-0.5 group-data-pc2-f/pc2-f:text-12 group-data-pc2-f/pc2-f:text-ink-3"
          :style="{ fontWeight: 600, fontSize: '13px' }"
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
</template>
