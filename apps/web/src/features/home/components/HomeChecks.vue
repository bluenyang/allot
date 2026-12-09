<script setup lang="ts">
import Button from '../../../components/ui/Button.vue'
import EmptyState from '../../../components/ui/EmptyState.vue'
import IconButton from '../../../components/ui/IconButton.vue'
import ListBox from '../../../components/ui/ListBox.vue'
import SettingsRow from '../../../components/ui/SettingsRow.vue'
import Switch from '../../../components/ui/Switch.vue'
import { t } from '../../../i18n'
import { store } from '../../../lib/store'
import { useHomeCtx } from '../useHomeCtx'

const { toggle, chkEd, openChecks, openAdd } = useHomeCtx()
</script>

<template>
  <ListBox :label="t('dashboard.checks')">
    <SettingsRow
      v-for="c in store.checks"
      :key="c.id"
      role="listitem"
      :title="c.text"
      :data-check="c.id"
    >
      <Switch
        :model-value="c.done"
        :label="t('dashboard.home.checkDone', { name: c.text })"
        @update:model-value="toggle(c)"
      />
      <IconButton
        icon="pencil"
        :label="t('common.editLabel', { name: c.text })"
        @click="chkEd.open(c)"
      />
    </SettingsRow>
    <EmptyState
      v-if="!store.checks.length"
      :title="t('dashboard.noChecks')"
    />
    <template #foot>
      <span class="grow text-12 text-ink-3">{{
        t('dashboard.home.checksLeft', { n: openChecks })
      }}</span>
      <Button
        sm
        icon="plus"
        @click="openAdd('todo')"
        >{{ t('dashboard.checks') }}</Button
      >
    </template>
  </ListBox>
</template>
