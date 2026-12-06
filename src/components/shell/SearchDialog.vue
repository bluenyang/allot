<script setup lang="ts">
import {
  fold,
  foldQuery,
  markParts,
  search,
  SEARCH_KINDS,
  type SearchKind,
} from '@allot/core/search'
// 검색 (spec 013 S-19, spec 022: drawn with the kit): a dialog over the page. It finds rows in the state the app already
// has (src/lib/search.ts: name and memo, any part, case-insensitive) and the menus by name, grouped by kind. ↑ ↓ move,
// Enter or a click opens the row's page, Esc closes; focus goes back to what opened it (Dialog). The pages have no "open
// this row's editor" address, so a result opens its page (and tab) only.
import { computed, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { t, type MessageKey } from '../../i18n'
import { store } from '../../lib/store'
import Dialog from '../ui/Dialog.vue'
import Kbd from '../ui/Kbd.vue'
import SearchField from '../ui/SearchField.vue'
import { pageName, pathOf } from './menu'

const props = defineProps<{ admin: boolean }>()
const emit = defineEmits<{ close: [] }>()
const router = useRouter()
const q = ref('')
const active = ref(0)
const list = ref<HTMLElement | null>(null)

/** The menus by name (the sidebar's pages), with the page they open. */
const MENU = [
  'home',
  'income',
  'flow',
  'living',
  'spend',
  'saving',
  'invest',
  'events',
  'pending',
  'history',
  'settings',
]

interface Item {
  key: string
  kind: SearchKind | 'menu'
  name: string
  note: string
  field: 'name' | 'note'
  path: string
}
const items = computed<Item[]>(() => {
  const hits: Item[] = search(store, q.value).map((h) => ({
    key: `${h.kind}:${h.id}`,
    kind: h.kind,
    name: h.name,
    note: h.note,
    field: h.field,
    path: h.path,
  }))
  const fq = foldQuery(q.value)
  if (fq) {
    for (const id of [...MENU, ...(props.admin ? ['admin'] : [])]) {
      const name = pageName(id)
      if (fold(name).includes(fq))
        hits.push({
          key: `menu:${id}`,
          kind: 'menu',
          name,
          note: '',
          field: 'name',
          path: pathOf(id),
        })
    }
  }
  return hits
})
const groups = computed(() =>
  [...SEARCH_KINDS, 'menu' as const]
    .map((kind) => ({
      kind,
      rows: items.value.map((it, i) => ({ it, i })).filter((x) => x.it.kind === kind),
    }))
    .filter((g) => g.rows.length),
)
watch(q, () => {
  active.value = 0
})

function go(it: Item | undefined) {
  if (!it) return
  emit('close')
  void router.push(it.path)
}
async function move(by: number) {
  const n = items.value.length
  if (!n) return
  active.value = (active.value + by + n) % n
  await nextTick()
  list.value
    ?.querySelector<HTMLElement>(`#sr-${active.value}`)
    ?.scrollIntoView({ block: 'nearest' })
}
function onKey(e: KeyboardEvent) {
  if (e.isComposing) return // a Korean syllable still being typed: Enter and the arrows belong to the input method
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    void move(1)
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    void move(-1)
  } else if (e.key === 'Enter') {
    e.preventDefault()
    go(items.value[active.value])
  }
}
const kindName = (k: SearchKind | 'menu') => t(`shell.searchKinds.${k}` as MessageKey)
const parts = (it: Item) =>
  it.field === 'name' ? markParts(it.name, q.value) : [{ text: it.name, hit: false }]
const MARK = 'rounded-[2px] bg-warn-soft text-inherit'
</script>

<template>
  <Dialog
    :title="t('shell.search')"
    :width="640"
    @close="emit('close')"
  >
    <SearchField
      v-model="q"
      class="w-full!"
      role="combobox"
      aria-autocomplete="list"
      aria-controls="sr-list"
      :aria-expanded="items.length > 0"
      :aria-activedescendant="items.length ? `sr-${active}` : undefined"
      :label="t('shell.searchInput')"
      :placeholder="t('shell.searchDialogPh')"
      autocomplete="off"
      spellcheck="false"
      @keydown="onKey"
    />
    <div
      id="sr-list"
      ref="list"
      class="-mx-2 max-h-[min(420px,50vh)] min-h-20 overflow-y-auto px-2"
      role="listbox"
      :aria-label="t('shell.search')"
    >
      <p
        v-if="!foldQuery(q)"
        class="m-0 px-2.5 py-3 text-13 text-ink-3"
      >
        {{ t('shell.searchStart') }}
      </p>
      <p
        v-else-if="!items.length"
        class="m-0 px-2.5 py-3 text-13 text-ink-3"
        role="status"
      >
        {{ t('shell.searchEmpty', { q: q.trim() }) }}
      </p>
      <div
        v-for="g in groups"
        :key="g.kind"
        role="group"
        :aria-labelledby="`sg-${g.kind}`"
      >
        <div
          :id="`sg-${g.kind}`"
          class="px-2.5 pt-3 pb-1 text-11 font-semibold text-ink-3"
        >
          {{ kindName(g.kind) }}
        </div>
        <div
          v-for="{ it, i } in g.rows"
          :id="`sr-${i}`"
          :key="it.key"
          class="flex min-h-11 cursor-pointer items-center gap-3 rounded-[8px] px-2.5 py-2 aria-selected:bg-sel"
          role="option"
          :aria-selected="i === active"
          @click="go(it)"
          @mousemove="active = i"
        >
          <span
            class="grid size-7 flex-none place-items-center rounded-[8px] bg-pale text-12 font-bold text-ink-2"
            aria-hidden="true"
            >{{ kindName(it.kind).slice(0, 1) }}</span
          >
          <span class="flex min-w-0 flex-1 flex-col"
            ><b class="overflow-hidden text-14 text-ellipsis whitespace-nowrap"
              ><template
                v-for="(p, k) in parts(it)"
                :key="k"
                ><mark
                  v-if="p.hit"
                  :class="MARK"
                  >{{ p.text }}</mark
                ><template v-else>{{ p.text }}</template></template
              ></b
            ><small
              v-if="it.field === 'note'"
              class="overflow-hidden text-12 text-ellipsis whitespace-nowrap text-ink-3"
              >{{ t('shell.searchMemo') }} ·
              <template
                v-for="(p, k) in markParts(it.note, q)"
                :key="k"
                ><mark
                  v-if="p.hit"
                  :class="MARK"
                  >{{ p.text }}</mark
                ><template v-else>{{ p.text }}</template></template
              ></small
            ></span
          >
          <Kbd
            v-if="i === active"
            aria-hidden="true"
            >Enter</Kbd
          >
        </div>
      </div>
    </div>
    <div
      class="flex flex-wrap items-center gap-3.5 border-t border-line pt-2.5 text-12 text-ink-2 max-[760px]:hidden"
      aria-hidden="true"
    >
      <span class="inline-flex items-center gap-1"
        ><Kbd>↑</Kbd><Kbd>↓</Kbd> {{ t('shell.searchMove') }}</span
      >
      <span class="inline-flex items-center gap-1"><Kbd>Enter</Kbd> {{ t('shell.searchGo') }}</span>
      <span class="inline-flex items-center gap-1"
        ><Kbd>Esc</Kbd> {{ t('shell.searchClose') }}</span
      >
      <span class="ml-auto inline-flex items-center gap-1"
        ><Kbd>Ctrl</Kbd><Kbd>K</Kbd> {{ t('shell.searchAnywhere') }} <Kbd>⌘</Kbd><Kbd>K</Kbd></span
      >
    </div>
  </Dialog>
</template>
