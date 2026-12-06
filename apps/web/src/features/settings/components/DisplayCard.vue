<script setup lang="ts">
import Combobox from '../../../components/ui/Combobox.vue'
import Dropdown from '../../../components/ui/Dropdown.vue'
import Field from '../../../components/ui/Field.vue'
import HelpButton from '../../../components/ui/HelpButton.vue'
import { t } from '../../../i18n'
import { g } from '../text'
import { useScreenPrefs } from '../usePreferenceSaves'

// 화면: language (with "browser") and time zone; each pick saves at once
const { langChoice, LANGS, tz, tzOptions } = useScreenPrefs()
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
    data-testid="set-display"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2"
    >
      <h2 class="m-0 text-15 font-bold">
        {{ g('sectionDisplay') }}<HelpButton :text="t('settings.d22.displayHint')" />
      </h2>
    </div>
    <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-3.5 max-[760px]:grid-cols-[1fr]">
      <Field
        v-slot="{ id, lid }"
        :label="g('language')"
        :hint="g('languageDesc')"
        as-button
      >
        <Dropdown
          :id="id"
          v-model="langChoice"
          :options="LANGS"
          :title="g('language')"
          full
          :labelledby="lid"
          data-testid="set-lang"
        />
      </Field>
      <div
        data-testid="field"
        data-fld
        class="group/fld flex min-w-0 flex-col gap-1.5"
      >
        <span
          data-testid="field-label"
          class="m-0 block text-12 font-semibold text-label"
          >{{ g('timezone') }}</span
        >
        <Combobox
          v-model="tz"
          :options="tzOptions"
          :title="g('timezone')"
          data-testid="set-tz"
        />
        <span class="text-12 text-ink-3">{{ t('schedule.tzHint') }}</span>
      </div>
    </div>
  </section>
</template>
