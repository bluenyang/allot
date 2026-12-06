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
  <div
    data-ipf
    class="group/ipf flex items-center gap-3"
  >
    <IconTile
      :icon="model"
      :tone="tone"
    />
    <span class="flex min-w-0 flex-1 flex-col"
      ><b class="text-15">{{ name }}</b
      ><small
        class="text-12 text-ink-3 group-data-dlg/dlg:text-13 group-data-fld/fld:group-data-dlg/dlg:m-0 group-data-fld/fld:group-data-dlg/dlg:leading-[1.45]"
        >{{ note ?? t('kit.iconNote') }}</small
      ></span
    >
    <button
      class="sm inline-flex h-8.5 items-center justify-center gap-1.5 rounded-[8px] border border-line bg-card px-3 py-0 text-13 font-medium whitespace-nowrap text-ink no-underline group-data-dlg/dlg:h-10 group-data-dlg/dlg:px-4 group-data-dlg/dlg:py-0 group-data-dlg/dlg:text-14 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50"
      type="button"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="t('kit.iconAria', { name })"
      @click="open = !open"
    >
      <Icon
        class="h-4 w-4"
        name="pencil"
      />{{ t('kit.iconChange') }}
    </button>
  </div>
  <div
    v-if="open"
    class="grid grid-cols-[repeat(10,_minmax(0,_1fr))] gap-1 rounded-[10px] border border-line bg-panel p-2 max-[760px]:grid-cols-[repeat(6,_minmax(0,_1fr))]"
    role="radiogroup"
    :aria-label="t('kit.iconPick')"
  >
    <button
      class="grid h-10 cursor-pointer place-items-center rounded-[8px] border border-transparent bg-transparent p-0 text-ink-2 hover:bg-ibh hover:text-ink"
      v-for="c in ITEM_ICONS"
      :key="c[0]"
      v-tip="c[1]"
      :class="[{ 'on border! border-brand! bg-brand-soft! text-brand!': c[0] === model && !def }]"
      type="button"
      role="radio"
      :aria-checked="c[0] === model && !def ? 'true' : 'false'"
      :aria-label="c[1]"
      @click="
        model = c[0];
        open = false
      "
    >
      <Icon
        class="h-5 w-5"
        :name="c[0]"
      />
    </button>
    <button
      v-if="canDef"
      class="sm col-[1/-1] inline-flex h-8.5 items-center justify-center gap-1.5 [justify-self:start] rounded-[8px] border border-transparent bg-transparent px-3 py-0 text-13 font-medium whitespace-nowrap text-ink-2 no-underline group-data-dlg/dlg:h-10 group-data-dlg/dlg:px-4 group-data-dlg/dlg:py-0 group-data-dlg/dlg:text-14 hover:bg-hover disabled:cursor-not-allowed disabled:opacity-50 [&[disabled]]:cursor-not-allowed [&[disabled]]:opacity-50"
      type="button"
      :disabled="def"
      @click="toDefault"
    >
      {{ t('iconPick.def') }}
    </button>
  </div>
</template>
