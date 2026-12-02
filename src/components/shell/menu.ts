// The app's menu (board 틀 · 화면 부품 > 사이드바): the routes by group, their menu icons and addresses. Every entry the
// board's sidebar has is here, in its order; a screen not rebuilt yet (or a feature the app does not have: 명세서 분석,
// AI 어시스턴트) opens the 준비 중 page (src/pages/Rebuilding.vue).
import type { IconName } from '../ui/icons'
import { t, type MessageKey } from '../../i18n'

export const ICON: Record<string, IconName> = { home: 'm-home', income: 'm-income', flow: 'm-flow', living: 'm-living', spend: 'm-spend', saving: 'm-save', invest: 'm-invest', events: 'm-events', pending: 'm-pending', history: 'm-history', statements: 'm-statements', assistant: 'm-assistant', settings: 'm-settings', admin: 'm-admin' }
export const GROUPS = [
  { id: 'shell.groupOverview', items: ['home'] },
  { id: 'shell.groupBudget', items: ['income', 'flow', 'living', 'spend', 'saving', 'invest'] },
  { id: 'shell.groupManage', items: ['events', 'pending', 'history'] },
  { id: 'shell.groupAi', items: ['statements', 'assistant'] },
] as const satisfies readonly { id: MessageKey; items: readonly string[] }[]
/** The pages with their own entry in the phone's bottom bar; every other page is reached from 더보기. */
export const TABS: readonly string[] = ['home', 'flow', 'events', 'pending']
export const GROUP_OF: Record<string, MessageKey> = { home: 'shell.groupOverview', income: 'shell.groupBudget', spend: 'shell.groupBudget', flow: 'shell.groupBudget', living: 'shell.groupBudget', saving: 'shell.groupBudget', invest: 'shell.groupBudget', events: 'shell.groupManage', pending: 'shell.groupManage', history: 'shell.groupManage', statements: 'shell.groupAi', assistant: 'shell.groupAi', settings: 'shell.groupSettings', admin: 'shell.groupSystem', dev: 'shell.groupSystem' }
/** The address of a menu entry: a tabbed page opens on its first tab. */
const PATH: Record<string, string> = { home: '/', spend: '/spend/general', settings: '/settings/general' }
export const pathOf = (id: string) => PATH[id] ?? `/${id}`
export const pageName = (id: string) => t(`shell.pages.${id}` as MessageKey)
export interface ShellUser { name: string; role: string; admin: boolean }
