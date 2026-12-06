import { computed, onActivated, onDeactivated, onMounted, ref } from 'vue'

import { t } from '../../i18n'
import { ApiError } from '../../lib/api'
import { countProposalsByKey, listKeys, type KeyItem } from '../../lib/keys'
import { sessionScope } from '../../lib/store'

/** The API keys of 설정 › AI: the list, the proposal counts, the dialogs' state and the loading. */
export function useApiKeys() {
  const keys = ref<KeyItem[]>([])
  const noExpiry = ref(false)
  const max = ref(10)
  const loaded = ref(false)
  const error = ref('')
  /** Proposals each key made, all time; null until counted. */
  const made = ref<Record<string, number> | null>(null)
  const madeCapped = ref(false)

  /** Counts the times the screen was left: an answer that began in an earlier showing is dropped. */
  let generation = 0
  /** Counts the loads started: only the newest load's answers are applied. */
  let seq = 0
  let inflight: { gen: number; p: Promise<void> } | null = null
  function load() {
    if (inflight && inflight.gen === generation) return inflight.p
    return start()
  }
  const refresh = () => start()
  function start() {
    const mine: { gen: number; p: Promise<void> } = {
      gen: generation,
      p: run().finally(() => {
        if (inflight === mine) inflight = null
      }),
    }
    inflight = mine
    return mine.p
  }
  async function run() {
    const scope = sessionScope()
    const gen = generation
    const mySeq = ++seq
    const current = () => scope.alive() && gen === generation && mySeq === seq
    try {
      const r = await listKeys()
      if (current()) {
        keys.value = r.keys
        noExpiry.value = r.policy.noExpiry
        max.value = r.max
        loaded.value = true
      }
    } catch (e) {
      if (current()) error.value = e instanceof ApiError ? e.message : t('settingsAi.loadFailed')
      return
    }
    void (async () => {
      try {
        const c = await countProposalsByKey(current)
        if (current()) {
          made.value = c.counts
          madeCapped.value = c.capped
        }
      } catch {
        /* the count is a nicety: without it the line is left out */
      }
    })()
  }
  onMounted(() => {
    void load()
  })
  onActivated(() => {
    void load()
  })
  // Kept alive when left: a key shown once must not stay for the next visit (the dialogs close), an answer on its way is dropped.
  onDeactivated(() => {
    generation++
    inflight = null
    making.value = false
    managing.value = null
  })

  const full = computed(() => keys.value.length >= max.value)
  const proposalTotal = computed(() =>
    made.value ? keys.value.reduce((a, k) => a + (made.value![k.id] ?? 0), 0) : null,
  )
  const making = ref(false)
  const managing = ref<KeyItem | null>(null)
  /** The page head's 새 API 키 opens the same dialog. */
  function openNew() {
    if (!full.value) making.value = true
  }
  return {
    keys,
    noExpiry,
    max,
    loaded,
    error,
    made,
    madeCapped,
    full,
    proposalTotal,
    making,
    managing,
    openNew,
    refresh,
  }
}
