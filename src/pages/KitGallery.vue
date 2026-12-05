<script setup lang="ts">
// The kit gallery (/_kit, signed-in users only, not in the menu): every kit part in every state, in the order and groups
// of the NextSystem board (canvas v148), with the board's demo values, so it can be put next to the board's screenshots.
// The page layout is the board's own (kit-gallery.css). The demo month is the board's (2026-11, today 2026-11-18).
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import './kit-gallery.css'
import BottomNav from '../components/shell/BottomNav.vue'
import MoreSheet from '../components/shell/MoreSheet.vue'
import PhoneHead from '../components/shell/PhoneHead.vue'
import Sidebar from '../components/shell/Sidebar.vue'
import ActualDialog from '../components/ui/ActualDialog.vue'
import Button from '../components/ui/Button.vue'
import CalendarGrid, { type CalChip } from '../components/ui/CalendarGrid.vue'
import CapList from '../components/ui/CapList.vue'
import Card from '../components/ui/Card.vue'
import ChangeTable from '../components/ui/ChangeTable.vue' // worker E
import ChatAnswer from '../components/ui/ChatAnswer.vue'
import ChatComposer from '../components/ui/ChatComposer.vue'
import ChatMessages from '../components/ui/ChatMessages.vue'
import ChatMine from '../components/ui/ChatMine.vue'
import ChatSources from '../components/ui/ChatSources.vue'
import CheckList from '../components/ui/CheckList.vue' // 6b
import Chips from '../components/ui/Chips.vue'
import ChoiceCards from '../components/ui/ChoiceCards.vue'
import CodeBox from '../components/ui/CodeBox.vue' // worker F
import ColorPicker from '../components/ui/ColorPicker.vue'
import Combobox from '../components/ui/Combobox.vue'
import ConfirmBar from '../components/ui/ConfirmBar.vue' // worker B (지출)
import CopyRow from '../components/ui/CopyRow.vue'
import DangerBox from '../components/ui/DangerBox.vue'
import DataTable from '../components/ui/DataTable.vue'
import DateField from '../components/ui/DateField.vue'
import { dayShort } from '../components/ui/dates'
import Dialog from '../components/ui/Dialog.vue'
import DiffBars from '../components/ui/DiffBars.vue'
import DiffLine from '../components/ui/DiffLine.vue' // worker E
import Dropdown from '../components/ui/Dropdown.vue'
import DropZone from '../components/ui/DropZone.vue'
import Ell from '../components/ui/Ell.vue'
import EmptyState from '../components/ui/EmptyState.vue'
import Field from '../components/ui/Field.vue'
import FlowMini from '../components/ui/FlowMini.vue' // worker A
import FlowRibbons, { type FlowLink, type FlowNode } from '../components/ui/FlowRibbons.vue'
import FlowTree, { type TreeRow } from '../components/ui/FlowTree.vue'
import GoalRow from '../components/ui/GoalRow.vue'
import HelpButton from '../components/ui/HelpButton.vue'
import HeroCard from '../components/ui/HeroCard.vue'
import Icon from '../components/ui/Icon.vue'
import IconButton from '../components/ui/IconButton.vue'
import IconPicker from '../components/ui/IconPicker.vue'
import type { IconName } from '../components/ui/icons'
import IconTile from '../components/ui/IconTile.vue'
import InfoPanel from '../components/ui/InfoPanel.vue'
import Kbd from '../components/ui/Kbd.vue'
import Kpi from '../components/ui/Kpi.vue'
import KpiRow from '../components/ui/KpiRow.vue'
import KvList from '../components/ui/KvList.vue' // worker A
import KvTiles from '../components/ui/KvTiles.vue'
import LedgerRow from '../components/ui/LedgerRow.vue'
import ListBox from '../components/ui/ListBox.vue'
import ListRow from '../components/ui/ListRow.vue'
import LoginCard from '../components/ui/LoginCard.vue'
import { markOf, type Actual } from '../components/ui/mark'
import Mark from '../components/ui/Mark.vue'
import MiniBars from '../components/ui/MiniBars.vue'
import MoneyInput from '../components/ui/MoneyInput.vue'
import MonthGrid from '../components/ui/MonthGrid.vue' // worker F
import MonthPicker, { type MonthBand } from '../components/ui/MonthPicker.vue'
import Note from '../components/ui/Note.vue'
import { sgn, won } from '../components/ui/num'
import PageHead from '../components/ui/PageHead.vue'
import PageSub from '../components/ui/PageSub.vue'
import PanelRow from '../components/ui/PanelRow.vue'
import PanelSection from '../components/ui/PanelSection.vue'
import PasswordInput from '../components/ui/PasswordInput.vue'
import Pill from '../components/ui/Pill.vue'
import ProposalCard from '../components/ui/ProposalCard.vue'
import RatioBar from '../components/ui/RatioBar.vue'
import ReadValue from '../components/ui/ReadValue.vue'
import ResultBox from '../components/ui/ResultBox.vue'
import RoundStrip from '../components/ui/RoundStrip.vue' // worker B (지출)
import RowActions from '../components/ui/RowActions.vue'
import SearchField from '../components/ui/SearchField.vue' // worker E
import SectionNav from '../components/ui/SectionNav.vue' // worker F (설정)
import Seg from '../components/ui/Seg.vue'
import SettingsRow from '../components/ui/SettingsRow.vue'
import SmallLink from '../components/ui/SmallLink.vue'
import SoonButton from '../components/ui/SoonButton.vue' // worker F
import SumLine from '../components/ui/SumLine.vue'
import Switch from '../components/ui/Switch.vue'
import Tabs from '../components/ui/Tabs.vue'
import TextArea from '../components/ui/TextArea.vue'
import TextButton from '../components/ui/TextButton.vue'
import TextInput from '../components/ui/TextInput.vue'
import Toast from '../components/ui/Toast.vue'
import TodoBox from '../components/ui/TodoBox.vue'
import { mark as markColour } from '../components/ui/tone'
import { monthDay } from '../lib/calc'
import {
  contrast,
  dark,
  icoItem,
  icoMenu,
  icoMore,
  icoUi,
  numfmt,
  radii,
  RULES,
  SEM,
  shadows,
  sizes,
  space,
  TOK,
  TYP,
} from './kit-gallery-data'
// worker E: the design's proposal card, its picked state and the history search
const gPicked = ref('p1')
const gFind = ref('')

// ── the board's section list (snav), kept in the address (?sec=) so a screenshot can open one
const gTheme = ref<'light' | 'dark' | 'system'>('system')
const SECS = [
  ['color', '색', 'palette'],
  ['type', '글자 · 숫자', 'type'],
  ['icons', '아이콘', 'apps'],
  ['controls', '버튼 · 입력', 'sliders'],
  ['pickers', '고르기 칸', 'calendar'],
  ['charts', 'KPI · 차트', 'trend'],
  ['lists', '목록 · 상자', 'list'],
  ['dialogs', '창 · 표시 · 알림', 'layers'],
  ['shell', '틀 · 화면 부품', 'laptop'],
] as const
type Sec = (typeof SECS)[number][0]
const route = useRoute()
const router = useRouter()
const sec = ref<Sec>(SECS.find((s) => s[0] === route.query.sec)?.[0] ?? 'color')
watch(sec, (s) => {
  void router.replace({ query: { ...route.query, sec: s } })
})

