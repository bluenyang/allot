import { computed, ref, type Ref } from 'vue'

import { t } from '../../i18n'
import { AREA_IDS, inArea, matchesQuery, type AreaId } from '../../lib/change-view'
import { byActor, type ActorFilter } from '../../lib/history-actor'
import { tableName } from '../../lib/proposals'
import { KIND_IDS, type ChangeSet } from './types'

/** The filters on the loaded sets: area chips, search, who, the item kind. `words` is what a set is searched by. */
export function useHistoryFilters(sets: Ref<ChangeSet[]>, words: (s: ChangeSet) => string[]) {
  const area = ref<AreaId | 'all'>('all')
  const areaItems = computed(() => [
    { id: 'all' as const, label: t('history.area.all') },
    ...AREA_IDS.map((id) => ({ id, label: t(`history.area.${id}`) })),
  ])
  const query = ref('')
  const actor = ref<ActorFilter>('all')
  const kind = ref('')
  /** The remainder split's rows are named after what the remainder target is, not a fixed word (spec 010 S-9). */
  const kindOpts = computed(() => [
    ['', t('history.kindAll')] as const,
    ...KIND_IDS.map(
      (id) => [id, id === 'remainder_split' ? t('history.kindRemainder') : tableName(id)] as const,
    ),
  ])
  const filtered = computed(() =>
    sets.value.filter(
      (s) =>
        (!kind.value || s.changes.some((c) => c.tableName === kind.value)) &&
        inArea(
          s.changes.map((c) => c.tableName),
          area.value,
        ) &&
        matchesQuery(words(s), query.value),
    ),
  )
  const actorOpts = computed(() => [
    {
      id: 'all' as const,
      label: t('history.actorAll'),
      count: byActor(filtered.value, 'all').length,
    },
    {
      id: 'me' as const,
      label: t('history.actorMe'),
      count: byActor(filtered.value, 'me').length,
    },
    {
      id: 'ai' as const,
      label: t('history.actorAi'),
      count: byActor(filtered.value, 'ai').length,
    },
  ])
  const shown = computed(() => byActor(filtered.value, actor.value))
  return { area, areaItems, query, actor, kind, kindOpts, actorOpts, shown }
}
export type HistoryFilters = ReturnType<typeof useHistoryFilters>
