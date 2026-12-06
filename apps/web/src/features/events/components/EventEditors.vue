<script setup lang="ts">
import AddDialog from '../../../components/events/AddDialog.vue'
import DebtEditor from '../../../components/events/DebtEditor.vue'
import EventEditor from '../../../components/events/EventEditor.vue'
import ScheduleItemEditor from '../../../components/events/ScheduleItemEditor.vue'
import TransferEditor from '../../../components/flow/TransferEditor.vue'
import ExtraIncomeEditor from '../../../components/income/ExtraIncomeEditor.vue'
import IncomeEditor from '../../../components/income/IncomeEditor.vue'
import SalaryEditor from '../../../components/income/SalaryEditor.vue'
import { useEventsPage } from '../context'
import { dayText } from '../useCalendarModel'

const { today, cal, ed } = useEventsPage()
const { selected } = cal
const { evEd, debtEd, siEd, incEd, exEd, trEd, salaryOpen, adding, pick } = ed
</script>

<template>
  <AddDialog
    v-if="adding"
    :date-text="dayText(selected)"
    @close="adding = false"
    @pick="pick"
  />
  <EventEditor
    v-if="evEd !== undefined"
    :key="evEd?.id || 'new'"
    :initial="evEd"
    :month="selected.slice(0, 7)"
    @close="evEd = undefined"
  />
  <DebtEditor
    v-if="debtEd !== undefined"
    :key="debtEd?.id || 'new'"
    :initial="debtEd"
    @close="debtEd = undefined"
  />
  <ScheduleItemEditor
    v-if="siEd !== undefined"
    :key="siEd?.id || 'new'"
    :initial="siEd"
    :day="Number(selected.slice(8))"
    @close="siEd = undefined"
  />
  <IncomeEditor
    v-if="incEd !== undefined"
    :initial="incEd"
    :month="Number(selected.slice(5, 7))"
    @close="incEd = undefined"
  />
  <ExtraIncomeEditor
    v-if="exEd !== undefined"
    :initial="exEd"
    :date="selected"
    :today="today"
    @close="exEd = undefined"
  />
  <TransferEditor
    v-if="trEd !== undefined"
    :initial="trEd"
    @close="trEd = undefined"
  />
  <SalaryEditor
    v-if="salaryOpen"
    @close="salaryOpen = false"
  />
</template>