// ── demo values (the board's)
const NOW = '2026-11'
const TODAY = '2026-11-18'
const tab = ref<'gen' | 'inst' | 'subs'>('gen')
const TABS = [
  { id: 'gen', label: '일반', count: 6 },
  { id: 'inst', label: '할부', count: 5 },
  { id: 'subs', label: '구독', count: 8 },
] as const
const segF = ref<'all' | 'est' | 'ok' | 'off'>('all')
const SEG_F = [
  { id: 'all', label: '전체', count: 6 },
  { id: 'est', label: '예상', count: 4 },
  { id: 'ok', label: '확인됨', count: 1 },
  { id: 'off', label: '취소', count: 1 },
] as const
const segU = ref<'won' | 'man' | 'auto'>('won')
const SEG_U = [
  { id: 'won', label: '원' },
  { id: 'man', label: '만 원' },
  { id: 'auto', label: '자동' },
] as const
const segD = ref<'a' | 'b' | 'c'>('a')
const SEG_D = [
  { id: 'a', label: 'YYYY-MM-DD' },
  { id: 'b', label: 'YYYY. MM. DD.' },
  { id: 'c', label: 'MM/DD', off: true },
] as const
const PRI = [
  ['#14705A', '초록'],
  ['#0F6E73', '청록'],
  ['#1F5F8B', '파랑'],
  ['#2E3F6E', '남색'],
  ['#3A4540', '흑연'],
] as const
const ACC = [
  ['#E0670E', '주황'],
  ['#C98A00', '호박'],
  ['#D2493B', '적갈'],
  ['#7A5AB8', '보라'],
] as const
const pri = ref<string>('#14705A')
const chipsC = PRI.map(([h, l]) => ({ id: h as string, label: l, sw: h }))
const chp = ref<'m' | 'y' | 'o'>('m')
const CHIPS_P = [
  { id: 'm', label: '매달' },
  { id: 'y', label: '매년' },
  { id: 'o', label: '한 번' },
] as const
// 비울 수 있는 칩 (clearable, worker C): pressing the chosen chip again chooses none
const chc = ref('')
const CHIPS_C = [
  { id: 'food', label: '식비' },
  { id: 'transit', label: '교통' },
  { id: 'etc', label: '기타' },
]
const cho = ref<'split' | 'buffer' | 'once'>('split')
const CHOICES = [
  { id: 'split', label: '나눠 내기', desc: '할부 개월 수만큼 매달 같은 금액' },
  { id: 'buffer', label: '버퍼에서', desc: '모아 둔 버퍼 통장에서 한 번에' },
  { id: 'once', label: '한 번에', desc: '이 달 여유에서 바로' },
] as const
const sw1 = ref(true)
const sw2 = ref(false)
const sw3 = ref(true)
const nm = ref('')
const money = ref<number | null>(890000)
const memo = ref('')
const memoFull = ref('부가세 포함 금액이에요.\n영수증은 메일함에 있어요.')
const memoOff = ref('관리자가 적은 메모 (못 고침)')
const memoDlg = ref('')
// 짝 칸 (.g2.keep): a field that comes and goes beside another keeps the pair two columns on a phone, so nothing moves
const cyc = ref<'m' | 'y'>('m')
const CYC = [
  { id: 'm', label: '매달' },
  { id: 'y', label: '해마다' },
] as const
const dDay = ref('25')
const D_DAY = Array.from({ length: 31 }, (_, i) => [String(i + 1), `${i + 1}일`] as const)
const dMon = ref('12')
const D_MON = Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1}월`] as const)
// pickers
const ddPay = ref<'all' | 'card' | 'salary' | 'hub'>('all')
const DD_PAY = [
  ['all', '전체'],
  ['card', '카드'],
  ['salary', '급여 통장'],
  ['hub', '△△은행 통장'],
] as const
const ddAcct = ref<'living' | 'hub' | 'save' | 'none'>('living')
const DD_ACCT = [
  ['living', '생활비 통장 · ○○은행'],
  ['hub', '△△은행 통장'],
  ['save', '적금 · ○○은행'],
  ['none', '통장 미정'],
] as const
const ddUnit = ref<'1' | '5' | '10'>('1')
const DD_UNIT = [
  ['1', '1만'],
  ['5', '5만'],
  ['10', '10만'],
] as const
const tz = ref('Asia/Seoul')
const TZ = (() => {
  let z: string[] = []
  try {
    z = Intl.supportedValuesOf('timeZone')
  } catch {
    z = []
  }
  if (!z.length)
    z = ['Asia/Seoul', 'Asia/Tokyo', 'Europe/London', 'America/New_York', 'America/Los_Angeles']
  if (!z.includes('UTC')) z = ['UTC', ...z]
  const at = new Date(Date.UTC(2026, 10, 18, 3))
  const off = (tzn: string) => {
    try {
      const p = new Intl.DateTimeFormat('en-US', { timeZone: tzn, timeZoneName: 'shortOffset' })
        .formatToParts(at)
        .find((x) => x.type === 'timeZoneName')
      return p ? p.value.replace('GMT', 'UTC').replace(/^UTC$/, 'UTC+0') : ''
    } catch {
      return ''
    }
  }
  const KO: Record<string, string> = {
    'Asia/Seoul': '서울 한국',
    'Asia/Tokyo': '도쿄 일본',
    'Europe/London': '런던 영국',
    'America/New_York': '뉴욕 미국 동부',
    'America/Los_Angeles': '로스앤젤레스 미국 서부',
    UTC: '협정 세계시',
  }
  return z.map((x) => [x, `${x.replace(/_/g, ' ')} (${off(x) || 'UTC+0'})`, KO[x] ?? ''] as const)
})()
const ym = ref(NOW)
const ym2 = ref(NOW)
const ym3 = ref('')
const band = (m: string): MonthBand | undefined => {
  if (m < '2026-08') return undefined
  const no = m >= '2027-02' ? 2 : 1
  const st = m === '2026-08' || m === '2027-02'
  return {
    color: no === 2 ? 'var(--brand)' : 'var(--c-none)',
    note: st ? `${no}단계` : undefined,
    noteColor: no === 2 ? 'var(--brand)' : 'var(--ink-2)',
    aria: no === 2 ? '2단계 적금 증액' : '1단계 기본 분배',
  }
}
const dt = ref('2026-11-25')
// the board's date shift helper is the app's monthDay (src/lib/calc.ts): a pay day on a weekend moves to the day before
const shiftNote = computed(() => {
  if (!dt.value) return '날짜를 고르면 주말·공휴일 옮김을 보여 줘요'
  const m = monthDay(dt.value.slice(0, 7), Number(dt.value.slice(8, 10)), 'before', new Set())
  return m.shifted
    ? `월급날이면 ${dayShort(m.date, 'ko')}로 앞당겨요 (주말·공휴일)`
    : '평일이라 그대로예요'
})
const hex = ref('#14705A')
const ico = ref<IconName>('utensils')
// 6a: a dropdown option that cannot be chosen, an icon picker that may be at its default, a percent field with decimals
const ddOff = ref<'living' | 'hub' | 'save' | 'none'>('living')
const DD_OFF = [
  ['none', '연결 안 함 · 분배 대상은 통장에 연결해야 해요'],
  ['hub', '△△은행 통장 · 월급이 들어오는 통장이라 고를 수 없어요'],
  ['living', '생활비 통장 · ○○은행'],
  ['save', '적금 · ○○은행'],
] as const
const icoDef = ref<IconName | null>(null)
const pctV = ref<number | null>(33.33)
// charts
const KPIS3 = [
  { icon: 'in', tone: 'in', label: '들어옴 · 1곳', value: won(3200000) },
  { icon: 'out', tone: 'out', label: '보냄 · 5곳', value: won(3220000) },
  {
    icon: 'wallet',
    tone: 'warn',
    label: '여유',
    value: won(-278250),
    parts: [`보내고 남음 ${won(-20000)}`, `이 달 지출 ${won(-258250)}`] as const,
  },
] as const
const KPIS4 = [
  {
    icon: 'in',
    tone: 'in',
    label: '들어옴',
    value: won(3200000),
    lines: [
      {
        text: '월급 25일 · 1곳',
        tip: '월급은 25일에 급여 통장으로 들어와요. 주말·공휴일이면 그 앞 평일로 앞당겨요.',
      },
      '',
    ],
  },
  { icon: 'out', tone: 'out', label: '− 보냄', value: won(3220000), lines: ['26일 · 5곳', ''] },
  {
    icon: 'receipt',
    tone: 'spend',
    label: '− 빠짐',
    value: won(258250),
    lines: ['이 달 지출 2건', ''],
  },
  {
    icon: 'wallet',
    tone: 'warn',
    label: '= 여유',
    value: won(-278250),
    lines: [`보내고 남음 ${won(-20000)}`, `이 달 지출 ${won(-258250)}`],
    link: { label: '조정 →', to: '/flow' },
  },
] as const
const RATIO = [
  { label: '생활', value: 890000, color: markColour('living') },
  { label: '지출', value: 488250, color: markColour('spend') },
  { label: '저축', value: 700000, color: markColour('saving') },
  { label: '투자', value: 1400000, color: markColour('invest') },
]
const BAL = [
  ['11월', 315000],
  ['12월', 320000],
  ['1월', 325000],
  ['2월', 330000],
  ['3월', 335000],
  ['4월', 340000],
] as const
const FULL = ['2026년 11월', '2026년 12월', '2027년 1월', '2027년 2월', '2027년 3월', '2027년 4월']
const bars = BAL.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 0,
  tip: `${FULL[i]} 예상 ${won(v)}`,
}))
// 잔액 예상 with a goal (worker C, 저축 · 투자): 지금 solid, the months ahead dashed, a value above each bar, the goal line
const PROJ = [
  ['지금', 2800000],
  ['12월', 3200000],
  ['1월', 3600000],
  ['2월', 4000000],
  ['3월', 4400000],
  ['4월', 4800000],
] as const
const pbars = PROJ.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 0,
  projected: i > 0,
  top: `${v / 10000}만`,
  tip: `${l} · ${won(v)}`,
}))
// 목표 줄 (GoalRow): a selectable row with a goal bar
const GROWS = [
  {
    id: 'a',
    name: '여행 적금',
    sub: '12개월 · 연 3.5%',
    tags: ['정기적금'],
    amount: won(400000),
    amountSub: '매달',
    acct: '○○은행 …1234',
    goal: { text: '목표 ₩4,800,000 · 2027.04 만기', w: 67, label: '67% · 2027년 4월 달성 예상' },
    end: won(3200000),
  },
  {
    id: 'b',
    name: '비상금',
    sub: '파킹',
    tags: ['파킹 통장', '2027-01부터'],
    amount: won(200000),
    amountSub: '구간 2 금액',
    acct: '△△은행',
    goal: { text: '목표 없음', w: null, label: '잔액을 한 번 적으면 진행을 보여 줘요' },
    end: '—',
  },
  {
    id: 'c',
    name: 'ISA',
    tags: ['ISA'],
    amount: won(840000),
    amountSub: '60%',
    acct: '○○증권',
    goal: {
      text: '연 납입 한도 ₩20,000,000',
      w: 95,
      label: '₩19,000,000 / ₩20,000,000 · 95%',
      warn: true,
    },
    end: won(10080000),
  },
]
const gsel = ref('a')
// 달력 칸 (CalendarGrid, worker D · 일정): chips by date, a holiday, today, "+n" past three
const CAL_EV: Record<string, CalChip[]> = {
  '2026-12-02': [{ key: 'a', name: '클라우드 저장소', amount: won(3300), tone: 'spend' }],
  '2026-12-10': [
    { key: 'b', name: '월급', amount: won(3200000), tone: 'in' },
    { key: 'c', name: '분배', amount: won(3220000), tone: 'send' },
  ],
  '2026-12-14': [
    { key: 'd', name: '카드 결제', tone: 'spend' },
    { key: 'e', name: '할부 2/12회', amount: won(150000), tone: 'spend', dashed: true },
    { key: 'f', name: '구간 2 시작', tone: 'plan' },
    { key: 'g', name: '음악', amount: won(10900), tone: 'spend' },
  ],
}
const calSel = ref('2026-12-10')
const CAL_LEG = [
  { tone: 'in', label: '들어옴' },
  { tone: 'send', label: '보냄' },
  { tone: 'spend', label: '빠짐' },
  { tone: 'plan', label: '계획' },
] as const
const calDay = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
// 위아래 막대: more / less than expected, a month with no difference, this month bold
const DIFF = [
  ['6월', 0],
  ['7월', 120000],
  ['8월', -45000],
  ['9월', 20000],
  ['10월', -180000],
  ['11월', 115000],
] as const
const DFULL = ['2026년 6월', '2026년 7월', '2026년 8월', '2026년 9월', '2026년 10월', '2026년 11월']
const dbars = DIFF.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 5,
  short: v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v) / 10000}만`,
  tip: `${DFULL[i]} · 예상 ${won(3350000)} · 받은 돈 ${won(3350000 + v)} · 차이 ${sgn(v)}`,
}))
const NODES: FlowNode[] = [
  {
    key: 'sal',
    x: 0,
    y: 150,
    w: 150,
    h: 96,
    name: '급여 통장 · 25일',
    amount: won(3200000),
    big: true,
  },
  {
    key: 'liv',
    x: 250,
    y: 20,
    w: 196,
    h: 60,
    name: '생활비 통장',
    amount: won(890000),
    icon: 'wallet',
    tone: 'living',
  },
  {
    key: 'hub',
    x: 250,
    y: 92,
    w: 196,
    h: 60,
    name: '△△은행 통장',
    amount: won(330000),
    icon: 'landmark',
    tone: 'spend',
  },
  {
    key: 'sav',
    x: 250,
    y: 164,
    w: 196,
    h: 60,
    name: '적금',
    amount: won(400000),
    icon: 'piggy',
    tone: 'saving',
  },
  {
    key: 'emg',
    x: 250,
    y: 236,
    w: 196,
    h: 60,
    name: '비상금',
    amount: won(200000),
    icon: 'umbrella',
    tone: 'saving',
  },
  {
    key: 'inv',
    x: 250,
    y: 308,
    w: 196,
    h: 60,
    name: '증권 계좌 5곳',
    amount: won(1400000),
    icon: 'trend',
    tone: 'invest',
  },
  {
    key: 'payL',
    x: 520,
    y: 20,
    w: 170,
    h: 60,
    name: '정기결제 2건',
    amount: won(45000),
    icon: 'repeat',
    tone: 'spend',
  },
  {
    key: 'pay',
    x: 520,
    y: 92,
    w: 170,
    h: 60,
    name: '정기결제 7건',
    amount: won(154110),
    icon: 'repeat',
    tone: 'spend',
  },
  {
    key: 'house',
    x: 520,
    y: 164,
    w: 170,
    h: 60,
    name: '주택청약',
    amount: won(100000),
    icon: 'home',
    tone: 'saving',
  },
]
const LK = [
  ['liv', 'sal', 'liv', 890000, 'living', '급여 통장 → 생활비 통장'],
  ['hub', 'sal', 'hub', 330000, 'spend', '급여 통장 → △△은행 통장'],
  ['sav', 'sal', 'sav', 400000, 'saving', '급여 통장 → 적금'],
  ['emg', 'sal', 'emg', 200000, 'saving', '급여 통장 → 비상금'],
  ['inv', 'sal', 'inv', 1400000, 'invest', '급여 통장 → 증권 계좌 5곳'],
  ['payL', 'liv', 'payL', 45000, 'spend', '생활비 통장 → 정기결제 2건'],
  ['pay', 'hub', 'pay', 154110, 'spend', '△△은행 통장 → 정기결제 7건'],
  ['house', 'hub', 'house', 100000, 'saving', '△△은행 통장 → 주택청약'],
] as const
const LINKS: FlowLink[] = LK.map(([key, from, to, value, c, nmx]) => ({
  key,
  from,
  to,
  value,
  color: markColour(c),
  tip: `${nmx} · ${won(value)} · ${Math.round((value / 3200000) * 100)}%`,
}))
// 흐름 띠 with picking and the phone's tree (자금 흐름, spec 021)
const fpick = ref<string | null>('hub')
const PNODES: FlowNode[] = NODES.map((n) => ({
  ...n,
  sub: n.key === 'sal' ? '월급 통장' : n.key === 'hub' ? '구독 · 26일' : undefined,
  ...(n.key === 'house' ? { dashed: true, sub: '받을 통장이 없어요' } : {}),
}))
const fhi = computed(() =>
  fpick.value
    ? new Set(LINKS.filter((l) => l.from === fpick.value || l.to === fpick.value).map((l) => l.key))
    : null,
)
const TREE: TreeRow[] = [
  {
    key: 'sal',
    depth: 0,
    name: '급여 통장',
    sub: '월급 통장',
    amount: won(3200000),
    icon: 'landmark',
    tone: 'in',
  },
  {
    key: 'hub',
    depth: 1,
    name: '△△은행 통장 (이름이 길면 낱말 사이에서 줄을 바꿔요)',
    sub: '구독 · 26일',
    amount: won(330000),
    icon: 'landmark',
  },
  {
    key: 'pay',
    depth: 2,
    name: '정기결제 7건',
    sub: '카드 대금 · 다음 달 14일',
    amount: won(154110),
    icon: 'card',
    tone: 'spend',
  },
  {
    key: 'house',
    depth: 1,
    name: '주택청약',
    sub: '받을 통장이 없어요',
    amount: won(100000),
    icon: 'alert',
    tone: 'warn',
    dashed: true,
  },
  {
    key: 'neg',
    depth: 1,
    name: '모자란 통장',
    sub: '여유',
    amount: `−${won(20000)}`,
    icon: 'wallet',
    tone: 'rest',
    bad: true,
  },
]
// worker A (spec 022 R-4): a dashed part (money not in yet), a month with nothing written, key/value lines, the design's
// flow cards with column titles and the 모자람 badge, the phone's two-stage flow
const RATIO_DASH = [
  { label: '확인됨', value: 2100000, color: markColour('in') },
  {
    label: '아직 예상',
    value: 1250000,
    color: markColour('in'),
    dashed: true,
    bg: 'var(--in-bg)',
  },
]
const dbarsNone = dbars.map((b, i) =>
  i >= 4 ? { ...b, none: true, tip: `${DFULL[i]} · 아직 안 적음` } : b,
)
const KV = [
  { k: '들어오는 날', v: '매달 25일 · 휴일이면 앞날' },
  { k: '받는 통장', v: '급여 통장' },
  { k: '분배', v: '26일 · 5곳' },
  { k: '지난 4개월 평균 차이', v: `+${won(27520)}`, color: 'var(--rest-ink)', strong: true },
]
const KNODES: FlowNode[] = NODES.filter((n) => n.key !== 'payL' && n.key !== 'house').map((n) => ({
  ...n,
  kind: n.key === 'sal' ? '통장 · 여유' : n.key === 'pay' ? '지출 · 구독' : '통장 · 저축',
  big: false,
  amountColor: n.key === 'pay' ? markColour('spend') : markColour('out'),
  ...(n.key === 'sal' ? { warn: '모자람', amount: `−${won(20000)}` } : {}),
}))
const KLINKS = LINKS.filter((l) => l.to !== 'payL' && l.to !== 'house')
const KCOLS = [
  { x: 0, w: 150, label: '통장' },
  { x: 250, w: 196, label: '통장' },
  { x: 520, w: 170, label: '지출' },
]
const mpick = ref<string | null>(null)
const MHEAD = {
  key: 'pay',
  kind: '수입 · 25일',
  name: '월급',
  amount: won(3200000),
  value: 3200000,
  amountColor: markColour('in'),
}
const MITEMS = [
  { key: 'liv', kind: '생활', name: '생활비 통장', amount: won(890000), value: 890000 },
  {
    key: 'hub',
    kind: '구독',
    name: '△△은행 통장 (이름이 길면 낱말 사이에서 줄을 바꿔요)',
    amount: won(330000),
    value: 330000,
  },
  { key: 'sav', kind: '저축', name: '적금', amount: won(400000), value: 400000 },
  {
    key: 'house',
    kind: '받을 통장이 없어요',
    name: '주택청약',
    amount: won(100000),
    value: 100000,
    dashed: true,
  },
]
const MHEAD2 = {
  key: 'main',
  kind: '통장 · 여유',
  name: '급여 통장',
  amount: `−${won(20000)}`,
  value: 0,
  warn: '모자람',
}
const MITEMS2 = [
  { key: 'inst', kind: '할부', name: '카드 대금', amount: won(150000), value: 150000 },
  { key: 'subs', kind: '구독', name: '바로 내는 구독', amount: won(43600), value: 43600 },
]
// lists
const acts = ref<Record<string, Actual>>({
  gift: { amt: 100000, date: '2026-11-15', src: 'manual', memo: '' },
})
const ROWS = [
  {
    key: 'gift',
    name: '경조사비',
    sub: '동료 결혼식',
    ic: 'gift',
    s1: '11/15 결제 · 급여 통장',
    s2: '11월 · 여유에서',
    est: 100000,
    date: '2026-11-15',
    unit: '경조사',
  },
  {
    key: 'coat',
    name: '겨울 외투',
    sub: '생활',
    ic: 'shirt',
    s1: '11/18 결제 · 카드 · 일시불',
    s2: '12월 · 12/16 청구 · 여유에서',
    est: 159000,
    date: '2026-11-18',
    unit: '생활',
  },
  {
    key: 'sw',
    name: '소프트웨어 라이선스',
    sub: '사진 편집 · 영구 사용',
    ic: 'laptop',
    s1: '11/24 결제 · △△은행 통장',
    s2: '11월 · △△은행 통장 이체에',
    est: 67620,
    date: '2026-11-24',
    unit: 'USD 49.00',
  },
  {
    key: 'show',
    name: '공연 예매',
    sub: '환불 받음',
    ic: 'ticket',
    s1: '10/28 결제 · 카드 · 일시불',
    s2: '반영 안 함',
    est: 132000,
    date: '2026-10-28',
    unit: '여가',
    off: true,
  },
] as const
const selRow = ref<string>('coat')
const rowMark = (r: (typeof ROWS)[number]) =>
  markOf(r.est, acts.value[r.key], {
    name: r.name,
    off: 'off' in r && r.off,
    offTip: '환불 받아 계산에 넣지 않아요',
  })
const sel = computed(() => ROWS.find((r) => r.key === selRow.value)!)
const selMark = computed(() => rowMark(sel.value))
const BOX = computed(() => [
  {
    name: '통신비',
    sub: '11/20 · 생활비 통장',
    dot: markColour('spend'),
    amount: won(33000),
    mark: markOf(33000, null, { name: '통신비' }),
  },
  {
    name: '인터넷',
    sub: '11/22 · 생활비 통장',
    dot: markColour('spend'),
    amount: won(12000),
    mark: markOf(12000, { amt: 12100, date: '2026-11-22', src: 'receipt' }, { name: '인터넷' }),
    off: true,
  },
  { name: '주택청약', sub: '27일 · 이체', dot: markColour('saving'), amount: won(100000) },
])
const TBL = [
  { a: '생활비 통장', b: won(890000), c: won(890000), d: '±₩0', fg: 'var(--ink-3)' },
  { a: '△△은행 통장', b: won(260000), c: won(330000), d: sgn(70000), fg: 'var(--out-ink)' },
  { a: '적금', b: won(400000), c: won(400000), d: '±₩0', fg: 'var(--ink-3)' },
]
const TBL_COLS = [
  { key: 'a', label: '보냄', strong: true },
  { key: 'b', label: '10월', right: true },
  { key: 'c', label: '11월', right: true },
  { key: 'd', label: '차이', right: true },
] as const
// dialogs
const dlgA = ref(false)
const step = ref(1)
const dlgP = ref(false)
const ad = ref<string | null>(null)
const adRow = computed(() => ROWS.find((r) => r.key === ad.value) ?? null)
const MARKERS = [
  [
    '예상',
    markOf(17000, null, { name: '음악' }),
    '아직 실제 금액이 없어 예상값으로 계산해요 · 점선 테두리',
  ],
  [
    '확인됨',
    markOf(17000, { amt: 17000, date: '2026-11-14', src: 'receipt' }, { name: '음악' }),
    '실제 금액이 있어요 · 초록 체크',
  ],
  [
    '확인됨 + 차이',
    markOf(
      17000,
      { amt: 17600, date: '2026-11-14', src: 'receipt' },
      { name: '음악', note: '차이는 이 달 여유에서 빠져요' },
    ),
    '예상과 다르면 금액 아래 작은 줄에 차이',
  ],
  [
    '수입 차이',
    markOf(
      300000,
      { amt: 290000, date: '2026-11-25', src: 'manual' },
      { name: '부수입', income: true },
    ),
    '수입은 적으면 경고 색, 많으면 초록',
  ],
  [
    '취소',
    markOf(132000, null, { name: '공연 예매', off: true }),
    '취소·환불: 계산에서 빠짐 · 흐린 글자',
  ],
  ['없음', markOf(0, null, { name: '보험', none: true }), '이 달엔 결제가 없음'],
] as const
const toastNow = ref<{
  text: string
  link?: { label: string; to: string }
  action?: string
} | null>(null)
const say = (x: typeof toastNow.value) => {
  toastNow.value = x
}
// shell
const sbW = ref(272)
const sbFold = ref(false)
const sbFold2 = ref(true)
const more = ref(false)
const USER = { name: '데모 사용자', role: '관리자', admin: true }
const ask = ref('')
// one shape per role (user 2026-12-04): the head's month, a sub view, a few rows of a longer list, names that run out of room
const uYm = ref('2026-11')
const uSub = ref<'list' | 'preview' | 'plan' | 'calc'>('list')
const U_SUB = [
  { id: 'list', label: '목록' },
  { id: 'preview', label: '전환 미리보기' },
  { id: 'plan', label: '변경 일정' },
  { id: 'calc', label: '이체액 계산' },
] as const
const U_AUTO = [
  ['25', '생활비 통장', '생활', 900000],
  ['25', '비상금 통장', '저축', 300000],
  ['25', '적금 · 12개월 자유적립', '저축', 500000],
  ['26', '연금저축 계좌', '투자', 300000],
  ['26', '모임 통장', '생활', 50000],
  ['27', '카드 대금 통장', '카드', 1200000],
] as const
const U_LONG = ['아주 긴 이름의 데모 적금 통장 (12개월 자유적립식)', '짧은 이름']
const email = ref('demo@example.com')
const pw = ref('password')
// 6b: 체크 목록 — ticked ids; a row with `why` cannot be ticked
const ckl = ref<readonly string[]>(['music', 'cloud'])
const CKL = [
  { id: 'music', label: '음악 스트리밍', sub: '카드 · 생활비 카드' },
  { id: 'video', label: '영상 스트리밍', sub: '생활비 통장' },
  { id: 'cloud', label: '클라우드', why: "'고정 지출'에 들어 있어요" },
  { id: 'news', label: '뉴스 구독', why: '△△은행 통장에서 나가요' },
]
// worker B (지출): a 12-round strip, 6 paid, the 7th next
const RSTRIP = Array.from({ length: 12 }, (_, i) => {
  const state: 'paid' | 'next' | 'left' = i < 6 ? 'paid' : i === 6 ? 'next' : 'left'
  return {
    state,
    tip: `${i + 1}회 · ${state === 'paid' ? '냄' : state === 'next' ? '다음 · 12월 28일' : '남음'} · ₩150,000`,
  }
})
const RSTRIP_DONE = RSTRIP.map((c, i) => ({
  state: 'paid' as const,
  tip: `${i + 1}회 · 냄 · ₩150,000`,
}))
// worker F (설정 · 관리): a section menu whose 일반 is shown, a 준비 중 section, a code box, a month grid with two days
// marked, theme cards with icons
const SNAV = [
  { id: 'general', label: '일반', icon: 'sliders' as const, to: '/_kit' },
  { id: 'theme', label: '테마', icon: 'sun' as const, to: '/_kit' },
  { id: 'ai', label: 'AI·연동', icon: 'link' as const, to: '/_kit' },
  { id: 'notify', label: '알림', icon: 'bell' as const, soon: true },
]
const CBOX =
  '{\n  "mcpServers": {\n    "allot": {\n      "url": "https://allot.example.com/mcp"\n    }\n  }\n}'
