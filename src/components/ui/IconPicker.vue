<script setup lang="ts">
// 아이콘 고르기 (board 고르기 칸 > 아이콘 고르기): the icon now (a 44px tile in its meaning colours), its name, and 바꾸기,
// which opens the 39 item icons as a grid (radiogroup; each icon's name is its tooltip). Picking closes the grid.
// `def`: the icon shown is the default of its kind (the value is empty): its name reads "기본 (name)" and no icon of the
// grid is marked. `canDef`: the grid ends with 기본 아이콘으로, which emits `def` (the caller empties the value).
import { computed, ref } from 'vue'

import { t } from '../../i18n'
import { vTip } from '../../lib/tooltip'
import Icon from './Icon.vue'
import { ITEM_ICONS, type IconName } from './icons'
import IconTile from './IconTile.vue'
import type { Tone } from './tone'

const props = defineProps<{ tone?: Tone; note?: string; def?: boolean; canDef?: boolean }>()
const emit = defineEmits<{ def: [] }>()
const model = defineModel<IconName>({ required: true })
const open = ref(false)
const own = computed(() => ITEM_ICONS.find((x) => x[0] === model.value)?.[1] ?? model.value)
const name = computed(() => (props.def ? t('iconPick.defName', { name: own.value }) : own.value))
function toDefault() {
  emit('def')
  open.value = false
}
</script>

<template>
  <div class="ipf">
    <IconTile
      :icon="model"
      :tone="tone"
    />
    <span style="flex: 1; min-width: 0; display: flex; flex-direction: column"
      ><b style="font-size: 15px">{{ name }}</b
      ><small class="hint">{{ note ?? t('kit.iconNote') }}</small></span
    >
    <button
      class="btn sm"
      type="button"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="t('kit.iconAria', { name })"
      @click="open = !open"
    >
      <Icon name="pencil" />{{ t('kit.iconChange') }}
    </button>
  </div>
  <div
    v-if="open"
    class="ipgrid"
    role="radiogroup"
    :aria-label="t('kit.iconPick')"
  >
    <button
      v-for="c in ITEM_ICONS"
      :key="c[0]"
      v-tip="c[1]"
      :class="['ipc', { on: c[0] === model && !def }]"
      type="button"
      role="radio"
      :aria-checked="c[0] === model && !def ? 'true' : 'false'"
      :aria-label="c[1]"
      @click="
        model = c[0];
        open = false
      "
    >
      <Icon :name="c[0]" />
    </button>
    <button
      v-if="canDef"
      class="btn sm ghost"
      type="button"
      style="grid-column: 1/-1; justify-self: start"
      :disabled="def"
      @click="toDefault"
    >
      {{ t('iconPick.def') }}
    </button>
  </div>
</template>
