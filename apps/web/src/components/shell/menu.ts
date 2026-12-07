import { t, type MessageKey } from '../../i18n'
// The app's menu (spec 022 R-3): the routes by group, their menu icons and addresses, in the design's order. A feature
// the app does not have yet (명세서 분석, AI 어시스턴트: SOON) shows as an entry that cannot be pressed, with a 준비 중
// badge (spec 022 Q-2, Q-3).
import type { IconName } from '../ui/icons'

export const ICON: Record<string, IconName> = {
  home: 'm-home',
  income: 'm-income',
  flow: 'm-flow',
  living: 'm-living',
  spend: 'm-spend',
  saving: 'm-save',
  invest: 'm-invest',
  events: 'm-events',
  pending: 'm-pending',
  history: 'm-history',
  statements: 'm-statements',
  assistant: 'm-assistant',
  settings: 'm-settings',
  admin: 'm-admin',
}
export const GROUPS = [
  { id: 'shell.groupOverview', items: ['home'] },
  { id: 'shell.groupBudget', items: ['income', 'flow', 'living', 'spend', 'saving', 'invest'] },
  { id: 'shell.groupManage', items: ['events', 'pending', 'history'] },
  { id: 'shell.groupAi', items: ['statements', 'assistant'] },
] as const satisfies readonly { id: MessageKey; items: readonly string[] }[]
/** Menu entries without a feature yet: shown, not pressable, with a 준비 중 badge. */
export const SOON: readonly string[] = ['statements', 'assistant']
/** The pages with their own entry in the phone's bottom bar (AI 제안 = the assistant, SOON); every other page is reached from 더보기. */
export const TABS: readonly string[] = ['home', 'flow', 'events', 'assistant']
/** 더보기's list, in the design's order (logout follows). */
export const MORE: readonly string[] = [
  'income',
  'living',
  'spend',
  'saving',
  'invest',
  'pending',
  'history',
  'statements',
  'settings',
  'admin',
]
export const GROUP_OF: Record<string, MessageKey> = {
  home: 'shell.groupOverview',
  income: 'shell.groupBudget',
  spend: 'shell.groupBudget',
  flow: 'shell.groupBudget',
  living: 'shell.groupBudget',
  saving: 'shell.groupBudget',
  invest: 'shell.groupBudget',
  events: 'shell.groupManage',
  pending: 'shell.groupManage',
  history: 'shell.groupManage',
  statements: 'shell.groupAi',
  assistant: 'shell.groupAi',
  settings: 'shell.groupSettings',
  admin: 'shell.groupSystem',
  dev: 'shell.groupSystem',
}
/** The address of a menu entry: a tabbed page opens on its first tab. */
const PATH: Record<string, string> = {
  home: '/',
  spend: '/spend/general',
  settings: '/settings/general',
}
export const pathOf = (id: string) => PATH[id] ?? `/${id}`
/** The address of a 더보기 entry: as the sheet before spec 022, its 지출 opens the 구독 tab (spec 011 V-7). */
export const morePathOf = (id: string) => (id === 'spend' ? '/spend/subs' : pathOf(id))
/** The API docs (spec 013 S-21): a page the server makes, for a signed-in user. */
export const API_DOCS = '/api/docs'
export const pageName = (id: string) => t(`shell.pages.${id}` as MessageKey)
export interface ShellUser {
  name: string
  /** shown under the name in the account menu when it is not the name (spec 025 D-3) */
  email: string
  role: string
  admin: boolean
}
