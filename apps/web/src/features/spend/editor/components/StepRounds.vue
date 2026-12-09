<script setup lang="ts">
import { toRefs } from 'vue'

import Button from '../../../../components/ui/Button.vue'
import DangerBox from '../../../../components/ui/DangerBox.vue'
import Field from '../../../../components/ui/Field.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import Note from '../../../../components/ui/Note.vue'
import ResultBox from '../../../../components/ui/ResultBox.vue'
import Seg from '../../../../components/ui/Seg.vue'
import SumLine from '../../../../components/ui/SumLine.vue'
import TextArea from '../../../../components/ui/TextArea.vue'
import { t } from '../../../../i18n'
import { fmtMoney } from '../../../../lib/display'
import { useSpendForm } from '../useSpendEditor'

const f = useSpendForm()
const {
  isNew,
  note,
  how,
  lumpState,
  askDel,
  stateOpts,
  losing,
  marks,
  rows,
  planLine,
  eachLine,
  remainder,
  planHint,
  whereLine,
  summary,
} = toRefs(f)
</script>

<template>
  <SumLine
    :name="summary.name"
    :sub="summary.date"
    :value="summary.amt"
  />
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.ed.rounds') }} <HelpButton :text="planHint"
    /></span>
    <div
      data-card
      class="group/card overflow-hidden rounded-card border border-line bg-card"
      data-testid="sp-plan"
    >
      <div
        class="flex flex-wrap items-center justify-between gap-2.5 border-b border-b-line bg-soft px-3.5 py-2.5 text-13"
      >
        <span>{{ planLine }}</span><b class="tabular-nums">{{ eachLine }}</b>
      </div>
      <div class="relative max-h-60 overflow-auto! overflow-x-auto">
        <table
          class="w-full border-collapse text-14"
          :aria-label="t('spending.ed.rounds')"
        >
          <tbody>
            <tr
              :class="r.state === 'merged' ? 'text-ink-3' : undefined"
              v-for="r in rows"
              :key="r.no"
            >
              <td
                class="w-10 border-b border-b-pale px-4 py-3 align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ r.no }}
              </td>
              <td
                class="border-b border-b-pale px-4 py-3 align-middle tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ r.date }}
              </td>
              <td
                class="r border-b border-b-pale px-4 py-3 text-right align-middle font-semibold tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                {{ fmtMoney(r.amount) }}
              </td>
              <td
                class="r border-b border-b-pale px-4 py-3 text-right align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              >
                <span class="m-0 text-13 leading-[1.45] text-ink-3">{{
                  t(`spending.ed.tag.${r.state}` as 'spending.ed.tag.paid')
                }}</span
                ><span
                  v-if="r.edited"
                  class="m-0 ml-1.5! text-13 leading-[1.45] text-ink-3 text-warn-ink!"
                  >{{ t('spending.ed.tag.edited') }}</span
                >
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <span
      v-if="remainder > 0"
      class="m-0 text-13 leading-[1.45] text-ink-3"
      >{{ t('spending.ed.hintRemainder', { amount: fmtMoney(remainder) }) }}</span
    >
  </div>
  <ResultBox
    :label="t('spending.ed.where')"
    :value="whereLine"
  />
  <div
    data-testid="field"
    v-if="how === 'lump'"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="sp-st-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('spending.inst.round.state') }} <HelpButton :text="t('spending.ed.stateTip')"
    /></span>
    <Seg
      class="flex! w-full!"
      v-model="lumpState"
      :items="stateOpts"
      labelledby="sp-st-l"
    />
  </div>
  <Note
    v-if="losing"
    warn
    data-testid="sp-replan"
    ><b>{{ t('spending.ed.replanLabel') }}</b> · {{ t('spending.ed.replanText', { marks }) }}</Note
  >
  <Field
    class="gap-2!"
    v-slot="{ id }"
    :label="t('spending.ed.note')"
    opt
    ><TextArea
      :id="id"
      v-model="note"
      :placeholder="t('spending.ed.notePh')"
      data-testid="sp-note"
  /></Field>
  <DangerBox
    v-if="!isNew"
    :title="t('spending.ed.deleteSpend')"
    :text="t('spending.ed.deleteSpendText')"
  >
    <Button
      sm
      kind="bad"
      icon="trash"
      @click="askDel = true"
      >{{ t('common.delete') }}</Button
    >
  </DangerBox>
</template>
