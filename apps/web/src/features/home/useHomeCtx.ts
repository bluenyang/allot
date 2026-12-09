import { inject, provide, type InjectionKey } from 'vue'

import { useHomeActual } from './useHomeActual'
import { useHomeAdd } from './useHomeAdd'
import { useHomeBase } from './useHomeBase'
import { useHomeChecks } from './useHomeChecks'
import { useHomeHead } from './useHomeHead'
import { useHomeInfo } from './useHomeInfo'
import { useHomeMonth } from './useHomeMonth'
import { useHomeTabs } from './useHomeTabs'
import { useHomeTiles } from './useHomeTiles'

/**
 * Everything 현황 shows and does, built once by the page and handed to its sections (props would carry dozens of
 * refs): the month and its figures, the head, the tiles, the tabs, the actual-amount dialog, the info box, the editors.
 * Every value is the composable's own ref or function, so a section reads the same reactive state the page does.
 */
export function buildHomeCtx() {
  const base = useHomeBase()
  const head = useHomeHead(base)
  const tiles = useHomeTiles(base)
  const tabs = useHomeTabs(base)
  const month = useHomeMonth(base, tabs.nextChanges)
  const actual = useHomeActual(base, head.md)
  const info = useHomeInfo(base, {
    box: tiles.box,
    openBox: tiles.openBox,
    tab: tabs.tab,
    openChecks: tabs.openChecks,
    openSalary: actual.openSalary,
    markFor: actual.markFor,
  })
  return {
    ...base,
    ...head,
    ...tiles,
    ...tabs,
    ...month,
    ...actual,
    ...info,
    ...useHomeChecks(),
    ...useHomeAdd(base),
  }
}

export type HomeCtx = ReturnType<typeof buildHomeCtx>
const KEY: InjectionKey<HomeCtx> = Symbol('home')

/** The page builds the context and provides it to its sections. */
export function provideHomeCtx(): HomeCtx {
  const ctx = buildHomeCtx()
  provide(KEY, ctx)
  return ctx
}

/** A section of the page reads the context the page provided. */
export function useHomeCtx(): HomeCtx {
  const ctx = inject(KEY)
  if (!ctx) throw new Error('useHomeCtx: no 현황 page above')
  return ctx
}