const MGRID = (month: string) => [
  { date: `${month}-03`, title: '개천절' },
  { date: `${month}-09`, title: '한글날' },
]
const MGNAME = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`
const KMODES = [
  { id: 'light' as const, label: '라이트', desc: '밝은 바탕', icon: 't-sun' as const },
  { id: 'dark' as const, label: '다크', desc: '어두운 바탕', icon: 't-moon' as const },
  {
    id: 'system' as const,
    label: '시스템',
    desc: '기기 설정을 따라요',
    icon: 't-monitor' as const,
  },
]
const kmode = ref<'light' | 'dark' | 'system'>('system')
</script>

<template>
  <div
    class="dsys"
    style="
      position: relative;
      min-height: 100vh;
      display: flex;
      flex-wrap: wrap;
      background: var(--page);
      color: var(--ink);
    "
  >
    <header
      class="max-[760px]:hidden!"
      style="
        flex: 1 1 100%;
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 12px;
        padding: 12px max(32px, calc((100% - 1240px) / 2 + 32px));
        background: var(--card);
        border-bottom: 1px solid var(--line);
      "
    >
      <span
        aria-hidden="true"
        style="
          width: 30px;
          height: 30px;
          border-radius: 4px;
          background: var(--brand);
          color: var(--on-brand);
          display: grid;
          place-items: center;
          font-weight: 700;
          font-size: 15px;
        "
        >A</span
      >
      <nav
        aria-label="현재 위치"
        style="display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink-3)"
      >
        <span>Allot 0.1.10</span><span aria-hidden="true">/</span
        ><b style="color: var(--ink)">디자인 시스템</b>
      </nav>
      <div style="flex-grow: 1" />
      <span class="text-12 text-ink-3"
        >같은 내용:
        <code
          class="font-['IBM_Plex_Mono',_monospace]"
          style="font-size: 12px"
          >NextSystem (canvas v148)</code
        ></span
      >
      <Button
        sm
        icon="m-home"
        to="/"
        >현황</Button
      >
      <Button
        sm
        icon="m-flow"
        to="/flow"
        >자금 흐름</Button
      >
    </header>
    <main
      class="mx-auto my-0 flex w-full max-w-310 grow flex-col gap-4 px-6 pt-5 pb-10 max-[760px]:gap-3.5! max-[760px]:p-4!"
    >
      <div class="phead flex flex-wrap items-center justify-between gap-3.5 max-[760px]:gap-2.5">
        <h1
          class="m-0 text-26 leading-[1.25] font-bold tracking-[-0.02em] max-[760px]:hidden max-[760px]:text-20!"
        >
          디자인 시스템
        </h1>
        <Pill
          tone="brand"
          icon="check"
          >16개 화면이 쓰는 값</Pill
        >
        <p class="m-0 text-13 text-ink-3">
          데스크톱 · 휴대폰 · 다크 16개 화면이 실제로 쓰는 색, 글자, 아이콘, 부품이에요. 새 생각이
          아니라 정해진 값이에요. 앱은 이 값과 모양을 그대로 따라요.
        </p>
      </div>
      <section
        class="card rounded-card border border-line bg-card"
        aria-labelledby="rules-t"
      >
        <div
          class="ch flex items-center justify-between gap-3 border-b border-b-line px-3.5 py-2.5"
          style="padding: 12px 18px"
        >
          <h2
            class="m-0 text-15 font-bold"
            id="rules-t"
          >
            지킬 것 9가지
          </h2>
          <span class="text-12 text-ink-3">사용자 규칙 · 모든 화면</span>
        </div>
        <ul
          class="rules m-0 grid list-none grid-cols-[repeat(3,_minmax(0,_1fr))] gap-x-6 gap-y-1 px-4.5 pt-3 pb-4"
        >
          <li
            class="flex min-w-0 items-start gap-2.5 px-0 py-1.5"
            v-for="r in RULES"
            :key="r.b"
          >
            <Icon name="check" /><span
              ><b class="block text-13 font-bold">{{ r.b }}</b
              ><small class="block text-12 leading-[1.45] text-ink-3">{{ r.s }}</small></span
            >
          </li>
        </ul>
      </section>
      <div class="flex items-start gap-5 max-[760px]:flex-col max-[760px]:items-stretch">
        <nav
          class="snav sticky top-3 flex max-w-60 [flex:1_1_200px] flex-col gap-0.5 self-start rounded-card border border-line bg-card p-2 max-[760px]:static max-[760px]:-mx-4 max-[760px]:my-0 max-[760px]:w-full max-[760px]:max-w-none max-[760px]:[flex:1_1_100%] max-[760px]:[scrollbar-width:none] max-[760px]:flex-row max-[760px]:gap-1.5 max-[760px]:overflow-x-auto max-[760px]:rounded-none max-[760px]:border-0 max-[760px]:bg-transparent max-[760px]:px-4 max-[760px]:pt-0 max-[760px]:pb-0.5 max-[760px]:[&::-webkit-scrollbar]:hidden"
          aria-label="디자인 시스템 구획"
        >
          <button
            class="flex min-h-10 items-center gap-2.5 rounded-[7px] border-0 bg-transparent px-2.5 py-0 text-left text-14 font-semibold whitespace-nowrap text-ink-2 hover:bg-pale hover:text-ink max-[760px]:min-h-9 max-[760px]:flex-none"
            v-for="s in SECS"
            :key="s[0]"
            type="button"
            :class="{
              'on bg-brand-soft! text-brand! shadow-[inset_2px_0_0_var(--brand)] max-[760px]:shadow-[inset_0_-2px_0_var(--brand)]':
                sec === s[0],
            }"
            :aria-current="sec === s[0] ? 'true' : 'false'"
            @click="sec = s[0]"
          >
            <Icon :name="s[2]" />{{ s[1] }}
          </button>
          <span
            class="mt-1.5 border-t border-t-pale px-2.5 pt-2 pb-1 text-11 text-ink-3 max-[760px]:hidden"
            >고르면 그 구획만 보여요 · 보드와 같은 순서</span
          >
        </nav>
        <div
          class="flex min-w-0 [flex:1_1_560px] flex-col gap-4 max-[760px]:w-full max-[760px]:[flex:1_1_100%]"
          style="flex-basis: 760px"
        >
          <!-- ───────── 색 ───────── -->
          <div
            v-if="sec === 'color'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="바탕 · 선 · 글자 · 브랜드"
              desc="라이트 값 옆에 다크 값 (dark/dark.py 표 그대로). 다크는 색만 바뀌고 모양은 같아요."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <table class="ttab w-full border-collapse text-13">
                  <thead>
                    <tr>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        이름
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        라이트
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        다크
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        kit 변수
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        쓰임
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="x in TOK"
                      :key="x.k"
                    >
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="font-weight: 600"
                      >
                        {{ x.n }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        <span style="display: inline-flex; align-items: center; gap: 8px"
                          ><span
                            class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                            :style="{ background: x.l }"
                          /><span class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2">{{
                            x.l
                          }}</span></span
                        >
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        <span style="display: inline-flex; align-items: center; gap: 8px"
                          ><span
                            class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                            :style="{ background: `#${x.d}` }"
                          /><span class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                            >#{{ x.d }}</span
                          ></span
                        >
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2 [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        {{ x.v }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle text-12 text-ink-3 [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        {{ x.u }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </Card>
            <Card
              title="뜻 색 (막대 · 글자 · 옅은 바탕)"
              desc="같은 뜻은 어디서나 같은 색. 막대·띠·점 = 진한 색, 글자·아이콘 = 글자 색, 칸 바탕 = 옅은 색. 지출 = 빠짐과 같은 색."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="grid grid-cols-[140px_196px_196px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 pt-0 pb-1.5 text-11 font-semibold text-ink-3 last:[border-bottom:0]"
                >
                  <span>뜻</span><span>라이트: 막대 · 글자 · 옅은</span
                  ><span>다크: 막대 · 글자 · 옅은</span><span>보기 (라이트 · 다크)</span>
                </div>
                <div
                  v-for="x in SEM"
                  :key="x.k"
                  class="grid grid-cols-[140px_196px_196px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 py-2.5 last:[border-bottom:0]"
                >
                  <span style="display: flex; flex-direction: column; gap: 2px; min-width: 0"
                    ><b>{{ x.k }}</b><small class="text-12 text-ink-3">{{ x.u }}</small
                    ><small
                      class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                      style="font-size: 11px"
                      >{{ x.v }}</small
                    ></span
                  >
                  <span class="sw3 flex items-end gap-1.5"
                    ><span
                      class="flex flex-col items-center gap-0.5 text-10 text-ink-3"
                      v-for="c in [x.bar, x.ink, x.pale]"
                      :key="c"
                      ><span
                        class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                        :style="{ background: c }"
                      /><span
                        class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                        style="font-size: 10px"
                        >{{ c }}</span
                      ></span
                    ></span
                  >
                  <span class="sw3 flex items-end gap-1.5"
                    ><span
                      class="flex flex-col items-center gap-0.5 text-10 text-ink-3"
                      v-for="c in [x.db, x.di, x.dp]"
                      :key="c"
                      ><span
                        class="inline-block h-6.5 w-11 rounded-[6px] align-middle shadow-[inset_0_0_0_1px_var(--sh-12)]"
                        :style="{ background: `#${c}` }"
                      /><span
                        class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                        style="font-size: 10px"
                        >#{{ c }}</span
                      ></span
                    ></span
                  >
                  <span style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap"
                    ><span
                      class="kpill inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                      :style="{ background: x.pale, color: x.ink }"
                      ><Icon :name="x.ic" />{{ x.k }}</span
                    ><i
                      :style="{
                        display: 'inline-block',
                        width: '44px',
                        height: '10px',
                        borderRadius: '3px',
                        background: x.bar,
                      }" />
                    <span
                      class="inline-flex items-center gap-1.5 rounded-[8px] px-2 py-1.5"
                      :style="{ background: `#${dark.card}` }"
                      ><span
                        class="kpill inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                        :style="{ background: `#${x.dp}`, color: `#${x.di}` }"
                        ><Icon :name="x.ic" />{{ x.k }}</span
                      ><i
                        :style="{
                          display: 'inline-block',
                          width: '44px',
                          height: '10px',
                          borderRadius: '3px',
                          background: `#${x.db}`,
                        }" /></span
                  ></span>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  용도 색의 단계 (생활·저축·투자 목록의 여러 칸)는 dark/table.md의 "series step"
                  줄에 있어요. 위 9벌만 뜻으로 써요.
                </p>
              </div>
            </Card>
            <Card
              title="모서리 · 간격 · 그림자"
              desc="값은 CSS에서 그대로 모았어요."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="rad grid grid-cols-[repeat(auto-fill,_minmax(150px,_1fr))] gap-2.5">
                  <div
                    class="flex items-center gap-2.5 text-12 text-ink-2"
                    v-for="r in radii"
                    :key="r.r"
                  >
                    <i
                      class="h-10 w-10 flex-none border border-brand bg-brand-soft"
                      :style="{ borderRadius: `${r.r}px` }"
                    /><span><b class="tabular-nums">{{ r.r }}px</b><br />{{ r.u }}</span>
                  </div>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">999px = 둥근 (50%).</p>
                <div
                  class="spc flex flex-col gap-1.5 rounded-card border border-line bg-card px-3.5 py-3"
                >
                  <div
                    class="flex items-center gap-2.5 text-12 text-ink-2"
                    v-for="x in space"
                    :key="x.v"
                  >
                    <b class="w-7.5 text-right tabular-nums">{{ x.v }}</b
                    ><i
                      class="block h-3 rounded-[2px] bg-brand"
                      :style="{ width: `${x.v}px` }"
                    /><span>{{ x.u }}</span>
                  </div>
                </div>
                <div
                  class="shd grid grid-cols-[repeat(3,_minmax(0,_1fr))] gap-4 px-1 pt-1.5 pb-2.5"
                >
                  <div
                    class="flex flex-col gap-1 rounded-[10px] bg-card p-3.5 text-12 text-ink-2"
                    v-for="x in shadows"
                    :key="x.n"
                    :style="{ boxShadow: x.v }"
                  >
                    <b style="color: var(--ink)">{{ x.n }}</b
                    ><span
                      class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                      style="font-size: 11px"
                      >{{ x.v }}</span
                    ><span>{{ x.u }}</span>
                  </div>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  창 뒤 가림 = rgba(16,24,20,.45). 다크에서는 그림자를 2.2배 진하게 (dark/table.md).
                </p>
              </div>
            </Card>
            <Card
              title="대비 (WCAG 2)"
              desc="글자 4.5:1, 막대·표시 3:1. 다크 값은 dark/dark.py 규칙 그대로 (주 버튼 글자는 다크에서 거의 검정 0C0D0E)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <table class="ttab w-full border-collapse text-13">
                  <thead>
                    <tr>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        짝
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        라이트
                      </th>
                      <th
                        scope="col"
                        class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                      >
                        비
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        다크
                      </th>
                      <th
                        scope="col"
                        class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                      >
                        비
                      </th>
                      <th
                        scope="col"
                        class="r border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                      >
                        필요
                      </th>
                      <th
                        class="border-b border-b-line px-2.5 py-2 text-left text-11 font-semibold whitespace-nowrap text-ink-3"
                        scope="col"
                      >
                        결과
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="c in contrast"
                      :key="c.n"
                    >
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        {{ c.n }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        <span
                          class="kpill inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                          :style="{
                            background: c.bgl,
                            color: c.fgl,
                            boxShadow: 'inset 0 0 0 1px rgba(16,24,20,.12)',
                          }"
                          >가나 ₩12</span
                        >
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="text-align: right"
                      >
                        {{ c.l }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        <span
                          class="kpill inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                          :style="{ background: `#${c.bgd}`, color: `#${c.fgd}` }"
                          >가나 ₩12</span
                        >
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="text-align: right"
                      >
                        {{ c.d }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="text-align: right"
                      >
                        {{ c.need }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        :style="{
                          fontWeight: 700,
                          color: c.res === '통과' ? 'var(--in-ink)' : 'var(--warn-ink)',
                        }"
                      >
                        {{ c.res }}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  꺼진 줄 (#8A948F)은 라이트에서 4.5 미달이에요. 취소·해지한 줄에만 쓰고, 그 줄은
                  표시 (취소)와 말풍선이 같이 알려 줘요.
                </p>
              </div>
            </Card>
          </div>

          <!-- ───────── 글자 · 숫자 ───────── -->
          <div
            v-if="sec === 'type'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="글꼴"
              desc="Pretendard (가변 45–920) → Noto Sans KR → Apple SD Gothic Neo → Malgun Gothic → system-ui. 숫자·코드는 IBM Plex Mono."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <code
                  class="block min-w-0 flex-1 rounded-[9px] border border-line bg-hover px-3 py-2.25 font-['IBM_Plex_Mono',_monospace] text-12.5 break-all whitespace-pre-wrap text-ink"
                  >font-family: 'Pretendard', 'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun
                  Gothic', system-ui, sans-serif; font-size: 14px; line-height: 1.5; letter-spacing:
                  -0.005em;</code
                >
                <div class="flex flex-wrap gap-x-4.5 gap-y-1.5 text-18">
                  <span style="font-weight: 400">가나다 Allot 0123 · 400</span
                  ><span style="font-weight: 500">가나다 · 500</span
                  ><span style="font-weight: 600">가나다 · 600</span
                  ><span style="font-weight: 700">가나다 · 700</span
                  ><span style="font-weight: 800">₩3,200,000 · 800</span>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span
                    class="font-['IBM_Plex_Mono',_monospace]"
                    style="font-size: 14px"
                    >IBM Plex Mono 0123456789 #14705A</span
                  ><span style="display: inline-flex; gap: 3px"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  Pretendard는 앱에 woff2로 들어 있어요 (src/fonts.ts). IBM Plex Mono도 앱에 들어
                  있어요.
                </p>
              </div>
            </Card>
            <Card
              title="크기 (실제로 쓰는 것)"
              desc="이름은 작고 흐리게, 금액은 크고 진하게: 카드의 위계는 이 표 그대로."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  v-for="x in TYP"
                  :key="x.n"
                  class="grid grid-cols-[minmax(0,_1.2fr)_190px_minmax(0,_1fr)] items-baseline gap-3.5 border-b border-b-pale px-0 py-2.5 last:[border-bottom:0]"
                >
                  <span
                    :class="x.cls"
                    :style="{
                      fontSize: `${x.fs}px`,
                      fontWeight: x.fw,
                      letterSpacing: x.ls,
                      color:
                        x.fg === '#16201B'
                          ? 'var(--ink)'
                          : x.fg === '#47534D'
                            ? 'var(--ink-2)'
                            : x.fg === '#2F3A35'
                              ? 'var(--label)'
                              : 'var(--ink-3)',
                      minWidth: 0,
                    }"
                    >{{ x.sample }}</span
                  >
                  <span style="display: flex; flex-direction: column"
                    ><b style="font-size: 13px">{{ x.n }}</b
                    ><span
                      class="font-['IBM_Plex_Mono',_monospace] text-12 text-ink-2"
                      style="font-size: 11px"
                      >{{ x.spec }}</span
                    ></span
                  ><span class="text-12 text-ink-3">{{ x.use }}</span>
                </div>
              </div>
            </Card>
            <Card
              title="숫자 쓰기"
              desc="금액은 언제나 원 단위 그대로 넣고, 보일 때만 줄여요."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <table class="ttab w-full border-collapse text-13">
                  <tbody>
                    <tr
                      v-for="x in numfmt"
                      :key="x.k"
                    >
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="font-weight: 600; width: 90px"
                      >
                        {{ x.k }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle tabular-nums [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                        style="font-size: 15px; font-weight: 700; white-space: nowrap"
                      >
                        {{ x.v }}
                      </td>
                      <td
                        class="border-b border-b-pale px-2.5 py-2 align-middle text-12 text-ink-3 [.dsys_.ttab_tr:last-child_&]:[border-bottom:0]"
                      >
                        {{ x.u }}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">tabular-nums</span
                  ><span
                    class="tabular-nums"
                    style="
                      display: inline-flex;
                      flex-direction: column;
                      align-items: flex-end;
                      font-weight: 800;
                      font-size: 18px;
                      line-height: 1.3;
                    "
                    ><span>₩1,111,111</span><span>₩8,888,888</span><span>−₩278,250</span></span
                  ><span class="text-12 text-ink-3"
                    >줄마다 자리 폭이 같아 금액이 바뀌어도 옆 칸이 움직이지 않아요</span
                  >
                </div>
              </div>
            </Card>
          </div>

          <!-- ───────── 아이콘 ───────── -->
          <div
            v-if="sec === 'icons'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="항목 아이콘 39개 (아이콘 고르기)"
              desc="Lucide 모양 (ISC), 24 격자, 선 2. 고르기 창의 순서 그대로. 이름·용도로 기본값 (_icoFor)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
                  <div
                    v-for="x in icoItem"
                    :key="x.n"
                    class="icc flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
                    role="img"
                    :aria-label="`${x.n} ${x.l}`"
                  >
                    <Icon :name="x.n" /><code
                      class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
                      >{{ x.n }}</code
                    ><small class="text-11 text-ink-3">{{ x.l }}</small>
                  </div>
                </div>
              </div>
            </Card>
            <Card
              title="화면 아이콘"
              desc="버튼·표시·도구. 오른쪽 9개 이후는 W4-C에서 더한 것 (kit 2)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
                  <div
                    v-for="x in icoUi"
                    :key="x.n"
                    class="icc flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
                    role="img"
                    :aria-label="x.n"
                  >
                    <Icon :name="x.n" /><code
                      class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
                      >{{ x.n }}</code
                    ><small class="text-11 text-ink-3" />
                  </div>
                </div>
                <p
                  class="m-0 text-12 leading-[1.5] text-ink-3"
                  style="margin-top: 4px"
                >
                  kit 2에 더한 아이콘
                </p>
                <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
                  <div
                    v-for="x in icoMore"
                    :key="x.n"
                    class="icc flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
                    role="img"
                    :aria-label="x.n"
                  >
                    <Icon :name="x.n" /><code
                      class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
                      >{{ x.n }}</code
                    ><small class="text-11 text-ink-3" />
                  </div>
                </div>
              </div>
            </Card>
            <Card
              title="메뉴 아이콘 (선 1.75)"
              desc="사이드바 · 휴대폰 아래 막대 · 더보기. ic('m-home', cls='ic m')."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="grid grid-cols-[repeat(auto-fill,_minmax(104px,_1fr))] gap-1.5">
                  <div
                    v-for="x in icoMenu"
                    :key="x.n"
                    class="icc flex min-w-0 flex-col items-center gap-1 rounded-[8px] border border-pale bg-card px-1 pt-2.5 pb-2 text-center"
                    role="img"
                    :aria-label="`${x.n} ${x.l}`"
                  >
                    <Icon :name="x.n" /><code
                      class="max-w-full font-['IBM_Plex_Mono',_monospace] text-11 wrap-anywhere text-ink-2"
                      >{{ x.n }}</code
                    ><small class="text-11 text-ink-3">{{ x.l }}</small>
                  </div>
                </div>
              </div>
            </Card>
            <Card
              title="크기와 아이콘 버튼"
              desc="아이콘만 있는 버튼 = aria-label + kit 말풍선 (title 쓰지 않음). 누를 수 있다는 단서는 한두 개: 둥근 바탕(올림) + 색."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="isz flex flex-wrap items-end gap-4.5">
                  <span
                    class="flex max-w-22.5 flex-col items-center gap-1.5 text-center text-11 text-ink-3"
                    v-for="x in sizes"
                    :key="x.s"
                    ><Icon
                      name="wallet"
                      :size="x.s"
                    /><b
                      class="tabular-nums"
                      style="color: var(--ink)"
                      >{{ x.s }}</b
                    >{{ x.u }}</span
                  >
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 버튼 (.ib)</span>
                  <IconButton
                    icon="pencil"
                    label="고치기"
                  /><IconButton
                    icon="pencil"
                    label="고치기 (주)"
                    kind="pri"
                  /><IconButton
                    icon="trash"
                    label="지우기"
                    kind="danger"
                  />
                  <IconButton
                    icon="receipt"
                    label="실제 금액 넣기"
                    sm
                  /><IconButton
                    icon="x"
                    label="닫기"
                    sm
                  /><IconButton
                    icon="eye"
                    label="보기 켜짐"
                    kind="on"
                    pressed="true"
                  /><IconButton
                    icon="more"
                    label="더보기"
                    expanded="false"
                  />
                  <span class="text-12 text-ink-3">올리거나 Tab으로 오면 말풍선 · Esc로 닫힘</span>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 칸 (.tile)</span>
                  <IconTile
                    icon="utensils"
                    tone="living"
                  /><IconTile
                    icon="repeat"
                    tone="spend"
                  /><IconTile
                    icon="piggy"
                    tone="saving"
                  /><IconTile
                    icon="trend"
                    tone="invest"
                  /><IconTile
                    icon="wallet"
                    tone="bal"
                    size="sm"
                  /><IconTile
                    icon="sparkles"
                    tone="brand"
                    size="lg"
                  />
                  <span class="text-12 text-ink-3"
                    >바탕 = 용도의 옅은 색, 아이콘 = 그 글자 색. 36 · 작게 30 · 고르기 44</span
                  >
                </div>
              </div>
            </Card>
          </div>

          <!-- ───────── 버튼 · 입력 ───────── -->
          <div
            v-if="sec === 'controls'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="버튼"
              desc="높이 36 · 작게 32 · 창 안 40 · 로그인 44. 아이콘 + 글자는 간격 6, 아이콘 16."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <Button
                    kind="pri"
                    icon="plus"
                    >지출 추가</Button
                  ><Button icon="download">CSV</Button><Button kind="ghost">취소</Button
                  ><Button
                    kind="bad"
                    icon="trash"
                    >지우기</Button
                  ><Button kind="danger">완전히 지우기</Button><Button disabled>못 누름</Button>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <Button
                    sm
                    kind="pri"
                    icon="plus"
                    >작게 · 주</Button
                  ><Button
                    sm
                    icon="pencil"
                    >작게</Button
                  ><Button
                    sm
                    brand
                    >이번 달로</Button
                  ><TextButton>글자 버튼</TextButton><SmallLink to="/flow">자금 흐름</SmallLink
                  ><span class="text-12 text-ink-3"
                    >물음표 도움말<HelpButton text="물음표 버튼: 짧은 설명을 말풍선으로"
                  /></span>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  주 버튼 (브랜드 초록)은 한 화면 머리에 하나. 지우기는 테두리 빨강(bad), 되돌릴 수
                  없는 것만 꽉 찬 빨강(danger).
                </p>
              </div>
            </Card>
            <Card
              title="말풍선 (.ktip)"
              desc="직접 그린 말풍선: 올림·Tab에 뜨고 Esc·누름·떠남에 닫힘. 화면 밖이면 안쪽으로, 위가 모자라면 아래로. 여러 줄은 \n."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <Button
                    sm
                    tip="한 줄 말풍선"
                    >한 줄</Button
                  ><Button
                    sm
                    :tip="'실제 금액 ₩17,600 · 영수증 · 11/14\n예상 ₩17,000보다 +600\n차이는 이 달 여유에서 빠져요'"
                    >여러 줄</Button
                  ><Pill
                    icon="info"
                    tip="Tab으로도 떠요"
                    >표시에도</Pill
                  >
                </div>
              </div>
            </Card>
            <Card
              title="밑줄 탭 · seg · 칩 · 고르기 카드 · 스위치"
              desc="정해진 부품: 모양을 바꾸지 않아요. 바뀌어도 옆 칸이 움직이지 않게 개수는 최소 폭 2ch."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <Tabs
                  v-model="tab"
                  :items="TABS"
                  label="지출 종류"
                  ><span class="mb-1.5 text-12 text-ink-3"
                    >밑줄 탭 = 카드 밖, 44px, 2px 초록 밑줄, 개수 없음</span
                  ></Tabs
                >
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">seg (거르기 + 개수)</span
                  ><Seg
                    v-model="segF"
                    :items="SEG_F"
                    label="상태로 거르기"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">seg (하나 고르기)</span
                  ><Seg
                    v-model="segU"
                    :items="SEG_U"
                    label="금액 단위"
                  /><span
                    class="min-w-30 text-12 font-semibold text-ink-3"
                    style="min-width: 0"
                    >못 고름 섞임</span
                  ><Seg
                    v-model="segD"
                    :items="SEG_D"
                    label="날짜 형식"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span
                    id="ch-l"
                    class="min-w-30 text-12 font-semibold text-ink-3"
                    >칩 (색 점)</span
                  ><Chips
                    v-model="pri"
                    :items="chipsC"
                    labelledby="ch-l"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span
                    id="ch2-l"
                    class="min-w-30 text-12 font-semibold text-ink-3"
                    >칩</span
                  ><Chips
                    v-model="chp"
                    :items="CHIPS_P"
                    labelledby="ch2-l"
                  />
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span
                    id="ch3-l"
                    class="min-w-30 text-12 font-semibold text-ink-3"
                    >비울 수 있는 칩</span
                  ><Chips
                    v-model="chc"
                    :items="CHIPS_C"
                    labelledby="ch3-l"
                    clearable
                    @clear="chc = ''"
                  /><span class="text-12 text-ink-3"
                    >고른 칩을 다시 누르면 안 고름 (지금: {{ chc || '없음' }})</span
                  >
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span
                    id="cho-l"
                    class="min-w-30 text-12 font-semibold text-ink-3"
                    >고르기 카드</span
                  >
                  <div style="flex: 1; min-width: 0">
                    <ChoiceCards
                      v-model="cho"
                      :items="CHOICES"
                      labelledby="cho-l"
                    />
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">스위치</span
                  ><Switch
                    v-model="sw1"
                    label="결제 알림"
                  /><span>결제 알림</span
                  ><Switch
                    v-model="sw2"
                    label="주말이면 미루기"
                  /><span>주말이면 미루기</span
                  ><Switch
                    v-model="sw3"
                    label="관리자만 바꿀 수 있음"
                    disabled
                  /><span class="text-12 text-ink-3">못 바꿈</span>
                </div>
              </div>
            </Card>
            <Card
              title="입력칸"
              desc="창 밖 40px · 창 안 44px (글자 15). 라벨 위, 힌트 아래. 필수 *, 선택 (선택)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
                  <Field
                    v-slot="{ id, hid }"
                    label="이름"
                    req
                    hint="목록·흐름도에 보이는 이름"
                    ><TextInput
                      :id="id"
                      v-model="nm"
                      placeholder="예: 생활비 통장"
                      :describedby="hid"
                      :invalid="nm.length > 0 && !nm.trim()"
                  /></Field>
                  <Field
                    v-slot="{ id, hid }"
                    label="금액"
                    req
                    hint="원 단위 그대로 · 쉼표는 저절로"
                    ><MoneyInput
                      :id="id"
                      v-model="money"
                      :describedby="hid"
                  /></Field>
                  <Field
                    v-slot="{ id }"
                    label="메모"
                    opt
                    ><TextArea
                      :id="id"
                      v-model="memo"
                      placeholder="예: 부가세 포함"
                  /></Field>
                  <Field
                    label="기준 통화"
                    hint="바꿀 수 없는 값은 읽기 칸"
                    as-button
                    ><ReadValue>KRW · 대한민국 원 (₩)</ReadValue></Field
                  >
                </div>
                <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
                  <Field
                    v-slot="{ id }"
                    label="메모 (적은 것)"
                    opt
                    ><TextArea
                      :id="id"
                      v-model="memoFull"
                  /></Field>
                  <Field
                    v-slot="{ id }"
                    label="메모 (못 고침)"
                    opt
                    ><TextArea
                      :id="id"
                      v-model="memoOff"
                      disabled
                  /></Field>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  여러 줄 입력칸 (TextArea, .in.ta): 메모는 모든 고치기 창의 기본 칸 — 늘 보이고
                  여러 줄. 입력칸과 같은 테두리·바탕·초점, 두 줄 높이 (창 안 84px), 오른쪽 아래
                  모서리로 늘려요. 길이 제한은 따로 없고 API가 정해요.
                </p>
                <CopyRow
                  value="https://allot.example.com/mcp"
                  label="MCP 주소 복사"
                  what="MCP 주소"
                />
              </div>
            </Card>
          </div>

          <!-- ───────── 고르기 칸 ───────── -->
          <div
            v-if="sec === 'pickers'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="고르기 칸 (dropdown)"
              desc="native select 대신. 목록은 화면 위에 떠서 다른 칸을 밀지 않아요. 고른 항목 = 체크."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">기본 (거르기)</span
                  ><Dropdown
                    v-model="ddPay"
                    :options="DD_PAY"
                    title="결제 수단"
                  /><span class="text-12 text-ink-3">이름 + 값, 목록 위 도구 줄에</span>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">입력칸 모양 (full)</span>
                  <div style="flex: 1; min-width: 0; max-width: 360px">
                    <Field
                      v-slot="{ id, lid }"
                      label="받는 통장"
                      as-button
                      ><Dropdown
                        :id="id"
                        v-model="ddAcct"
                        :options="DD_ACCT"
                        title="받는 통장"
                        full
                        :labelledby="lid"
                    /></Field>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">작게 (sm)</span
                  ><span
                    >합계를
                    <Dropdown
                      v-model="ddUnit"
                      :options="DD_UNIT"
                      title="올림 단위"
                      sm
                    />
                    단위로 올려요</span
                  >
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  키보드: 칸에서 Enter·Space·↓·↑ = 펼침. 목록에서 ↓·↑·Home·End = 옮김, Enter·Space =
                  고름, Esc·Tab = 닫고 칸으로. 밖을 누르거나 굴리면 닫힘. aria: 칸
                  aria-haspopup=listbox · aria-expanded, 목록 role=listbox, 항목 role=option ·
                  aria-selected.
                </p>
              </div>
            </Card>
            <Card
              title="찾아 고르는 칸 (combobox)"
              desc="항목이 많을 때 (시간대 400여 개, 매달 날 31개). 찾기 칸에 초점, 목록은 aria-activedescendant로 따라감."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">시간대</span
                  ><Combobox
                    v-model="tz"
                    :options="TZ"
                    title="시간대"
                    width="280px"
                  />
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  찾기 칸에서 ↓·↑·PageDown·PageUp = 옮김, Enter = 고름, Esc = 닫고 칸으로, Tab =
                  닫음. 맞는 게 없으면 "맞는 항목이 없어요", 아래에 개수.
                </p>
              </div>
            </Card>
            <Card
              title="달 고르기 · 날짜 칸"
              desc="아무 달·아무 날짜나 (끝 없음). 이번 달로 버튼은 늘 같은 자리 (이번 달이면 흐리게)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">달 고르기</span
                  ><MonthPicker
                    v-model="ym"
                    :now="NOW"
                    :band="band"
                    :changed="(m) => m === '2026-12'"
                  >
                    <template #legend
                      ><span style="display: inline-flex; align-items: center; gap: 10px"
                        ><span style="display: inline-flex; align-items: center; gap: 4px"
                          ><i
                            class="inline-block h-2 w-2 flex-none rounded-full"
                            style="background: var(--label)"
                          />바뀜</span
                        ><span style="display: inline-flex; align-items: center; gap: 4px"
                          ><i
                            style="
                              display: inline-block;
                              width: 8px;
                              height: 3px;
                              border-radius: 2px;
                              background: var(--c-none);
                            "
                          /><i
                            style="
                              display: inline-block;
                              width: 8px;
                              height: 3px;
                              border-radius: 2px;
                              background: var(--brand);
                            "
                          />밑줄 = 구간</span
                        ></span
                      ></template
                    > </MonthPicker
                  ><span class="text-12 text-ink-3">구간 밑줄 · 바뀐 달 표시</span>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">작게 (도구 줄)</span
                  ><MonthPicker
                    v-model="ym2"
                    :now="NOW"
                    sm
                    :band="band"
                  />
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">입력용 달 칸</span
                  ><MonthPicker
                    v-model="ym3"
                    :now="NOW"
                    field
                    clearable
                    placeholder="시작 달 고르기"
                    group="시작 달"
                  />
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">날짜 칸</span>
                  <div
                    style="
                      flex: 1;
                      min-width: 0;
                      max-width: 320px;
                      display: flex;
                      flex-direction: column;
                      gap: 6px;
                    "
                  >
                    <Field
                      v-slot="{ id, lid }"
                      label="결제일"
                      as-button
                      ><DateField
                        :id="id"
                        v-model="dt"
                        :labelledby="lid"
                        :today="TODAY"
                        clearable /></Field
                    ><span class="text-12 text-ink-3 tabular-nums">{{ shiftNote }}</span>
                  </div>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  날짜 칸: 칸에서 Enter·Space = 펼침 (고른 날에 초점), 날짜 사이는 Tab, Esc = 닫고
                  칸으로. 일요일 경고 글자, 토요일 보냄 글자. 날짜 옮김 도우미 _shift(날짜, −1
                  앞당김 | +1 미룸)이 주말·공휴일을 건너뛰어요.
                </p>
              </div>
            </Card>
            <Card
              title="색 고르기 · 아이콘 고르기"
              desc="색: 프리셋 + HEX (맞는 값이면 바로 적용). 아이콘: 지금 아이콘 + 바꾸기 → 39개 격자 (radiogroup)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">색 고르기</span
                  ><ColorPicker
                    v-model="hex"
                    :presets="[...PRI, ...ACC]"
                  /><span
                    class="kpill inline-flex h-5.5 items-center gap-1 rounded-[11px] px-1.75 py-0 text-12 font-bold whitespace-nowrap"
                    :style="{ background: hex, color: '#FFFFFF' }"
                    >미리보기</span
                  ><span class="text-12 text-ink-3">테마 색에만 (뜻 색은 고르지 않음)</span>
                </div>
                <div style="max-width: 560px">
                  <Field
                    label="아이콘"
                    as-button
                    ><IconPicker
                      v-model="ico"
                      tone="living"
                  /></Field>
                </div>
              </div>
            </Card>
            <!-- 6a -->
            <section aria-label="못 고르는 항목 · 기본 아이콘 · 퍼센트 칸">
              <Card
                title="못 고르는 항목 · 기본 아이콘 · 퍼센트 칸"
                desc="고르기 칸 off: 목록에 보이지만 고를 수 없는 항목 (흐리게, 이유는 항목 글에). 아이콘 def · can-def: 값이 비면 종류의 기본 아이콘, 격자 끝에 기본 아이콘으로. 금액 칸 prefix · suffix · decimal: 단위를 바꾼 소수 칸."
              >
                <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                  <div
                    class="flex flex-wrap items-center gap-2.5"
                    style="align-items: flex-start"
                  >
                    <span class="min-w-30 text-12 font-semibold text-ink-3"
                      >못 고르는 항목 (off)</span
                    >
                    <div style="flex: 1; min-width: 0; max-width: 360px">
                      <Field
                        v-slot="{ id, lid }"
                        label="연결 통장"
                        req
                        as-button
                        ><Dropdown
                          :id="id"
                          v-model="ddOff"
                          :options="DD_OFF"
                          :off="['none', 'hub']"
                          title="연결 통장"
                          full
                          :labelledby="lid"
                      /></Field>
                    </div>
                  </div>
                  <div style="max-width: 560px">
                    <Field
                      label="아이콘 (기본 있음)"
                      as-button
                      ><IconPicker
                        :model-value="icoDef ?? 'wallet'"
                        :def="icoDef === null"
                        can-def
                        @update:model-value="icoDef = $event"
                        @def="icoDef = null"
                    /></Field>
                  </div>
                  <div
                    class="flex flex-wrap items-center gap-2.5"
                    style="align-items: flex-start"
                  >
                    <span class="min-w-30 text-12 font-semibold text-ink-3">퍼센트 칸</span>
                    <div style="flex: 1; min-width: 0; max-width: 240px">
                      <Field
                        v-slot="{ id }"
                        label="비율 %"
                        ><MoneyInput
                          :id="id"
                          v-model="pctV"
                          decimal
                          prefix=""
                          suffix="%"
                      /></Field>
                    </div>
                  </div>
                </div>
              </Card>
            </section>
            <!-- 6b -->
            <section aria-label="체크 목록">
              <Card
                title="체크 목록"
                desc="여러 개를 고를 때 (지출 카드의 항목). 고를 수 없는 줄은 흐리게, 왜인지는 경고 글자로. 고른 줄 = 초록 테두리 + 체크."
              >
                <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                  <div
                    class="flex flex-wrap items-center gap-2.5"
                    style="align-items: flex-start"
                  >
                    <span
                      id="ckl-l"
                      class="min-w-30 text-12 font-semibold text-ink-3"
                      >구독</span
                    >
                    <div style="flex: 1; min-width: 0; max-width: 480px">
                      <CheckList
                        v-model="ckl"
                        :items="CKL"
                        labelledby="ckl-l"
                      />
                    </div>
                  </div>
                  <p class="m-0 text-12 leading-[1.5] text-ink-3">
                    상태: 안 고름 · 고름 · 고를 수 없음 (안 고름) · 고를 수 없음 (이미 고름: 그대로
                    남고 여기서 바뀌지 않음). 고른 것: {{ ckl.join(', ') || '없음' }}. aria: 묶음
                    role=group, 줄 role=checkbox · aria-checked, 고를 수 없는 줄 aria-disabled.
                  </p>
                </div>
              </Card>
            </section>
          </div>

          <!-- ───────── KPI · 차트 ───────── -->
          <div
            v-if="sec === 'charts'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <HeroCard
              title="자금 흐름"
              label="KPI 3칸과 막대"
            >
              <template #picker
                ><MonthPicker
                  v-model="ym"
                  :now="NOW"
                  :band="band"
              /></template>
              <template #actions
                ><Button
                  sm
                  icon="download"
                  tip="CSV 파일로 내려받기"
                  >CSV</Button
                ><Button
                  sm
                  kind="pri"
                  icon="plus"
                  >보내기</Button
                ></template
              >
              <KpiRow :n="3"
                ><Kpi
                  v-for="k in KPIS3"
                  :key="k.label"
                  :icon="k.icon"
                  :tone="k.tone"
                  :label="k.label"
                  :value="k.value"
                  :parts="'parts' in k ? k.parts : undefined"
              /></KpiRow>
              <RatioBar
                :parts="RATIO"
                label="이 달 나가는 돈의 용도"
              />
              <p class="m-0 text-12 leading-[1.5] text-ink-3">
                주인공 카드 (.hero): 화면 이름 + 달 고르기 + 머리 버튼, KPI 3칸 (들어옴 · 보냄 ·
                여유), 비율 막대 + 범례. 막대 칸엔 글자가 없고, 올리거나 Tab으로 오면 말풍선. 값은
                자금 흐름 2026년 11월과 같아요.
              </p>
            </HeroCard>
            <Card
              title="KPI 4칸 (식)"
              desc="현황의 들어옴 − 보냄 − 빠짐 = 여유. 4칸이면 아이콘이 이름 줄로 올라가고, 금액은 잘리지 않아요. 아래 줄은 짧게 (12 · 600, 모든 칸 같음). 긴 설명은 점선 밑줄 줄의 말풍선 (들어옴 칸: 올리거나 Tab)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <KpiRow :n="4"
                  ><Kpi
                    v-for="k in KPIS4"
                    :key="k.label"
                    :icon="k.icon"
                    :tone="k.tone"
                    :label="k.label"
                    :value="k.value"
                    :lines="k.lines"
                    :link="'link' in k ? k.link : undefined"
                /></KpiRow>
              </div>
            </Card>
            <Card
              title="위아래 막대"
              desc="예상과의 차이처럼 +/− 값 (.dbars). 가운데 선에서 많으면 위, 적으면 아래. 막대 모양·폭·간격은 작은 막대와 같고, 색은 뜻 (화면이 정함: 수입은 여유 · 경고), 범례 아래. 막대 끝에 짧은 금액, 올리거나 Tab = 말풍선 (전체 금액). 차이 없는 달은 선 위 짧은 회색 표시."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div style="max-width: 520px">
                  <DiffBars
                    :bars="dbars"
                    label="받은 돈과 예상의 차이, 6달"
                    :up="{ label: '예상보다 많이 받음', color: markColour('rest') }"
                    :down="{ label: '예상보다 적게 받음', color: markColour('warn') }"
                  />
                </div>
              </div>
            </Card>
            <Card
              title="작은 막대 · 흐름 띠"
              desc="작은 막대 (.kcol): 지금 달 = 브랜드, 앞으로 = 중립. 흐름 띠: 굵기 = 금액, 색 = 가는 곳의 용도, 올리면 그 띠만 진하게 + 말풍선."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-end"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">잔액 예상</span
                  ><MiniBars
                    :bars="bars"
                    label="생활비 통장 잔액 예상, 6달"
                  /><span class="text-12 text-ink-3">생활비 통장 · 자금 흐름 상자와 같은 값</span>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-end"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">목표선 · 예상</span
                  ><MiniBars
                    :bars="pbars"
                    label="적금 잔액 예상, 지금과 다섯 달"
                    width="320px"
                    current="var(--send)"
                    soft="var(--send-bg)"
                    :height="130"
                    :goal="{ value: 4800000, label: '목표 480만' }"
                    :legend="{ solid: '지금 잔액', projected: '예상', goal: '목표' }"
                  /><span class="text-12 text-ink-3"
                    >저축 · 투자 상자: 지금 = 보냄 색, 앞으로 = 옅은 바탕 + 점선, 막대 위 짧은 금액,
                    목표 = 여유 색 점선 (worker C)</span
                  >
                </div>
                <FlowRibbons
                  :nodes="NODES"
                  :links="LINKS"
                  :scale="88 / 3200000"
                  :width="690"
                  :height="388"
                  label="자금 흐름 예: 급여 통장에서 생활비 통장 89만, △△은행 통장 33만, 적금 40만, 비상금 20만, 증권 계좌 140만"
                />
                <!-- 자금 흐름 (spec 021): the cards pick (2px brand border, aria-pressed), the picked card's ribbons strong, a dashed card that needs something; the phone's tree -->
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">고르는 흐름 띠</span
                  ><span class="text-12 text-ink-3"
                    >카드를 누르면 고름 (지금: {{ fpick ?? '없음' }}) · 고른 카드의 띠만 진하게 ·
                    점선 = 할 일이 있는 카드 · 이름은 두 줄까지, 낱말 사이에서 바꾸고 전체는
                    말풍선</span
                  >
                </div>
                <FlowRibbons
                  pick
                  :nodes="PNODES"
                  :links="LINKS"
                  :scale="88 / 3200000"
                  :width="690"
                  :height="388"
                  :selected="fpick"
                  :hi="fhi"
                  label="고르는 흐름 띠 예"
                  @pick="(k) => (fpick = fpick === k ? null : k)"
                />
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">흐름 나무 (휴대폰)</span>
                  <div
                    style="
                      flex: 1;
                      min-width: 0;
                      max-width: 390px;
                      border: 1px solid var(--line);
                      border-radius: 10px;
                      overflow: hidden;
                    "
                  >
                    <FlowTree
                      :rows="TREE"
                      :selected="fpick"
                      label="흐름 나무 예"
                      @pick="(k) => (fpick = k)"
                    />
                  </div>
                </div>
              </div>
            </Card>
            <!-- worker A (spec 022 R-4) -->
            <Card
              title="점선 칸 · 안 적은 달 · 키·값 줄"
              desc="비율 막대의 점선 칸 = 아직 들어오지 않은 돈 (옅은 바탕 + 같은 색 점선). 위아래 막대의 점선 = 아직 안 적은 달 (범례에도 점선). 키·값 줄: 이름은 흐린 글자, 값은 오른쪽 (뜻 색·굵게 가능), box = 옅은 바탕 (흐름 카드의 아랫줄), warn = 경고 바탕."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <RatioBar
                  :parts="RATIO_DASH"
                  label="11월 들어올 돈: 확인됨과 아직 예상"
                />
                <div style="max-width: 520px">
                  <DiffBars
                    :bars="dbarsNone"
                    label="받은 돈과 예상의 차이, 6달 (두 달 안 적음)"
                    :up="{ label: '더 받음 (여유 늘어남)', color: markColour('rest') }"
                    :down="{ label: '덜 받음 (여유 줄어듦)', color: markColour('warn') }"
                    :empty="{ label: '아직 안 적음' }"
                  />
                </div>
                <div style="max-width: 320px; display: flex; flex-direction: column; gap: 10px">
                  <KvList :items="KV" /><KvList
                    box
                    :items="[{ k: '11월 말 잔액 예상', v: won(412000) }]"
                  /><KvList
                    box
                    warn
                    :items="[
                      {
                        k: '이달 여유',
                        v: `−${won(20000)} 모자람`,
                        color: 'var(--warn-ink)',
                        strong: true,
                      },
                    ]"
                  />
                </div>
              </div>
            </Card>
            <Card
              title="흐름 카드 (디자인) · 휴대폰 두 단계 흐름도"
              desc="흐름 띠의 카드에 kind 줄을 주면 아이콘 없이 종류 · 이름 · 금액, warn = 경고 바탕과 테두리, 모자람 배지. cols = 열 이름. 휴대폰: 위 카드(수입 또는 통장) → 왼쪽 막대 → 띠 → 오른쪽 카드. 띠 굵기 = 금액, 고른 카드의 띠만 진하게, 점선 카드 = 할 일이 있는 카드."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <FlowRibbons
                  pick
                  :nodes="KNODES"
                  :links="KLINKS"
                  :cols="KCOLS"
                  :scale="88 / 3200000"
                  :width="690"
                  :height="388"
                  :selected="fpick"
                  :hi="fhi"
                  label="디자인 흐름 카드 예"
                  @pick="(k) => (fpick = fpick === k ? null : k)"
                />
                <div style="display: flex; flex-wrap: wrap; gap: 16px; align-items: flex-start">
                  <div style="flex: 0 1 360px; min-width: 0">
                    <FlowMini
                      :head="MHEAD"
                      :items="MITEMS"
                      color="var(--send)"
                      label="분배"
                      :selected="mpick"
                      @pick="(k) => (mpick = mpick === k ? null : k)"
                    />
                  </div>
                  <div style="flex: 0 1 360px; min-width: 0">
                    <FlowMini
                      :head="MHEAD2"
                      :items="MITEMS2"
                      color="var(--out)"
                      label="여유와 지출"
                      :selected="mpick"
                      @pick="(k) => (mpick = mpick === k ? null : k)"
                    />
                  </div>
                </div>
              </div>
            </Card>
            <!-- worker B (지출): 확인 막대 · 회차 띠 -->
            <Card
              title="확인 막대 · 회차 띠"
              desc="확인 막대: 한 달 금액 중 확인됨(채움)과 아직 예상(옅은 바탕 + 점선). 회차 띠: 회차마다 한 칸, 낸 회차 채움 · 다음 회차 테두리 · 남은 회차 옅게, 한 줄에 12칸까지 (넘으면 다음 줄). 칸마다 말풍선."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">확인 막대</span>
                  <div style="flex: 1; min-width: 0; max-width: 560px">
                    <ConfirmBar
                      :confirmed="214650"
                      :expected="174300"
                      label="이달 빠짐, 확인됨 ₩214,650, 아직 예상 ₩174,300"
                      confirmed-label="확인됨"
                      expected-label="아직 예상"
                    />
                  </div>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">회차 띠</span>
                  <div style="flex: 1; min-width: 0; max-width: 560px">
                    <RoundStrip
                      :cells="RSTRIP"
                      label="회차 띠 예, 12회 중 6회 냄"
                      :legend="[
                        { state: 'paid', label: '냄', value: '6회 · ₩900,000' },
                        { state: 'next', label: '다음', value: '7회 · 12월 28일' },
                        { state: 'left', label: '남음', value: '5회 · ₩750,000' },
                      ]"
                    />
                  </div>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">끝남 (off)</span>
                  <div style="flex: 1; min-width: 0; max-width: 560px">
                    <RoundStrip
                      :cells="RSTRIP_DONE"
                      label="다 낸 회차 띠 예"
                      off
                    />
                  </div>
                </div>
              </div>
            </Card>
            <!-- worker F (설정 · 관리): 섹션 메뉴 · 여러 줄 코드 상자 · 준비 중 버튼 · 아이콘 고르기 카드 · 달력 -->
            <Card
              title="섹션 메뉴 · 코드 상자 · 준비 중 버튼 · 달력"
              desc="섹션 메뉴: 화면의 구역이 주소인 목록 (데스크톱은 카드 속 세로 목록, 휴대폰은 옆으로 넘기는 둥근 버튼 줄), 기능이 없는 구역은 회색 + 준비 중. 코드 상자: 여러 줄 그대로, 오른쪽 위 복사. 준비 중 버튼: 자리와 모양은 그대로, 누를 수 없음. 고르기 카드는 아이콘을 이름 위에 둘 수 있음. 달력: 앞 달 · 오늘 · 뒤 달, 일요일과 표시된 날은 빨강, 아래에 그 달 목록."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">섹션 메뉴</span>
                  <div style="flex: 1; min-width: 0; max-width: 260px">
                    <SectionNav
                      :items="SNAV"
                      current="general"
                      label="섹션 메뉴 예"
                    />
                  </div>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">코드 상자</span>
                  <div style="flex: 1; min-width: 0; max-width: 520px">
                    <CodeBox
                      :value="CBOX"
                      label="설정 복사"
                      what="설정"
                    />
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2.5">
                  <span class="min-w-30 text-12 font-semibold text-ink-3">준비 중 버튼</span
                  ><SoonButton
                    sm
                    icon="download"
                    >지금 백업</SoonButton
                  ><SoonButton
                    pri
                    icon="plus"
                    >새 연결</SoonButton
                  >
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">아이콘 고르기 카드</span>
                  <div style="flex: 1; min-width: 0; max-width: 520px">
                    <ChoiceCards
                      v-model="kmode"
                      :items="KMODES"
                      label="테마 예"
                    />
                  </div>
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3">달력</span>
                  <div style="flex: 1; min-width: 0; max-width: 560px">
                    <MonthGrid
                      :events="MGRID"
                      initial="2026-10"
                      today="2026-10-14"
                      label="달력 예"
                      :month-name="MGNAME"
                    />
                  </div>
                </div>
              </div>
            </Card>
          </div>

          <!-- ───────── 목록 · 상자 ───────── -->
          <div
            v-if="sec === 'lists'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <div
              class="flex items-start gap-5 max-[760px]:flex-col max-[760px]:items-stretch"
              style="gap: 16px; flex-wrap: wrap"
            >
              <div
                class="flex min-w-0 [flex:1_1_640px] flex-col gap-3 max-[760px]:[flex:1_1_100%]"
                style="flex: 1 1 100%"
              >
                <Tabs
                  v-model="tab"
                  :items="TABS"
                  label="지출 종류"
                />
                <ListBox label="일반 지출">
                  <template #tool
                    ><Seg
                      v-model="segF"
                      :items="SEG_F"
                      label="상태로 거르기"
                    /><Dropdown
                      v-model="ddPay"
                      :options="DD_PAY"
                      title="결제 수단"
                    /><span
                      class="text-12 text-ink-3"
                      style="margin-left: auto"
                      >4건 · 결제일 순</span
                    ></template
                  >
                  <ListRow
                    v-for="r in ROWS"
                    :key="r.key"
                    :icon="r.ic"
                    tone="spend"
                    :name="r.name"
                    :sub="r.sub"
                    :side="[r.s1, r.s2]"
                    :mark="rowMark(r)"
                    :amount="rowMark(r).main"
                    :unit="r.unit"
                    :on="selRow === r.key"
                    :off="'off' in r && r.off"
                    receipt
                    :receipt-off="'off' in r && r.off"
                    :edit-label="`${r.name} 고치기`"
                    @pick="selRow = r.key"
                    @receipt="ad = r.key"
                    @edit="say({ text: `${r.name} 고치기 창을 여는 자리예요` })"
                  />
                  <template #note
                    >줄: 아이콘 칸 · 이름 (작게, 흐리게) + 둘째 줄 · 옆 정보 · 예상/확인됨 · 금액
                    (크게) + 차이 줄 · 영수증 · 연필. 영수증 버튼으로 실제 금액을 넣어
                    보세요.</template
                  >
                </ListBox>
              </div>
              <InfoPanel
                :title="sel.name"
                label="정보 상자 예"
                class="[flex:0_1_400px]!"
              >
                <PanelSection title="고른 줄">
                  <div class="sh flex items-baseline justify-between gap-2.5">
                    <span class="text-12 text-ink-3">{{ sel.sub }}</span
                    ><Mark
                      :mark="selMark"
                      focusable
                    />
                  </div>
                  <b
                    class="tabular-nums"
                    style="font-size: 24px; font-weight: 800; letter-spacing: -0.02em"
                    >{{ selMark.main }}</b
                  >
                  <small
                    v-if="selMark.hasD"
                    class="mkd block max-w-full overflow-hidden text-11 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
                    >{{ selMark.estL }} →
                    <b class="font-bold text-label">{{ selMark.actL }}</b> <span
                      :style="{ color: selMark.dfg }"
                      >{{ selMark.d }}</span
                    ></small
                  >
                  <small class="text-12 text-ink-3">{{ sel.s1 }}</small
                  ><small class="text-12 text-ink-3">{{ sel.s2 }}</small>
                </PanelSection>
                <PanelSection title="이번 주 결제"
                  ><template #right><small class="text-12 text-ink-3">3건</small></template>
                  <div>
                    <PanelRow
                      v-for="r in BOX"
                      :key="r.name"
                      :name="r.name"
                      :sub="r.sub"
                      :dot="r.dot"
                      :amount="r.amount"
                      :mark="r.mark"
                      :receipt-off="'off' in r && r.off"
                    />
                  </div>
                </PanelSection>
                <PanelSection title="요약"
                  ><KvTiles
                    :items="[
                      { k: '이 달 결제', v: won(258250), x: '2건' },
                      { k: '다음 결제', v: '11/20', x: '통신비' },
                    ]"
                /></PanelSection>
                <template #foot
                  ><span
                    class="text-12 text-ink-3"
                    style="flex: 1"
                    >보여 주기만 · 입력은 창에서</span
                  ><SmallLink to="/spend">지출</SmallLink></template
                >
              </InfoPanel>
              <p
                class="m-0 text-12 leading-[1.5] text-ink-3"
                style="flex: 1 1 300px; align-self: center"
              >
                정보 상자 (.fpanel, 360px): 화면 오른쪽, 고른 줄의 자세한 것을 보여 주기만 해요.
                폼은 없고, 고치기는 줄의 연필 → 큰 창. 여기서는 목록 아래에 놓았어요 (실제 화면은
                목록 오른쪽).
              </p>
            </div>
            <Card
              title="목표 줄 (GoalRow)"
              desc="저축 · 투자 · 생활 항목 표 (.gtable): 줄을 누르면 고름 (브랜드 옅은 바탕, aria-pressed), 연필은 따로. 목표 칸 = 글 + 막대 + 줄 (한도 가까움은 경고색). 휴대폰에서는 카드 (고른 카드 2px 브랜드 테두리). (worker C)"
            >
              <div class="overflow-x-auto">
                <div class="min-w-180 max-[760px]:min-w-0">
                  <div
                    class="gtr hd grid grid-cols-[minmax(0,_1fr)_48px] items-center border-t border-t-line max-[760px]:mx-0 max-[760px]:mt-0 max-[760px]:mb-2.5 max-[760px]:hidden max-[760px]:items-start max-[760px]:rounded-card max-[760px]:border max-[760px]:border-line max-[760px]:bg-card"
                    aria-hidden="true"
                  >
                    <div
                      class="focus-visible:outline-offset--2 grid w-full cursor-default grid-cols-[minmax(0,_1.4fr)_140px_minmax(0,_1fr)_minmax(0,_1.3fr)_130px] items-center gap-3 border-0 bg-transparent pt-2.5 pr-0 pb-2.5 pl-5 text-left text-12 font-semibold text-ink-3 focus-visible:[outline:2px_solid_var(--ink)] max-[760px]:grid-cols-[minmax(0,_1fr)_auto] max-[760px]:gap-2.5 max-[760px]:[grid-template-areas:'n_a'_'g_g'_'e_e']"
                    >
                      <span>이름</span
                      ><span
                        class="gta flex flex-col items-end gap-0.5 text-right whitespace-nowrap max-[760px]:[grid-area:a]"
                        >금액 · 비율</span
                      ><span>은행 · 계좌</span><span>목표</span
                      ><span
                        class="text-right font-semibold whitespace-nowrap max-[760px]:flex max-[760px]:justify-between max-[760px]:gap-2 max-[760px]:text-12 max-[760px]:[grid-area:e]"
                        >12월 말 잔액</span
                      >
                    </div>
                  </div>
                  <GoalRow
                    v-for="r in GROWS"
                    :key="r.id"
                    :name="r.name"
                    :sub="r.sub"
                    :tags="r.tags"
                    :amount="r.amount"
                    :amount-sub="r.amountSub"
                    :acct="r.acct"
                    :goal="r.goal"
                    :end="r.end"
                    end-label="12월 말"
                    :on="gsel === r.id"
                    :edit-label="`${r.name} 고치기`"
                    @pick="gsel = r.id"
                    @edit="say({ text: `${r.name} 고치기 창을 여는 자리예요` })"
                  />
                </div>
              </div>
            </Card>
            <Card
              title="달력 칸 (CalendarGrid)"
              desc="일정 화면의 달: 일요일부터, 날마다 일정 칩 (이름 + 뜻 색 금액), 셋을 넘으면 +n, 오늘은 브랜드 원, 고른 날은 브랜드 옅은 바탕 · 1.5px 테두리, 앞뒤 달은 흐리게. 점선 칩 = 확인 필요. 휴대폰에서는 점, 범례는 아래. (worker D)"
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <CalendarGrid
                  v-model:selected="calSel"
                  ym="2026-12"
                  :events="CAL_EV"
                  :holidays="{ '2026-12-25': '성탄절' }"
                  today="2026-12-10"
                  :weekdays="['일', '월', '화', '수', '목', '금', '토']"
                  label="2026년 12월 달력"
                  :day-label="calDay"
                  :more="(n: number) => `+${n}건`"
                  :count="(n: number) => `일정 ${n}건`"
                  :legend="CAL_LEG"
                />
                <span class="text-12 text-ink-3">고른 날: {{ calSel }}</span>
              </div>
            </Card>
            <Card title="빈 상태 · 표 · 설정 줄">
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-4">
                  <div
                    class="card rounded-card border border-line bg-card"
                    style="overflow: hidden"
                  >
                    <EmptyState
                      title="이 조건의 지출이 없어요"
                      hint="+ 지출 추가로 더해요"
                    />
                  </div>
                  <div class="card rounded-card border border-line bg-card">
                    <EmptyState
                      big
                      icon="sparkles"
                      title="무엇을 도와드릴까요?"
                      hint="큰 빈 상태 (대화 처음)"
                    />
                  </div>
                </div>
                <DataTable
                  :columns="TBL_COLS"
                  :rows="TBL"
                  row-key="a"
                  ><template #cell="{ row, col }"
                    ><span
                      v-if="col === 'd'"
                      :style="{ fontWeight: 700, color: row.fg }"
                      >{{ row.d }}</span
                    ><template v-else>{{ row[col] }}</template></template
                  ></DataTable
                >
                <Card
                  title="설정 줄 (.srow)"
                  desc="이름·설명 왼쪽, 고르는 칸 오른쪽. 누르면 바로 적용."
                  settings
                  label="설정 줄 예"
                >
                  <SettingsRow
                    title="결제 수단"
                    desc="목록을 거를 결제 수단"
                    ><Dropdown
                      v-model="ddPay"
                      :options="DD_PAY"
                      title="결제 수단"
                  /></SettingsRow>
                  <SettingsRow
                    title="금액 단위"
                    desc="요약 카드와 표. 입력칸과 창은 항상 원 단위"
                    title-id="g-unit"
                    ><Seg
                      v-model="segU"
                      :items="SEG_U"
                      labelledby="g-unit"
                  /></SettingsRow>
                  <SettingsRow
                    title="결제 알림"
                    desc="결제 3일 전에 알려요"
                    ><Switch
                      v-model="sw1"
                      label="결제 알림"
                  /></SettingsRow>
                  <SettingsRow
                    title="기준 통화"
                    desc="원화 고정"
                    ><ReadValue>KRW · 대한민국 원 (₩)</ReadValue></SettingsRow
                  >
                </Card>
              </div>
            </Card>
            <Card title="메모 · 경고 · 할 일 · 파일 놓는 곳">
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <Note>회색 메모: 알아 두면 좋은 것 (.note2)</Note>
                <Note warn>경고 메모: 되돌릴 수 없거나 확인이 필요한 것 (.note2.warn)</Note>
                <TodoBox
                  :title="`적금 ${won(400000)}`"
                  reason="받을 통장이 없어요"
                  ><Button sm>통장 고르기</Button></TodoBox
                >
                <ResultBox
                  label="이 달 여유"
                  :value="won(-278250)"
                  color="var(--warn-ink)"
                  hint="결과 상자 (.box2): 이 값이면 무엇이 바뀌나"
                />
                <SumLine
                  name="겨울 외투"
                  sub="11/18 결제"
                  label="예상"
                  :value="won(159000)"
                />
                <DangerBox
                  title="모든 데이터 지우기"
                  text="되돌릴 수 없어요. 먼저 내보내기를 하세요."
                  ><Button
                    kind="bad"
                    icon="trash"
                    >지우기</Button
                  ></DangerBox
                >
                <DropZone
                  title="명세서 파일을 놓거나 눌러서 고르세요"
                  hint="PDF · CSV · XLSX · 이 서버에서만 읽어요"
                />
              </div>
            </Card>
          </div>

          <!-- ───────── 창 · 표시 · 알림 ───────── -->
          <div
            v-if="sec === 'dialogs'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="큰 창 (데스크톱)"
              desc="폼은 오른쪽 상자가 아니라 보이는 버튼 → 가운데 큰 창. 바탕을 누르거나 닫기·Esc로 닫혀요."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <Button
                    kind="pri"
                    icon="plus"
                    @click="
                      dlgA = true;
                      step = 1
                    "
                    >지출 추가 (단계 창)</Button
                  ><Button
                    icon="receipt"
                    @click="ad = 'coat'"
                    >실제 금액 넣기 창</Button
                  ><span class="text-12 text-ink-3"
                    >창 안: 고르기 칸 full, 달 칸, 날짜 칸, 아이콘 고르기, 고르기 카드, seg가
                    44px로</span
                  >
                </div>
              </div>
            </Card>
            <Card
              title="아래 시트 (휴대폰)"
              desc="휴대폰에서는 같은 창이 아래에서 올라오는 시트 (위 모서리 12px, 높이 90vh까지)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start; gap: 20px"
                >
                  <div
                    class="pframe is-phone relative flex h-160 w-97.5 max-w-full [transform:translateZ(0)] flex-col flex-nowrap [align-content:stretch] items-stretch overflow-hidden rounded-[16px] border border-line-2 bg-page"
                    style="height: 540px"
                  >
                    <PhoneHead
                      v-model:theme="gTheme"
                      title="자금 흐름"
                      ><Button
                        sm
                        kind="pri"
                        icon="pencil"
                        @click="dlgP = true"
                        >고치기</Button
                      ></PhoneHead
                    >
                    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
                      <div
                        class="kp relative flex flex-wrap items-center gap-2.5 gap-y-1.5 rounded-[10px] bg-tile px-2.5 py-1.5 max-[760px]:px-2.5 max-[760px]:py-1.5"
                      >
                        <span
                          class="ki grid h-7.5 w-7.5 flex-none place-items-center rounded-full max-[760px]:h-7.5 max-[760px]:w-7.5"
                          style="background: var(--c-living-bg); color: var(--c-living-ink)"
                          ><Icon name="wallet" /></span
                        ><span
                          class="kt flex min-w-min flex-1 flex-row items-center justify-between gap-2 max-[760px]:flex-1 max-[760px]:flex-row max-[760px]:items-center max-[760px]:justify-between max-[760px]:gap-2 [.dsys_.is-phone_.kp:has(.kparts)_&]:flex-wrap [.dsys_.is-phone_.kp:has(.kparts)_&]:gap-y-0 max-[760px]:[.kp:has(.kparts)_&]:flex-wrap max-[760px]:[.kp:has(.kparts)_&]:gap-y-0"
                          ><small
                            class="overflow-visible! text-12 font-semibold wrap-anywhere [text-overflow:clip]! whitespace-normal! text-ink-3 max-[760px]:first:[flex:0_0_auto] max-[760px]:first:break-keep [.dsys_.is-phone_.kp:has(.kl)_.kt_&]:pr-0 [.dsys_.is-phone_.kp:has(>_.kbtn)_.kt_&]:first:pr-0 [.kp:has(.kl)_.kt_&]:pr-11.5 max-[760px]:[.kp:has(.kl)_.kt_&]:pr-0 [.kp:has(>_.kbtn)_.kt_&]:first:pr-7.5 max-[760px]:[.kp:has(>_.kbtn)_.kt_&]:first:pr-0"
                            >생활비 통장</small
                          ><b
                            class="overflow-visible! text-17 leading-[1.25] font-extrabold tracking-[-0.02em] [text-overflow:clip]! whitespace-nowrap! tabular-nums max-[760px]:text-17"
                            >{{ won(890000) }}</b
                          ></span
                        >
                      </div>
                      <p
                        class="text-12 text-ink-3"
                        style="margin: 0"
                      >
                        고치기를 누르면 아래 시트가 올라와요.
                      </p>
                    </div>
                    <Dialog
                      v-if="dlgP"
                      title="통장 고치기"
                      :width="520"
                      @close="dlgP = false"
                    >
                      <Field
                        v-slot="{ id }"
                        label="이름"
                        ><input
                          :id="id"
                          class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
                          type="text"
                          value="생활비 통장"
                      /></Field>
                      <Field
                        v-slot="{ id, lid }"
                        label="받는 통장"
                        as-button
                        ><Dropdown
                          :id="id"
                          v-model="ddAcct"
                          :options="DD_ACCT"
                          title="받는 통장"
                          full
                          :labelledby="lid"
                      /></Field>
                      <Field
                        label="주기"
                        as-button
                        ><Seg
                          v-model="cyc"
                          :items="CYC"
                          label="주기"
                      /></Field>
                      <div
                        class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[repeat(2,_minmax(0,_1fr))]"
                      >
                        <Field
                          v-slot="{ id, lid }"
                          label="들어오는 날"
                          as-button
                          ><Dropdown
                            :id="id"
                            v-model="dDay"
                            :options="D_DAY"
                            title="들어오는 날"
                            full
                            :labelledby="lid"
                        /></Field>
                        <Field
                          v-if="cyc === 'y'"
                          v-slot="{ id, lid }"
                          label="들어오는 달"
                          as-button
                          ><Dropdown
                            :id="id"
                            v-model="dMon"
                            :options="D_MON"
                            title="들어오는 달"
                            full
                            :labelledby="lid"
                        /></Field>
                      </div>
                      <Field
                        v-slot="{ id }"
                        label="메모"
                        opt
                        ><TextArea
                          :id="id"
                          v-model="memoDlg"
                          placeholder="예: 월급날 자동이체"
                      /></Field>
                      <template #foot
                        ><span class="sp flex-1" /><Button
                          sm
                          @click="dlgP = false"
                          >취소</Button
                        ><Button
                          sm
                          kind="pri"
                          @click="dlgP = false"
                          >저장</Button
                        ></template
                      >
                    </Dialog>
                  </div>
                  <p
                    class="m-0 text-12 leading-[1.5] text-ink-3"
                    style="flex: 1; min-width: 200px"
                  >
                    휴대폰 (760px 이하)에서 .dlgbg는 화면 아래에 붙고 (align-items: flex-end),
                    .dlg는 폭 100% · 위 모서리만 둥글게. 내용이 길면 시트 안에서 내려가요.
                    휴대폰에서 두 칸 줄 (.g2)은 한 칸씩이지만, 한쪽이 나타났다 사라지는 짝
                    (.g2.keep: 해마다를 고르면 날 옆에 달)은 두 칸 그대로라 아래 칸과 저장 버튼이
                    움직이지 않아요. 주기를 바꿔 보세요.
                  </p>
                </div>
              </div>
            </Card>
            <Card
              title="예상 / 확인됨 표시와 차이 줄"
              desc="금액마다 같은 표시 하나. 자리 폭 64px이라 예상 ↔ 확인됨이 바뀌어도 옆이 안 움직여요. 금액 칸은 140px."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  v-for="x in MARKERS"
                  :key="x[0]"
                  class="mkt grid grid-cols-[120px_84px_140px_minmax(0,_1fr)] items-center gap-3 border-b border-b-pale px-0 py-2 text-13 last:[border-bottom:0]"
                >
                  <b style="font-size: 13px">{{ x[0] }}</b
                  ><Mark
                    :mark="x[1]"
                    focusable
                  /><span class="am flex flex-col items-end"
                    ><b class="tabular-nums">{{ x[1].main }}</b
                    ><small
                      v-if="x[1].hasD"
                      class="mkd block max-w-full overflow-hidden text-11 font-semibold text-ellipsis whitespace-nowrap text-ink-3 tabular-nums"
                      >{{ x[1].estL }} <span :style="{ color: x[1].dfg }">{{ x[1].d }}</span></small
                    ></span
                  ><span class="text-12 text-ink-3">{{ x[2] }}</span>
                </div>
                <p class="m-0 text-12 leading-[1.5] text-ink-3">
                  차이 줄 세 길이: 넓은 곳 "예상 ₩17,000 → ₩17,600 +600", 목록 "예상 ₩17,000 +600",
                  좁은 상자 "예상보다 +600" (예상은 말풍선에).
                </p>
              </div>
            </Card>
            <Card
              title="알림 띠 (toast)"
              desc="아래 가운데 검은 띠. 링크나 되돌리기 하나, 닫기. 휴대폰에서는 아래 막대 위 (84px)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5 rounded-[8px] border border-dashed border-line-2 bg-panel px-3.5 py-3"
                >
                  <Button
                    sm
                    @click="
                      say({
                        text: '정기결제를 하나 더했어요',
                        link: { label: '지출에서 보기', to: '/spend/subs' },
                      })
                    "
                    >링크 있는 알림</Button
                  >
                  <Button
                    sm
                    @click="say({ text: '항목 3개를 지웠어요', action: '되돌리기' })"
                    >되돌리기 있는 알림</Button
                  >
                  <Button
                    sm
                    @click="say({ text: 'MCP 주소을(를) 복사했어요' })"
                    >복사 알림</Button
                  >
                </div>
              </div>
            </Card>
          </div>

          <!-- ───────── 틀 · 화면 부품 ───────── -->
          <div
            v-if="sec === 'shell'"
            class="dsc flex min-w-0 flex-col gap-4"
          >
            <Card
              title="같은 역할 · 같은 모양 (화면 머리 · 머리 아래 줄 · 탭 · 줄 동작 · 몇 줄만 · 말줄임)"
              desc="사용자 규칙 2026-12-04: 같은 역할·같은 위치는 같은 모양. 화면은 부품에 값만 넘기고, 부품의 모양을 고치지 않아요."
            >
              <div
                class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4"
                style="display: flex; flex-direction: column; gap: 18px"
              >
                <div
                  class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page"
                  style="padding: 16px; display: flex; flex-direction: column; gap: 16px"
                >
                  <PageHead
                    title="수입"
                    desc="화면 머리: 달 상자 · CSV (42×42, 테두리) · 주 버튼 (120px). 휴대폰에서는 달 + CSV 한 줄, 버튼은 다음 줄 왼쪽."
                    :csv="{ label: 'CSV로 내보내기' }"
                    :add="{ label: '실수령 추가', icon: 'plus' }"
                    @csv="say({ text: 'CSV를 내려받는 자리예요' })"
                    @add="say({ text: '실수령 추가 창을 여는 자리예요' })"
                  >
                    <template #month
                      ><MonthPicker
                        v-model="uYm"
                        :now="NOW"
                    /></template>
                  </PageHead>
                  <PageSub>
                    <Pill tone="none">1구간 · 2026. 01 –</Pill
                    ><span class="text-12 text-ink-3 tabular-nums">월급 11/25 · 이체 11/26</span>
                    <template #actions
                      ><Button
                        sm
                        icon="plus"
                        >기타 수입</Button
                      ><Button
                        sm
                        icon="plus"
                        >수입 추가</Button
                      ></template
                    >
                  </PageSub>
                  <Tabs
                    v-model="tab"
                    :items="TABS"
                    label="머리 아래 탭"
                  />
                </div>
                <div
                  class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page"
                  style="padding: 16px"
                >
                  <PageHead
                    title="변경 내역"
                    desc="버금 버튼 (테두리, 120px)과 CSV. 주 버튼이 없어도 같은 자리."
                    :csv="{ label: 'CSV로 내보내기' }"
                    :secondary="{ label: '대기 중인 변경' }"
                    @csv="say({ text: 'CSV' })"
                  />
                </div>
                <div
                  class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page"
                  style="padding: 16px"
                >
                  <PageHead
                    title="관리"
                    desc="준비 중인 주 버튼: 같은 폭, 점선, '준비 중'은 말풍선에."
                    :add="{ label: '지금 백업', icon: 'download', soon: true }"
                  />
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="flex-direction: column; align-items: stretch; gap: 8px"
                >
                  <span class="min-w-30 text-12 font-semibold text-ink-3"
                    >작은 탭 (sub): 페이지 탭 아래, 보는 것을 바꿀 때</span
                  >
                  <Tabs
                    v-model="uSub"
                    :items="U_SUB"
                    label="구독 보기"
                    sub
                  />
                </div>
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start; gap: 20px; flex-wrap: wrap"
                >
                  <section
                    class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
                    style="flex: 1 1 320px"
                  >
                    <CapList
                      :rows="U_AUTO"
                      :max="4"
                      title="이번 달 자동이체 (몇 줄만: 4)"
                      more-to="/flow"
                      more-label="흐름에서 보기"
                    >
                      <template #default="{ row }"
                        ><LedgerRow
                          :lead="row[0]"
                          :name="row[1]"
                          :sub="row[2]"
                          :amount="won(row[3])"
                          tone="out"
                      /></template>
                    </CapList>
                  </section>
                  <section
                    class="scard flex min-w-0 flex-col gap-2 overflow-visible rounded-card border border-line bg-card px-4 py-3.5 max-[760px]:p-3"
                    style="flex: 1 1 100%"
                  >
                    <h2 class="m-0 text-15 font-bold">줄 동작 · 말줄임</h2>
                    <div class="overflow-x-auto">
                      <table class="tbl w-full border-collapse text-14">
                        <thead>
                          <tr>
                            <th
                              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              이름
                            </th>
                            <th
                              class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              금액
                            </th>
                            <th
                              class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              <span
                                class="absolute h-0.25 w-0.25 overflow-hidden whitespace-nowrap [clip:rect(0_0_0_0)]"
                                >동작</span
                              >
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr
                            v-for="(n, i) in U_LONG"
                            :key="n"
                          >
                            <td
                              class="nmc w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              <Ell :text="n" />
                            </td>
                            <td
                              class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap tabular-nums first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              {{ won(i ? 17000 : 3500000) }}
                            </td>
                            <td
                              class="r border-b border-b-pale px-4 py-3 text-right align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
                            >
                              <RowActions
                                :slots="3"
                                :primary="i ? { label: '실수령 추가', icon: 'receipt' } : null"
                                :items="[
                                  { icon: 'chev-r', label: '보기' },
                                  { icon: 'undo', label: '되돌리기' },
                                  { icon: 'pencil', label: '고치기' },
                                ]"
                              />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <p
                      class="text-12 text-ink-3"
                      style="margin: 0"
                    >
                      줄 동작은 아이콘만 (보기 · 되돌리기 · 관리 · 고치기 · 실제 금액), 이름은
                      말풍선. 글자 주 동작 하나는 아이콘과 섞지 않고 제 칸에. 잘린 이름은 …, 잘렸을
                      때만 말풍선에 전체.
                    </p>
                  </section>
                </div>
              </div>
            </Card>
            <Card
              title="사이드바 (펼침 · 접힘)"
              desc="펼침 272px (끌어서 200–360, 두 번 누르면 272), 접힘 64px (아이콘 + 말풍선). 접기 버튼은 늘 같은 자리."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: stretch; gap: 16px"
                >
                  <div
                    class="sbf flex h-225 overflow-hidden rounded-[10px] border border-line-2 bg-page"
                    style="flex: 1 1 420px; min-width: 0"
                  >
                    <Sidebar
                      v-model:theme="gTheme"
                      page="flow"
                      :pending="5"
                      :user="USER"
                      :folded="sbFold"
                      :width="sbW"
                      frame
                      @fold="sbFold = !sbFold"
                      @width="(w) => (sbW = w)"
                      @logout="() => {}"
                    />
                    <div
                      class="flex min-w-0 flex-1 items-center justify-center p-4 text-center text-12 text-ink-3"
                    >
                      펼친 사이드바: 무리 이름 (개요 · 예산 · 관리), 고른 메뉴 = 옅은 초록, 대기
                      중인 변경 개수는 경고 색
                    </div>
                  </div>
                  <div
                    class="sbf flex h-225 overflow-hidden rounded-[10px] border border-line-2 bg-page"
                    style="flex: 0 1 300px; min-width: 0"
                  >
                    <Sidebar
                      v-model:theme="gTheme"
                      page="flow"
                      :pending="5"
                      :user="USER"
                      :folded="sbFold2"
                      :width="272"
                      frame
                      @fold="sbFold2 = !sbFold2"
                      @logout="() => {}"
                    />
                    <div
                      class="flex min-w-0 flex-1 items-center justify-center p-4 text-center text-12 text-ink-3"
                    >
                      접힌 사이드바: 아이콘만, 이름은 말풍선 (올림·Tab)
                    </div>
                  </div>
                </div>
              </div>
            </Card>
            <Card
              title="휴대폰: 머리 · 아래 막대 · 더보기"
              desc="아래 막대 5칸 (현황 · 흐름 · 일정 · 대기 · 더보기). 화면마다 제 칸에 불, 더보기 시트 안의 화면 (수입 · 생활 · 지출 · 저축 · 투자 · 변경 내역 · 설정 …)이면 더보기에. 더보기는 아래 시트 (예산 · 관리 · 계정)."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="flex flex-wrap items-center gap-2.5"
                  style="align-items: flex-start; gap: 20px"
                >
                  <div
                    class="pframe is-phone relative flex h-160 w-97.5 max-w-full [transform:translateZ(0)] flex-col flex-nowrap [align-content:stretch] items-stretch overflow-hidden rounded-[16px] border border-line-2 bg-page"
                    style="height: 680px"
                  >
                    <PhoneHead
                      v-model:theme="gTheme"
                      title="자금 흐름"
                      ><Button
                        sm
                        kind="pri"
                        icon="plus"
                        >보내기</Button
                      ></PhoneHead
                    >
                    <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
                      <KpiRow :n="4"
                        ><Kpi
                          v-for="k in KPIS4"
                          :key="k.label"
                          :icon="k.icon"
                          :tone="k.tone"
                          :label="k.label"
                          :value="k.value"
                          :lines="k.lines"
                          :link="'link' in k ? k.link : undefined"
                      /></KpiRow>
                      <p
                        class="text-12 text-ink-3"
                        style="margin: 0"
                      >
                        4칸 KPI는 휴대폰에서 한 줄씩. 더보기를 눌러 보세요.
                      </p>
                    </div>
                    <BottomNav
                      page="flow"
                      :pending="5"
                      :more-open="more"
                      frame
                      @more="more = true"
                    />
                    <MoreSheet
                      v-if="more"
                      admin
                      @close="more = false"
                      @logout="() => {}"
                    />
                  </div>
                  <p
                    class="m-0 text-12 leading-[1.5] text-ink-3"
                    style="flex: 1; min-width: 200px"
                  >
                    데스크톱 머리 (.dhead): 위치 (예산 / 지출). 휴대폰 머리 (.mbar): 로고 + 화면
                    이름 + 주 버튼 하나. 사이드바·데스크톱 머리는 휴대폰에서 숨김.
                  </p>
                </div>
              </div>
            </Card>
            <Card
              title="AI 대화 부품"
              desc="내 말 (브랜드 말풍선), 답 (아이콘 + 글), 본 데이터, 변경 제안 카드, 쓰는 중 점, 입력."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <section
                  class="card flex min-w-0 [flex:1_1_520px] flex-col rounded-card border border-line bg-card"
                  aria-label="대화 예"
                  style="flex: none"
                >
                  <ChatMessages>
                    <ChatMine>이번 달 구독에서 줄일 만한 게 있어?</ChatMine>
                    <ChatAnswer
                      >휴대폰 요금을 알뜰 요금제로 바꾸면 한 달에 {{ won(21000) }} 줄어요. 바꾸는
                      날을 정해서 제안으로 보낼까요?
                      <template #extra>
                        <ProposalCard
                          icon="phone"
                          tone="spend"
                          title="휴대폰 요금 알뜰 요금제 전환"
                          sub="구독 수정 1건 · 2026-12-14부터"
                          state="보내기 전"
                          label="변경 제안"
                        >
                          <template #foot
                            ><span
                              class="text-12 text-ink-3"
                              style="flex: 1 1 220px"
                              >보내도 바로 바뀌지 않아요. 대기 중인 변경에서 확인하면
                              적용돼요.</span
                            ><Button
                              sm
                              kind="pri"
                              icon="paper-plane"
                              >대기 중인 변경으로 보내기</Button
                            ></template
                          >
                        </ProposalCard>
                        <ChatSources
                          label="본 데이터"
                          :items="[
                            { label: '구독 8건', to: '/spend/subs' },
                            { label: '11월 분배', to: '/flow' },
                          ]"
                        />
                      </template>
                    </ChatAnswer>
                    <ChatAnswer
                      typing
                      typing-label="답을 쓰는 중"
                    />
                  </ChatMessages>
                  <ChatComposer
                    v-model="ask"
                    label="어시스턴트에게 묻기"
                    placeholder="예: 이번 달 구독에서 줄일 만한 게 있어?"
                    hint="Enter로 보내기 · Shift+Enter 줄바꿈"
                    attach-label="파일 첨부 (명세서·영수증)"
                    send-label="보내기"
                  />
                </section>
              </div>
            </Card>
            <!-- worker E: 대기 중인 변경 · 변경 내역 (spec 022 R-4) -->
            <Card
              title="변경 카드 · 바뀐 값 · 찾기"
              desc="대기 중인 변경의 카드: 출처 칩 + 영역 · 때, 제목, 바뀐 값 (이전 줄 긋기 → 이후 굵게), 언제부터와 여유에 미치는 영향. 고른 카드는 2px 브랜드 테두리, 처리한 카드는 흐리게. 바뀐 항목 표와 찾기 칸 (변경 내역)."
            >
              <div
                class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4"
                style="display: flex; flex-direction: column; gap: 12px; max-width: 640px"
              >
                <ProposalCard
                  :chip="{ label: '홈서버 스크립트', icon: 'key' }"
                  meta="API 키 · 지출 · 2026. 12. 20 21:14"
                  state="확인 대기"
                  state-tone="brand"
                  title="음악 구독 요금 바꾸기"
                  :diff="{ from: won(8690), to: won(10900) }"
                  apply="확인하면 바로 적용"
                  :effect="{ text: `2026. 12 여유 ${sgn(-2210)}`, color: 'var(--warn-ink)' }"
                  pickable
                  :picked="gPicked === 'p1'"
                  @pick="gPicked = 'p1'"
                >
                  <template #foot
                    ><span
                      class="pfn [.pc2-f_&]:flex [.pc2-f_&]:[flex:1_1_220px] [.pc2-f_&]:flex-col [.pc2-f_&]:gap-0.5 [.pc2-f_&]:text-12 [.pc2-f_&]:text-ink-3"
                      >2026. 12. 21 21:14까지 확인할 수 있어요</span
                    ><Button sm>버리기</Button
                    ><Button
                      sm
                      kind="pri"
                      icon="check"
                      >확인</Button
                    ></template
                  >
                </ProposalCard>
                <ProposalCard
                  :chip="{ label: '목표', icon: 'target', tone: 'none' }"
                  meta="비상금 통장"
                  state="적용됨"
                  state-tone="in"
                  title="목표 도달 · 비상금 통장"
                  :diff="{ from: won(300000), to: won(0) }"
                  :effect="{ text: `2027. 01 여유 ${sgn(300000)}`, color: 'var(--rest-ink)' }"
                  dim
                  pickable
                  :picked="gPicked === 'p2'"
                  @pick="gPicked = 'p2'"
                >
                  <template #foot
                    ><span
                      class="pfn [.pc2-f_&]:flex [.pc2-f_&]:[flex:1_1_220px] [.pc2-f_&]:flex-col [.pc2-f_&]:gap-0.5 [.pc2-f_&]:text-12 [.pc2-f_&]:text-ink-3"
                      >2026. 12. 20 적용</span
                    ><Button
                      sm
                      icon="undo"
                      >되돌리기</Button
                    ></template
                  >
                </ProposalCard>
                <DiffLine
                  box
                  :from="won(1400000)"
                  to="₩1,200,000"
                />
                <ChangeTable
                  :head="['항목', '이전', '이후']"
                  :rows="[
                    { k: 'amount', label: '금액', b: won(8690), a: won(10900) },
                    { k: 'verified', label: '영수증 확인', b: '확인됨', a: '미확인', sig: true },
                  ]"
                  label="구독 수정"
                />
                <SearchField
                  v-model="gFind"
                  label="변경 내역 찾기"
                  placeholder="이름이나 금액으로 찾기"
                />
              </div>
            </Card>
            <Card
              title="로그인 카드"
              desc="사이드바 없는 가운데 카드 (로그인 · 앱 연결). 폭 420 (앱 연결 480), 입력·버튼 44px."
            >
              <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
                <div
                  class="relative overflow-hidden rounded-[10px] border border-line-2 bg-page"
                  style="display: flex; justify-content: center; padding: 28px 16px"
                >
                  <LoginCard
                    title="로그인"
                    tagline="개인 재무 원장"
                    title-id="lg-t"
                  >
                    <p
                      class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
                    >
                      <Icon name="phone" />로그인하면 앱으로 돌아가요.
                    </p>
                    <div class="fld flex min-w-0 flex-col gap-1.5">
                      <label
                        class="m-0 block text-13 font-semibold text-label"
                        for="lg-email"
                        >이메일</label
                      ><input
                        id="lg-email"
                        v-model="email"
                        class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
                        type="email"
                        autocomplete="off"
                      />
                    </div>
                    <div class="fld flex min-w-0 flex-col gap-1.5">
                      <label
                        class="m-0 block text-13 font-semibold text-label"
                        for="lg-pw"
                        >비밀번호</label
                      ><PasswordInput
                        id="lg-pw"
                        v-model="pw"
                        autocomplete="off"
                      />
                    </div>
                    <Button
                      kind="pri"
                      icon="login"
                      >로그인</Button
                    >
                    <p
                      class="m-0 flex items-center gap-2.5 text-12 text-ink-3 before:h-0.25 before:flex-1 before:bg-line after:h-0.25 after:flex-1 after:bg-line"
                      aria-hidden="true"
                    >
                      또는
                    </p>
                    <div class="lext flex flex-col gap-2.5">
                      <Button icon="key">패스키로 로그인</Button>
                    </div>
                    <p
                      class="m-0 flex items-start gap-2 rounded-[8px] border border-warn-line bg-warn-box px-3 py-2.5 text-13 text-warn-ink"
                      role="note"
                    >
                      <Icon name="alert" /><span>이메일이나 비밀번호가 맞지 않아요.</span>
                    </p>
                  </LoginCard>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </main>

    <Dialog
      v-if="dlgA"
      title="지출 추가"
      hint="큰 창: 600–720px, 입력칸 44px, 글자 15px. 단계가 있으면 위에 단계 줄"
      :width="680"
      :steps="['무엇을', '얼마나', '확인']"
      :step="step"
      @close="dlgA = false"
    >
      <template v-if="step === 1">
        <Field
          v-slot="{ id }"
          label="이름"
          req
          ><input
            :id="id"
            class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
            type="text"
            placeholder="예: 겨울 외투"
        /></Field>
        <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
          <Field
            v-slot="{ id, lid }"
            label="받는 통장"
            as-button
            ><Dropdown
              :id="id"
              v-model="ddAcct"
              :options="DD_ACCT"
              title="받는 통장"
              full
              :labelledby="lid"
          /></Field>
          <Field
            label="시작 달"
            hint="비워 두면 이번 달부터"
            as-button
            ><MonthPicker
              v-model="ym3"
              :now="NOW"
              field
              clearable
              placeholder="시작 달 고르기"
              group="시작 달"
          /></Field>
        </div>
        <Field
          label="아이콘"
          as-button
          ><IconPicker
            v-model="ico"
            tone="living"
        /></Field>
      </template>
      <template v-if="step === 2">
        <div class="grid grid-cols-[repeat(2,_minmax(0,_1fr))] gap-2.5 max-[760px]:grid-cols-[1fr]">
          <Field
            v-slot="{ id }"
            label="금액"
            req
            hint="원 단위"
            ><MoneyInput
              :id="id"
              v-model="money"
          /></Field>
          <Field
            v-slot="{ id, lid }"
            label="결제일"
            as-button
            ><DateField
              :id="id"
              v-model="dt"
              :labelledby="lid"
              :today="TODAY"
              clearable
          /></Field>
        </div>
        <Field
          label="내는 방법"
          as-button
          ><ChoiceCards
            v-model="cho"
            :items="CHOICES"
            label="내는 방법"
        /></Field>
        <Field
          label="반복"
          as-button
          ><Seg
            v-model="segU"
            :items="SEG_U"
            label="반복"
        /></Field>
        <Field
          v-slot="{ id }"
          label="메모"
          opt
          ><TextArea
            :id="id"
            v-model="memoDlg"
            placeholder="예: 부가세 포함"
        /></Field>
      </template>
      <template v-if="step === 3">
        <SumLine
          name="겨울 외투"
          sub="생활비 통장"
          :value="won(money ?? 0)"
        />
        <ResultBox
          label="이 달 여유"
          :value="won(-278250)"
          color="var(--warn-ink)"
          hint="저장하면 대기 중인 변경 없이 바로 반영돼요"
        />
      </template>
      <template #foot>
        <Button
          v-if="step > 1"
          sm
          icon="chev-l"
          @click="step--"
          >앞으로</Button
        ><span class="sp flex-1" /><span class="text-13 text-ink-3"
          >{{ step }} / 3 · {{ ['', '무엇을', '얼마나', '확인'][step] }}</span
        >
        <Button
          sm
          @click="dlgA = false"
          >취소</Button
        ><Button
          v-if="step < 3"
          sm
          kind="pri"
          icon-end="chev-r"
          @click="step++"
          >다음</Button
        ><Button
          v-else
          sm
          kind="pri"
          icon="check"
          @click="dlgA = false"
          >저장</Button
        >
      </template>
    </Dialog>
    <ActualDialog
      v-if="adRow"
      :name="adRow.name"
      :when="adRow.s1"
      :est="adRow.est"
      :act="acts[adRow.key]"
      :date="adRow.date"
      :today="TODAY"
      receipt-soon="영수증 사진 넣기 · 금액을 읽어 맞춰 봅니다"
      :effect="
        (amt) => ({
          k: '이 달 여유',
          v: won(-278250 - (amt - (acts[adRow!.key]?.amt ?? adRow!.est))),
          fg: 'var(--warn-ink)',
          sub: '예상 대신 이 금액으로 계산해요',
        })
      "
      @close="ad = null"
      @save="
        (a) => {
          acts[adRow!.key] = a
          say({ text: `${adRow!.name} 실제 금액을 저장했어요` })
          ad = null
        }
      "
      @clear="
        () => {
          delete acts[adRow!.key]
          ad = null
        }
      "
    />
    <Toast
      v-if="toastNow"
      :text="toastNow.text"
      :link="toastNow.link"
      :action="toastNow.action"
      @action="say({ text: '되돌렸어요' })"
      @close="toastNow = null"
    />
  </div>
</template>
