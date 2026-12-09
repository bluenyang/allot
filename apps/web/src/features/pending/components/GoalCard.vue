<script setup lang="ts">
import { deltaInk } from '../../../components/pending/proposal-words'
import Button from '../../../components/ui/Button.vue'
import ProposalCard from '../../../components/ui/ProposalCard.vue'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { goalBody, sMoney, ymText, type GoalItem } from '../goal-words'

// A goal or maturity card with 계속 보내기 / 멈추기 (spec 013 S-7, S-15).
defineProps<{ g: GoalItem; busy: boolean; error?: string }>()
defineEmits<{ keep: []; stop: [] }>()
</script>

<template>
  <ProposalCard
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
        data-pfn
        class="group/pfn group-data-pc2-f/pc2-f:flex group-data-pc2-f/pc2-f:[flex:1_1_220px] group-data-pc2-f/pc2-f:flex-col group-data-pc2-f/pc2-f:gap-0.5 group-data-pc2-f/pc2-f:text-12 group-data-pc2-f/pc2-f:text-ink-3"
        ><span>{{
          t(g.kind === 'goal' ? 'goals.hint' : 'goals.maturityHint', {
            ym: ymText(g.preview.month),
          })
        }}</span>
        <span
          v-if="error"
          class="warn group-data-pfn/pfn:group-data-pc2-f/pc2-f:text-warn-ink"
          role="alert"
          >{{ error }}</span
        ></span
      >
      <Button
        sm
        :disabled="busy"
        @click="$emit('keep')"
        >{{ t('goals.keep') }}</Button
      >
      <Button
        sm
        kind="pri"
        :disabled="busy"
        @click="$emit('stop')"
        >{{ t('goals.stop') }}</Button
      >
    </template>
  </ProposalCard>
</template>
