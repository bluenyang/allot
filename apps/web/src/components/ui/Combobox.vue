<script setup lang="ts" generic="K extends string">
// 찾아 고르는 칸 (board combobox): the dropdown's field, with a search box over the list, for long lists (time zones,
// days of the month). Focus stays in the search box; the list follows aria-activedescendant. ↓ ↑ PageDown PageUp move,
// Enter picks, Esc closes and returns to the field, Tab closes. No match: "맞는 항목이 없어요"; the count below.
import { computed, nextTick, ref, watch } from 'vue'

import { t } from '../../i18n'
import { place, uid } from './float'
import Icon from './Icon.vue'

const props = defineProps<{
  options: readonly (readonly [K, string, string?])[]
  title: string
  width?: string
}>()
const model = defineModel<K>({ required: true })
const open = ref(false)
const q = ref('')
const act = ref(0)
const trig = ref<HTMLButtonElement | null>(null)
const pop = ref<HTMLElement | null>(null)
const qin = ref<HTMLInputElement | null>(null)
const lb = ref<HTMLElement | null>(null)
const id = uid('cb')
const cur = computed(() => props.options.find((o) => o[0] === model.value) ?? props.options[0]!)
const list = computed(() => {
  const ql = q.value.trim().toLowerCase()
  return ql
    ? props.options.filter((x) => `${x[1]} ${x[2] ?? ''} ${x[0]}`.toLowerCase().includes(ql))
    : props.options
})
const count = computed(() =>
  q.value.trim()
    ? t('kit.countOf', { k: list.value.length, n: props.options.length })
    : t('kit.countAll', { n: props.options.length }),
)
const oid = (i: number) => `${id}-o${i}`

async function show() {
  q.value = ''
  open.value = true
  act.value = Math.max(
    0,
    list.value.findIndex((x) => x[0] === cur.value[0]),
  )
  await nextTick()
  if (pop.value && trig.value)
    place(pop.value, trig.value, { minWidth: 280, maxHeight: [200, 380] })
  qin.value?.focus({ preventScroll: true })
  follow()
}
function shut(back: boolean) {
  open.value = false
  if (back) void nextTick(() => trig.value?.focus())
}
function choose(v: K) {
  model.value = v
  shut(true)
}
function follow() {
  void nextTick(() => {
    const el = lb.value
    const a = el?.querySelector<HTMLElement>('[data-act="true"]')
    if (!el || !a) return
    if (a.offsetTop < el.scrollTop) el.scrollTop = a.offsetTop
    else if (a.offsetTop + a.offsetHeight > el.scrollTop + el.clientHeight)
      el.scrollTop = a.offsetTop + a.offsetHeight - el.clientHeight
  })
}
// the list gets shorter or longer as the search changes: the list is placed again (board `pref` on every render)
const replace = () =>
  void nextTick(() => {
    if (open.value && pop.value && trig.value)
      place(pop.value, trig.value, { minWidth: 280, maxHeight: [200, 380] })
  })
watch(q, () => {
  act.value = 0
  follow()
  replace()
})
function move(k: number) {
  act.value = Math.max(0, Math.min(list.value.length - 1, k))
  follow()
}
function qkey(e: KeyboardEvent) {
  const k = e.key
  if (k === 'ArrowDown') {
    e.preventDefault()
    move(act.value + 1)
  } else if (k === 'ArrowUp') {
    e.preventDefault()
    move(act.value - 1)
  } else if (k === 'PageDown') {
    e.preventDefault()
    move(act.value + 10)
  } else if (k === 'PageUp') {
    e.preventDefault()
    move(act.value - 10)
  } else if (k === 'Enter') {
    e.preventDefault()
    const x = list.value[act.value]
    if (x) choose(x[0])
  } else if (k === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    shut(true)
  } else if (k === 'Tab') shut(false)
}
function key(e: KeyboardEvent) {
  if (!open.value && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    e.preventDefault()
    void show()
  }
}
</script>

