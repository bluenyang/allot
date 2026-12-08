import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import type {
  FlowLink as RibbonLink,
  FlowNode as RibbonNode,
} from '../../../components/ui/FlowRibbons.vue'
import { ink, mark, type Tone } from '../../../components/ui/tone'
import { t } from '../../../i18n'
import { fmtMoney } from '../../../lib/display'
import { layoutMap } from '../../../lib/sankey'
import type { MapCard } from './flowMapCards'
import type { FlowPage } from './useFlowPage'

/** a ribbon's colour by what it moves: an income in, money to a spending card out, every move between accounts 보냄's —
 *  the 여유 sent on included, which the account card counts in 이체 (design review 2026-12-09; its tooltip says 여유 전액) */
const RIBBON: Record<string, Tone> = { income: 'in', outgo: 'spend' }
/** every card the same height (the user's rule): the name and two rows (82px); each more row of the map's longest card
 *  (an account's 이체 · 나감) adds one row's height to all of them */
const BASE_H = 82
const ROW_H = 18
/** an amount's colour on a card: what comes in, what is sent, what leaves (spec 022 R-4) */
const AMOUNT_INK: Record<MapCard['type'], string> = {
  in: ink('in'),
  acc: ink('out'),
  out: ink('spend'),
  tg: ink('warn'),
}

/** The ribbon map: the width of its box, the layout of the cards, the nodes and ribbons drawn. */
export function useFlowRibbons(page: FlowPage) {
  const { f, pick, monthName, mapCards, mapLinks, shortName, titleOf } = page
  const mapEl = ref<HTMLElement | null>(null)
  const mapW = ref(720)
  let ro: ResizeObserver | undefined
  onMounted(() => {
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (mapEl.value) mapW.value = mapEl.value.clientWidth || mapW.value
      })
      watch(
        mapEl,
        (el) => {
          ro!.disconnect()
          if (el) {
            ro!.observe(el)
            mapW.value = el.clientWidth || mapW.value
          }
        },
        { immediate: true },
      )
    }
  })
  onBeforeUnmount(() => {
    ro?.disconnect()
  })
  const nodeH = computed(
    () => BASE_H + ROW_H * Math.max(0, ...mapCards.value.map((c) => (c.rows?.length ?? 1) - 2)),
  )
  const layout = computed(() =>
    layoutMap(
      mapCards.value.map((c) => ({
        id: c.id,
        col: c.col,
        ...(c.source ? { source: c.source } : {}),
      })),
      mapLinks.value,
      {
        width: mapW.value,
        nodeH: nodeH.value,
        payH: nodeH.value,
        minW: 176,
        maxW: 220,
        gapX: 64,
        maxRibbon: 48,
      },
    ),
  )
  const ribbonScale = computed(() => {
    const max = Math.max(0, ...mapLinks.value.map((l) => l.amount))
    let s = max > 0 ? 40 / max : 0
    for (const c of mapCards.value)
      for (const sum of [
        mapLinks.value.filter((l) => l.from === c.id).reduce((a, l) => a + l.amount, 0),
        mapLinks.value.filter((l) => l.to === c.id).reduce((a, l) => a + l.amount, 0),
      ])
        if (sum > 0) s = Math.min(s, (nodeH.value - 20) / sum)
    return s
  })
  const ribbonNodes = computed<RibbonNode[]>(() =>
    layout.value.rects.map((r) => {
      const c = mapCards.value.find((x) => x.id === r.id)!
      const warn = c.id === f.value.pay && c.amount < 0
      return {
        ...(c.rows ? { rows: c.rows } : {}),
        ...(c.tag ? { tag: c.tag } : {}),
        ...(c.rows && c.type !== 'acc' && (c.when ?? c.sub) ? { when: c.when ?? c.sub } : {}),
        type: t(`mf.ck.${c.type === 'acc' ? 'acc' : c.type === 'in' ? 'in' : 'out'}`),
        key: c.id,
        x: r.x,
        y: r.y,
        w: r.w,
        h: r.h,
        name: c.name,
        sub: c.sub,
        kind: c.kind,
        amount: fmtMoney(c.amount),
        amountColor: AMOUNT_INK[c.type],
        icon: c.icon,
        tone: c.tone === 'none' ? undefined : c.tone,
        ...(c.dashed ? { dashed: true } : {}),
        ...(warn ? { warn: shortName.value } : c.amount < 0 ? { bad: true } : {}),
        aria: `${c.kind}, ${c.name}, ${c.sub}, ${fmtMoney(c.amount)}${warn ? `, ${shortName.value}` : ''}`,
      }
    }),
  )
  /** The column titles over the map: 수입, 통장, 지출 (a column that holds both says both). */
  const mapCols = computed(() => {
    const by = new Map<number, { x: number; w: number; types: Set<MapCard['type']> }>()
    for (const r of layout.value.rects) {
      const c = mapCards.value.find((x) => x.id === r.id)
      if (!c) continue
      const k = Math.round(r.x)
      const e = by.get(k) ?? { x: r.x, w: r.w, types: new Set() }
      e.types.add(c.type)
      by.set(k, e)
    }
    return [...by.values()]
      .sort((a, b) => a.x - b.x)
      .map((e) => ({
        x: e.x,
        w: e.w,
        label: [
          e.types.has('in') ? t('mf.ck.in') : '',
          e.types.has('acc') ? t('mf.ck.acc') : '',
          e.types.has('out') || e.types.has('tg') ? t('mf.ck.out') : '',
        ]
          .filter(Boolean)
          .join(' · '),
      }))
  })
  const ribbonLinks = computed<RibbonLink[]>(() =>
    mapLinks.value.map((l) => ({
      key: `${l.from}>${l.to}`,
      from: l.from,
      to: l.to,
      value: l.amount,
      color: mark(RIBBON[l.kind] ?? 'out'),
      tip: t(l.kind === 'rest' ? 'flow.ribbonRest' : 'flow.ribbon', {
        from: titleOf(l.from),
        to: titleOf(l.to),
        amount: fmtMoney(l.amount),
      }),
    })),
  )
  const mapAria = computed(() =>
    t('mf.mapAria', {
      month: monthName.value,
      n: f.value.incomes.length,
      m: f.value.accounts.length,
      k: f.value.outgo.length,
    }),
  )
  /** The ribbons drawn strong while a card is picked: its own, and the way back to the incomes. */
  const chain = computed<Set<string> | null>(() => {
    const p = pick.value
    if (!p || !mapCards.value.some((c) => c.id === p)) return null
    const set = new Set<string>()
    const up = [p]
    const seen = new Set<string>()
    while (up.length) {
      const id = up.pop()!
      if (seen.has(id)) continue
      seen.add(id)
      for (const l of mapLinks.value)
        if (l.to === id) {
          set.add(`${l.from}>${l.to}`)
          up.push(l.from)
        }
    }
    for (const l of mapLinks.value) if (l.from === p) set.add(`${l.from}>${l.to}`)
    return set
  })
  return { mapEl, layout, ribbonScale, ribbonNodes, mapCols, ribbonLinks, mapAria, chain }
}
