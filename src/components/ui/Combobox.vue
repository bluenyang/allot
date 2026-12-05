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
    ><span class="dd dds">
      <button
        ref="trig"
        class="ddtrig"
        type="button"
        :aria-label="`${title}: ${cur[1]}`"
        aria-haspopup="listbox"
        :aria-expanded="open ? 'true' : 'false'"
        @click="open ? shut(true) : show()"
        @keydown="key"
      >
        <b>{{ cur[1] }}</b><Icon name="chev-d" />
      </button>
      <template v-if="open">
        <span
          class="ddbg"
          @click="shut(false)"
          @wheel="shut(false)"
        />
        <span
          ref="pop"
          class="ddpop dspop"
        >
          <span class="dsq"
            ><Icon name="search" /><input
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
            class="dslist"
            role="listbox"
            :aria-label="title"
          >
            <button
              v-for="(x, i) in list"
              :id="oid(i)"
              :key="x[0]"
              :class="['ddo', { on: x[0] === cur[0], act: i === act }]"
              type="button"
              role="option"
              tabindex="-1"
              :aria-selected="x[0] === cur[0] ? 'true' : 'false'"
              :data-act="i === act ? 'true' : 'false'"
              @click="choose(x[0])"
            >
              <span>{{ x[1] }}</span><small>{{ x[2] }}</small
              ><Icon
                v-if="x[0] === cur[0]"
                name="check"
              />
            </button>
          </span>
          <span
            v-if="!list.length"
            class="dsnone"
            role="status"
            >{{ t('kit.noMatch') }}</span
          >
          <span
            class="hint dscount"
            role="status"
            >{{ count }}</span
          >
        </span>
      </template>
    </span></span
  >
</template>
