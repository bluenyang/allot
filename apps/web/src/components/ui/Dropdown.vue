<script setup lang="ts" generic="K extends string">
// 고르기 칸 (board 고르기 칸 > dropdown): a drawn select. Plain: the name and the value (a filter on a tool row);
// `full`: shaped as an input (40px, 44 in a dialog), named by its Field label; `sm`: a small field inside a line.
// The list floats over the page (it never pushes fields), the chosen item has a check.
// Keys: on the field Enter · Space · ↓ · ↑ open; in the list ↓ ↑ Home End move, Enter · Space pick, Esc · Tab close
// and return to the field. A click outside or a wheel closes it.
// `off`: keys shown in the list but not choosable (aria-disabled, faint); their label says why. The value may still be
// one of them (shown on the field as it is) until another is picked.
import { computed, nextTick, ref } from 'vue'

import { place } from './float'
import Icon from './Icon.vue'

const props = defineProps<{
  options: readonly (readonly [K, string])[]
  title: string
  full?: boolean
  sm?: boolean
  id?: string
  labelledby?: string
  /** the trigger's minimum width (--ddw) */
  width?: string
  /** keys listed but not choosable */
  off?: readonly K[]
}>()
const model = defineModel<K>({ required: true })
const open = ref(false)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const cur = computed(() => props.options.find((o) => o[0] === model.value) ?? props.options[0]!)
const vid = computed(() => (props.id ? `${props.id}-v` : undefined))
const isOff = (k: K) => !!props.off?.includes(k)

async function show() {
  open.value = true
  await nextTick()
  if (!pop.value || !trig.value) return
  place(pop.value, trig.value, { minWidth: 0, maxHeight: [120, 320] })
  ;(
    pop.value.querySelector<HTMLElement>('[aria-selected="true"]') ??
    pop.value.querySelector<HTMLElement>('[role="option"]')
  )?.focus({ preventScroll: true })
}
function shut(back: boolean) {
  open.value = false
  if (back) void nextTick(() => trig.value?.focus())
}
function pick(v: K) {
  if (isOff(v)) return
  model.value = v
  shut(true)
}
function key(e: KeyboardEvent) {
  if (!open.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    void show()
  }
}
function lkey(e: KeyboardEvent) {
  const os = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('[role="option"]')]
  const i = os.indexOf(document.activeElement as HTMLElement)
  const go = (k: number) => {
    e.preventDefault()
    os[Math.max(0, Math.min(os.length - 1, k))]?.focus()
  }
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i < 0 ? 0 : i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(os.length - 1)
  else if (e.key === 'Escape' || e.key === 'Tab') {
    e.preventDefault()
    e.stopPropagation()
    shut(true)
  }
}
</script>

<template>
  <span
    data-dd
    class="group/dd relative inline-flex min-w-0"
    :class="{ 'flex! w-full': full }"
    :data-full="full ? '' : undefined"
    :data-sm="sm ? '' : undefined"
    :style="width ? { '--ddw': width } : undefined"
  >
    <button
      data-testid="ddtrig"
      :id="id"
      ref="trig"
      data-ddtrig
      class="group/ddtrig inline-flex h-8.5 min-w-[var(--ddw,_148px)] cursor-pointer items-center justify-between gap-1.5 rounded-[8px] border border-line-2 bg-card pt-0 pr-2 pb-0 pl-2.5 text-13 whitespace-nowrap text-ink group-data-full/dd:h-10 group-data-full/dd:w-full group-data-full/dd:min-w-0 group-data-full/dd:rounded-[7px] group-data-full/dd:px-2.5 group-data-full/dd:py-0 group-data-full/dd:text-14 group-data-full/dd:group-data-dlg/dlg:group-data-full/dd:group-data-dlg/dlg:h-11 group-data-full/dd:group-data-dlg/dlg:h-11 group-data-full/dd:group-data-dlg/dlg:group-data-full/dd:group-data-dlg/dlg:px-3 group-data-full/dd:group-data-dlg/dlg:px-3 group-data-full/dd:group-data-dlg/dlg:group-data-full/dd:group-data-dlg/dlg:py-0 group-data-full/dd:group-data-dlg/dlg:py-0 group-data-full/dd:group-data-dlg/dlg:group-data-full/dd:group-data-dlg/dlg:text-15 group-data-full/dd:group-data-dlg/dlg:text-15 group-data-sm/dd:h-7.5! group-data-sm/dd:min-w-[var(--ddw,_76px)]! group-data-sm/dd:rounded-[7px] group-data-sm/dd:pt-0! group-data-sm/dd:pr-1.5! group-data-sm/dd:pb-0! group-data-sm/dd:pl-2! group-data-sm/dd:text-12! hover:border-brand aria-[expanded=true]:border-brand"
      type="button"
      aria-haspopup="listbox"
      :data-value="cur[0]"
      :aria-expanded="open ? 'true' : 'false'"
      :aria-label="labelledby ? undefined : `${title}: ${cur[1]}`"
      :aria-labelledby="labelledby ? `${labelledby} ${vid}` : undefined"
      @click="open ? shut(true) : show()"
      @keydown="key"
    >
      <span
        v-if="!full && !sm"
        class="font-medium text-ink-3 group-data-dd/dd:group-data-srow/srow:hidden"
        >{{ title }}</span
      ><b
        class="min-w-0 flex-1 overflow-hidden text-left font-bold text-ellipsis group-data-ddtrig/ddtrig:group-data-full/dd:font-medium group-data-ddtrig/ddtrig:group-data-sm/dd:font-semibold!"
        :id="vid"
        >{{ cur[1] }}</b
      ><Icon
        class="h-4 w-4 text-ink-3 [transition:transform_0.12s_ease] group-aria-expanded/ddtrig:[transform:rotate(180deg)] group-data-ddtrig/ddtrig:group-data-sm/dd:h-3.5 group-data-ddtrig/ddtrig:group-data-sm/dd:w-3.5"
        name="chev-d"
      />
    </button>
    <template v-if="open">
      <span
        class="fixed inset-0 z-40"
        @click="shut(false)"
        @wheel="shut(false)"
      />
      <span
        ref="pop"
        class="fixed z-41 flex max-h-80 min-w-45 flex-col gap-0.5 overflow-y-auto rounded-[10px] border border-line bg-card p-1.5 shadow-[0_12px_32px_var(--sh-16)]"
        role="listbox"
        :aria-label="title"
        @keydown="lkey"
      >
        <button
          class="flex min-h-9.5 flex-none cursor-pointer items-center justify-between gap-3 rounded-[9px] border-0 bg-transparent px-2.5 py-0 text-left text-14 whitespace-nowrap text-ink group-data-phone/phone:min-h-11 hover:bg-hover-2 hover:outline-none focus:bg-hover-2 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--brand)] max-[760px]:min-h-11"
          v-for="o in options"
          :key="o[0]"
          :class="[
            {
              'on bg-brand-soft! font-bold text-brand!': o[0] === cur[0],
              'off cursor-not-allowed! whitespace-normal! text-ink-3! hover:bg-transparent!': isOff(
                o[0],
              ),
            },
          ]"
          type="button"
          role="option"
          tabindex="-1"
          :data-value="o[0]"
          :aria-selected="o[0] === cur[0] ? 'true' : 'false'"
          :aria-disabled="isOff(o[0]) ? 'true' : undefined"
          @click="pick(o[0])"
        >
          <span>{{ o[1] }}</span
          ><Icon
            class="h-4 w-4"
            v-if="o[0] === cur[0]"
            name="check"
          />
        </button>
      </span>
    </template>
  </span>
</template>