<template>
  <span :style="width ? { '--ddw': width } : undefined"
    ><span
      data-dd
      class="group/dd relative inline-flex min-w-0"
    >
      <button
        data-testid="ddtrig"
        ref="trig"
        data-ddtrig
        class="group/ddtrig inline-flex h-8.5 min-w-[var(--ddw,_148px)] cursor-pointer items-center justify-between gap-1.5 rounded-[8px] border border-line-2 bg-card pt-0 pr-2 pb-0 pl-2.5 text-13 whitespace-nowrap text-ink hover:border-brand aria-[expanded=true]:border-brand"
        type="button"
        :aria-label="`${title}: ${cur[1]}`"
        aria-haspopup="listbox"
        :aria-expanded="open ? 'true' : 'false'"
        @click="open ? shut(true) : show()"
        @keydown="key"
      >
        <b class="min-w-0 flex-1 overflow-hidden text-left font-bold text-ellipsis">{{ cur[1] }}</b
        ><Icon
          class="h-4 w-4 text-ink-3 [transition:transform_0.12s_ease] group-aria-expanded/ddtrig:[transform:rotate(180deg)]"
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
          class="fixed z-41 flex max-h-80 min-w-45 flex-col gap-1.5 overflow-hidden rounded-[10px] border border-line bg-card p-1.5 shadow-[0_12px_32px_var(--sh-16)]"
        >
          <span
            class="flex h-9.5 flex-none items-center gap-1.5 rounded-[9px] border border-line-2 bg-card px-2.5 py-0 focus-within:border-brand focus-within:shadow-[0_0_0_1px_var(--brand)]"
            ><Icon
              class="h-4 w-4 text-ink-3"
              name="search" /><input
              class="h-full min-w-0 flex-1 border-0 bg-transparent text-14 text-ink outline-none"
              ref="qin"
              v-model="q"
              type="text"
              role="combobox"
              :aria-label="t('kit.searchOf', { what: title })"
              aria-expanded="true"
              :aria-controls="`${id}-lb`"
              aria-autocomplete="list"
              :aria-activedescendant="list.length ? oid(act) : ''"
              :placeholder="t('kit.search')"
              autocomplete="off"
              @keydown="qkey"
          /></span>
          <span
            :id="`${id}-lb`"
            ref="lb"
            class="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto"
            role="listbox"
            :aria-label="title"
          >
            <button
              class="flex min-h-9.5 flex-none cursor-pointer items-center justify-between gap-3 rounded-[9px] border-0 bg-transparent px-2.5 py-0 text-left text-14 whitespace-nowrap text-ink hover:bg-hover-2 hover:outline-none focus:bg-hover-2 focus:outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--brand)] max-[760px]:min-h-11"
              v-for="(x, i) in list"
              :id="oid(i)"
              :key="x[0]"
              :class="[
                {
                  'on bg-brand-soft! font-bold text-brand!': x[0] === cur[0],
                  'bg-hover-2! shadow-[inset_0_0_0_2px_var(--brand)]': i === act,
                },
              ]"
              type="button"
              role="option"
              tabindex="-1"
              :aria-selected="x[0] === cur[0] ? 'true' : 'false'"
              :data-act="i === act ? 'true' : 'false'"
              @click="choose(x[0])"
            >
              <span>{{ x[1] }}</span
              ><small class="ml-auto text-12 font-medium text-ink-3">{{ x[2] }}</small
              ><Icon
                class="h-4 w-4"
                v-if="x[0] === cur[0]"
                name="check"
              />
            </button>
          </span>
          <span
            v-if="!list.length"
            class="px-2.5 py-3.5 text-center text-13 text-ink-3"
            role="status"
            >{{ t('kit.noMatch') }}</span
          >
          <span
            class="flex-none px-1 py-0.5 text-11 text-ink-3"
            role="status"
            >{{ count }}</span
          >
        </span>
      </template>
    </span></span
  >
</template>
