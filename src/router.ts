// Routes (spec 012 S-1): history addresses with the names the hash addresses had. The shell (App.vue)
// shows the matched page inside <KeepAlive>, keyed by `meta.page` (a page, not a tab, as before).
import { defineAsyncComponent, type AsyncComponentLoader, type Component } from 'vue'
import { loadSpendingMessages } from './i18n/spending'
import { createRouter, createWebHistory, type LocationQuery, type RouteRecordRaw } from 'vue-router'
import Home from './pages/Home.vue'
import Income from './pages/Income.vue'
import Flow from './pages/Flow.vue'
import Living from './pages/Living.vue'
import Saving from './pages/Saving.vue'
import Invest from './pages/Invest.vue'
import Pending from './pages/Pending.vue'
import History from './pages/History.vue'
import Rebuilding from './pages/Rebuilding.vue'
import PageLoadError from './components/PageLoadError.vue'
import { fromOldHash, rawHashOf } from './lib/old-hash'

declare module 'vue-router' {
  interface RouteMeta { page?: string; bare?: boolean }
}

// The UI is being rebuilt from the design system board (0.1.10), in menu order: a page shows the 준비 중 notice until its
// new screen comes (현황, 수입 and 자금 흐름 are rebuilt). The addresses, tabs and redirects stay as they were.
// A page loaded on first open; if its code cannot be downloaded, say so and offer a reload. Kept as an async component
// (not a lazy route), so a failed download shows PageLoadError instead of failing the navigation (spec 012 S-4, spec 010
// A-24).
const lazyPage = (loader: AsyncComponentLoader) => defineAsyncComponent({ loader, errorComponent: PageLoadError, delay: 200 })

/** Every page by id. */
export const PAGES: Record<string, Component> = {
  ...Object.fromEntries(
    ['living', 'saving', 'invest', 'events', 'pending', 'history', 'settings', 'admin'].map((id) => [id, Rebuilding]),
  ),
  // 지출 (spec 022 R-4): its tabs' and editors' messages load with it (src/i18n/spending.ts)
  spend: lazyPage(() => loadSpendingMessages().then(() => import('./pages/Spend.vue'))),
  home: Home,
  income: Income,
  flow: Flow,
  living: Living,
  saving: Saving,
  invest: Invest,
  pending: Pending,
  history: History,
  // 일정 loads when opened: its calendar reads the holiday rules (holidays.ts), which stay out of the first chunk
  events: lazyPage(() => import('./pages/Events.vue')),
  // 설정 · 관리 (spec 022 R-4): loaded when opened
  settings: lazyPage(() => import('./pages/Settings.vue')),
  admin: lazyPage(() => import('./pages/Admin.vue')),
  // 개발 (0.1.10 UI rebuild): loaded when opened
  dev: lazyPage(() => import('./pages/Dev.vue')),
}

/** Nothing: src/Root.vue shows the OAuth screens itself. */
const OAuthBlank: Component = { render: () => null }

/** The query of an old `/pay?tab=…` address on `/flow` (spec 019 S-12). */
export function payQuery(q: LocationQuery): LocationQuery {
  const { tab, ...rest } = q
  const id = Array.isArray(tab) ? tab[0] : tab
  return id === 'accounts' ? { ...rest, tab: 'accounts' } : rest
}
const keepQuery = (path: string) => (to: { query: LocationQuery }) => ({ path, query: to.query })
const page = (id: string, path = `/${id}`): RouteRecordRaw => ({ path, component: PAGES[id]!, meta: { page: id } })
const tabbed = (id: string, tabs: string, first: string): RouteRecordRaw[] => [
  { path: `/${id}/:tab(${tabs})`, component: PAGES[id]!, meta: { page: id }, props: (r) => ({ sub: r.params.tab }) },
  // no tab or an unknown one: the first tab's address
  { path: `/${id}/:rest(.*)*`, redirect: keepQuery(`/${id}/${first}`) },
]

export const routes: RouteRecordRaw[] = [
  page('home', '/'),
  { path: '/home', redirect: keepQuery('/') },
  page('income'),
  page('flow'),
  // spec 019 S-12: 월급 분배's address comes to 돈의 흐름; its tabs map to the new places (accounts → the 통장·카드 tab;
  // sim and phases → the map, whose month starts at this month as the simulation's did). Other query keys are kept.
  { path: '/pay', redirect: (to) => ({ path: '/flow', query: payQuery(to.query) }) },
  page('living'), // spec 013 S-1: the budget pages, no tabs
  page('saving'),
  page('invest'),
  ...tabbed('spend', 'general|inst|subs', 'general'),
  page('events'),
  page('pending'),
  page('history'),
  // the AI group: no feature behind them yet; their menu entries cannot be pressed (spec 022 Q-3) and the addresses go to
  // the overview
  { path: '/statements', redirect: '/' },
  { path: '/assistant', redirect: '/' },
  ...tabbed('settings', 'general|theme|ai|security', 'general'),
  page('admin'),
  page('dev'),
  // spec 015 S-5: the OAuth sign-in and consent screens. src/Root.vue shows them in place of the app shell; the
  // routes only keep these addresses (and their signed query) from the redirect below.
  { path: '/oauth/login', component: OAuthBlank },
  { path: '/oauth/consent', component: OAuthBlank },
  // the kit gallery (0.1.10 UI rebuild): every kit part next to the design system board; signed-in users only (the app is
  // shown only after sign-in), not in the menu, without the shell
  { path: '/_kit', component: () => import('./pages/KitGallery.vue'), meta: { page: 'kit', bare: true } },
  // an unknown address shows the overview, as an unknown hash did
  { path: '/:rest(.*)*', redirect: keepQuery('/') },
]

export const router = createRouter({
  history: createWebHistory(),
  routes,
  // Case matters, as it did in the hash addresses: /spend/SUBS is not the 구독 tab (review 1 F-3).
  sensitive: true,
  // Every change of page or tab starts at the top, as every hash change did (back and forward too).
  scrollBehavior: () => ({ top: 0 }),
})

// An old hash address (#settings/ai, #subs?add, /?error=…#account, …) becomes its new address, in
// place of the one in the history (spec 012 S-2). The query before the hash is kept (an auth error).
// vue-router decodes `to.hash` before the guard; the old code read the raw one, so take it from `to.fullPath`.
router.beforeEach((to) => {
  const next = fromOldHash(rawHashOf(to.fullPath))
  if (!next) return true
  return { path: next.path, query: { ...to.query, ...next.query }, hash: '', replace: true }
})
