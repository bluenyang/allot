<script setup lang="ts">
import { ymd } from '@allot/core/calc'

import DateField from '../../../../components/ui/DateField.vue'
import Dropdown from '../../../../components/ui/Dropdown.vue'
import Field from '../../../../components/ui/Field.vue'
import HelpButton from '../../../../components/ui/HelpButton.vue'
import Switch from '../../../../components/ui/Switch.vue'
import { t } from '../../../../i18n'
import { localToday } from '../../../../lib/now'
import type { ChangeForm } from '../useChangeForm'

const props = defineProps<{ form: ChangeForm }>()
const { subOpts, subId, current, undated, effective } = props.form
const today = ymd(localToday())
</script>

<template>
  <Field
    class="gap-2!"
    v-slot="{ id, lid }"
    :label="t('subscriptions.targetSub')"
    req
    as-button
    :hint="current ? t('subscriptions.currentPlan', { plan: current }) : undefined"
  >
    <Dropdown
      v-if="subOpts.length"
      :id="id"
      v-model="subId"
      :options="subOpts"
      :title="t('subscriptions.targetSub')"
      full
      :labelledby="lid"
      data-testid="pc-sub"
    />
  </Field>
  <div
    data-testid="field"
    data-fld
    class="group/fld flex min-w-0 flex-col gap-2"
  >
    <span
      data-testid="field-label"
      id="c-eff-l"
      class="m-0 block text-13 font-semibold text-label"
      >{{ t('subscriptions.effective')
      }}<HelpButton
        :text="undated ? t('subscriptions.dateHintUndated') : t('subscriptions.dateHintDated')"
    /></span>
    <span class="flex flex-wrap items-center gap-2.5"
      ><Switch
        v-model="undated"
        :label="t('subscriptions.noDate')"
      /><span>{{ t('subscriptions.noDate') }}</span></span
    >
    <DateField
      v-if="!undated"
      id="c-eff"
      v-model="effective"
      labelledby="c-eff-l"
      :today="today"
    />
  </div>
</template>
